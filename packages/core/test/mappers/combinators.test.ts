import test from 'ava';
import { ControlElement, JsonSchema } from '../../src/models';
import {
  Combinators,
  createCombinatorRenderInfos,
  createDefaultValue,
  getCombinatorIndexOfFittingSchema,
} from '../../src/mappers';

const rootSchema = {
  type: 'object',
  properties: {
    widget: {
      anyOf: [
        {
          $ref: '#/definitions/Dua',
        },
        {
          $ref: '#/definitions/Lipa',
        },
      ],
    },
  },
  definitions: {
    Dua: {
      title: 'Dua',
      type: 'object',
      properties: { name: { type: 'string' } },
    },
    Lipa: {
      title: 'Lipa',
      type: 'object',
      properties: { name: { type: 'string' } },
    },
  },
};

const rootSchemaWithOverrides = {
  ...rootSchema,
  properties: {
    ...rootSchema.properties,
    widget: {
      ...rootSchema.properties.widget,
      anyOf: [
        {
          ...rootSchema.properties.widget.anyOf[0],
          title: 'DuaOverride',
        },
        {
          ...rootSchema.properties.widget.anyOf[1],
          title: 'LipaOverride',
        },
      ],
    },
  },
};

const control: ControlElement = {
  type: 'Control',
  scope: '#',
};

test('createCombinatorRenderInfos - uses titles for labels when subschemas are refs', (t) => {
  const [duaRenderInfo, lipaRenderInfo] = createCombinatorRenderInfos(
    rootSchema.properties.widget.anyOf,
    rootSchema,
    'anyOf',
    control,
    'widget',
    []
  );
  t.deepEqual(duaRenderInfo.label, 'Dua');
  t.deepEqual(lipaRenderInfo.label, 'Lipa');
});

test('createCombinatorRenderInfos - uses overrides for labels when subschemas are refs', (t) => {
  const [duaRenderInfo, lipaRenderInfo] = createCombinatorRenderInfos(
    rootSchemaWithOverrides.properties.widget.anyOf,
    rootSchemaWithOverrides,
    'anyOf',
    control,
    'widget',
    []
  );
  t.deepEqual(duaRenderInfo.label, 'DuaOverride');
  t.deepEqual(lipaRenderInfo.label, 'LipaOverride');
});

const schemaWithoutRefs = {
  type: 'object',
  properties: {
    widget: {
      anyOf: [
        {
          type: 'object',
          properties: { name: { type: 'string' } },
        },
        {
          type: 'object',
          properties: { name: { type: 'string' } },
        },
      ],
    },
  },
};

test('createCombinatorRenderInfos - uses keyword + index when no labels provided', (t) => {
  const [duaRenderInfo, lipaRenderInfo] = createCombinatorRenderInfos(
    schemaWithoutRefs.properties.widget.anyOf,
    schemaWithoutRefs,
    'anyOf',
    control,
    'widget',
    []
  );
  t.deepEqual(duaRenderInfo.label, 'anyOf-0');
  t.deepEqual(lipaRenderInfo.label, 'anyOf-1');
});

const discriminatedSchema: JsonSchema = {
  definitions: {
    address: {
      type: 'object',
      properties: {
        type: { const: 'address' },
        kind: { const: 'user' },
        street: { type: 'string' },
      },
    },
  },
  oneOf: [
    { $ref: '#/definitions/address' },
    {
      type: 'object',
      properties: {
        type: { const: 'user' },
        kind: { const: 'address' },
        name: { type: 'string' },
      },
    },
    {
      type: 'object',
      properties: {
        kind: { const: 'company' },
        name: { type: 'string' },
      },
    },
  ],
};

const fittingIndex = (data: any, schema: JsonSchema, keyword = 'oneOf') =>
  getCombinatorIndexOfFittingSchema({
    data,
    keyword: keyword as 'oneOf' | 'anyOf',
    schema,
    rootSchema: schema,
  });

test('getCombinatorIndexOfFittingSchema - matches type property against const', (t) => {
  t.is(fittingIndex({ type: 'address' }, discriminatedSchema), 0);
  t.is(fittingIndex({ type: 'user' }, discriminatedSchema), 1);
});

test('getCombinatorIndexOfFittingSchema - only checks the type property by default', (t) => {
  // kind is not a type property, falls back to the first object subschema
  t.is(fittingIndex({ kind: 'company' }, discriminatedSchema), 0);
  t.is(fittingIndex({ type: 'user', kind: 'address' }, discriminatedSchema), 1);
});

