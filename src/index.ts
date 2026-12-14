import {
  createSpecStreamCompiler,
  evaluateVisibility,
  getByPath,
  resolveActionParam,
  resolveBindings,
  resolveElementProps,
  resolveRepeatItemStatePath,
  resolveRepeatStatePath,
  splitRepeatVisibility,
  type ActionBinding,
  type PropResolutionContext,
  type Spec,
  type UIElement,
  type VisibilityCondition,
} from '@json-render/core'
import { View } from 'effect/ui'
import type { z } from 'zod'

/** Yield detached model snapshots from a json-render SpecStream, including the final unterminated line. */
export async function* streamSpec(
  chunks: AsyncIterable<string | Uint8Array>,
  initial: Spec = { root: '', elements: {} },
) {
  const compiler = createSpecStreamCompiler<Spec>(structuredClone(initial))
  const decoder = new TextDecoder()
  yield { spec: initial, loading: true }
  for await (const chunk of chunks) {
    const text = typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true })
    const { result, newPatches } = compiler.push(text)
    // Core mutates nested objects on subsequent pushes. Earlier models must stay unchanged.
    if (newPatches.length) yield { spec: structuredClone(result), loading: true }
  }
  compiler.push(decoder.decode())
  yield { spec: compiler.getResult(), loading: false }
}

type Factory<M> = (params: Record<string, unknown>) => M
export type Actions<M> = Record<string, M | Factory<M>>
export type ActionStep<M> = (stateModel: Record<string, unknown>) => M

function isFactory<M>(entry: M | Factory<M>): entry is Factory<M> {
  return typeof entry === 'function'
}

function prepare<M>(binding: ActionBinding, actions: Actions<M>, ctx: PropResolutionContext): ActionStep<M> {
  if (Object.keys(binding).some((key) => key !== 'action' && key !== 'params')) {
    throw new Error(`Unsupported action options for ${binding.action}`)
  }
  if (!Object.hasOwn(actions, binding.action)) throw new Error(`Unknown action: ${binding.action}`)
  const message = actions[binding.action]!
  const params = Object.entries(binding.params ?? {})
  if (!isFactory(message)) {
    if (params.length) throw new Error(`Action ${binding.action} requires a message factory for params`)
    return () => message
  }
  return (stateModel) => {
    const current = { ...ctx, stateModel }
    const resolved = params.map(([key, value]) => [key, resolveActionParam(value, current)])
    return message(Object.fromEntries(resolved))
  }
}

type Context<M> = {
  loading: boolean
  children: View.Content<M>[]
  annotation: (name: string) => unknown
  bindings: Record<string, string>
  action: (event: string) => M
}

function repeatChildren<M>(
  repeat: NonNullable<UIElement['repeat']>,
  ctx: PropResolutionContext,
  filter: VisibilityCondition | undefined,
  children: (scope: PropResolutionContext, key: string) => View.Content<M>[],
) {
  const path = resolveRepeatStatePath(repeat.statePath, ctx.repeatBasePath)
  if (path === undefined) return []
  const items = getByPath(ctx.stateModel, path)
  if (!Array.isArray(items)) return []
  return items.flatMap((item, index) => {
    const scope = {
      ...ctx,
      repeatItem: item,
      repeatIndex: index,
      repeatBasePath: resolveRepeatItemStatePath(path, index),
    }
    if (!evaluateVisibility(filter, scope)) return []
    const value = repeat.key && typeof item === 'object' ? item?.[repeat.key] : undefined
    return children(scope, String(value ?? index))
  })
}

type Components<P> = { [K in keyof P]: { props: z.ZodType<P[K]> } }
type Views<P, M, Output = View.Content<M>> = {
  [K in keyof P]: (props: P[K], context: Context<M>) => Output
}
type Options<M> = {
  stateModel?: Record<string, unknown>
  actions?: Actions<M>
  loading?: boolean
  sequence?: (steps: readonly ActionStep<M>[]) => M
}
type Renderer<M, Output> = {
  render<E extends UIElement>(element: E, children?: View.Content<M>[]): Output
  tree<S extends Spec>(spec: S): Output
  tree<S extends Spec>(spec: S, options: { skipUnknown: boolean }): Output | null
}

