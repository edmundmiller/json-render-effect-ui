import { type Spec, type UIElement } from '@json-render/core';
import { View } from 'effect/ui';
import type { z } from 'zod';
/** Yield detached model snapshots from a json-render SpecStream, including the final unterminated line. */
export declare function streamSpec(chunks: AsyncIterable<string | Uint8Array>, initial?: Spec): AsyncGenerator<{
    spec: Spec;
    loading: boolean;
}, void, unknown>;
type Factory<M> = (params: Record<string, unknown>) => M;
export type Actions<M> = Record<string, M | Factory<M>>;
export type ActionStep<M> = (stateModel: Record<string, unknown>) => M;
type Context<M> = {
    loading: boolean;
    children: View.Content<M>[];
    bindings: Record<string, string>;
    action: (event: string) => M;
};
export declare function renderer<M, P extends Record<string, unknown>>(components: {
    [K in keyof P]: {
        props: z.ZodType<P[K]>;
    };
}, views: {
    [K in keyof P]: (props: P[K], context: Context<M>) => View.Content<M>;
}, { stateModel, actions, loading, sequence, }?: {
    stateModel?: Record<string, unknown>;
    actions?: Actions<M>;
    loading?: boolean;
    sequence?: (steps: readonly ActionStep<M>[]) => M;
}): {
    render: (element: UIElement, children?: View.Content<M>[]) => View.Content<M, never>;
    tree: (spec: Spec) => View.Content<M, never>;
};
export {};
