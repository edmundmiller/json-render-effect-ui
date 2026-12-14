import { defineCatalog, defineSchema } from '@json-render/core'
import { z } from 'zod'

const NoteProps = z.object({ title: z.string(), description: z.string() })
const schema = defineSchema((s) => ({
  spec: s.object({
    cards: s.array(
      s.object({ type: s.ref('catalog.components'), props: s.propsOf('catalog.components') }),
    ),
  }),
  catalog: s.object({ components: s.map({ props: s.zod(), description: s.string() }) }),
}))

export const notes = defineCatalog(schema, {
  components: {
    Note: {
      props: NoteProps,
      description: 'A short explanation of a renderer feature.',
    },
  },
})

const content = notes.validate({
  cards: [
    {
      type: 'Note',
      props: {
        title: 'One model, two views',
        description:
          'The heading reads $state. The input uses $bindState to edit the same team name. Reset name sends a message to Effect UI. This note comes from a separate cards[] spec.',
      },
    },
  ],
})
if (!content.success || !content.data) {
  throw new Error('Invalid note catalog')
}
export const cards = content.data.cards
