import type { UIElement } from '@json-render/core'
import { Result, Schema } from 'effect'
import { UiSchema, View } from 'effect/ui'
import { expect, expectTypeOf, test } from 'vitest'
import { z } from 'zod'
import { InvalidProps, renderer, rendererFor, UnknownComponent } from '../src/index'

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
      select: () => Message.Select({ index: 7 }),
      reset: Message.Reset(),
    },
  },
)

const button = {
  type: 'Button', title: 'Choices', props: { count: { $state: '/count' } },
  on: { press: { action: 'select', params: { index: { $state: '/index' } } } },
}

test('results identify the failing element, event and decoder without catching host exceptions', () => {
  const press = { action: 'select', params: { index: 1.5 } }
  const tree = (b: UIElement) => ui.treeResult({ root: 'b', elements: { b } })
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
