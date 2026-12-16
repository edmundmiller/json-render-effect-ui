import { ESLint } from 'eslint'
import { expect, test } from 'vitest'

const eslint = new ESLint()

async function rules(code) {
  const [result] = await eslint.lintText(code, { filePath: 'demo/example.ts' })
  return result.messages.map(message => message.ruleId)
}

test('only explicit paths accept $item in action params', async () => {
  expect(await rules(`const press = { action: 'pick', params: { id: { '$item': 'id' } } }`))
    .toEqual(['renderer/itemPath'])
  expect(await rules(`const row = { props: { id: { $item: 'id' } }, on: { press: {
    action: 'pick', params: { rowPath: { $item: 'id' }, index: { $index: true } }
  } } }`)).toEqual([])
})

test('renderer calls use Result without restricting unrelated render methods', async () => {
  expect(await rules(`const cards = rendererFor(Message)(catalog, views); cards.render(card); renderer(c, v).tree(spec)`))
    .toEqual(['renderer/typedRender', 'renderer/typedRender'])
  expect(await rules(`const ui = renderer(c, v); ui.treeResult(spec); ui.renderResult(card); chart.render()`)).toEqual([])
})

test('inline and typed registries validate factories and allow static messages', async () => {
  expect(await rules(`const ops: Actions<M> = { save: p => p }; renderer(c, v, { actions: { save(p) { return p } } })`))
    .toEqual(['renderer/schemaAction', 'renderer/schemaAction'])
  expect(await rules(`const actions = { save: action(schema, p => p), reset: Message.Reset() }`)).toEqual([])
})
