# json-render for Effect UI

This private prototype maps json-render components to `effect/ui/html` views. It uses the host's model and messages. It creates no store, subscriptions or commands.

Run `npm ci` and `npm run dev`. Change the team name and reset it. The preview reads `$state` and the input reads `$bindState` from the same `/team` field. The reset button maps `on.press.action` to an Effect UI message. The scoring card comes from the custom `cards[]` schema in `the-millers/reindeer-games-2026` at `955e79a`. The demo never connects to a board.

## Use in a view

```ts
const ui = renderer(h, eventCatalog.data.components, {
  ScoringRule: (h, rule) => h.div.key(rule.title).children([h.p.children([rule.description])]),
})
return h.section.children(validated.cards.map(card => ui.render(card)))
```

Keep `type` and `props` from `catalog.validate`. For a tree, call `ui.tree(spec)` instead. Pass a model projection as the fourth argument to `renderer` for dynamic props. Each registry entry receives the HTML builder, its Zod-parsed props and `{ children, bindings, action }`. Map only recognized paths and actions to application messages, as in [the demo](demo/renderer-demo.ts). The app's `update` handles writes and commands.

Use trusted, validated specs. The tree adapter expects unique child IDs and rejects cycles, missing nodes and unknown components. It supports one parameterless action per requested event. Visibility, repeats, slots, streaming, action sequences and spec-provided initial state are outside this prototype.

`npm run check` checks types, `npm test` runs the Effect UI scene, `npm run build` produces the ESM package and declarations, and `npm run demo` builds the standalone example. The prototype targets Reindeer's exact Effect 4.2.0 and core 0.23.1 versions.
