import type { Spec } from '@json-render/core'
import { View } from 'effect/ui'
import { expect, test } from 'vitest'
import { z } from 'zod'
import { renderer, type Actions } from '../src/index'

function list(items: unknown, spec: Spec) {
  const ui = renderer(
    {
      List: { props: z.object({}) },
      Row: { props: z.object({ label: z.string(), index: z.number() }) },
    },
    {
      List: (_, { children }) => View.build(new View.ElementBuilder('ul'), children),
      Row: ({ label, index }, { bindings }) =>
        View.build(new View.ElementBuilder('li'), [`${index}:${label}:${bindings.label ?? ''};`]),
    },
    { stateModel: { items } },
  )
  return View.toNode(ui.tree(spec))
}

const rows: Spec = {
  root: 'list',
  elements: {
    list: {
      type: 'List', props: {}, children: ['name', 'edit'],
      repeat: { statePath: '/items', key: 'id' },
    },
    name: { type: 'Row', props: { label: { $item: 'name' }, index: { $index: true } } },
    edit: { type: 'Row', props: { label: { $bindItem: 'name' }, index: { $index: true } } },
  },
}

test('reordering preserves each sibling key while bindings follow the new positions', () => {
  const a = { id: 0, name: 'A' }
  const b = { id: 7, name: 'B' }
  const before = list([a, b], rows)
  const after = list([b, a], rows)
  expect(View.textOf(after)).toBe('0:B:;0:B:/items/0/name;1:A:;1:A:/items/1/name;')
  function keys(node: typeof before) {
    if (node._tag !== 'Element') throw new Error('Expected a list')
    return node.children.map((child) => child._tag === 'Element' && child.elementKey)
  }
  const original = keys(before)
  expect(new Set(original).size).toBe(4)
  expect(keys(after)).toEqual([...original.slice(2), ...original.slice(0, 2)])
})

test('$item supplies prop values but action paths, with the original filtered index', () => {
  const actions: Actions<string> = { select: ({ path, index }) => `${path}:${index}` }
  const ui = renderer(
    { List: { props: z.object({}) }, Row: { props: z.object({ id: z.string() }) } },
    {
      List: (_, { children }) => View.build(new View.ElementBuilder<string>('ul'), children),
      Row: ({ id }, { action }) => View.text(`${id}:${action('press')}`),
    },
    {
      stateModel: { games: [{ active: false }, { active: true, id: 'game-2' }] },
      actions,
    },
  )
  const result = ui.tree({
    root: 'list',
    elements: {
      list: {
        type: 'List', props: {}, children: ['row'],
        repeat: { statePath: '/games' }, visible: { $item: 'active' },
      },
      row: {
        type: 'Row', props: { id: { $item: 'id' } },
        on: { press: { action: 'select', params: { path: { $item: 'id' }, index: { $index: true } } } },
      },
    },
  })
  expect(View.textOf(View.toNode(result))).toBe('game-2:/games/1/id:1')
})

test('nested repeats keep original paths through filters and ordinary descendants', () => {
  const result = list([
    { active: false, names: ['skip'] },
    { active: true, names: ['A', 'B'] },
    { active: true, names: ['C'] },
  ], {
    root: 'groups',
    elements: {
      groups: {
        type: 'List', props: {}, children: ['names'],
        repeat: { statePath: '/items' }, visible: { $item: 'active' },
      },
      names: {
        type: 'List', props: {}, children: ['wrapper'],
        repeat: { statePath: { $item: 'names' } },
      },
      wrapper: { type: 'List', props: {}, children: ['row'] },
      row: { type: 'Row', props: { label: { $bindItem: '' }, index: { $index: true } } },
    },
  })
  expect(View.textOf(result)).toBe('0:A:/items/1/names/0;1:B:/items/1/names/1;0:C:/items/2/names/0;')
})

test.each([undefined, null, 'wrong', []])('empty or invalid lists keep the container: %j', (items) => {
  expect(list(items, rows)).toMatchObject({ tag: 'ul', children: [] })
})

test('even an empty repeat rejects duplicate template IDs', () => {
  expect(() => list([], {
    root: 'list',
    elements: { ...rows.elements, list: { ...rows.elements.list!, children: ['name', 'name'] } },
  })).toThrow('Missing or repeated element: name')
})
