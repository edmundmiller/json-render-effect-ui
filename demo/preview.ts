import type { Spec } from '@json-render/core'
import { Result, Schema } from 'effect'
import { UiSchema } from 'effect/ui'
import { Html } from 'effect/ui/html'
import { z } from 'zod'
import { starterCatalog } from '../src/catalog'
import { action, renderer, type Actions } from '../src/index'

export const board: Spec = {
  root: 'game',
  elements: {
    game: { type: 'Card', props: { title: 'Reindeer Games' }, children: ['round', 'table', 'reset'] },
    round: { type: 'Text', props: { text: 'Snowball relay · Team standings' } },
    table: { type: 'Section', props: {}, repeat: { statePath: '/teams', key: 'name' }, children: ['row'] },
    row: { type: 'Row', props: { name: { $item: 'name' }, points: { $item: 'points' }, index: { $index: true } }, children: ['add'] },
    reset: { type: 'Button', props: { label: 'Reset scores' }, on: { press: { action: 'reset' } } },
    add: {
      type: 'Button', props: { label: '+1' },
      on: { press: { action: 'score', params: { index: { $index: true } } } },
    },
  },
}

export const starter: Spec = {
  root: 'poll',
  elements: {
    poll: { type: 'Card', props: { title: 'One more round?' }, children: ['count', 'vote'] },
    count: { type: 'Text', props: { text: { $state: '/tally' } } },
    vote: { type: 'Button', props: { label: 'Vote yes' }, on: { press: { action: 'vote' } } },
  },
}

const components = {
  ...starterCatalog.data.components,
  Row: { props: z.object({ name: z.string(), points: z.number(), index: z.number() }) },
}
const teams = [
  { name: 'Evergreen', points: 4 },
  { name: 'Cranberry', points: 3 },
  { name: 'Snow Angels', points: 2 },
  { name: 'Waffle Yetis', points: 1 },
]

export class Frame {
  constructor(readonly spec: Spec, readonly loading: boolean) {}
}
export const Message = UiSchema.TaggedEnum({
  Received: { frame: Schema.instanceOf(Frame) },
  Scored: { index: Schema.Int }, Reset: {}, Voted: {},
})
const actions: Actions<typeof Message.Type> = {
  score: action(Schema.Struct({ index: Schema.Int }), ({ index }) => Message.Scored({ index })),
  reset: Message.Reset(), vote: Message.Voted(),
}

export const Preview = Html.component({
  name: 'Preview',
  model: Schema.Struct({
    frame: Schema.instanceOf(Frame), votes: Schema.Int,
    teams: Schema.Array(Schema.Struct({ name: Schema.String, points: Schema.Int })),
  }),
  message: Message,
}).make({
  init: () => ({ teams, votes: 0, frame: new Frame({ root: '', elements: {} }, true) }),
  update: {
    Received: ($, { frame }) => $.evolve(frame.spec.root ? { frame } : { frame, teams, votes: 0 }),
    Reset: ($) => $.evolve({ teams }),
    Voted: ($) => $.evolve({ votes: $.model.votes + 1 }),
    Scored: ($, { index }) => $.evolve({
      teams: $.model.teams.map((team, i) => i === index ? { ...team, points: team.points + 1 } : team)
        .sort((a, b) => b.points - a.points),
    }),
  },
  view(h, { frame, teams, votes }) {
    const ui = renderer(components, {
      Card: ({ title }, { children }) => h.section.class('card').children([h.h2.children([title]), ...children]),
      Text: ({ text }) => h.p.class('subtle').children([text]),
      Section: (_, { children }) => h.div.class('teams').children(children),
      Row: ({ name, points, index }, { children }) => h.div.class('row').attr('role', 'group').attr('aria-label', name).children([
        h.span.children([String(index + 1)]), name, h.strong.children([`${points} ${points === 1 ? 'pt' : 'pts'}`]), ...children,
      ]),
      Button: ({ label }, { action }) => h.button.on('click', action('press')).children([label]),
    }, {
      loading: frame.loading, actions,
      stateModel: { teams, tally: `${votes} ${votes === 1 ? 'vote' : 'votes'} for another relay` },
    })
    return Result.getOrElse(ui.treeResult(frame.spec), error => h.p.children([error.message]))
  },
})
