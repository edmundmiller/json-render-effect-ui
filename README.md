# json-render for Effect UI

[Try the live demo](https://edmundmiller.github.io/json-render-effect-ui/)

This package maps json-render components to `effect/ui/html` views. It uses the host's model and messages. It creates no store, subscriptions or commands.

```sh
pnpm add json-render-effect-ui
```

Import `renderer` and `streamSpec` from `json-render-effect-ui`. Git installs use the checked-in JavaScript and declarations, so run `npm run build` and commit both outputs with source changes.

## Start with four components

The optional catalog defines props for `Card`, `Section`, `Button` and `Text`. Supply the views and messages inside your Effect UI view:

```ts
import { renderer } from 'json-render-effect-ui'
import { starterCatalog } from 'json-render-effect-ui/catalog'

const ui = renderer(starterCatalog.data.components, {
  Card: ({ title }, { children }) => h.article.children([h.h2.children([title]), ...children]),
  Section: (_, { children }) => h.section.children(children),
  Button: ({ label }, { action }) => h.button.on('click', action('press')).children([label]),
  Text: ({ text }) => h.p.children([text]),
}, { actions: { reset: Message.ResetTeam() } })
```

## Run the demo

Run `npm ci` and `npm run dev`. The demo replays local JSON patches through `streamSpec`, with no model request or API key. Topic poll adds a repeated `Row` to the starter catalog. Vote for Streams twice to move it into first place, then vote again to see `$index` change from 1 to 0. Check-in uses only starter components. Replay resets the selected example. The [binding example](demo/renderer-demo.ts) remains covered by the scene tests.

`npm run dev` builds the docs before starting Vite. Run `npm run docs` after editing the guide and refresh `/docs/`. The Astro site adapts the [Effect website](https://github.com/Effect-TS/website/tree/8db5a6179a41ed4c42f660a677bf834f2bb42fb6/apps/web) `DocShell`, sidebar components, Tailwind theme and Expressive Code configuration for a single guide.

`npm run check` includes `npm run demo`, which builds the docs and demo together in `dist/demo` for GitHub Pages. Pushes to `main` publish that build.

## Use in a view

```ts
const ui = renderer(notes.data.components, {
  Note: ({ title, description }) => h.section.children([h.h2.children([title]), h.p.children([description])]),
})
return h.section.children(validated.cards.map(card => ui.render(card)))
```

Keep `type` and `props` from `catalog.validate`. For a tree, call `ui.tree(spec)` instead. Pass `{ stateModel, actions }` as the third argument to `renderer`. Type `actions` as `Record<string, typeof Message.Type>` so it covers the host's full message union. Each registry entry receives its decoded props and `{ children, bindings, action }`. Use `bindings` to map recognized paths to edits, and `action('press')` to select a registered message, as in [the demo](demo/renderer-demo.ts). The app's `update` handles writes and commands.

For parameterized actions, type the registry as `Actions<typeof Message.Type>`. For example, `{ action: 'rename', params: { team: { $state: '/team' } } }` can map to `rename: ({ team }) => Message.EditedTeam({ team: z.string().parse(team) })`. Factories receive an empty object when params are absent. Keep them pure: `action('press')` resolves params against the view's model and constructs a message; Effect UI dispatches it on click. Static messages reject nonempty params.

For `on.press: [{ action: 'save' }, { action: 'close' }]`, pass `sequence: steps => Message.Run({ steps })` alongside `actions`. Effect UI accepts one message per event. In the app's `Run` update, fold the ordered steps over the model: `steps.reduce((model, step) => apply(model, step(model)), $.model)`. Each `ActionStep<M>` takes the latest state projection, so later `$state` reads see earlier writes. Steps are in-memory functions, not serializable data. The app owns command completion and error handling. See the [click test](tests/renderer.test.ts) for an example.

Read-only catalogs need no message type arguments. The renderer preserves the views returned by your host's `Html.H<M>` even without an action registry.

Use trusted, validated specs. A single-item array works like a single action. Empty arrays, unknown actions and unsupported options such as `confirm` fail before dispatch. Slots and spec-provided initial state are outside this prototype.

## Decode input and handle rendering errors

`rendererFor(Message)` infers the whole host message union, even when a view sends only one variant. Mix Zod and synchronous Effect Schema decoders in the same component registry. The renderer resolves expressions before decoding props and action params.

```ts
import { Result, Schema } from 'effect'
import { UiSchema } from 'effect/ui'
import { action, rendererFor, SpecSchema } from 'json-render-effect-ui'

const Message = UiSchema.TaggedEnum({ Select: { index: Schema.Int }, Reset: {} })
const ui = rendererFor(Message)(
  { Button: { props: Schema.Struct({ label: Schema.String }) } },
  { Button: ({ label }, { action }) => h.button.on('click', action('press')).children([label]) },
  { actions: { select: action(Schema.Struct({ index: Schema.Int }), ({ index }) => Message.Select({ index })) } },
)

return Schema.decodeUnknownResult(SpecSchema)(input).pipe(
  Result.flatMap(spec => ui.treeResult(spec)),
  Result.match({
    onSuccess: view => view,
    onFailure: error => h.p.children([`Could not display this page: ${error._tag}`]),
  }),
)
```

`SpecSchema` checks the shape of a complete spec and rejects conflicting visibility conditions. It preserves annotations and unresolved expressions. The renderer checks references and catalog membership. `treeResult` and `renderResult` return a `Result` with a tagged `RenderError` for renderer failures. `InvalidExpression` identifies a failure while resolving expressions, while `InvalidProps` means the resolved values failed decoding. Both include the component, tree ID and original cause. With `skipUnknown`, an unsupported root is a successful `null`. The original `tree` and `render` still throw.

Exceptions from host views and ordinary factories still propagate. For a sequence, `action(schema, make)` validates each step against the latest state when the host runs it. A late `InvalidActionParams` is thrown there, after the render result has returned.

## Display saved trees

`ui.tree(spec)` rejects missing references and unknown components by default. For saved specs from a different catalog version, `ui.tree(spec, { skipUnknown: true })` skips those subtrees and keeps supported siblings in order. A missing or unsupported root returns `null`. The renderer still rejects cycles, repeated IDs and invalid props in the retained tree.

For data attached after composition, put the field alongside `type` and `props` on the element. A view can read it without extending the catalog schema:

```ts
Moment: (props, { children, annotation }) =>
  moment(props, [...children, visionView(annotation('vision'), momentKey(session, props), h)])
```

`annotation('vision')` reads only the element's own `vision` field, never `props.vision`. It returns the raw value as `unknown` or `undefined` if absent. The host checks its shape and freshness. The renderer neither resolves expressions in annotations nor copies them into props.

## Stream a tree

For Effect UI commands or subscriptions, `specStream(chunks, initial)` returns a lazy `Stream.Stream<SpecFrame, SpecStreamError>`. Map frames and read failures to host messages. The error's `cause` holds the original failure.

```ts
import { Stream } from 'effect'
import { specStream } from 'json-render-effect-ui'

const messages = specStream(chunks).pipe(
  Stream.map(frame => Message.Received({ frame })),
  Stream.catch(error => Stream.succeed(Message.Failed({ reason: String(error.cause) }))),
)
```

If you cancel or stop early with `Stream.take`, the stream has already stopped accepting messages when the source closes. Pass `specStream(chunks, initial, onCleanupError)` to receive a `SpecStreamError` if closing fails. The default handler logs the error to the console. Cleanup does not emit a final frame or turn cancellation into a failed run.

Feed `streamSpec` an async iterable of UTF-8 bytes or text containing json-render SpecStream patches (one JSON operation per line). Pass a previous spec as the second argument to edit it. The app owns the request, cancellation and error handling. Send each snapshot to your update loop:

```ts
if (!response.ok || !response.body) throw new Error('No spec stream')
for await (const frame of streamSpec(response.body)) {
  dispatch(Message.SpecChanged(frame))
}
```

In the view, call `renderer(components, views, { stateModel, actions, loading: model.loading }).tree(model.spec)`. The first snapshot starts loading. Each chunk with complete patches produces a new snapshot without changing earlier ones. While `loading` is true, the tree leaves missing nodes and incomplete props blank. Catalog views also receive `loading` so they can defer controls until their actions arrive. The final snapshot includes any last line without a newline and restores strict rendering. A failed stream throws instead of emitting a completed snapshot.

## Repeat a list

In `ui.tree(spec)`, put `repeat` on the container. The container renders once, with its children in spec order for each item. A missing, empty or non-array value produces no rows.

```ts
ui.tree({
  root: 'teams',
  elements: {
    teams: {
      type: 'Panel', props: {}, children: ['field'],
      repeat: { statePath: '/teams', key: 'id' },
    },
    field: { type: 'Field', props: { value: { $bindItem: 'name' } } },
  },
})
```

`$bindItem` supplies the value and a path such as `bindings.value === '/teams/2/name'`. Use `{ $item: 'name' }` for a read-only value, `{ $item: '' }` for the whole item and `{ $index: true }` for its zero-based index. A nested repeat can use `statePath: { $item: 'members' }`. Give each item a unique `key` field to preserve row identity on reorder. Otherwise the renderer uses the index.

In **action params**, `$item` resolves to a state path. In **props**, it reads the value. Like [React](https://github.com/vercel-labs/json-render/blob/main/packages/react/src/renderer.tsx) and [Vue](https://github.com/vercel-labs/json-render/blob/main/packages/vue/src/renderer.ts), this renderer uses core's `resolveActionParam`. To look up a row, pass `$index` and read from the same model used to render the list:

```ts
// A child of the /teams repeat. For the third team, label is 'team-3'.
const selectButton = {
  type: 'Button', props: { label: { $item: 'id' } },
  on: { press: { action: 'select', params: { path: { $item: 'id' }, index: { $index: true } } } },
}

const actions: Actions<typeof Message.Type> = {
  select: ({ path, index }) => {
    // path is '/teams/2/id' and index is 2.
    const team = model.teams[z.number().int().parse(index)]
    if (!team) throw new Error(`Missing team at ${path}`)
    return Message.Selected({ id: team.id })
  },
}
```

Tree elements honor `visible`. An item condition on the outer repeat, such as `visible: { $item: 'active' }`, filters rows without renumbering their indices or binding paths.

## Development

Run `npm ci` and `npm run check` for renderer lint, Effect-aware type checking, tests, the package build and both gzip budgets. `npm run demo` builds the example and docs. The package requires Effect 4.2 or later, core 0.23.1 and Zod ^4.3.6.

`npm run typecheck` runs the [Effect language service](https://github.com/Effect-TS/tsgo) directly without patching the declaration compiler. For an editor that accepts a language server command, use `npx effect-tsgo tsc --lsp --stdio`. The project opts into the unstable `effect/ui` namespace only.

Amp runs `.agents/setup` to install dependencies and shallow-clone the locked Effect release into `repos/effect` for [local source reference](https://effect.website/blog/the-one-weird-git-trick-that-makes-coding-agents-more-effect-ive/). Git ignores the clone. Run `.agents/setup` from the repo root to get the same setup locally or refresh it after upgrading Effect. Checks work without the clone.
