# json-render for Effect UI

This private prototype maps json-render components to `effect/ui/html` views. It uses the host's model and messages. It creates no store, subscriptions or commands.

Run `npm ci` and `npm run dev`. Change the team name and reset it. The preview reads `$state` and the input reads `$bindState` from the same `/team` field. The reset button maps `on.press.action` to an Effect UI message. The explanatory note uses a separate `cards[]` spec like the one in Reindeer Games. All components belong to the demo.

## Use in a view

```ts
const ui = renderer(notes.data.components, {
  Note: ({ title, description }) => h.section.children([h.h2.children([title]), h.p.children([description])]),
})
return h.section.children(validated.cards.map(card => ui.render(card)))
```

Keep `type` and `props` from `catalog.validate`. For a tree, call `ui.tree(spec)` instead. Pass `{ stateModel, actions }` as the third argument to `renderer`. Type `actions` as `Record<string, typeof Message.Type>` so it covers the host's full message union. Each registry entry receives its Zod-parsed props and `{ children, bindings, action }`. Use `bindings` to map recognized paths to edits, and `action('press')` to select a registered message, as in [the demo](demo/renderer-demo.ts). The app's `update` handles writes and commands.

Use trusted, validated specs. The tree adapter expects unique child IDs and rejects cycles, missing nodes and unknown components. It supports one parameterless action per requested event. Visibility, repeats, slots, action sequences and spec-provided initial state are outside this prototype.

## Stream a tree

Feed `streamSpec` an async iterable of UTF-8 bytes or text containing json-render SpecStream patches (one JSON operation per line). Pass a previous spec as the second argument to edit it. The app owns the request, cancellation and error handling. Send each snapshot to your update loop:

```ts
if (!response.ok || !response.body) throw new Error('No spec stream')
for await (const frame of streamSpec(response.body)) {
  dispatch(Message.SpecChanged(frame))
}
```

In the view, call `renderer(components, views, { stateModel, actions, loading: model.loading }).tree(model.spec)`. The first snapshot starts loading. Each chunk with complete patches produces a new snapshot without changing earlier ones. While `loading` is true, the tree leaves missing nodes and incomplete props blank. Catalog views also receive `loading` so they can defer controls until their actions arrive. The final snapshot includes any last line without a newline and restores strict rendering. A failed stream throws instead of emitting a completed snapshot.

`npm run check` checks types, `npm test` runs the Effect UI scene, `npm run build` produces the ESM package and declarations, and `npm run demo` builds the standalone example. The prototype targets Reindeer's exact Effect 4.2.0 and core 0.23.1 versions.
