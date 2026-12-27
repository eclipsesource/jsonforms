/*
  The MIT License
  
  Copyright (c) 2017-2019 EclipseSource Munich
  https://github.com/eclipsesource/jsonforms
  
  Permission is hereby granted, free of charge, to any person obtaining a copy
  of this software and associated documentation files (the "Software"), to deal
  in the Software without restriction, including without limitation the rights
  to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
  copies of the Software, and to permit persons to whom the Software is
  furnished to do so, subject to the following conditions:
  
  The above copyright notice and this permission notice shall be included in
  all copies or substantial portions of the Software.
  
  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
  THE SOFTWARE.
*/

import isEqual from 'lodash/isEqual';
import type { ControlElement, JsonSchema, UISchemaElement } from '../models';
import { findUISchema } from '../reducers';
import { JsonFormsUISchemaRegistryEntry } from '../store';
import { deriveTypes, Resolve } from '../util/util';

export interface CombinatorSubSchemaRenderInfo {
  schema: JsonSchema;
  uischema: UISchemaElement;
  label: string;
}

export type CombinatorKeyword = 'anyOf' | 'oneOf' | 'allOf';

export const createCombinatorRenderInfos = (
  combinatorSubSchemas: JsonSchema[],
  rootSchema: JsonSchema,
  keyword: CombinatorKeyword,
  control: ControlElement,
  path: string,
  uischemas: JsonFormsUISchemaRegistryEntry[]
): CombinatorSubSchemaRenderInfo[] =>
  combinatorSubSchemas.map((subSchema, subSchemaIndex) => {
    const resolvedSubSchema =
      subSchema.$ref && Resolve.schema(rootSchema, subSchema.$ref, rootSchema);

    const schema = resolvedSubSchema ?? subSchema;

    return {
      schema,
      uischema: findUISchema(
        uischemas,
        schema,
        control.scope,
        path,
        undefined,
        control,
        rootSchema
      ),
      label:
        subSchema.title ??
        resolvedSubSchema?.title ??
        `${keyword}-${subSchemaIndex}`,
    };
  });

/**
 * The context handed to {@link Combinators.getIndexOfFittingSchema}.
 */
export interface CombinatorIndexOfFittingSchemaContext {
  /**
   * The data of the combinator control.
   */
  data: any;
  /**
   * The combinator keyword whose subschemas are considered.
   */
  keyword: CombinatorKeyword;
  /**
   * The schema containing the combinator keyword.
   */
  schema: JsonSchema;
  /**
   * The root schema, used to resolve `$ref`s.
   */
  rootSchema: JsonSchema;
}

/**
 * Determines the index of the combinator subschema which fits the given data.
 *
 * @returns the index of the fitting subschema or `-1` if no subschema fits
 */
export type CombinatorIndexOfFittingSchemaFunction = (
  context: CombinatorIndexOfFittingSchemaContext
) => number;

const resolveSubSchema = (
  schema: JsonSchema | undefined,
  rootSchema: JsonSchema
): JsonSchema | undefined =>
  typeof schema?.$ref === 'string'
    ? Resolve.schema(rootSchema, schema.$ref, rootSchema)
    : schema;

/**
 * Returns the JSON Schema types the given data is an instance of.
 */
const getDataTypes = (data: unknown): string[] => {
  if (data === null) {
    return ['null'];
  }
  if (Array.isArray(data)) {
    return ['array'];
  }
  switch (typeof data) {
    case 'string':
      return ['string'];
    case 'boolean':
      return ['boolean'];
    case 'number':
      return Number.isInteger(data) ? ['integer', 'number'] : ['number'];
    case 'object':
      return ['object'];
    default:
      return [];
  }
};

const isSchemaObject = (subSchema: unknown): subSchema is JsonSchema =>
  typeof subSchema === 'object' && subSchema !== null;

/**
 * Returns the JSON Schema types of the given subschema.
 * Unlike `deriveTypes`, the types of a subschema without `type` are derived from its `const` or `enum` values.
 */
const getSubSchemaTypes = (subSchema: JsonSchema): string[] => {
  if (subSchema.type === undefined) {
    if (subSchema.const !== undefined) {
      return getDataTypes(subSchema.const);
    }
    if (Array.isArray(subSchema.enum)) {
      return subSchema.enum.flatMap((value) => getDataTypes(value));
    }
  }
  return deriveTypes(subSchema);
};

/**
 * Whether the data is allowed by the `const` and `enum` of the given subschema.
 * Subschemas without `const` and `enum` allow any data.
 */
const allowsValue = (subSchema: JsonSchema, data: unknown): boolean =>
  (subSchema.const === undefined || isEqual(subSchema.const, data)) &&
  (!Array.isArray(subSchema.enum) ||
    subSchema.enum.some((value) => isEqual(value, data)));

/**
 * Returns the properties which identify the subschema fitting a data object.
 * If the combinator schema configures a type property via the custom `x-jsf-type-property` keyword,
 * only this property is used. Otherwise, the {@link Combinators.defaultTypeProperties} are used.
 */
const getTypeProperties = (schema: JsonSchema): string[] => {
  const typeProperty = schema['x-jsf-type-property'];
  return typeof typeProperty === 'string'
    ? [typeProperty]
    : Combinators.defaultTypeProperties;
};

/**
 * Whether the given subschema allows the given value of the type property via `const` or `enum`.
 * The type property is looked up in the `properties` of the subschema and of its direct `allOf` subschemas.
 *
 * @returns `undefined` if the subschema does not restrict the value of the type property via `const` or `enum`
 */
