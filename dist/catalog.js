import { defineCatalog, defineSchema } from '@json-render/core';
import { z } from 'zod';
const schema = defineSchema((s) => ({
    spec: s.object({
        root: s.string(),
        elements: s.record(s.object({
            type: s.ref('catalog.components'),
            props: s.propsOf('catalog.components'),
            children: { ...s.array(s.string()), ...s.optional() },
            on: { ...s.any(), ...s.optional() },
            visible: { ...s.any(), ...s.optional() },
            repeat: { ...s.any(), ...s.optional() },
        })),
    }),
    catalog: s.object({ components: s.map({ props: s.zod(), description: s.string() }) }),
}));
export const starterCatalog = defineCatalog(schema, {
    components: {
        Card: { props: z.object({ title: z.string() }), description: 'Group related content under a title.' },
        Section: { props: z.object({}), description: 'Group child elements in order.' },
        Button: { props: z.object({ label: z.string() }), description: 'Trigger the press action.' },
        Text: { props: z.object({ text: z.string() }), description: 'Display plain text.' },
    },
});
