import type { Spec } from '@json-render/core'
import { Effect } from 'effect'
import { BrowserHost } from 'effect/ui/html'
import { streamSpec } from '../src/index'
import { board, Frame, Message, Preview, starter } from './preview'

const code = document.querySelector('pre')!
const examples = { board, starter }
let selected = board
let run = 0

async function* patches({ root, elements }: Spec, id: number, instant: boolean) {
  const operations = [
    { op: 'add', path: '/root', value: root },
    ...Object.entries(elements).map(([key, value]) => ({ op: 'add', path: `/elements/${key}`, value })),
  ]
  for (const patch of operations) {
    const block = document.createElement('span')
    code.append(block)
    const text = JSON.stringify(patch, null, 2).replace(/\{\n +("[^"\n]+": (?:"[^"\n]*"|true))\n +\}/g, '{ $1 }')
    const tokens = text.split(/("(?:[^"\\]|\\.)*")/)
    for (const [i, token] of tokens.entries()) {
      if (id !== run) return
      const part = document.createElement('span')
      if (token.startsWith('"')) part.className = tokens[i + 1]?.startsWith(':') ? 'key' : 'value'
      part.textContent = token
      block.append(part)
      if (!instant) {
        code.scrollTop = code.scrollHeight
        if (token.startsWith('"')) await new Promise(resolve => setTimeout(resolve, 88))
      }
    }
    block.append('\n')
    yield JSON.stringify(patch) + '\n'
  }
}

Effect.gen(function* () {
  const message = document.querySelector('#message')!
  const preview = yield* BrowserHost.mountEffect(Preview, {}, document.querySelector('#root')!, {
    head: false,
    onEmit(event) {
      message.textContent = event._tag === 'Voted' ? `Voted({ index: ${event.index} })` : `${event._tag}()`
    },
  })
  async function play(spec: Spec, instant = false) {
    const id = ++run
    selected = spec
    code.replaceChildren()
    message.replaceChildren()
    for (const [key, example] of Object.entries(examples)) {
      document.getElementById(key)!.setAttribute('aria-pressed', String(example === spec))
    }
    try {
      for await (const frame of streamSpec(patches(spec, id, instant))) {
        if (id !== run) return
        preview.send(Message.Received({ frame: new Frame(frame.spec, frame.loading) }))
      }
      if (id === run) {
        const last = code.lastElementChild as HTMLElement
        last.className = 'final-patch'
        code.scrollTop = last.offsetTop
      }
    } catch (error) {
      if (id === run) message.textContent = 'Stream failed. Replay to retry.'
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
