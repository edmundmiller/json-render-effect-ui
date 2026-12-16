import type { Spec } from '@json-render/core'
import { Schema, Stream } from 'effect'
import { UiSchema } from 'effect/ui'
import { specStream } from 'json-render-effect-ui'

class Frame {
  constructor(readonly spec: Spec, readonly loading: boolean) {}
}
const Message = UiSchema.TaggedEnum({
  Received: { frame: Schema.instanceOf(Frame) },
  Failed: { reason: Schema.String },
})
export const messages = (chunks: AsyncIterable<string | Uint8Array>) =>
  specStream(chunks).pipe(
    Stream.map(({ spec, loading }) =>
      Message.Received({ frame: new Frame(spec, loading) })),
    Stream.catch(error => Stream.succeed(
      Message.Failed({ reason: String(error.cause) }),
    )),
  )
