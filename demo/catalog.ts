import { defineCatalog, defineSchema } from '@json-render/core'
import { z } from 'zod'

const RuleProps = z.object({ title: z.string(), description: z.string() })
const schema = defineSchema((s) => ({
  spec: s.object({
    cards: s.array(
      s.object({ type: s.ref('catalog.components'), props: s.propsOf('catalog.components') }),
    ),
  }),
  catalog: s.object({ components: s.map({ props: s.zod(), description: s.string() }) }),
}))

export const eventCatalog = defineCatalog(schema, {
  components: {
    ScoringRule: {
      props: RuleProps,
      description: 'A confirmed scoring rule, displayed at the referee desk.',
    },
  },
})

const content = eventCatalog.validate({
  cards: [
    {
      type: 'ScoringRule',
      props: {
        title: 'You call it. We count it.',
        description:
          'Every game counts equally. Ben calls a strict finishing order: no tied finishes. Points count down from the number of teams to 1. Highest total wins; equal overall totals share ranks.',
      },
    },
  ],
})
if (!content.success || !content.data) {
  throw new Error('Invalid scoring rule catalog')
}
export const scoringCards = content.data.cards
