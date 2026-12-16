import { Result, Schema } from 'effect'
import { UiSchema } from 'effect/ui'
import { Html } from 'effect/ui/html'
import { action, rendererFor, SpecSchema } from 'json-render-effect-ui'

const Message = UiSchema.TaggedEnum({
  Score: { index: Schema.Int }, Reset: {},
})
const components = {
  List: { props: Schema.Struct({}) },
  Button: { props: Schema.Struct({ label: Schema.String }) },
}
const input = {
  root: 'list',
  elements: {
    list: {
      type: 'List', props: {}, children: ['score'],
      repeat: { statePath: '/teams', key: 'id' },
    },
    score: {
      type: 'Button', props: { label: { $item: 'name' } },
      on: { press: { action: 'score', params: { index: { $index: true } } } },
    },
  },
}
const decoded = Schema.decodeUnknownResult(SpecSchema)(input)
const teams = [
  { id: 'a', name: 'Evergreen', points: 4 },
  { id: 'b', name: 'Cranberry', points: 3 },
]

export const Board = Html.component({
  name: 'Board', message: Message,
  model: Schema.Struct({ teams: Schema.Array(Schema.Struct({
    id: Schema.String, name: Schema.String, points: Schema.Int,
  })) }),
}).make({
  init: () => ({ teams }),
  update: {
    Reset: $ => $.evolve({ teams }),
    Score: ($, { index }) => $.evolve({
      teams: $.model.teams.map((team, i) => i === index
        ? { ...team, points: team.points + 1 } : team),
    }),
  },
  view(h, model) {
    const ui = rendererFor(Message)(components, {
      List: (_, { children }) => h.section.children(children),
      Button: ({ label }, { action }) =>
        h.button.on('click', action('press')).children([label]),
    }, {
      stateModel: { teams: model.teams },
      actions: {
        score: action(Schema.Struct({ index: Schema.Int }),
          ({ index }) => Message.Score({ index })),
      },
    })
    return decoded.pipe(
      Result.flatMap(spec => ui.treeResult(spec)),
      Result.match({
        onFailure: error => h.p.children([error._tag]),
        onSuccess: list => h.div.children([
          list,
          ...model.teams.map(t => h.p.children([`${t.name}: ${t.points}`])),
          h.button.on('click', Message.Reset()).children(['Reset']),
        ]),
      }),
    )
  },
})
