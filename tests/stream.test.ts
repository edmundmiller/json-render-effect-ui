import type { Spec } from '@json-render/core'
import { Effect, Stream } from 'effect'
import { View } from 'effect/ui'
import { expect, test } from 'vitest'
import { z } from 'zod'
import { renderer, specStream, streamSpec } from '../src/index'

function text(spec: Spec, loading: boolean) {
  const ui = renderer(
    { Row: { props: z.object({ label: z.string() }) } },
    {
      Row: ({ label }, { loading, children }) => View.text(
        label + (loading ? '…' : '') + children.map(child => View.textOf(View.toNode(child))).join(''),
      ),
    },
    { loading, stateModel: { name: 'B' } },
  )
  return View.textOf(View.toNode(ui.tree(spec)))
}

test('SpecStream fills forward references in tree order and flushes a split UTF-8 final line', async () => {
  async function* chunks() {
    yield '{"op":"add","path":"/root","value":"r"}\n'
    yield '{"op":"add","path":"/elements/r","value":{"type":"Row","props":{"label":"A"},"children":["b","c"]}}\n'
    yield '{"op":"add","path":"/elements/b","value":{"type":"Row","props":{}}}\n' +
      '{"op":"add","path":"/elements/c","value":{"type":"Row","props":{"label":"C"}}}\n'
    yield '{"op":"add","path":"/elements/b/props/label","value":{"$state":"/name"}}\n'
    const bytes = new TextEncoder().encode('{"op":"replace","path":"/elements/c/props/label","value":"🐈"}')
    yield bytes.slice(0, -4)
    yield bytes.slice(-4)
  }
  const frames: { spec: Spec; loading: boolean }[] = []
  for await (const frame of streamSpec(chunks())) frames.push(frame)
  expect(frames.map(({ spec, loading }) => text(spec, loading))).toEqual([
    '', '', 'A…', 'A…C…', 'A…B…C…', 'AB🐈',
  ])
  expect(() => text(frames[2]!.spec, false)).toThrow('Missing or repeated element: b')
  expect(() => text(frames[3]!.spec, false)).toThrow(z.ZodError)
})

test('editing a previous spec leaves it intact and cancellation closes the source', async () => {
  const initial = { root: 'r', elements: { r: { type: 'Row', props: { label: 'Old' } } } }
  let closed = false
  async function* chunks() {
    try {
      yield '{"op":"replace","path":"/elements/r/props/label","value":"New"}\n'
      throw new Error('Read past cancellation')
    } finally {
      closed = true
    }
  }
  for await (const { spec, loading } of streamSpec(chunks(), initial)) {
    if (text(spec, loading) === 'New…') break
  }
  expect(closed).toBe(true)
  expect(text(initial, false)).toBe('Old')
})

test('loading does not hide cycles or convert stream failures into completion', async () => {
  const r = { type: 'Row', props: { label: 'A' }, children: ['r'] }
  expect(() => text({ root: 'r', elements: { r } }, true)).toThrow('Missing or repeated element')
  async function* chunks() {
    yield '{"op":"add","path":"/root","value":"r"}\n'
    throw new Error('Disconnected')
  }
  const stream = streamSpec(chunks())
  await stream.next()
  await stream.next()
  await expect(stream.next()).rejects.toThrow('Disconnected')
})

test('Effect streams start fresh on each run, release early and preserve the source error', async () => {
  let closed = 0
  const cause = new Error('Disconnected')
  const source = {
    async *[Symbol.asyncIterator]() {
      try {
        yield '{"op":"add","path":"/root","value":"r"}\n'
        throw cause
      } finally {
        closed++
      }
    },
  }
  const stream = specStream(source)
  const frames = await stream.pipe(Stream.take(2), Stream.runCollect, Effect.runPromise)
  expect(frames.map(frame => frame.spec.root)).toEqual(['', 'r'])
  expect(closed).toBe(1)
  const result = await stream.pipe(Stream.runDrain, Effect.result, Effect.runPromise)
  expect(result).toMatchObject({ failure: { _tag: 'SpecStreamError', cause } })
  expect(closed).toBe(2)
})

test('early termination reports cleanup errors once without turning cancellation into a defect', async () => {
  const cause = new Error('close failed')
  async function* chunks() {
    try {
      yield '{"op":"add","path":"/root","value":"r"}\n'
    } finally {
      throw cause
    }
  }
  const errors: unknown[] = []
  const frames = await specStream(chunks(), undefined, error => errors.push(error)).pipe(
    Stream.take(2), Stream.runCollect, Effect.runPromise,
  )
  expect(frames.map(frame => frame.loading)).toEqual([true, true])
  expect(errors).toMatchObject([{ _tag: 'SpecStreamError', cause }])
})
