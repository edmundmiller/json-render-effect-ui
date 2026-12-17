import type { Spec } from '@json-render/core'
import { Result, Schema, Stream } from 'effect'
import { Mount, UiSchema } from 'effect/ui'
import { Html } from 'effect/ui/html'
import { z } from 'zod'
import { starterCatalog } from '../src/catalog'
import { action, renderer, type Actions } from '../src/index'

export const board: Spec = {
  root: 'poll',
  elements: {
    poll: { type: 'Card', props: { title: 'Which Effect topic should we cover next?' }, children: ['table', 'reset'] },
    table: { type: 'Section', props: {}, repeat: { statePath: '/topics', key: 'name' }, children: ['row'] },
    row: { type: 'Row', props: { name: { $item: 'name' }, votes: { $item: 'votes' }, index: { $index: true } }, children: ['vote'] },
    reset: { type: 'Button', props: { label: 'Reset votes' }, on: { press: { action: 'reset' } } },
    vote: {
      type: 'Button', props: { label: '+1' },
      on: { press: { action: 'vote', params: { index: { $index: true } } } },
    },
  },
}

export const starter: Spec = {
  root: 'counter',
  elements: {
    counter: { type: 'Card', props: { title: 'Workshop check-in' }, children: ['count', 'checkIn'] },
    count: { type: 'Text', props: { text: { $state: '/tally' } } },
    checkIn: { type: 'Button', props: { label: 'Check in attendee' }, on: { press: { action: 'checkIn' } } },
  },
}

const components = {
  ...starterCatalog.data.components,
  Row: { props: z.object({ name: z.string(), votes: z.number(), index: z.number() }) },
}
const topics = [
  { name: 'Typed errors', votes: 12 },
  { name: 'Streams', votes: 11 },
  { name: 'Fibers', votes: 8 },
  { name: 'Layers', votes: 6 },
]

export class Frame {
  constructor(readonly spec: Spec, readonly loading: boolean) {}
}
export const Message = UiSchema.TaggedEnum({
  Received: { frame: Schema.instanceOf(Frame) },
  Voted: { index: Schema.Int }, Reset: {}, CheckedIn: {},
})
const actions: Actions<typeof Message.Type> = {
  vote: action(Schema.Struct({ index: Schema.Int }), ({ index }) => Message.Voted({ index })),
  reset: Message.Reset(), checkIn: Message.CheckedIn(),
}

const AnimateRank = Mount.makeStream('AnimateRank', {
  args: { index: Schema.Int, votes: Schema.Int },
}, (row: HTMLElement, previous, changes) => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let move: Animation | undefined
  let pulse: Animation | undefined
  return changes.pipe(Stream.map(next => {
    const places = previous.index - next.index
    const voted = next.votes > previous.votes
    previous = next
    if (reduced.matches || document.activeElement?.matches(':focus-visible')) {
      move?.cancel()
      pulse?.cancel()
      return
    }
    if (places) {
      // A second vote can reverse a swap before the row reaches its destination.
      const offset = new DOMMatrix(getComputedStyle(row).transform).m42
      const from = places * row.offsetHeight + offset
      move?.cancel()
      move = row.animate([
        { transform: `translateY(${from}px)` }, { transform: 'translateY(0)' },
      ], { duration: 250, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' })
    }
    if (voted) {
      const score = row.querySelector('strong')!
      const start = getComputedStyle(score).transform
      pulse?.cancel()
      pulse = score.animate([
        { transform: start }, { transform: 'scale(1.18)', offset: 0.4 }, { transform: 'scale(1)' },
      ], { duration: 250, easing: 'ease' })
    }
  }), Stream.drain)
})

export const Preview = Html.component({
  name: 'Preview',
  model: Schema.Struct({
    frame: Schema.instanceOf(Frame), attendees: Schema.Int,
    topics: Schema.Array(Schema.Struct({ name: Schema.String, votes: Schema.Int })),
  }),
  message: Message,
  events: Message,
}).make({
  init: () => ({ topics, attendees: 0, frame: new Frame({ root: '', elements: {} }, true) }),
  update: {
    Received: ($, { frame }) => $.evolve(frame.spec.root ? { frame } : { frame, topics, attendees: 0 }),
    Reset: ($, message) => $.evolve({ topics }).emit(message),
    CheckedIn: ($, message) => $.evolve({ attendees: $.model.attendees + 1 }).emit(message),
    Voted: ($, message) => $.evolve({
      topics: $.model.topics.map((topic, i) => i === message.index ? { ...topic, votes: topic.votes + 1 } : topic)
        .sort((a, b) => b.votes - a.votes),
    }).emit(message),
  },
  view(h, { frame, topics, attendees }) {
    const ui = renderer(components, {
      Card: ({ title }, { children }) => h.section.class('card').children([h.h2.children([title]), ...children]),
      Text: ({ text }) => h.p.class('subtle').children([text]),
      Section: (_, { children }) => h.div.class('topics').children(children),
      Row: ({ name, votes, index }, { children }) => h.div.class('row').attr('role', 'group').attr('aria-label', name)
        .onMount(AnimateRank({ index, votes }))
        .children([
          h.span.children([String(index + 1)]), name, h.strong.children([`${votes} votes`]), ...children,
          h.div.class('vote-bar').attr('aria-hidden', 'true')
            .style({ transform: `scaleX(${votes / topics[0]!.votes})` }).children([]),
        ]),
      Button: ({ label }, { action }) => h.button.on('click', action('press')).children([label]),
    }, {
      loading: frame.loading, actions,
      stateModel: { topics, tally: `${attendees} ${attendees === 1 ? 'attendee' : 'attendees'} checked in` },
    })
    return Result.getOrElse(ui.treeResult(frame.spec), error => h.p.children([error.message]))
  },
})
