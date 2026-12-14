import {
  createSpecStreamCompiler,
  resolveBindings,
  resolveElementProps,
  type Spec,
  type UIElement,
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

type Context<M> = {
  loading: boolean
  children: View.Content<M>[]
  bindings: Record<string, string>
  action: (event: string) => M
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
    actions?: Record<string, M>
    loading?: boolean
  } = {},
) {
  function render(element: UIElement, children: View.Content<M>[] = []) {
    const { type, props } = element
    if (!Object.hasOwn(components, type) || !Object.hasOwn(views, type)) {
      throw new Error(`Unknown component: ${type}`)
    }
    const ctx = { stateModel }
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
          Object.keys(binding).some((key) => key !== 'action')
        ) {
          throw new Error(`Expected one parameterless action for ${event}`)
        }
        if (!Object.hasOwn(actions, binding.action)) {
          throw new Error(`Unknown action: ${binding.action}`)
        }
        return actions[binding.action]!
      },
    })
  }

  function tree(spec: Spec) {
    const seen = new Set<string>()
    function visit(id: string): View.Content<M> {
      const element = spec.elements[id]
      if (loading && (!Object.hasOwn(spec.elements, id) || !element?.type || !element.props)) {
        return View.text('')
      }
      if (!element || !Object.hasOwn(spec.elements, id) || seen.has(id)) {
        throw new Error(`Missing or repeated element: ${id}`)
      }
      seen.add(id)
      return render(element, element.children?.map(visit))
    }
    return visit(spec.root)
  }
  return { render, tree }
}
