import { z } from 'zod';
export declare const starterCatalog: import("@json-render/core").Catalog<{
    spec: import("@json-render/core").SchemaType<"object", {
        root: import("@json-render/core").SchemaType<"string", unknown>;
        elements: import("@json-render/core").SchemaType<"record", import("@json-render/core").SchemaType<"object", {
            type: import("@json-render/core").SchemaType<"ref", string>;
            props: import("@json-render/core").SchemaType<"propsOf", string>;
            children: {
                optional: true;
                kind: "array";
                inner?: import("@json-render/core").SchemaType<"string", unknown>;
            };
            on: {
                optional: true;
                kind: "any";
                inner?: unknown;
            };
            visible: {
                optional: true;
                kind: "any";
                inner?: unknown;
            };
            repeat: {
                optional: true;
                kind: "any";
                inner?: unknown;
            };
        }>>;
    }>;
    catalog: import("@json-render/core").SchemaType<"object", {
        components: import("@json-render/core").SchemaType<"map", {
            props: import("@json-render/core").SchemaType<"zod", unknown>;
            description: import("@json-render/core").SchemaType<"string", unknown>;
        }>;
    }>;
}, {
    components: {
        Card: {
            props: z.ZodObject<{
                title: z.ZodString;
            }, z.core.$strip>;
            description: string;
        };
        Section: {
            props: z.ZodObject<{}, z.core.$strip>;
            description: string;
        };
        Button: {
            props: z.ZodObject<{
                label: z.ZodString;
            }, z.core.$strip>;
            description: string;
        };
        Text: {
            props: z.ZodObject<{
                text: z.ZodString;
            }, z.core.$strip>;
            description: string;
        };
    };
}>;
