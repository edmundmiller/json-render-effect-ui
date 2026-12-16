import { Effect, Predicate, Schema } from 'effect'
import { Html } from 'effect/ui/html'
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'
import { Locator } from 'effect/ui/testing'
import { UiSchema, View } from 'effect/ui'
import { expect, test } from 'vitest'
import { z } from 'zod'
import { action, renderer, type Actions } from '../src/index'
import { Demo } from '../demo/renderer-demo'
import { notes, cards } from '../demo/catalog'
import { Board } from '../docs/src/examples/scoreboard'

test('the docs scoreboard scores only the selected team and resets both scores', () =>
  Effect.gen(function* () {
    const scene = yield* HtmlScene.make(Board, {})
    scene.expect(Locator.text('Cranberry: 3')).toExist()
    scene.click(HtmlLocator.role('button', { name: 'Cranberry' }))
    scene.expect(Locator.text('Evergreen: 4')).toExist()
    scene.expect(Locator.text('Cranberry: 4')).toExist()
    scene.click(HtmlLocator.role('button', { name: 'Reset' }))
    scene.expect(Locator.text('Evergreen: 4')).toExist()
    scene.expect(Locator.text('Cranberry: 3')).toExist()
  }).pipe(Effect.scoped, Effect.runPromise))

function renderNotes<M>(h: Html.H<M>): View.Content<M>[] {
  const catalog = renderer(notes.data.components, {
    Note: ({ title, description }) => h.div.key(title).children([h.h2.children([description])]),
  })
  return cards.map(card => catalog.render(card))
}

test('the bound team and preview reset together without replacing the custom card', () =>
  Effect.gen(function* () {
    const s = yield* HtmlScene.make(Demo, {})
    const field = HtmlLocator.role('textbox', { name: 'Team name' })
    s.type(field, 'Waffle Yetis')
    s.expectNone()
    s.expect(HtmlLocator.role('heading', { name: 'Waffle Yetis' })).toExist()
    s.click(HtmlLocator.role('button', { name: 'Reset name' }))
    s.expectNone()
    s.expect(field).toHaveValue('Snow Angels')
    s.expect(HtmlLocator.role('heading', { name: 'Snow Angels' })).toExist()
    s.expect(HtmlLocator.role('heading', { name: 'One model, two views' })).toExist()
  }).pipe(Effect.scoped, Effect.runPromise))

const ui = renderer(
  {
    Section: { props: z.object({ title: z.string() }) },
    Trigger: { props: z.object({}) },
  },
  {
    Section: ({ title }, { children }) =>
      View.text(title + children.map((child) => View.textOf(View.toNode(child))).join('')),
    Trigger: (_, { action }) => View.text(action('press')),
  },
  { stateModel: { nested: { name: 'Second' } }, actions: { save: 'Saved', cancel: 'Cancelled' } },
)

test('nested children follow spec order and resolve state before validating props', () => {
  const output = ui.tree({
    root: 'root',
    elements: {
      last: { type: 'Trigger', props: {}, on: { press: { action: 'save' } } },
      root: { type: 'Section', props: { title: 'First' }, children: ['nested', 'last'] },
      nested: {
        type: 'Section',
        props: { title: { $state: '/nested/name' } },
        children: ['first'],
      },
      first: { type: 'Trigger', props: {}, on: { press: { action: 'cancel' } } },
    },
  })
  expect(View.textOf(View.toNode(output))).toBe('FirstSecondCancelledSaved')
})

test('skipUnknown prunes unsupported subtrees and missing references before visiting children', () => {
  const elements = {
    page: { type: 'Section', props: { title: 'Page' }, children: ['a', 'future', 'missing', 'toString', 'b'] },
    a: { type: 'Section', props: { title: 'A' } },
    future: { type: 'Future', props: {}, children: ['bad'] },
    bad: { type: 'Trigger', props: {} },
    b: { type: 'Section', props: { title: 'B' } },
  }
  const spec = { root: 'page', elements }
  const original = structuredClone(spec)
  const options = { skipUnknown: true }
  expect(View.textOf(View.toNode(ui.tree(spec, options)!))).toBe('PageAB')
  expect(spec).toEqual(original)
  for (const root of ['missing', 'future', 'toString']) {
    expect(ui.tree({ root, elements }, options)).toBeNull()
  }
  expect(() => ui.tree({ root: 'bad', elements }, options)).toThrow('Missing action')
  expect(() => ui.tree(spec)).toThrow('Missing or repeated element: missing')
  elements.page.children.push('page')
  expect(() => ui.tree(spec, options)).toThrow('Missing or repeated element: page')
})