test('getCombinatorIndexOfFittingSchema - matches type property against enum', (t) => {
  const schema: JsonSchema = {
    anyOf: [
      {
        type: 'object',
        properties: { type: { type: 'string', enum: ['a', 'b'] } },
      },
      {
        type: 'object',
        properties: { type: { type: 'string', enum: ['c'] } },
      },
    ],
  };
  t.is(fittingIndex({ type: 'c' }, schema, 'anyOf'), 1);
  t.is(fittingIndex({ type: 'b' }, schema, 'anyOf'), 0);
});

test('getCombinatorIndexOfFittingSchema - resolves references of type property schemas', (t) => {
  const schema: JsonSchema = {
    definitions: {
      userType: { const: 'user' },
    },
    oneOf: [
      { type: 'object', properties: { type: { const: 'address' } } },
      {
        type: 'object',
        properties: { type: { $ref: '#/definitions/userType' } },
      },
    ],
  };
  t.is(fittingIndex({ type: 'user' }, schema), 1);
});

test('getCombinatorIndexOfFittingSchema - only checks the property configured via x-jsf-type-property', (t) => {
  const schema = {
    ...discriminatedSchema,
    'x-jsf-type-property': 'variant',
    oneOf: [
      {
        type: 'object',
        properties: { type: { const: 'a' }, variant: { const: 'x' } },
      },
      {
        type: 'object',
        properties: { type: { const: 'b' }, variant: { const: 'y' } },
      },
    ],
  };
  t.is(fittingIndex({ variant: 'y' }, schema), 1);
  t.is(fittingIndex({ type: 'b', variant: 'x' }, schema), 0);
  // the type property is not considered, falls back to the first object subschema
  t.is(fittingIndex({ type: 'b' }, schema), 0);
});

test('getCombinatorIndexOfFittingSchema - falls back to the data type for objects without a matching type property', (t) => {
  const schema: JsonSchema = {
    oneOf: [
      { type: 'string' },
      { type: 'object', properties: { type: { const: 'a' } } },
      { type: 'object', properties: { type: { const: 'b' } } },
    ],
  };
  // the type property of all object subschemas excludes 'c', so the first one is selected as a last resort
  t.is(fittingIndex({ type: 'c' }, schema), 1);
  t.is(fittingIndex({}, schema), 1);
});

test('getCombinatorIndexOfFittingSchema - matches type properties defined in allOf subschemas', (t) => {
  const schema: JsonSchema = {
    definitions: {
      pet: {
        type: 'object',
        properties: { type: { type: 'string' }, name: { type: 'string' } },
      },
      dogType: { properties: { type: { const: 'dog' } } },
    },
    oneOf: [
      {
        allOf: [
          { $ref: '#/definitions/pet' },
          { properties: { type: { const: 'cat' } } },
        ],
      },
      {
        allOf: [
          { $ref: '#/definitions/pet' },
          { $ref: '#/definitions/dogType' },
        ],
      },
    ],
  };
  t.is(fittingIndex({ type: 'dog' }, schema), 1);
  t.is(fittingIndex({ type: 'cat' }, schema), 0);
});

test('getCombinatorIndexOfFittingSchema - skips subschemas whose type property excludes the data value', (t) => {
  const variantA = {
    type: 'object',
    properties: { type: { const: 'a' } },
  };
  const variantB = {
    allOf: [
      { type: 'object' },
      { properties: { type: { enum: ['b1', 'b2'] } } },
    ],
  };
  const schema: JsonSchema = {
    oneOf: [
      variantA,
      variantB,
      { type: 'object', properties: { type: { type: 'string' } } },
    ],
  };
  t.is(fittingIndex({ type: 'b2' }, schema), 1);
  t.is(fittingIndex({ type: 'c' }, schema), 2);
  t.is(fittingIndex({}, schema), 0);

  // subschemas whose type can't be determined are preferred over the skipped subschemas
  const anythingSchema: JsonSchema = {
    oneOf: [variantA, variantB, { title: 'Anything' }],
  };
  t.is(fittingIndex({ type: 'c' }, anythingSchema), 2);

  // only the checked type properties are considered
  const kindSchema: JsonSchema = {
    'x-jsf-type-property': 'kind',
    oneOf: [variantA, { type: 'object', properties: { kind: { const: 'x' } } }],
  };
  t.is(fittingIndex({ type: 'c', kind: 'y' }, kindSchema), 0);
});

