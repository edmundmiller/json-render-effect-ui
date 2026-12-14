import { Effect } from 'effect'
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'
import { View } from 'effect/ui'
import { expect, test } from 'vitest'
import { z } from 'zod'
import { renderer, type Actions } from '../src/index'
import { Demo } from '../demo/renderer-demo'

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
  } })).toThrow('Expected one action')
})

test('unknown actions and action arrays never dispatch', () => {
  expect(() =>
    ui.render({ type: 'Trigger', props: {}, on: { press: { action: 'toString' } } }),
  ).toThrow('Unknown action')
  expect(() =>
    ui.render({ type: 'Trigger', props: {}, on: { press: [{ action: 'save' }] } }),
  ).toThrow('Expected one action')
})

test.each(['absent', 'root'])('rejects a missing or circular child: %s', (id) => {
  expect(() =>
    ui.tree({
      root: 'root',
      elements: { root: { type: 'Section', props: { title: 'A' }, children: [id] } },
    }),
  ).toThrow(`Missing or repeated element: ${id}`)
})
