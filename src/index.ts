import { resolveBindings, resolveElementProps, type Spec, type UIElement } from '@json-render/core'
import type { View } from 'effect/ui'
import type { Html } from 'effect/ui/html'
import type { z } from 'zod'

type Context<M> = {
  children: View.Content<M>[]
  bindings: Record<string, string>
  action: (event: string) => string
}

// The host supplies its own model projection and maps paths and actions to messages.
export function renderer<M, P extends Record<string, unknown>>(
  h: Html.H<M>,
  components: { [K in keyof P]: { props: z.ZodType<P[K]> } },
  views: {
    [K in keyof P]: (h: Html.H<M>, props: P[K], context: Context<M>) => View.Content<M>
  },
  stateModel: Record<string, unknown> = {},
) {
  function render(element: UIElement, children: View.Content<M>[] = []) {
    const { type, props } = element
    if (!Object.hasOwn(components, type) || !Object.hasOwn(views, type)) {
      throw new Error(`Unknown component: ${type}`)
    }
    const ctx = { stateModel }
    const schema = components[type]!.props
    return views[type]!(h, schema.parse(resolveElementProps(props, ctx)), {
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
        return binding.action
      },
    })
  }

  function tree(spec: Spec) {
    const seen = new Set<string>()
    function visit(id: string): View.Content<M> {
      const element = spec.elements[id]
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
