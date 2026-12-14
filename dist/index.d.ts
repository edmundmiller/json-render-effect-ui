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
    annotation: (name: string) => unknown;
    bindings: Record<string, string>;
    action: (event: string) => M;
};
type Components<P> = {
    [K in keyof P]: {
        props: z.ZodType<P[K]>;
    };
};
type Views<P, M, Output = View.Content<M>> = {
    [K in keyof P]: (props: P[K], context: Context<M>) => Output;
};
type Options<M> = {
    stateModel?: Record<string, unknown>;
    actions?: Actions<M>;
    loading?: boolean;
    sequence?: (steps: readonly ActionStep<M>[]) => M;
};
type Renderer<M, Output> = {
    render<E extends UIElement>(element: E, children?: View.Content<M>[]): Output;
    tree<S extends Spec>(spec: S): Output;
    tree<S extends Spec>(spec: S, options: {
        skipUnknown: boolean;
    }): Output | null;
};
export declare function renderer<M = never, P extends Record<string, unknown> = Record<string, unknown>, V extends Views<P, M, View.Content<[M] extends [never] ? unknown : M>> = Views<P, M>>(components: Components<P>, views: V, options?: Options<M>): Renderer<M, ReturnType<V[keyof P]> | View.Text>;
export {};