test('getCombinatorIndexOfFittingSchema - matches primitive data by type', (t) => {
  const schema: JsonSchema = {
    oneOf: [
      { type: 'object' },
      { type: 'array' },
      { type: 'string' },
      { type: 'boolean' },
      { type: ['number', 'null'] },
    ],
  };
  t.is(fittingIndex({}, schema), 0);
  t.is(fittingIndex([], schema), 1);
  t.is(fittingIndex('foo', schema), 2);
  t.is(fittingIndex(false, schema), 3);
  t.is(fittingIndex(1.5, schema), 4);
  t.is(fittingIndex(null, schema), 4);
});

test('getCombinatorIndexOfFittingSchema - distinguishes integers and numbers', (t) => {
  const schema: JsonSchema = {
    oneOf: [{ type: 'integer' }, { type: 'number' }],
  };
  t.is(fittingIndex(5, schema), 0);
  t.is(fittingIndex(5.5, schema), 1);
});

test('getCombinatorIndexOfFittingSchema - derives types of subschemas without type', (t) => {
  const schema: JsonSchema = {
    oneOf: [
      { enum: ['foo', 'bar'] },
      { properties: { name: { type: 'string' } } },
    ],
  };
  t.is(fittingIndex({ name: 'foo' }, schema), 1);
  t.is(fittingIndex('foo', schema), 0);
});

test('getCombinatorIndexOfFittingSchema - derives types of subschemas from const and enum values', (t) => {
  const schema: JsonSchema = {
    anyOf: [{ type: 'string' }, { enum: [1, 2, 3] }],
  };
  t.is(fittingIndex(2, schema, 'anyOf'), 1);
  t.is(fittingIndex('foo', schema, 'anyOf'), 0);

  const constSchema: JsonSchema = {
    oneOf: [{ type: 'string' }, { const: 2 }, { const: null }],
  };
  t.is(fittingIndex(2, constSchema), 1);
  t.is(fittingIndex(null, constSchema), 2);

  const mixedEnumSchema: JsonSchema = {
    oneOf: [{ type: 'object' }, { enum: ['a', true] }],
  };
  t.is(fittingIndex(true, mixedEnumSchema), 1);
});

test('getCombinatorIndexOfFittingSchema - only matches subschemas whose const or enum contains the data', (t) => {
  const enumSchema: JsonSchema = {
    anyOf: [{ enum: ['small', 'medium'] }, { type: 'string' }],
  };
  t.is(fittingIndex('medium', enumSchema, 'anyOf'), 0);
  t.is(fittingIndex('custom', enumSchema, 'anyOf'), 1);

  const constSchema: JsonSchema = {
    oneOf: [{ const: 'a' }, { const: 'b' }, { type: 'string', const: 'c' }],
  };
  t.is(fittingIndex('b', constSchema), 1);
  t.is(fittingIndex('c', constSchema), 2);
  t.is(fittingIndex('d', constSchema), -1);

  const objectSchema: JsonSchema = {
    oneOf: [{ type: 'object', enum: [{ a: 1 }] }, { type: 'object' }],
  };
  t.is(fittingIndex({ a: 1 }, objectSchema), 0);
  t.is(fittingIndex({ a: 2 }, objectSchema), 1);
});

test('getCombinatorIndexOfFittingSchema - falls back to subschemas whose type cannot be determined', (t) => {
  const schema: JsonSchema = {
    oneOf: [
      { type: 'string' },
      { title: 'Anything' },
      { anyOf: [{ type: 'number' }, { type: 'boolean' }] },
    ],
  };
  t.is(fittingIndex(5, schema), 1);
  t.is(fittingIndex({}, schema), 1);
  t.is(fittingIndex(null, schema), 1);
  // subschemas with a fitting type are preferred
  t.is(fittingIndex('foo', schema), 0);
  t.is(fittingIndex(undefined, schema), -1);
});

test('getCombinatorIndexOfFittingSchema - skips unresolvable, null and boolean subschemas', (t) => {
  const schema = {
    oneOf: [
      { $ref: '#/definitions/missing' },
      null,
      true,
      { type: 'object', properties: { type: { const: 'a' } } },
      { type: 'string' },
    ],
  } as unknown as JsonSchema;
  t.is(fittingIndex('foo', schema), 4);
  t.is(fittingIndex({ type: 'a' }, schema), 3);
  t.is(fittingIndex({ type: 'b' }, schema), 3);
  t.is(fittingIndex(5, schema), -1);
});

