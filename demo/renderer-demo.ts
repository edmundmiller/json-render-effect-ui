import type { Spec } from '@json-render/core'
import { Schema } from 'effect'
import { UiSchema } from 'effect/ui'
import { Html } from 'effect/ui/html'
import { z } from 'zod'
import { eventCatalog, scoringCards } from './catalog'
import { renderer } from '../src/index'

const components = {
  ...eventCatalog.data.components,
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
      h,
      components,
      {
        Panel: (h, _, { children }) => h.section.class('card setup-card').children(children),
        Team: (h, { name }) => h.h2.children([name.trim() || 'Unnamed team']),
        Field: (h, { value }, { bindings }) => {
          if (bindings.value !== '/team') throw new Error('Expected a team binding')
          return h.label.class('setup-field').children([
            'Team name',
            h.input
              .attr('aria-label', 'Team name')
              .value(value)
              .attr('maxlength', '40')
              .on('input', ({ value }) => Message.EditedTeam({ team: value })),
          ])
        },
        Button: (h, { label }, { action }) => {
          if (action('press') !== 'resetTeam') throw new Error('Unknown team action')
          return h.button.class('button primary').on('click', Message.ResetTeam()).children([label])
        },
        ScoringRule: (h, { title, description }) =>
          h.section
            .class('card setup-card')
            .children([h.h2.children([title]), h.p.children([description])]),
      },
      model,
    )
    return h.div.children([
      h.h1.children(['Reindeer Games']),
      h.p.class('subtle').children(['Try a team name. This preview never saves to the board.']),
      ui.tree(spec),
      h.h2.children(['Scoring rules']),
      ...scoringCards.map((card) => ui.render(card)),
    ])
  },
})