const allowsTypePropertyValue = (
  subSchema: unknown,
  typeProperty: string,
  value: unknown,
  rootSchema: JsonSchema
): boolean | undefined => {
  if (!isSchemaObject(subSchema)) {
    return undefined;
  }
  const allOfSchemas = Array.isArray(subSchema.allOf) ? subSchema.allOf : [];
  const restrictingSchemas = [subSchema, ...allOfSchemas]
    .map((schema) =>
      resolveSubSchema(
        resolveSubSchema(schema, rootSchema)?.properties?.[typeProperty],
        rootSchema
      )
    )
    .filter(
      (propertySchema): propertySchema is JsonSchema =>
        isSchemaObject(propertySchema) &&
        (propertySchema.const !== undefined ||
          Array.isArray(propertySchema.enum))
    );
  return restrictingSchemas.length === 0
    ? undefined
    : restrictingSchemas.every((propertySchema) =>
        allowsValue(propertySchema, value)
      );
};

/**
 * Default implementation of {@link Combinators.getIndexOfFittingSchema}.
 *
 * Determines the subschema fitting the data with a simple heuristic, which does not validate the data:
 * 1. If the data is an object, a type property identifies the subschema. The first subschema whose
 *    definition of the type property has a `const` (or an `enum` containing) the data's value of the type property fits.
 *    The type property is given via the custom `x-jsf-type-property` keyword next to the combinator keyword.
 *    Without it, the {@link Combinators.defaultTypeProperties} are checked in their order, by default only the `type` property.
 *    It is looked up in the `properties` of the subschema and of its direct `allOf` subschemas.
 * 2. Otherwise, the first subschema whose type fits the type of the data (e.g. `string` or `object`) fits.
 *    The type of a subschema without `type` is derived like in `deriveTypes`, or from its `const` or `enum` values.
 *    If the subschema has a `const` or an `enum`, the data must be one of its values.
 *    Subschemas whose type property has a `const` or an `enum` not containing the data's value are skipped.
 * 3. Otherwise, the first subschema whose type can't be determined, e.g. `{}`, fits any data except `undefined`.
 * 4. Otherwise, the first subschema skipped in step 2 because of its type property fits.
 *
 * @returns the index of the fitting subschema or `-1` if no subschema fits
 */
export const getCombinatorIndexOfFittingSchema: CombinatorIndexOfFittingSchemaFunction =
  ({ data, keyword, schema, rootSchema }) => {
    const subSchemas = schema?.[keyword];
    if (!Array.isArray(subSchemas)) {
      return -1;
    }
    const resolvedSubSchemas = subSchemas.map((subSchema) =>
      resolveSubSchema(subSchema, rootSchema)
    );

    const typePropertyValues: [string, unknown][] =
      typeof data === 'object' && data !== null && !Array.isArray(data)
        ? getTypeProperties(schema)
            .filter((typeProperty) => data[typeProperty] !== undefined)
            .map((typeProperty) => [typeProperty, data[typeProperty]])
        : [];
    for (const [typeProperty, value] of typePropertyValues) {
      const index = resolvedSubSchemas.findIndex(
        (subSchema) =>
          allowsTypePropertyValue(
            subSchema,
            typeProperty,
            value,
            rootSchema
          ) === true
      );
      if (index !== -1) {
        return index;
      }
    }

    if (data === undefined) {
      return -1;
    }
    const dataTypes = getDataTypes(data);
    // the types of the subschemas allowing the data, `undefined` for the other subschemas
    const subSchemaTypes = resolvedSubSchemas.map((subSchema) =>
      isSchemaObject(subSchema) && allowsValue(subSchema, data)
        ? getSubSchemaTypes(subSchema)
        : undefined
    );
    // like subSchemaTypes, but `undefined` for subschemas whose type property doesn't allow the data's value
    const typePropertyAllowedTypes = subSchemaTypes.map((types, index) =>
      typePropertyValues.every(
        ([typeProperty, value]) =>
          allowsTypePropertyValue(
            resolvedSubSchemas[index],
            typeProperty,
            value,
            rootSchema
          ) !== false
      )
        ? types
        : undefined
    );
    const fitsType = (types: string[] | undefined) =>
      types?.some((type) => dataTypes.includes(type)) ?? false;
    const fallbackIndex = [
      typePropertyAllowedTypes.findIndex(fitsType),
      // subschemas whose type can't be determined might fit any data
      typePropertyAllowedTypes.findIndex((types) => types?.length === 0),
      subSchemaTypes.findIndex(fitsType),
    ].find((index) => index !== -1);
    return fallbackIndex ?? -1;
  };

/**
 * Determines which subschema of a `oneOf` or `anyOf` combinator is initially selected by the combinator renderers.
 *
 * The properties of this object can be replaced to globally customize the subschema selection, e.g.
 * `Combinators.getIndexOfFittingSchema = myCustomFunction;`
 */
export const Combinators: {
  /**
   * The properties identifying the subschema fitting a data object, checked in the given order,
   * if the combinator schema does not configure a type property via the custom `x-jsf-type-property` keyword.
   * Defaults to `['type']`.
   */
  defaultTypeProperties: string[];
  /**
   * Determines the index of the subschema fitting the data.
   * Returns `-1` if no subschema fits, in which case the first subschema is selected.
   * Defaults to {@link getCombinatorIndexOfFittingSchema}.
   */
  getIndexOfFittingSchema: CombinatorIndexOfFittingSchemaFunction;
} = {
  defaultTypeProperties: ['type'],
  getIndexOfFittingSchema: getCombinatorIndexOfFittingSchema,
};