test('getCombinatorIndexOfFittingSchema - resolves referenced subschemas for the type check', (t) => {
  const schema: JsonSchema = {
    definitions: { text: { type: 'string' }, amount: { type: 'number' } },
    anyOf: [{ $ref: '#/definitions/text' }, { $ref: '#/definitions/amount' }],
  };
  t.is(fittingIndex(42, schema, 'anyOf'), 1);
});

test('getCombinatorIndexOfFittingSchema - returns -1 if no subschema fits', (t) => {
  const schema: JsonSchema = {
    oneOf: [{ type: 'string' }, { type: 'number' }],
  };
  t.is(fittingIndex(undefined, schema), -1);
  t.is(fittingIndex({ type: 'foo' }, schema), -1);
  t.is(fittingIndex('foo', { type: 'object' }), -1);
});

test('getCombinatorIndexOfFittingSchema - selects a subschema again after its default value was written', (t) => {
  // Combinator renderers write the default value of a newly selected subschema.
  // When the renderer is created again, this subschema must be selected again.
  const oneOfSchema: JsonSchema = {
    definitions: {
      address: {
        type: 'object',
        properties: {
          type: { const: 'address', default: 'address' },
          street: { type: 'string' },
        },
      },
      userType: { const: 'user', default: 'user' },
      named: { type: 'object', properties: { name: { type: 'string' } } },
    },
    oneOf: [
      { $ref: '#/definitions/address' },
      {
        type: 'object',
        properties: {
          type: { $ref: '#/definitions/userType' },
          name: { type: 'string' },
        },
      },
      {
        allOf: [
          { $ref: '#/definitions/named' },
          { properties: { type: { const: 'pet', default: 'pet' } } },
        ],
      },
      {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['company'], default: 'company' },
        },
      },
      { type: 'string' },
      { type: 'integer' },
      { type: 'boolean' },
      { type: 'array', items: { type: 'string' } },
      { type: 'null' },
    ],
  };
  const anyOfSchema: JsonSchema = {
    'x-jsf-type-property': 'kind',
    anyOf: [
      {
        type: 'object',
        properties: {
          type: { const: 'shared', default: 'shared' },
          kind: { const: 'a', default: 'a' },
        },
      },
      {
        type: 'object',
        properties: {
          type: { const: 'shared', default: 'shared' },
          kind: { const: 'b', default: 'b' },
        },
      },
      { type: 'number' },
    ],
  };

  const combinators: ['oneOf' | 'anyOf', JsonSchema][] = [
    ['oneOf', oneOfSchema],
    ['anyOf', anyOfSchema],
  ];
  for (const [keyword, schema] of combinators) {
    schema[keyword].forEach((subSchema, index) => {
      const defaultValue = createDefaultValue(subSchema, schema);
      t.is(
        fittingIndex(defaultValue, schema, keyword),
        index,
        `${keyword} subschema ${index} with default value ${JSON.stringify(
          defaultValue
        )}`
      );
    });
  }
});

test.serial('Combinators - default type properties can be customized', (t) => {
  const defaultTypeProperties = Combinators.defaultTypeProperties;
  try {
    Combinators.defaultTypeProperties = ['variant'];
    const schema: JsonSchema = {
      oneOf: [
        {
          type: 'object',
          properties: { type: { const: 'a' }, variant: { const: 'x' } },
        },
        {
          type: 'object',
          properties: { type: { const: 'b' }, variant: { const: 'y' } },
        },
      ],
    };
    t.is(fittingIndex({ variant: 'y' }, schema), 1);
    t.is(fittingIndex({ type: 'b' }, schema), 0);
  } finally {
    Combinators.defaultTypeProperties = defaultTypeProperties;
  }
});

test.serial(
  'Combinators - multiple default type properties are checked in order',
  (t) => {
    const defaultTypeProperties = Combinators.defaultTypeProperties;
    try {
      Combinators.defaultTypeProperties = ['type', 'kind'];
      t.is(fittingIndex({ kind: 'company' }, discriminatedSchema), 2);
      t.is(
        fittingIndex({ type: 'unknown', kind: 'company' }, discriminatedSchema),
        2
      );
      // type takes precedence over kind
      t.is(
        fittingIndex({ type: 'user', kind: 'user' }, discriminatedSchema),
        1
      );
    } finally {
      Combinators.defaultTypeProperties = defaultTypeProperties;
    }
  }
);
