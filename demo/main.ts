import type { Spec } from '@json-render/core'
import { Effect } from 'effect'
import { BrowserHost } from 'effect/ui/html'
import { streamSpec } from '../src/index'
import { board, Frame, Message, Preview, starter } from './preview'

const code = document.querySelector('pre')!
const status = document.querySelector('#status')!
const examples = { board, starter }
let selected = board
let run = 0

async function* patches({ root, elements }: Spec, id: number, instant: boolean) {
  const operations = [
    { op: 'add', path: '/root', value: root },
    ...Object.entries(elements).map(([key, value]) => ({ op: 'add', path: `/elements/${key}`, value })),
  ]
  for (const patch of operations) {
    const text = JSON.stringify(patch, null, 2).replace(/\{\n +("[^"\n]+": (?:"[^"\n]*"|true))\n +\}/g, '{ $1 }')
    for (const token of text.split(/("(?:[^"\\]|\\.)*")/)) {
      if (id !== run) return
      const part = document.createElement(token.startsWith('"') ? 'b' : 'span')
      part.textContent = token
      code.append(part)
      if (!instant) {
        code.scrollTop = code.scrollHeight
        if (token.startsWith('"')) await new Promise(resolve => setTimeout(resolve, 88))
      }
    }
    code.append('\n')
    yield JSON.stringify(patch) + '\n'
  }
}

Effect.gen(function* () {
  const preview = yield* BrowserHost.mountEffect(Preview, {}, document.querySelector('#root')!, { head: false })
  async function play(spec: Spec, instant = false) {
    const id = ++run
    selected = spec
    code.replaceChildren()
    status.textContent = 'Streaming…'
    for (const [key, example] of Object.entries(examples)) {
      document.getElementById(key)!.setAttribute('aria-pressed', String(example === spec))
    }
    try {
      for await (const frame of streamSpec(patches(spec, id, instant))) {
        if (id !== run) return
        preview.send(Message.Received({ frame: new Frame(frame.spec, frame.loading) }))
      }
      if (id === run) {
        code.scrollTop = code.scrollHeight
        status.textContent = 'Complete'
      }
    } catch (error) {
      if (id === run) status.textContent = 'Stream failed. Replay to retry.'
      console.error(error)
    }
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  for (const [key, example] of Object.entries(examples)) {
    document.getElementById(key)!.onclick = () => play(example, reduced.matches)
  }
  document.getElementById('replay')!.onclick = () => play(selected)
  void play(board, reduced.matches)
  return yield* Effect.never
}).pipe(Effect.scoped, Effect.runFork)