// With no action registry, preserve the host builders returned by the views.
export function renderer<
  M = never,
  P extends Record<string, unknown> = Record<string, unknown>,
  V extends Views<P, M, View.Content<[M] extends [never] ? unknown : M>> = Views<P, M>,
>(components: Components<P>, views: V, options?: Options<M>): Renderer<M, ReturnType<V[keyof P]> | View.Text>
export function renderer<M, P extends Record<string, unknown>>(
  components: Components<P>,
  views: Views<P, M>,
  {
    stateModel = {},
    actions = {},
    loading = false,
    sequence,
  }: Options<M> = {},
) {
  function render(element: UIElement, children: View.Content<M>[] = []) {
    return renderInScope(element, children, { stateModel })
  }

  function known(type: string) {
    return Object.hasOwn(components, type) && Object.hasOwn(views, type)
  }

  function renderInScope(element: UIElement, children: View.Content<M>[], ctx: PropResolutionContext) {
    const { type, props } = element
    if (!known(type)) {
      throw new Error(`Unknown component: ${type}`)
    }
    const schema = components[type]!.props
    const parsed = schema.safeParse(resolveElementProps(props, ctx))
    if (!parsed.success) {
      if (loading) return View.text('')
      throw parsed.error
    }
    return views[type]!(parsed.data, {
      loading,
      children,
      annotation: (name) => Object.hasOwn(element, name) ? Reflect.get(element, name) : undefined,
      bindings: resolveBindings(props, ctx) ?? {},
      action(event) {
        const binding = element.on?.[event]
        if (!binding || (Array.isArray(binding) && !binding.length)) {
          throw new Error(`Missing action for ${event}`)
        }
        const list = Array.isArray(binding) ? binding : [binding]
        const steps = list.map((item) => prepare(item, actions, ctx))
        if (steps.length === 1) return steps[0]!(stateModel)
        if (!sequence) throw new Error(`Multiple actions for ${event} require a sequence handler`)
        return sequence(steps)
      },
    })
  }

  function tree(spec: Spec, { skipUnknown = false } = {}) {
    const seen = new Set<string>()
    // Visit each spec ID once, then reuse the child templates for every item.
    type Template = (ctx: PropResolutionContext, key?: string) => View.Content<M> | undefined
    function visit(id: string): Template | undefined {
      const element = Object.hasOwn(spec.elements, id) ? spec.elements[id] : undefined
      if (skipUnknown && (!element || !known(element.type))) return undefined
      if (loading && (!element?.type || !element.props)) {
        return () => View.text('')
      }
      if (!element || seen.has(id)) {
        throw new Error(`Missing or repeated element: ${id}`)
      }
      seen.add(id)
      const children = element.children?.map(visit).filter(child => child !== undefined) ?? []
      function renderChildren(ctx: PropResolutionContext, key?: string) {
        return children.map((child) => child(ctx, key)).filter((node) => node !== undefined)
      }
      const { repeat, visible } = element
      return (ctx, key) => {
        const { container, itemFilter } = repeat && ctx.repeatIndex === undefined
          ? splitRepeatVisibility(visible)
          : { container: visible, itemFilter: undefined }
        if (!evaluateVisibility(container, ctx)) return undefined
        const content = repeat
          ? repeatChildren(repeat, ctx, itemFilter, renderChildren)
          : renderChildren(ctx)
        const result = renderInScope(element, content, ctx)
        if (key === undefined) return result
        const node = View.toNode(result)
        const rowKey = JSON.stringify([id, key])
        if (node._tag === 'Element') return { ...node, elementKey: rowKey }
        if (node._tag === 'Child') return { ...node, key: rowKey }
        return node
      }
    }
    const root = visit(spec.root)
    return root ? root({ stateModel }) ?? View.text('') : null
  }
  return { render, tree }
}
