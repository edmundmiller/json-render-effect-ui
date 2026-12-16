import { type Spec, type UIElement, type VisibilityCondition } from '@json-render/core';
import { Result, Schema, Stream } from 'effect';
import { View } from 'effect/ui';
import type { z } from 'zod';
/** Decode the tree shape without resolving expressions or stripping element annotations. */
export declare const SpecSchema: Schema.Struct<{
    readonly root: Schema.String;
    readonly elements: Schema.$Record<Schema.String, Schema.StructWithRest<Schema.Struct<{
        readonly type: Schema.String;
        readonly props: Schema.$Record<Schema.String, Schema.Unknown>;
        readonly children: Schema.optionalKey<Schema.mutable<Schema.$Array<Schema.String>>>;
        readonly slots: Schema.optionalKey<Schema.$Record<Schema.String, Schema.mutable<Schema.$Array<Schema.String>>>>;
        readonly visible: Schema.optionalKey<Schema.declare<VisibilityCondition, VisibilityCondition>>;
        readonly on: Schema.optionalKey<Schema.$Record<Schema.String, Schema.Union<readonly [Schema.StructWithRest<Schema.Struct<{
            readonly action: Schema.String;
            readonly params: Schema.optionalKey<Schema.$Record<Schema.String, Schema.Unknown>>;
        }>, readonly [Schema.$Record<Schema.String, Schema.Unknown>]>, Schema.mutable<Schema.$Array<Schema.StructWithRest<Schema.Struct<{
            readonly action: Schema.String;
            readonly params: Schema.optionalKey<Schema.$Record<Schema.String, Schema.Unknown>>;
        }>, readonly [Schema.$Record<Schema.String, Schema.Unknown>]>>>]>>>;
        readonly watch: Schema.optionalKey<Schema.$Record<Schema.String, Schema.Union<readonly [Schema.StructWithRest<Schema.Struct<{
            readonly action: Schema.String;
            readonly params: Schema.optionalKey<Schema.$Record<Schema.String, Schema.Unknown>>;
        }>, readonly [Schema.$Record<Schema.String, Schema.Unknown>]>, Schema.mutable<Schema.$Array<Schema.StructWithRest<Schema.Struct<{
            readonly action: Schema.String;
            readonly params: Schema.optionalKey<Schema.$Record<Schema.String, Schema.Unknown>>;
        }>, readonly [Schema.$Record<Schema.String, Schema.Unknown>]>>>]>>>;
        readonly repeat: Schema.optionalKey<Schema.Struct<{
            readonly statePath: Schema.Union<readonly [Schema.String, Schema.Struct<{
                readonly $item: Schema.String;
            }>]>;
            readonly key: Schema.optionalKey<Schema.String>;
        }>>;
    }>, readonly [Schema.$Record<Schema.String, Schema.Unknown>]>>;
    readonly state: Schema.optionalKey<Schema.$Record<Schema.String, Schema.Unknown>>;
}>;
export type SpecFrame = {
    spec: Spec;
    loading: boolean;
};
declare const SpecStreamError_base: new <A extends Record<string, any> = {}>(args: import("effect/Types").VoidIfEmpty<{ readonly [P in keyof A as P extends "_tag" ? never : P]: A[P]; }>) => import("effect/Cause").YieldableError & {
    readonly _tag: "SpecStreamError";
} & Readonly<A>;
export declare class SpecStreamError extends SpecStreamError_base<{
    cause: unknown;
}> {
}
export declare function specStream(chunks: AsyncIterable<string | Uint8Array>, initial?: Spec, onCleanupError?: (error: SpecStreamError) => void): Stream.Stream<SpecFrame, SpecStreamError>;
/** Yield detached model snapshots from a json-render SpecStream, including the final unterminated line. */
export declare function streamSpec(chunks: AsyncIterable<string | Uint8Array>, initial?: Spec): AsyncGenerator<{
    spec: Spec;
    loading: boolean;
}, void, unknown>;
type Location = {
    id: string | undefined;
    component: string;
};
type ActionLocation = Location & {
    event: string;
    action: string;
};
declare const MissingElement_base: new <A extends Record<string, any> = {}>(args: import("effect/Types").VoidIfEmpty<{ readonly [P in keyof A as P extends "_tag" ? never : P]: A[P]; }>) => import("effect/Cause").YieldableError & {
    readonly _tag: "MissingElement";
} & Readonly<A>;
export declare class MissingElement extends MissingElement_base<{
    id: string;
    message: string;
}> {
}
declare const RepeatedElement_base: new <A extends Record<string, any> = {}>(args: import("effect/Types").VoidIfEmpty<{ readonly [P in keyof A as P extends "_tag" ? never : P]: A[P]; }>) => import("effect/Cause").YieldableError & {
    readonly _tag: "RepeatedElement";
} & Readonly<A>;
export declare class RepeatedElement extends RepeatedElement_base<{
    id: string;
    message: string;
}> {
}
declare const UnknownComponent_base: new <A extends Record<string, any> = {}>(args: import("effect/Types").VoidIfEmpty<{ readonly [P in keyof A as P extends "_tag" ? never : P]: A[P]; }>) => import("effect/Cause").YieldableError & {
    readonly _tag: "UnknownComponent";
} & Readonly<A>;
export declare class UnknownComponent extends UnknownComponent_base<Location & {
    message: string;
}> {
}
declare const InvalidExpression_base: new <A extends Record<string, any> = {}>(args: import("effect/Types").VoidIfEmpty<{ readonly [P in keyof A as P extends "_tag" ? never : P]: A[P]; }>) => import("effect/Cause").YieldableError & {
    readonly _tag: "InvalidExpression";
} & Readonly<A>;
export declare class InvalidExpression extends InvalidExpression_base<Location & {
    cause: unknown;
}> {
}
declare const InvalidProps_base: new <A extends Record<string, any> = {}>(args: import("effect/Types").VoidIfEmpty<{ readonly [P in keyof A as P extends "_tag" ? never : P]: A[P]; }>) => import("effect/Cause").YieldableError & {
    readonly _tag: "InvalidProps";
} & Readonly<A>;
export declare class InvalidProps extends InvalidProps_base<Location & {
    cause: z.ZodError | Schema.SchemaError;
}> {
}
declare const MissingAction_base: new <A extends Record<string, any> = {}>(args: import("effect/Types").VoidIfEmpty<{ readonly [P in keyof A as P extends "_tag" ? never : P]: A[P]; }>) => import("effect/Cause").YieldableError & {
    readonly _tag: "MissingAction";
} & Readonly<A>;
export declare class MissingAction extends MissingAction_base<Location & {
    event: string;
    message: string;
}> {
}
declare const UnknownAction_base: new <A extends Record<string, any> = {}>(args: import("effect/Types").VoidIfEmpty<{ readonly [P in keyof A as P extends "_tag" ? never : P]: A[P]; }>) => import("effect/Cause").YieldableError & {
    readonly _tag: "UnknownAction";
} & Readonly<A>;
export declare class UnknownAction extends UnknownAction_base<ActionLocation & {
    message: string;
}> {
}
declare const UnsupportedActionOptions_base: new <A extends Record<string, any> = {}>(args: import("effect/Types").VoidIfEmpty<{ readonly [P in keyof A as P extends "_tag" ? never : P]: A[P]; }>) => import("effect/Cause").YieldableError & {
    readonly _tag: "UnsupportedActionOptions";
} & Readonly<A>;
export declare class UnsupportedActionOptions extends UnsupportedActionOptions_base<ActionLocation & {
    message: string;
}> {
}
declare const InvalidActionParams_base: new <A extends Record<string, any> = {}>(args: import("effect/Types").VoidIfEmpty<{ readonly [P in keyof A as P extends "_tag" ? never : P]: A[P]; }>) => import("effect/Cause").YieldableError & {
    readonly _tag: "InvalidActionParams";
} & Readonly<A>;
export declare class InvalidActionParams extends InvalidActionParams_base<ActionLocation & {
    message: string;
    cause?: Schema.SchemaError;
}> {
}
declare const MissingSequence_base: new <A extends Record<string, any> = {}>(args: import("effect/Types").VoidIfEmpty<{ readonly [P in keyof A as P extends "_tag" ? never : P]: A[P]; }>) => import("effect/Cause").YieldableError & {
    readonly _tag: "MissingSequence";
} & Readonly<A>;
export declare class MissingSequence extends MissingSequence_base<Location & {
    event: string;
    message: string;
}> {
}
export type RenderError = MissingElement | RepeatedElement | UnknownComponent | InvalidExpression | InvalidProps | MissingAction | UnknownAction | UnsupportedActionOptions | InvalidActionParams | MissingSequence;
type Factory<M> = (params: Record<string, unknown>) => M;
export type Actions<M> = Record<string, M | Factory<M>>;
export type ActionStep<M> = (stateModel: Record<string, unknown>) => M;
export declare function action<P, M>(schema: Schema.Decoder<P>, make: (params: P) => M): Factory<M>;
type Context<M> = {
    loading: boolean;
    children: View.Content<M>[];
    annotation: (name: string) => unknown;
    bindings: Record<string, string>;
    action: (event: string) => M;
};
type Components<P> = {
    [K in keyof P]: {
        props: z.ZodType<P[K]> | Schema.Decoder<P[K]>;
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
    renderResult<E extends UIElement>(element: E, children?: View.Content<M>[]): Result.Result<Output, RenderError>;
    tree<S extends Spec>(spec: S): Output;
    tree<S extends Spec>(spec: S, options: {
        skipUnknown: boolean;
    }): Output | null;
    treeResult<S extends Spec>(spec: S): Result.Result<Output, RenderError>;
    treeResult<S extends Spec>(spec: S, options: {
        skipUnknown: boolean;
    }): Result.Result<Output | null, RenderError>;
};
export declare function rendererFor<M>(_message: Schema.Schema<M>): <P extends Record<string, unknown>>(components: Components<P>, views: Views<P, M>, options?: Options<M>) => Renderer<M, View.Text | ReturnType<Views<P, M, View.Content<M, never>>[keyof P]>>;
export declare function renderer<M = never, P extends Record<string, unknown> = Record<string, unknown>, V extends Views<P, M, View.Content<[M] extends [never] ? unknown : M>> = Views<P, M>>(components: Components<P>, views: V, options?: Options<M>): Renderer<M, ReturnType<V[keyof P]> | View.Text>;
export {};
