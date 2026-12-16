# json-render-effect-ui: coding agent guide

Use this renderer inside an Effect UI view. The host owns state, subscriptions, commands and writes. Give the renderer only the model fields the spec needs. These examples target `json-render-effect-ui@0.2.0`. If npm only offers 0.1.0, install the release commit with `npm install github:edmundmiller/json-render-effect-ui#c22260902c3173d961ec1e604c3728ef4d09e096`.

## Give the agent local Effect examples and diagnostics

Give agents [local Effect source and tests](https://effect.website/blog/the-one-weird-git-trick-that-makes-coding-agents-more-effect-ive/). The article uses a squashed Git subtree. To keep upstream files out of your app's history, add `/repos/effect/` to `.gitignore` and have project setup shallow-clone the locked release. For example, for Effect 4.2.0:

```sh
git clone --depth 1 --branch effect@4.2.0 https://github.com/Effect-TS/effect.git repos/effect
```

Point `AGENTS.md` to `repos/effect/LLMS.md`, source and tests as read-only examples. Import from `effect`, never from `repos/`. Exclude `repos/` from app checks, editor search and auto-imports.

Install the [tsgo Effect language service](https://github.com/Effect-TS/tsgo) with `npm install -D @effect/tsgo`. Add this entry to `compilerOptions.plugins` in `tsconfig.json`:

```json
{ "name": "@effect/language-service", "diagnostics": true, "allowedUnstableApis": ["effect/ui"] }
```

Run `effect-tsgo tsc --noEmit` in the app's check script alongside lint and tests. A plain `tsc` won't run these diagnostics. For an editor with a custom LSP command, use `npx effect-tsgo tsc --lsp --stdio`.

## Choose the input shape

- For ordered cards, keep `type` and `props` after validation and map each card through `ui.renderResult(card)`. Preserve order and handle failures per card.
- For a complete tree, decode the structure with `Schema.decodeUnknownResult(SpecSchema)(input)`, then `Result.flatMap(spec => ui.treeResult(spec))`. The renderer checks references, resolves expressions and decodes props. Keep annotations outside props and validate `annotation(name)` as unknown.
- For streamed input, see below. A partial tree may still be missing its root or children.

## Register components and messages

Import `Schema`, `Result` and `Stream` from `effect`, `UiSchema` from `effect/ui`, and `rendererFor`, `action`, `SpecSchema` and `specStream` from `json-render-effect-ui`. Extend the app's `UiSchema.TaggedEnum` with `Select: { index: Schema.Int }` or reuse an existing message. Inside `view(h, model)`:

```ts
const ui = rendererFor(Message)(
  {
    List: { props: Schema.Struct({}) },
    Button: { props: Schema.Struct({ label: Schema.String }) },
  },
  {
    List: (_, { children }) => h.section.children(children),
    Button: ({ label }, { action }) => h.button.on('click', action('press')).children([label]),
  },
  {
    stateModel: { teams: model.teams },
    actions: {
      select: action(Schema.Struct({ index: Schema.Int }), ({ index }) => Message.Select({ index })),
    },
  },
)
```

Reuse existing catalog components if their props match. Each key needs one view. Synchronous Effect Schema and Zod decoders can coexist. `rendererFor(Message)` infers the full message union. The view's `action('press')` resolves `on.press` during render. The imported `action(schema, makeMessage)` validates resolved params and builds a message. Keep it pure: Effect UI dispatches on click. Register a static message only for an action without params.

## Repeat children and select a row

```json
{
  "root": "list",
  "elements": {
    "list": { "type": "List", "props": {}, "repeat": { "statePath": "/teams", "key": "id" }, "children": ["pick"] },
    "pick": { "type": "Button", "props": { "label": { "$item": "name" } }, "on": { "press": { "action": "select", "params": { "index": { "$index": true } } } } }
  }
}
```

The container renders once. Give each team a unique ID. For row three, `{ "$item": "name" }` reads the name in props but returns `/teams/2/name` in action params by design. Use `{ "$index": true }` for `2`, then look up `model.teams[index]` in the same projection used to render. Check the row exists. Capture its stable ID before asynchronous work. For editable props, `$bindItem` supplies a value and a path in `bindings`; map known paths to host edit messages.

## Handle failures and streams

Match the Result with `Result.match({ onSuccess: view => view, onFailure: error => h.p.children([error._tag]) })`. Distinguish structural decode errors from tagged `RenderError` failures such as `MissingElement`, `InvalidProps` and `InvalidActionParams`. Host exceptions still propagate. `tree` and `render` throw on renderer failures too.

For newline-delimited JSON patches, consume `specStream(chunks, initial)` in a host command or subscription. Omit `initial` for a new tree. Supply an async iterable of strings or UTF-8 bytes. Map frames to host messages with `Stream.map(({ spec, loading }) => Message.Received({ spec, loading }))` and reads that fail with `Stream.catch(error => Stream.succeed(Message.Failed({ reason: String(error.cause) })))`. Save each frame, pass `loading` in renderer options and defer interactive views while actions are incomplete. The final frame restores strict rendering. Failures have no completed frame; clear loading in Failed. The host owns cancellation.

Typecheck the host. Exercise a second-row click after reorder, an empty list and a malformed prop. For streams, check an incomplete frame, the final strict render and a failed read.