test('read-only cards and annotated trees fit the host message type', () => Effect.gen(function* () {
  const vision = { $state: '/label' }
  const element = { type: 'Moment', props: { label: 'A', vision: 'ignored' }, vision }
  function moment<M>(h: Html.H<M>): View.Content<M> | null {
    return renderer(
      { Moment: { props: z.object({ label: z.string() }) } },
      { Moment: (props, { annotation, children }) => {
        expect(props).toEqual({ label: 'A' })
        expect(annotation('vision')).toBe(vision)
        expect(annotation('constructor')).toBeUndefined()
        return h.h3.children([props.label, ...children])
      } },
      { stateModel: { label: 'resolved' } },
    ).tree({ root: 'moment', elements: { moment: element } }, { skipUnknown: true })
  }
  const App = Html.component({ name: 'Reader', model: Schema.String, message: Schema.String }).make({
    init: () => '',
    update: (_, text) => text,
    view: h => h.div.children([...renderNotes(h), moment(h)]),
  })
  const scene = yield* HtmlScene.make(App, {})
  scene.expect(HtmlLocator.role('heading', { name: /The heading reads/ })).toExist()
  scene.expect(HtmlLocator.role('heading', { name: 'A' })).toExist()
}).pipe(Effect.scoped, Effect.runPromise))

test('a different catalog cannot supply style in place of the required title', () => {
  expect(() => ui.render({ type: 'Section', props: { style: {} } })).toThrow(z.ZodError)
  expect(() => ui.render({ type: 'constructor', props: {} })).toThrow('Unknown component')
})

test('message factories receive literals and resolved params from the current projection', () => {
  const actions: Actions<string> = { save: (params) => JSON.stringify(params) }
  const trigger = renderer(
    { Trigger: { props: z.object({}) } },
    { Trigger: (_, { action }) => View.text(action('press')) },
    { stateModel: { team: { name: 'Owls' } }, actions },
  )
  const params = { name: { $state: '/team/name' }, count: 0, active: false }
  const output = trigger.render({ type: 'Trigger', props: {}, on: { press: { action: 'save', params } } })
  expect(JSON.parse(View.textOf(View.toNode(output)))).toEqual({ name: 'Owls', count: 0, active: false })
  expect(params.name).toEqual({ $state: '/team/name' })
})

test('static messages cannot discard parameters or confirmation requirements', () => {
  expect(() => ui.render({ type: 'Trigger', props: {}, on: {
    press: { action: 'save', params: { id: 1 } },
  } })).toThrow('message factory')
  expect(() => ui.render({ type: 'Trigger', props: {}, on: {
    press: { action: 'save', confirm: { title: 'Save?', message: 'Overwrite?' } },
  } })).toThrow('Unsupported action options')
})

test('a single-item array needs no sequence handler', () => {
  const output = ui.render({ type: 'Trigger', props: {}, on: { press: [{ action: 'save' }] } })
  expect(View.textOf(View.toNode(output))).toBe('Saved')
})

test('invalid sequences fail before dispatch', () => {
  expect(() =>
    ui.render({ type: 'Trigger', props: {}, on: { press: [{ action: 'save' }, { action: 'toString' }] } }),
  ).toThrow('Unknown action')
  expect(() =>
    ui.render({ type: 'Trigger', props: {}, on: { press: [{ action: 'save' }, { action: 'cancel' }] } }),
  ).toThrow('sequence handler')
  expect(() => ui.render({ type: 'Trigger', props: {}, on: { press: [] } })).toThrow('Missing action')
})

test('one click runs actions in order and later params see earlier writes', () =>
  Effect.gen(function* () {
    const Message = UiSchema.TaggedEnum({
      Append: { text: Schema.String },
      Run: { run: Schema.declare((value): value is (text: string) => string => Predicate.isFunction(value)) },
    })
    const actions: Actions<typeof Message.Type> = {
      append: action(Schema.Struct({ text: Schema.String }), ({ text }) => Message.Append({ text })),
      mark: Message.Append({ text: '!' }),
    }
    const apply = (text: string, msg: typeof Message.Type): string =>
      msg._tag === 'Append' ? text + msg.text : msg.run(text)
    const App = Html.component({ name: 'Sequence', model: Schema.String, message: Message }).make({
      init: () => 'A',
      update: ($, msg) => apply($.model, msg),
      view(h, text) {
        return renderer(
          { Button: { props: z.object({}) } },
          { Button: (_, { action }) => h.button.on('click', action('press')).children([text]) },
          {
            stateModel: { text }, actions,
            sequence: (steps) => Message.Run({
              run: (start) => steps.reduce((value, step) => apply(value, step({ text: value })), start),
            }),
          },
        ).render({ type: 'Button', props: {}, on: { press: [
          { action: 'append', params: { text: 'B' } },
          { action: 'mark' },
          { action: 'append', params: { text: { $state: '/text' } } },
        ] } })
      },
    })
    const s = yield* HtmlScene.make(App, {})
    s.click(HtmlLocator.role('button', { name: 'A' }))
    s.expect(HtmlLocator.role('button', { name: 'AB!AB!' })).toExist()
  }).pipe(Effect.scoped, Effect.runPromise))

test.each(['absent', 'root'])('rejects a missing or circular child: %s', (id) => {
  expect(() =>
    ui.tree({
      root: 'root',
      elements: { root: { type: 'Section', props: { title: 'A' }, children: [id] } },
    }),
  ).toThrow(`Missing or repeated element: ${id}`)
})
