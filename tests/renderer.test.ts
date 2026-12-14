import { Effect } from 'effect'
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'
import { test } from 'vitest'
import { Demo } from '../demo/renderer-demo'

test('the bound team and preview reset together without saving or replacing the rule', () =>
  Effect.gen(function* () {
    const s = yield* HtmlScene.make(Demo, {})
    const field = HtmlLocator.role('textbox', { name: 'Team name' })
    s.type(field, 'Waffle Yetis')
    s.expectNone()
    s.expect(HtmlLocator.role('heading', { name: 'Waffle Yetis' })).toExist()
    s.click(HtmlLocator.role('button', { name: 'Reset name' }))
    s.expectNone()
    s.expect(field).toHaveValue('Snow Angels')
    s.expect(HtmlLocator.role('heading', { name: 'Snow Angels' })).toExist()
    s.expect(HtmlLocator.role('heading', { name: 'You call it. We count it.' })).toExist()
  }).pipe(Effect.scoped, Effect.runPromise))
