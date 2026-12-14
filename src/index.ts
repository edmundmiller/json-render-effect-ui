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

function isFactory<M>(entry: M | Factory<M>): entry is Factory<M> {
  return typeof entry === 'function'
}

type Context<M> = {
  loading: boolean
  children: View.Content<M>[]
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

// The host supplies its own model projection and maps paths and actions to messages.
export function renderer<M, P extends Record<string, unknown>>(
  components: { [K in keyof P]: { props: z.ZodType<P[K]> } },
  views: {
    [K in keyof P]: (props: P[K], context: Context<M>) => View.Content<M>
  },
  {
    stateModel = {},
    actions = {},
    loading = false,
  }: {
    stateModel?: Record<string, unknown>
    actions?: Actions<M>
    loading?: boolean
  } = {},
) {
  function render(element: UIElement, children: View.Content<M>[] = []) {
    return renderInScope(element, children, { stateModel })
  }

  function renderInScope(element: UIElement, children: View.Content<M>[], ctx: PropResolutionContext) {
    const { type, props } = element
    if (!Object.hasOwn(components, type) || !Object.hasOwn(views, type)) {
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
      bindings: resolveBindings(props, ctx) ?? {},
      action(event) {
        const binding = element.on?.[event]
        if (
          !binding ||
          Array.isArray(binding) ||
          Object.keys(binding).some((key) => key !== 'action' && key !== 'params')
        ) {
          throw new Error(`Expected one action with optional params for ${event}`)
        }
        if (!Object.hasOwn(actions, binding.action)) {
          throw new Error(`Unknown action: ${binding.action}`)
        }
        const message = actions[binding.action]!
        if (!isFactory(message)) {
          if (Object.keys(binding.params ?? {}).length) {
            throw new Error(`Action ${binding.action} requires a message factory for params`)
          }
          return message
        }
        return message(Object.fromEntries(
          Object.entries(binding.params ?? {}).map(([key, value]) => [key, resolveActionParam(value, ctx)]),
        ))
      },
    })
  }

  function tree(spec: Spec) {
    const seen = new Set<string>()
    // Visit each spec ID once, then reuse the child templates for every item.
    type Template = (ctx: PropResolutionContext, key?: string) => View.Content<M> | undefined
    function visit(id: string): Template {
      const element = spec.elements[id]
      if (loading && (!Object.hasOwn(spec.elements, id) || !element?.type || !element.props)) {
        return () => View.text('')
      }
      if (!element || !Object.hasOwn(spec.elements, id) || seen.has(id)) {
        throw new Error(`Missing or repeated element: ${id}`)
      }
      seen.add(id)
      const children = element.children?.map(visit) ?? []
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
    return visit(spec.root)({ stateModel }) ?? View.text('')
  }
  return { render, tree }
}
