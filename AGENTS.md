# Working on json-render-effect-ui

Before writing Effect code, read `repos/effect/LLMS.md` and check examples against `repos/effect/packages/effect/src` and `test`. Amp runs `.agents/setup` to clone the locked Effect version. If the clone is missing, run `.agents/setup` from the repo root. Treat it as read-only reference material. Import from `effect` and its subpaths, never from `repos/`.

Use `demo/preview.ts` for the host pattern and `tests/effect.test.ts` for renderer failures. Keep compatibility coverage for throwing methods and raw factories in tests.

Run `npm run check` before handing back changes. It includes the Effect language service, renderer lint, tests, build and both size budgets. For a shorter loop, run `npm run typecheck` or `npm run lint`.
