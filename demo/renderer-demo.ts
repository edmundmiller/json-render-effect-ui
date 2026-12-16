import type { Spec } from '@json-render/core'
import { Result, Schema } from 'effect'
import { UiSchema } from 'effect/ui'
import { Html } from 'effect/ui/html'
import { z } from 'zod'
import { notes, cards } from './catalog'
import { renderer, type RenderError } from '../src/index'

const components = {
  ...notes.data.components,
  Panel: { props: z.object({}) },
  Team: { props: z.object({ name: z.string() }) },
  Field: { props: z.object({ value: z.string() }) },
  Button: { props: z.object({ label: z.string() }) },
}
const spec: Spec = {
  root: 'panel',
  elements: {
    panel: { type: 'Panel', props: {}, children: ['preview', 'field', 'reset'] },
    field: { type: 'Field', props: { value: { $bindState: '/team' } } },
    preview: { type: 'Team', props: { name: { $state: '/team' } } },
    reset: {
      type: 'Button',
      props: { label: 'Reset name' },
      on: { press: { action: 'resetTeam' } },
    },
  },
}
const Message = UiSchema.TaggedEnum({ EditedTeam: { team: Schema.String }, ResetTeam: {} })
const actions: Record<string, typeof Message.Type> = { resetTeam: Message.ResetTeam() }
const initial = { team: 'Snow Angels' }
export const Demo = Html.component({
  name: 'RendererDemo',
  model: Schema.Struct({ team: Schema.String }),
  message: Message,
}).make({
  init: () => initial,
  update: {
    EditedTeam: ($, { team }) => $.evolve({ team }),
    ResetTeam: ($) => $.set(initial),
  },
  view(h, model) {
    const ui = renderer(
      components,
      {
        Panel: (_, { children }) => h.section.class('card').children(children),
        Team: ({ name }) => h.h2.children([name.trim() || 'Unnamed team']),
        Field: ({ value }, { bindings }) => {
          if (bindings.value !== '/team') throw new Error('Expected a team binding')
          return h.label.children([
            'Team name',
            h.input
              .attr('aria-label', 'Team name')
              .value(value)
              .attr('maxlength', '40')
              .on('input', ({ value }) => Message.EditedTeam({ team: value })),
          ])
        },
        Button: ({ label }, { action }) => h.button.on('click', action('press')).children([label]),
        Note: ({ title, description }) =>
          h.section.class('card').children([h.h2.children([title]), h.p.children([description])]),
      },
      { stateModel: model, actions },
    )
    const fallback = (error: RenderError) => h.p.children([error.message])
    return h.div.children([
      h.h1.children(['json-render for Effect UI']),
      h.p
        .class('subtle')
        .children(['Edit the team name to see the heading update, then reset it.']),
      Result.getOrElse(ui.treeResult(spec), fallback),
      ...cards.map((card) => Result.getOrElse(ui.renderResult(card), fallback)),
    ])
  },
})
