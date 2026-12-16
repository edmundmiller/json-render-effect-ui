import { createSpecStreamCompiler, evaluateVisibility, getByPath, resolveActionParam, resolveBindings, resolveElementProps, resolveRepeatItemStatePath, resolveRepeatStatePath, splitRepeatVisibility, VisibilityConditionStrictSchema, } from '@json-render/core';
import { Data, Result, Schema, Stream } from 'effect';
import { View } from 'effect/ui';
const fields = Schema.Record(Schema.String, Schema.Unknown);
// Keep unsupported action options so prepare can reject them instead of silently dropping them.
const binding = Schema.StructWithRest(Schema.Struct({
    action: Schema.String,
    params: Schema.optionalKey(fields),
}), [fields]);
const events = Schema.Record(Schema.String, Schema.Union([binding, Schema.mutable(Schema.Array(binding))]));
const ids = Schema.mutable(Schema.Array(Schema.String));
const elementSchema = Schema.StructWithRest(Schema.Struct({
    type: Schema.String,
    props: fields,
    children: Schema.optionalKey(ids),
    slots: Schema.optionalKey(Schema.Record(Schema.String, ids)),
    visible: Schema.optionalKey(Schema.declare((value) => VisibilityConditionStrictSchema.safeParse(value).success)),
    on: Schema.optionalKey(events),
    watch: Schema.optionalKey(events),
    repeat: Schema.optionalKey(Schema.Struct({
        statePath: Schema.Union([Schema.String, Schema.Struct({ $item: Schema.String })]),
        key: Schema.optionalKey(Schema.String),
    })),
}), [fields]);
/** Decode the tree shape without resolving expressions or stripping element annotations. */
export const SpecSchema = Schema.Struct({
    root: Schema.String,
    elements: Schema.Record(Schema.String, elementSchema),
    state: Schema.optionalKey(fields),
});
export class SpecStreamError extends Data.TaggedError('SpecStreamError') {
}
export function specStream(chunks, initial, onCleanupError = console.error) {
    return Stream.fromAsyncIterable({
        [Symbol.asyncIterator]() {
            const frames = streamSpec(chunks, initial);
            return {
                next: () => frames.next(),
                // Effect closes the iterator in a finalizer, after the downstream error channel has closed.
                async return() {
                    try {
                        return await frames.return();
                    }
                    catch (cause) {
                        onCleanupError(new SpecStreamError({ cause }));
                        return { done: true, value: undefined };
                    }
                },
            };
        },
    }, cause => new SpecStreamError({ cause }));
}
/** Yield detached model snapshots from a json-render SpecStream, including the final unterminated line. */
export async function* streamSpec(chunks, initial = { root: '', elements: {} }) {
    const compiler = createSpecStreamCompiler(structuredClone(initial));
    const decoder = new TextDecoder();
    yield { spec: initial, loading: true };
    for await (const chunk of chunks) {
        const text = typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
        const { result, newPatches } = compiler.push(text);
        // Core mutates nested objects on subsequent pushes. Earlier models must stay unchanged.
        if (newPatches.length)
            yield { spec: structuredClone(result), loading: true };
    }
    compiler.push(decoder.decode());
    yield { spec: compiler.getResult(), loading: false };
}
export class MissingElement extends Data.TaggedError('MissingElement') {
}
export class RepeatedElement extends Data.TaggedError('RepeatedElement') {
}
export class UnknownComponent extends Data.TaggedError('UnknownComponent') {
}
export class InvalidExpression extends Data.TaggedError('InvalidExpression') {
}
export class InvalidProps extends Data.TaggedError('InvalidProps') {
}
export class MissingAction extends Data.TaggedError('MissingAction') {
}
export class UnknownAction extends Data.TaggedError('UnknownAction') {
}
export class UnsupportedActionOptions extends Data.TaggedError('UnsupportedActionOptions') {
}
export class InvalidActionParams extends Data.TaggedError('InvalidActionParams') {
}
export class MissingSequence extends Data.TaggedError('MissingSequence') {
}
// A view calls action() synchronously and expects M. Unwind only renderer failures, never host defects.
class RenderFailure {
    error;
    constructor(error) {
        this.error = error;
    }
}
function fail(error) {
    throw new RenderFailure(error);
}
function resolve(location, run) {
    try {
        return run();
    }
    catch (cause) {
        fail(new InvalidExpression({ ...location, cause }));
    }
}
function attempt(run) {
    try {
        return Result.succeed(run());
    }
    catch (error) {
        if (error instanceof RenderFailure)
            return Result.fail(error.error);
        throw error;
    }
}
class ParamsError extends Data.TaggedError('ParamsError') {
}
export function action(schema, make) {
    const decode = Schema.decodeUnknownResult(schema);
    return params => {
        const result = decode(params);
        if (Result.isFailure(result))
            throw new ParamsError({ cause: result.failure });
        return make(result.success);
    };
}
function isFactory(entry) {
    return typeof entry === 'function';
}
function prepare(binding, actions, ctx, location) {
    if (Object.keys(binding).some((key) => key !== 'action' && key !== 'params')) {
        fail(new UnsupportedActionOptions({ ...location, message: `Unsupported action options for ${binding.action}` }));
    }
    if (!Object.hasOwn(actions, binding.action))
        fail(new UnknownAction({ ...location, message: `Unknown action: ${binding.action}` }));
    const message = actions[binding.action];
    const params = Object.entries(binding.params ?? {});
    if (!isFactory(message)) {
        if (params.length)
            fail(new InvalidActionParams({ ...location, message: `Action ${binding.action} requires a message factory for params` }));
        return () => message;
    }
    return (stateModel) => {
        const current = { ...ctx, stateModel };
        const resolved = resolve(location, () => params.map(([key, value]) => [key, resolveActionParam(value, current)]));
        try {
            return message(Object.fromEntries(resolved));
        }
        catch (error) {
            if (!(error instanceof ParamsError))
                throw error;
            fail(new InvalidActionParams({ ...location, message: `Invalid params for ${binding.action}`, cause: error.cause }));
        }
    };
}
function repeatChildren(repeat, ctx, location, filter, children) {
    const path = resolve(location, () => resolveRepeatStatePath(repeat.statePath, ctx.repeatBasePath));
    if (path === undefined)
        return [];
    const items = resolve(location, () => getByPath(ctx.stateModel, path));
    if (!Array.isArray(items))
        return [];
    return items.flatMap((item, index) => {
        const scope = {
            ...ctx,
            repeatItem: item,
            repeatIndex: index,
            repeatBasePath: resolveRepeatItemStatePath(path, index),
        };
        if (!resolve(location, () => evaluateVisibility(filter, scope)))
            return [];
        const value = repeat.key && typeof item === 'object' ? item?.[repeat.key] : undefined;
        return children(scope, String(value ?? index));
    });
}
export function rendererFor(_message) {
    return (components, views, options) => renderer(components, views, options);
}
export function renderer(components, views, { stateModel = {}, actions = {}, loading = false, sequence, } = {}) {
    function render(element, children = []) {
        return renderInScope(element, children, { stateModel });
    }
    function known(type) {
        return Object.hasOwn(components, type) && Object.hasOwn(views, type);
    }
    function renderInScope(element, children, ctx, id) {
        const { type, props } = element;
        const location = { id, component: type };
        if (!known(type)) {
            fail(new UnknownComponent({ ...location, message: `Unknown component: ${type}` }));
        }
        const schema = components[type].props;
        const resolved = resolve(location, () => resolveElementProps(props, ctx));
        const parsed = Schema.isSchema(schema) ? Schema.decodeUnknownResult(schema)(resolved) : fromZod(schema.safeParse(resolved));
        if (parsed._tag === 'Failure') {
            if (loading)
                return View.text('');
            fail(new InvalidProps({ ...location, cause: parsed.failure }));
        }
        return views[type](parsed.success, {
            loading,
            children,
            annotation: (name) => Object.hasOwn(element, name) ? Reflect.get(element, name) : undefined,
            bindings: resolve(location, () => resolveBindings(props, ctx)) ?? {},
            action(event) {
                const binding = element.on && Object.hasOwn(element.on, event) ? element.on[event] : undefined;
                if (!binding || (Array.isArray(binding) && !binding.length)) {
                    fail(new MissingAction({ ...location, event, message: `Missing action for ${event}` }));
                }
                const list = Array.isArray(binding) ? binding : [binding];
                const steps = list.map((item) => prepare(item, actions, ctx, { ...location, event, action: item.action }));
                if (steps.length === 1)
                    return steps[0](stateModel);
                if (!sequence)
                    fail(new MissingSequence({ ...location, event, message: `Multiple actions for ${event} require a sequence handler` }));
                return sequence(steps.map(step => state => unwrap(attempt(() => step(state)))));
            },
        });
    }
    function tree(spec, { skipUnknown = false } = {}) {
        const seen = new Set();
        function visit(id) {
            const element = Object.hasOwn(spec.elements, id) ? spec.elements[id] : undefined;
            if (skipUnknown && (!element || !known(element.type)))
                return undefined;
            if (loading && (!element?.type || !element.props)) {
                return () => View.text('');
            }
            if (!element || seen.has(id)) {
                const Failure = element ? RepeatedElement : MissingElement;
                fail(new Failure({ id, message: `Missing or repeated element: ${id}` }));
            }
            seen.add(id);
            const children = element.children?.map(visit).filter(child => child !== undefined) ?? [];
            function renderChildren(ctx, key) {
                return children.map((child) => child(ctx, key)).filter((node) => node !== undefined);
            }
            const { repeat, visible } = element;
            const location = { id, component: element.type };
            return (ctx, key) => {
                const { container, itemFilter } = repeat && ctx.repeatIndex === undefined
                    ? resolve(location, () => splitRepeatVisibility(visible))
                    : { container: visible, itemFilter: undefined };
                if (!resolve(location, () => evaluateVisibility(container, ctx)))
                    return undefined;
                const content = repeat
                    ? repeatChildren(repeat, ctx, location, itemFilter, renderChildren)
                    : renderChildren(ctx);
                const result = renderInScope(element, content, ctx, id);
                if (key === undefined)
                    return result;
                const node = View.toNode(result);
                const rowKey = JSON.stringify([id, key]);
                if (node._tag === 'Element')
                    return { ...node, elementKey: rowKey };
                if (node._tag === 'Child')
                    return { ...node, key: rowKey };
                return node;
            };
        }
        const root = visit(spec.root);
        return root ? root({ stateModel }) ?? View.text('') : null;
    }
    return {
        render: (element, children) => unwrap(renderResult(element, children)),
        tree: (spec, options) => unwrap(treeResult(spec, options)),
        renderResult, treeResult,
    };
    function renderResult(element, children) {
        return attempt(() => render(element, children));
    }
    function treeResult(spec, options) {
        return attempt(() => tree(spec, options));
    }
}
function fromZod(parsed) {
    return parsed.success ? Result.succeed(parsed.data) : Result.fail(parsed.error);
}
function unwrap(result) {
    if (Result.isSuccess(result))
        return result.success;
    const error = result.failure;
    throw error instanceof InvalidProps ? error.cause : error;
}
