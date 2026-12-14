import { View } from 'effect/ui'
import { expect, test } from 'vitest'
import { starterCatalog } from '../src/catalog'
import { renderer } from '../src/index'

test('the starter catalog validates a tree and leaves actions to the host', () => {
  const spec = {
    root: 'card',
    elements: {
      card: { type: 'Card', props: { title: 'Team' }, children: ['section'] },
      section: { type: 'Section', props: {}, children: ['name', 'reset'] },
      name: { type: 'Text', props: { text: 'Bears' } },
      reset: { type: 'Button', props: { label: 'Reset' }, on: { press: { action: 'reset' } } },
    },
  }
  const result = starterCatalog.validate(spec)
  if (!result.success || !result.data) throw new Error('Expected a valid starter tree')
  const ui = renderer(starterCatalog.data.components, {
    Card: ({ title }, { children }) => View.build(new View.ElementBuilder<string>('article'), [title, ...children]),
    Section: (_, { children }) => View.build(new View.ElementBuilder<string>('section'), children),
    Text: ({ text }) => View.text(text),
    Button: ({ label }, { action }) => View.text(`${label}:${action('press')}`),
  }, { actions: { reset: 'resetTeam' } })
  expect(View.textOf(View.toNode(ui.tree(result.data)))).toBe('TeamBearsReset:resetTeam')
  expect(() => ui.render({ type: 'Text', props: { text: 42 } })).toThrow()
})
