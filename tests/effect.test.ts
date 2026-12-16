import type { UIElement } from '@json-render/core'
import { Result, Schema } from 'effect'
import { UiSchema, View } from 'effect/ui'
import { expect, expectTypeOf, test } from 'vitest'
import { z } from 'zod'
import { action, InvalidActionParams, InvalidProps, renderer, rendererFor, SpecSchema, UnknownComponent, type ActionStep } from '../src/index'

const Message = UiSchema.TaggedEnum({ Select: { index: Schema.Int }, Reset: {} })
const ui = rendererFor(Message)(
  {
    Button: { props: Schema.Struct({ count: Schema.NumberFromString }) },
    Label: { props: z.object({ text: z.string() }) },
  },
  {
    Button: ({ count }, { action, annotation }) => {
      expectTypeOf(count).toEqualTypeOf<number>()
      const msg = action('press')
      expectTypeOf(msg).toEqualTypeOf<typeof Message.Type>()
      return View.text(`${annotation('title')}: ${count + 1}/${msg._tag === 'Select' ? msg.index : '-'}`)
    },
    Label: ({ text }) => View.text(text),
  },
  {
    stateModel: { count: '4', index: 7 },
    actions: {
      select: action(Schema.Struct({ index: Schema.Int }), ({ index }) => Message.Select({ index })),
      reset: Message.Reset(),
    },
  },
)

const button = {
  type: 'Button', title: 'Choices', props: { count: { $state: '/count' } },
  on: { press: { action: 'select', params: { index: { $state: '/index' } } } },
}
const decode = Schema.decodeUnknownSync(SpecSchema)

test('decoding preserves annotations and bindings until render, including unsupported action options', () => {
  const spec = decode({ root: 'b', elements: { b: button } })
  const view = Result.getOrThrow(ui.treeResult(spec))
  expect(View.textOf(View.toNode(view))).toBe('Choices: 5/7')
  const press = { ...button.on.press, preventDefault: true }
  const unsupported = decode({ root: 'b', elements: { b: { ...button, on: { press } } } })
  expect(ui.treeResult(unsupported)).toMatchObject({ failure: { _tag: 'UnsupportedActionOptions', action: 'select' } })
  for (const invalid of [{ children: [1] }, { on: { press: {} } }, { visible: { $or: 'bad' } }, { repeat: {} }]) {
    expect(() => decode({ root: 'b', elements: { b: { ...button, ...invalid } } })).toThrow()
  }
})

test('results identify the failing element, event and decoder without catching host exceptions', () => {
  const press = { action: 'select', params: { index: 1.5 } }
  const tree = (b: UIElement) => ui.treeResult({ root: 'b', elements: { b } })
  expect(tree({ ...button, on: { press } })).toMatchObject({ failure: {
    _tag: 'InvalidActionParams', id: 'b', component: 'Button', event: 'press', action: 'select',
    cause: expect.any(Schema.SchemaError),
  } })
  expect(tree({ ...button, props: {} })).toMatchObject({ failure: { _tag: 'InvalidProps', id: 'b', cause: expect.any(Schema.SchemaError) } })
  expect(tree({ ...button, on: {} })).toMatchObject({ failure: { _tag: 'MissingAction', event: 'press' } })
  expect(tree({ ...button, on: { press: { action: 'absent' } } })).toMatchObject({ failure: { _tag: 'UnknownAction', action: 'absent' } })
  expect(tree({ ...button, on: { press: [press, press] } })).toMatchObject({ failure: { _tag: 'MissingSequence' } })
  expect(ui.renderResult({ type: 'Label', props: {} })).toMatchObject({ failure: { _tag: 'InvalidProps', cause: expect.any(z.ZodError) } })
  expect(ui.renderResult({ type: 'Other', props: {} })).toMatchObject({ failure: { _tag: 'UnknownComponent' } })
  expect(ui.treeResult({ root: 'x', elements: {} })).toMatchObject({ failure: { _tag: 'MissingElement', id: 'x' } })
  expect(ui.treeResult({ root: 'x', elements: {} }, { skipUnknown: true })).toEqual(Result.succeed(null))
  expect(ui.treeResult({ root: 'x', elements: { x: { ...button, children: ['x'] } } })).toMatchObject({ failure: { _tag: 'RepeatedElement' } })
  const broken = renderer({ A: { props: Schema.Struct({}) } }, { A: () => { throw new Error('host defect') } })
  expect(() => broken.renderResult({ type: 'A', props: {} })).toThrow('host defect')
})

test('ambiguous visibility fails decoding and bad expressions stay in Result', () => {
  const visible = { $state: '/a', $or: 'bad' }
  const spec = { root: 'b', elements: { b: { ...button, visible } } }
  expect(Result.isFailure(Schema.decodeUnknownResult(SpecSchema)(spec))).toBe(true)
  expect(ui.treeResult(spec)).toMatchObject({ failure: { _tag: 'InvalidExpression', id: 'b' } })
})

test.each(['props', 'params'])('malformed conditions in %s do not escape the fallback', field => {
  const invalid = { $cond: { $or: 'bad' }, $then: 'yes', $else: 'no' }
  const b = field === 'props' ? { ...button, props: { count: invalid } }
    : { ...button, on: { press: { action: 'select', params: { index: invalid } } } }
  const spec = decode({ root: 'b', elements: { b } })
  expect(ui.treeResult(spec)).toMatchObject({ failure: {
    _tag: 'InvalidExpression', component: 'Button', id: 'b', cause: expect.any(TypeError),
  } })
})

test('nested throwing renderers and host factories retain their own exceptions', () => {
  const components = { Button: { props: Schema.Struct({}) } }
  const nested = renderer(components, { Button: () => ui.render({ type: 'Other', props: {} }) })
  expect(() => nested.renderResult(button)).toThrow(UnknownComponent)
  const error = new InvalidProps({ id: 'nested', component: 'Other', cause: new z.ZodError([]) })
  const host = renderer<string, { Button: {} }>(components, {
    Button: (_, { action }) => View.text(action('press')),
  }, { actions: { select: () => { throw error } } })
  expect(() => host.render(button)).toThrow(error)
})

test('a deferred sequence step throws the public error when the latest state fails validation', () => {
  let steps: readonly ActionStep<string>[] = []
  const host = rendererFor(Schema.String)({ Button: { props: Schema.Struct({}) } }, {
    Button: (_, { action }) => View.text(action('press')),
  }, {
    actions: { select: action(Schema.Struct({ index: Schema.Int }), ({ index }) => String(index)) },
    sequence: captured => { steps = captured; return 'run' },
  })
  host.render({ ...button, on: { press: [button.on.press, button.on.press] } })
  expect(steps[0]!({ index: 4 })).toBe('4')
  expect(() => steps[1]!({ index: 'bad' })).toThrow(InvalidActionParams)
})
