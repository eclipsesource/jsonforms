# Migration guide

## Migration to JSON Forms 4.0

### Combinator renderers select the initial subschema without AJV

The `oneOf` and `anyOf` renderers no longer use AJV to select the subschema fitting the data (see [#2371](https://github.com/eclipsesource/jsonforms/issues/2371)).
Previously, they selected the first subschema the data was valid against, regarding only the `required`, `additionalProperties`, `type`, `enum` and `const` keywords.
Now, a simple heuristic selects the subschema:

1. If the data is an object, the first subschema whose _type property_ has a `const` equal to the data's value (or an `enum` containing it) is selected.
   The type property is `type` by default and can be configured via the custom `x-jsf-type-property` keyword next to `oneOf`/`anyOf`.
   It must be defined in the `properties` of the subschema (or of the schema it references via `$ref`) or of one of its direct `allOf` subschemas.
2. Otherwise, the first subschema whose type fits the data is selected, e.g. a `number` subschema for the data `5`.
   Without `type`, the type of a subschema is derived from its keywords, e.g. `properties`, `items`, `const` or `enum`.
   A subschema with a `const` or an `enum` only fits if the data is one of its values.
   Subschemas whose type property has a `const` or an `enum` not containing the data's value are skipped, so a catch-all subschema without `const` is selected for unknown values.
3. Otherwise, if there is data, the first subschema whose type can't be determined, e.g. `{}`, is selected.
4. Otherwise, the first subschema skipped in step 2 because of its type property is selected.
5. Otherwise, the first subschema is selected.

#### Users of the JSON Forms renderers

Subschemas with different types, e.g. `string` and `number`, are still told apart.
Subschemas of the same type that only validation can tell apart, e.g. objects with different `required` properties or with `additionalProperties: false`, are not: the first of them is selected.

For object subschemas, add a type property with a `const` and a `default` to each subschema.
When the user switches to another subschema, the `oneOf` renderers write the default value of the new subschema.
It contains the type property, so the subschema is selected again when the renderer is recreated, e.g. when a collapsed array item is expanded.

```ts
const schema = {
  type: 'object',
  properties: {
    addressOrUser: {
      oneOf: [
        {
          title: 'Address',
          type: 'object',
          properties: {
            type: { const: 'address', default: 'address' },
            street: { type: 'string' },
          },
        },
        {
          title: 'User',
          type: 'object',
          properties: {
            type: { const: 'user', default: 'user' },
            name: { type: 'string' },
          },
        },
      ],
    },
  },
};

// Selects the 'User' subschema
const data = { addressOrUser: { type: 'user', name: 'Peter' } };
```

If your subschemas already have an identifying property, configure it via `x-jsf-type-property`:

```ts
const payment = {
  'x-jsf-type-property': 'method',
  oneOf: [
    {
      properties: {
        method: { const: 'card', default: 'card' },
        card: { type: 'string' },
      },
    },
    {
      properties: {
        method: { const: 'transfer', default: 'transfer' },
        iban: { type: 'string' },
      },
    },
  ],
};
```

AJV's strict mode, which is the AJV default, rejects the unknown `x-jsf-type-property` keyword.
If you hand a strict AJV instance to JSON Forms, register it via `ajv.addKeyword('x-jsf-type-property')`.
The AJV instances created via `createAjv` are not strict.

A type property defined only via `const` and `default` is not part of generated UI schemas.
Add a `type`, e.g. `{ type: 'string', const: 'user', default: 'user' }`, to show a control for it.

The `anyOf` renderers keep the data when the user switches between object subschemas, so the type property is not updated.
If the selected `anyOf` subschema must be restored, keep the type property up to date in your application.

The Vue Vanilla `oneOf` renderer now always shows a subschema: the first one if there is no data or the data fits no subschema.
Previously, it showed none if the data fit no subschema, and without data it showed a subschema only if AJV regarded `undefined` as valid for it.
Selecting a subschema without data now writes the default value of the subschema, like the other `oneOf` renderers do.
Previously, only the shown subschema changed.

Without data, the Vue Vuetify `oneOf` select renderer now shows no subschema.
Previously, it showed a subschema without data if AJV regarded `undefined` as valid for it.

#### Customizing the subschema selection

Customize the selection globally via the `Combinators` object of `@jsonforms/core`, before your forms are rendered:

- `Combinators.defaultTypeProperties`: the type properties checked in order if no `x-jsf-type-property` is given (default `['type']`).
- `Combinators.getIndexOfFittingSchema`: returns the index of the subschema fitting the data, or `-1` if none fits.
  The first subschema is selected for `-1` and any other invalid index.
  It defaults to `getCombinatorIndexOfFittingSchema`, which implements the heuristic above.

To restore the AJV based selection, replace `Combinators.getIndexOfFittingSchema`.
It does not receive the AJV instance of the form, so create your own via `createAjv` or use the custom one you hand to JSON Forms.

```ts
import { Combinators, createAjv, Resolve } from '@jsonforms/core';

// configured like the AJV instance JSON Forms creates by default
const ajv = createAjv();

const structuralKeywords = [
  'required',
  'additionalProperties',
  'type',
  'enum',
  'const',
];

Combinators.getIndexOfFittingSchema = ({
  data,
  keyword,
  schema,
  rootSchema,
}) => {
  const subSchemas = schema[keyword] ?? [];
  for (let i = 0; i < subSchemas.length; i++) {
    try {
      let subSchema = subSchemas[i];
      if (subSchema.$ref) {
        subSchema = Resolve.schema(rootSchema, subSchema.$ref, rootSchema);
      }
      const validate = ajv.compile(subSchema);
      validate(data);
      if (
        !validate.errors?.some((error) =>
          structuralKeywords.includes(error.keyword)
        )
      ) {
        return i;
      }
    } catch {
      // the subschema is not self-contained and can't be compiled
    }
  }
  return -1;
};
```

#### Custom renderers

- `indexOfFittingSchema` of `mapStateToOneOfProps`, `mapStateToAnyOfProps` and `mapStateToCombinatorRendererProps` is now always a number: `0` if no subschema fits, instead of `undefined`.
  It is `0` for a combinator without subschemas as well, so check that the subschema exists before accessing it.
  To detect missing data, check `data` (like the Vue Vuetify `oneOf` select renderer) or call `Combinators.getIndexOfFittingSchema` yourself.
- The props of `allOf` renderers no longer contain an `indexOfFittingSchema`, as all subschemas of an `allOf` apply at the same time.
  `mapStateToAllOfProps` and the React `ctxToAllOfProps` return the new `StatePropsOfAllOf`, and the React `withJsonFormsAllOfProps` expects a component with the new `AllOfRendererProps`.
  Replace `StatePropsOfCombinator` and `CombinatorRendererProps` with them in your custom `allOf` renderers.
  The `control` of the Vue `useJsonFormsAllOfControl` composition no longer contains an `indexOfFittingSchema` either.

## Migration to JSON Forms 3.9

### Angular Material detail renderers no longer modify the given UI schema

The Angular Material array layout, object control and list-with-detail renderers modified the detail UI schema given via `options.detail` or the `uischemas` registry in place (see [#2343](https://github.com/eclipsesource/jsonforms/issues/2343)).
They now work on a copy instead.

- Nothing is written into your UI schema anymore, e.g. the `readonly` option. If you read such state back out of your own object, track it yourself.
- The array layout no longer forces the `readonly` option to `false` on the controls of its detail. A `readonly`/`readOnly` option, a `readonly`/`readOnly` config entry and a `readOnly: true` in the JSON schema now take effect for controls inside an array's `options.detail`, so such a field may now be readonly where it previously was not.
- The object control no longer overrides the `type` and `label` of a detail UI schema given via `options.detail` or the `uischemas` registry. If you relied on the previous label, set `label` in your detail UI schema.
- In-place modifications of your UI schema are not picked up anymore. Provide a new UI schema object instead.
- If you subclass `ArrayLayoutRenderer` and override `mapAdditionalProps`, call `super.mapAdditionalProps(props)`. The item props are precalculated there and exposed as `itemProps`; `getProps(index)` returns `undefined` for an out of range index.

### JSON Schema generation supports non-object root values

`generateJsonSchema` now generates a schema matching the root value's actual type. In particular, arrays produce an array schema with an `items` schema, primitives produce their corresponding primitive schema, and `undefined` produces an empty schema.

Previously all root values were handled as objects. For example, `generateJsonSchema([1, 2])` produced an object schema with properties named `"0"` and `"1"`; it now produces an array schema with an integer `items` schema. If you depend on the previous object-shaped output, adapt the generated schema before consuming it.

### Default UI schema generation always returns a layout

`generateDefaultUISchema` previously returned `null` when no UI schema elements could be generated. It now returns an empty layout of the requested type instead.

If you call `generateDefaultUISchema` directly, remove any `null` handling and check the returned layout's `elements` when you need to know whether controls were generated.

### Data update paths treat all segments literally

Data updates (e.g. dispatched `update` actions) previously wrote to the form data via lodash's `set`/`unset`, which interpret bracket notation and array indices in paths.
This corrupted data for property names that look like lodash path syntax, for example numeric property names like `"15"` were turned into array indices and names containing brackets like `"prop[0]"` were split up (see [#2397](https://github.com/eclipsesource/jsonforms/issues/2397) and [#2102](https://github.com/eclipsesource/jsonforms/issues/2102)).

Updates now use the new `setDataAt`/`unsetDataAt` utilities of `@jsonforms/core`, which split paths on `.` and treat every segment as a literal property name, matching how JSON Forms resolves values for display.
When a missing intermediate container is created, the JSON Schema decides whether it becomes an array or an object; without schema type information, a numeric follow-up segment creates an array, as before.

If you dispatch update actions yourself, make sure to use dot-separated paths (e.g. `update('list.0.name', ...)`) instead of lodash bracket syntax (e.g. `update('list[0].name', ...)`), which is no longer interpreted.

### React Material renderers now require Material UI v9

The React Material renderers (`@jsonforms/material-renderers`) were upgraded from Material UI v7 to v9.
When using JSON Forms 3.9, your application now needs to provide `@mui/material` and `@mui/icons-material` in version 9, as well as `@mui/x-date-pickers` in version 9 (previously version 8).

To upgrade your application, follow the official [Material UI upgrade guide](https://mui.com/material-ui/migration/upgrade-to-v9/) and the [MUI X Date Pickers migration guide](https://mui.com/x/migration/migration-pickers-v8/).

Use JSON Forms 3.8 if you need to stay on Material UI v7.

As part of this upgrade, layouts that arrange their children vertically (e.g. `VerticalLayout`, `Group`, `Categorization`) now render a MUI `Stack` instead of a `Grid` container with `direction="column"`, and their children are no longer wrapped in `Grid` items.
If you apply custom styling that relies on the previous `Grid`-based DOM structure of these layouts, verify that it still works as expected.
Furthermore, if you use exported method `renderLayoutElements`, it no longer wraps children in `Grid` items for direction `column`.
This should not affect you except if you explicitly use this method in custom renderers.

### Vue Vuetify renderers now require Vuetify v4

The Vue Vuetify renderers (`@jsonforms/vue-vuetify`) were upgraded from Vuetify 3 to Vuetify 4. When using JSON Forms 3.9, your application now needs to provide `vuetify` in version 4.

To upgrade your application, follow the official [Vuetify upgrade guide](https://vuetifyjs.com/en/getting-started/upgrade-guide/).

Use JSON Forms 3.8 if you need to stay on Vuetify 3.

As part of this upgrade, you may notice several visible changes due to Vuetify 4's updated design specifications:
* Typography has been updated to Material Design 3 (MD3) specifications.
* The grid system is now gap-based.
* The default theme is now `system` instead of `light`.

### Vue keeps the state of a form shallow

`JsonForms` of `@jsonforms/vue` now keeps its state shallow.
Vue no longer makes a proxy for each node of the `schema`, the `uischema`, the `renderers`, the `cells` and the form data, which makes a large form much faster to mount.

The form unwraps a proxy of the `data`, the `schema`, the `uischema` and `ajv` with `toRaw`, and gives the other props to the state as they are.
JSON Forms writes no flag on the objects of the application.
An application that keeps the `renderers`, the `cells` or the `uischemas` out of deep reactive state thus no longer needs `markRaw` for them, and Vue no longer gives the "received a Component that was made a reactive object" warning for a renderer set.
An application that keeps them in `reactive()` state gives a proxy of them to the form.
Use `shallowRef`, `shallowReactive` or `markRaw` for a renderer set, for which Vue gives the warning above.

The form data that a renderer gets is no longer a proxy.
A change of the data thus needs a `dispatch` of an `update` action, which the `useJsonFormsControl` composition and its relatives do for you through `handleChange`.
A custom renderer that writes into the data object directly, for example with a `v-model` on a nested field, must use `handleChange` instead.

### Vue and Vue Vanilla bundles now target ES2021

The ESM and CJS bundles of `@jsonforms/vue` and `@jsonforms/vue-vanilla` are no longer transpiled to ES5 with Babel.
They now target ES2021, like the ESM bundles of `@jsonforms/core` already do, and use syntax such as arrow functions, object spread, optional chaining (`?.`) and nullish coalescing (`??`).

Modern browsers and bundlers support this out of the box.
If your application has to support environments without ES2021 support, configure your bundler to transpile these packages from `node_modules`.

## Migrating to JSON Forms 3.8

### `Translator` type changed from overloaded signatures to a generic conditional type

The `Translator` type was changed to improve compatibility with TypeScript's `strictFunctionTypes` and `strictNullChecks` compiler options (see [#2528](https://github.com/eclipsesource/jsonforms/issues/2528)).

If you were previously assigning a function directly to the `Translator` type, this may no longer compile:

```ts
// No longer compiles
const t: Translator = (id, defaultMessage) => defaultMessage ?? id;
```

Use the new `createTranslator` helper instead:

```ts
import { createTranslator } from '@jsonforms/core';

const t = createTranslator((id, defaultMessage) => defaultMessage ?? id);
```

This also replaces the `as Translator` workaround that was previously needed under strict TypeScript settings.

#### Vue: `Translator` return type in Options API

If you have custom Vue renderers that access a `Translator` via `this` (Options API), the return type may no longer narrow to `string` even when a `defaultMessage` is provided.
This is because Vue's ref unwrapping loses the generic parameter of the new conditional type.

To fix this, use `as string` when you know a default message is always provided:

```ts
// Before (may now return string | undefined)
return this.t(label, label);

// After
return this.t(label, label) as string;
```

This does not affect the Composition API where `Translator` is accessed directly from a `ComputedRef`.

### Angular support now targets Angular 20 to 22

When using JSON Forms 3.8, your Angular application now needs to target Angular 20, 21 or 22.

Use JSON Forms 3.7 if you need to stay on Angular 19.

### Angular renderers use `inject()` instead of constructor injection

All Angular base classes (`JsonFormsAbstractControl`, `LayoutRenderer`, `JsonFormsOutlet`, `JsonForms`) now use Angular's `inject()` function instead of constructor parameter injection.

The `JsonFormsAngularService` is now provided as a `protected` field on `JsonFormsAbstractControl`, so custom control renderers can use `this.jsonFormsService` directly without injecting it themselves.

**Before:**

```ts
@Component({ ... })
export class MyCustomRenderer extends JsonFormsControl {
  constructor(
    private myService: MyService,
    jsonFormsService: JsonFormsAngularService
  ) {
    super(jsonFormsService);
  }
}
```

**After:**

```ts
@Component({ ... })
export class MyCustomRenderer extends JsonFormsControl {
  private myService = inject(MyService);
}
```

If your custom renderer extends `LayoutRenderer`, the same applies.
Remove the constructor parameters for `JsonFormsAngularService` and `ChangeDetectorRef`, as both are now injected by the base class.
The `ChangeDetectorRef` is available as a `protected` field `this.changeDetectionRef` on `LayoutRenderer`.

### Angular material removes hammerjs

The angular material package no longer depends or imports the `hammerjs` package.
`hammerjs` is a deprecated package for touch gesture support that was last updated 10 years ago.
Thus, it is not expected to be in use. However, if you notice sudden failures in reaction to touch gestures, check if you are still using this.

## Migrating to JSON Forms 3.7

### Angular support now targets Angular 19 to 21

When using JSON Forms 3.7, your Angular application now needs to target Angular 19, 20 or 21.

Use JSON Forms 3.6 if you need to stay on Angular 18.

## Migrating to JSON Forms 3.6

### UI schema type changes

The `UISchemaElement` type was renamed to `BaseUISchemaElement` and a new `UISchemaElement` type was introduced, which is a union of all available UI schema types.

The `Condition` type was renamed to `BaseCondition` and a new `Condition` type was introduced, which is a union of all available condition types.

Both unions include their respective base type for backwards compatibility, but if you run into errors, replace `UISchemaElement` with `BaseUISchemaElement`/`Condition` with `BaseCondition` in your code to restore the old behaviour.

## Migrating to JSON Forms 3.5

### Angular support now targets Angular 18 and Angular 19

When using JSON Forms 3.5, your Angular application now needs to target Angular 18 or 19.

Use JSON Forms 3.4 if you need to stay on Angular 17.

## Migrating to JSON Forms 3.3

### Angular support now targets Angular 17 and Angular 18

When using JSON Forms 3.3, your Angular application now needs to target Angular 17 or 18.

Use JSON Forms 3.2 if you need to stay on Angular 16.

## Migrating to JSON Forms 3.2

### React Material Renderers using Outlined Inputs

JSON Forms now uses the `outlined` input variant as the default, aligning with the default style of Material UI since version 5.
If you would like to use the `standard` input variant, as was default in previous versions of JSON Forms, then this can be accomplished using the Material UI `ThemeProvider`:

```ts
import { JsonForms } from '@jsonforms/react';
import { createTheme, ThemeProvider } from '@mui/material/styles';

const theme = createTheme({
  components: {
    MuiFormControl: {
      defaultProps: {
        variant: 'standard',
      },
    },
    MuiTextField: {
      defaultProps: {
        variant: 'standard',
      },
    },
    MuiSelect: {
      defaultProps: {
        variant: 'standard',
      },
    },
  },
});

...

<ThemeProvider theme={theme}>
  <JsonForms {...props} />
</ThemeProvider>;
```

### Angular support now targets Angular 16 and Angular 17

When using JSON Forms 3.2, your Angular application now needs to target Angular 16 or 17.
Some refactorings, especially in Angular Material, were necessary to accomplish this.

Use JSON Forms 3.1 if you need to stay on Angular 14.

> [!NOTE]
> Angular 15 is only supported by the JSON Forms prerelease `3.2.0-alpha.4`.

## Migrating to JSON Forms 3.0

### Additional parameter for testers

Previously the testers had the following interfaces.

```ts
type Tester = (uischema: UISchemaElement, schema: JsonSchema) => boolean;
type RankedTester = (uischema: UISchemaElement, schema: JsonSchema) => number;
```

Testers may be invoked on arbitrary subschemas of the form-wide schema, for example on nested objects or array items.
Therefore JSON Forms was not able to properly run the testers on schemas containing `$ref`s pointing to a parent element.
The workaround for this was to resolve the JSON Schema by hand before handing it over to JSON Forms.
Only the React renderers did this automatically but we removed this functionality, see the next section for more information.

We now added an additional parameter to the testers, the new `TesterContext`.

```ts
interface TesterContext {
  rootSchema: JsonSchema;
  config: any;
}

type Tester = (
  uischema: UISchemaElement,
  schema: JsonSchema,
  context: TesterContext
) => boolean;
type RankedTester = (
  uischema: UISchemaElement,
  schema: JsonSchema,
  context: TesterContext
) => number;
```

This allows the testers to resolve any `$ref` they might encounter in their handed over `schema` by using the context's `rootSchema`.
Therefore the manual resolving of JSON Schemas before handing them over to JSON Forms does not need to be performed in those cases.
In addition, testers can now access the form wide `config`.

### Removal of JSON Schema $Ref Parser

We removed the `json-schema-ref-parser` dependency within the core package.
This change only affects users of the React variant, Vue and Angular users are not affected.

`json-schema-ref-parser` was used to resolve external JSON Schema references.
As a side effect it also resolved 'internal' references and therefore simplified the JSON Schema for JSON Forms' processing.
However that resolving was quite slow, the JSON Schema was mutated in place and `json-schema-ref-parser` brought in Node-only dependencies which needed to be polyfilled.
Also all users of JSON Forms React had to pay the resolving effort, whether they needed it or not.

Most React users should be unaffected by this change and don't need to spend any migration efforts.
However when you relied on the resolving of external JSON Schema references via the `refParserOptions` or use complicated references setups which can't yet be handled by JSON Forms' internal processing, you can resolve the JSON Schema before handing it over to JSON Forms.

To restore the old behavior, you can use `json-schema-ref-parser` or other libraries like `json-refs` to resolve references on your own before passing the schema to JSON Forms.

```ts
import React, { useState } from 'react';
import { JsonForms } from '@jsonforms/react';
import {
  materialCells,
  materialRenderers,
} from '@jsonforms/material-renderers';
import $RefParser from '@apidevtools/json-schema-ref-parser';
import JsonRefs from 'json-refs';

import mySchemaWithReferences from 'myschema.json';

const refParserOptions = {
  dereference: {
    circular: false,
  },
};

function App() {
  const [data, setData] = useState(initialData);
  const [resolvedSchema, setSchema] = useState();

  useEffect(() => {
    $RefParser
      .dereference(mySchemaWithReferences)
      .then((res) => setSchema(res.$schema));
    // or
    JsonRefs.resolveRefs(mySchemaWithReferences).then((res) =>
      setSchema(res.resolved)
    );
  }, []);

  if (resolvedSchema === undefined) {
    return <div> Loading... </div>;
  }

  return (
    <JsonForms
      schema={resolvedSchema}
      uischema={uischema}
      data={data}
      renderers={materialRenderers}
      cells={materialCells}
      onChange={({ data, _errors }) => setData(data)}
    />
  );
}
```

For more information have a look at our [ref-resolving](https://jsonforms.io/docs/ref-resolving) docs page.

### Update to Material UI v5 in React Material

Material UI was updated from version 4 to version 5 which introduced a lot of breaking changes.
To update your application see the official Material UI [migration guide](https://mui.com/guides/migration-v4/).

### Removal of React Material extended renderer set

Previously we maintained a separate 'extended' renderer set to not force all consumers of JSON Forms to consume the Material UI lab dependency.
With the update to Material UI v5 the lab dependency became more important as it also contains all date and time pickers.
Therefore we now require the lab dependency and removed the no longer needed extended renderer set.

If you consumed the extended renderer set then just revert to the normal renderer set.
There should not be any behavior changes.

### Removal of Class Components in React Material

All React Material class components were refactored to functional components.
Please check whether you extended any of our base renderers in your adaptation.

### Scopable interface change

The `scope` attribute in `Scopable` is now optional.
Use `Scoped` instead for non optional scopes.
The utility function `fromScopable` was renamed to `fromScoped` accordingly.

### Localization of Date Picker in Angular Material

Date Picker in Angular Material will use the global configuration of your Angular Material application.

### React prop mapping functions

Renamed `ctxToJsonFormsDispatchProps` to `ctxToJsonFormsRendererProps` in order to better reflect the function's purpose.

## Migrating to JSON Forms 2.5

### JsonForms Component for Angular

The JsonFormsAngularService is not provided in the root anymore.
To keep the old behavior, you need to provide it manually in the module.

The preferred way is using the new JsonForms Component though.
This component wraps the service and allows the user to interact with it using databinding.

Example:

```ts
import { Component } from '@angular/core';
import { angularMaterialRenderers } from '../../src/index';
export const schema = {
  type: 'object',
  properties: {
    name: {
      type: 'string',
    },
  },
  required: ['name'],
};
export const data = { name: 'Send email to Adrian' };

@Component({
  selector: 'app-root',
  template: `
    <div>Data: {{ data | json }}</div>
    <jsonforms
      [data]="data"
      [schema]="schema"
      [renderers]="renderers"
      (dataChange)="onDataChange($event)"
    ></jsonforms>
  `,
})
export class AppComponent {
  readonly renderers = angularMaterialRenderers;
  data: any;
  onDataChange(data: any) {
    this.data = data;
  }
}
```

### Removal of React Redux integration

In version 2.5 we made the `redux` dependency within the `react` package optional.
Users of the JSON Forms React standalone version (i.e. without Redux) don't need to change anything.
In contrary you no longer need to install 'redux' and 'react-redux' to use JSON Forms.

Users of the JSON Forms Redux variant need to perform some changes.

Basically there are two different approaches:

1. Migrate your app to the standalone variant
2. Keep using the Redux variant of JSON Forms

Below you can find some guidance about each approach.

In any case, users of the vanilla renderers need to migrate style definitions.
Providing style classes via the redux context is no longer supported even when using the redux fallback.
For more information see the [vanilla renderer style guide](./packages/vanilla/Styles.md).

#### Case 1: Migrate to the standalone variant (recommended)

The standalone JSON Forms variant is the new default and the main focus for new features and bug fixes.
We definitely recommend migrating to this version as soon as possible.
All current Redux functionally can also be achieved with the standalone version.

##### Example 1: Init action

Previously the store was initialized like this:

```ts
const store = createStore(combineReducers({ jsonforms: jsonformsReducer() }), {
  jsonforms: {
    cells: materialCells,
    renderers: materialRenderers,
  },
});
store.dispatch(Actions.init(data, schema, uischema));
return (
  <Provider store={store}>
    <JsonFormsReduxContext>
      <JsonFormsDispatch />
    </JsonFormsReduxContext>
  </Provider>
);
```

Instead of creating a store and passing the required information to that store, we rather pass it directly to the `<JsonForms .../>` component:

```ts
return (
  <JsonForms
    schema={schema}
    uischema={uischema}
    data={data}
    renderers={materialRenderers}
    cells={materialCells}
  />
);
```

##### Example 2: Register a custom renderer

Another commonly used action is the 'register renderer' action.

With Redux this could look like this:

```ts
store.dispatch(Actions.registerRenderer(customControlTester, CustomControl));
```

Within the standalone version, the renderer can just be provided to the `<JsonForms .../>` element like this:

```ts
const renderers = [
  ...materialRenderers,
  // register custom renderer
  { tester: customControlTester, renderer: CustomControl },
];

const MyApp = () => (
  <JsonForms
    // other necessary declarations go here...
    renderers={renderers}
  />
);
```

##### Example 3: Listen to data and validation changes

The `JsonForms` component offers to register a listener which is notified whenever `data` and `errors` changes:

```ts
const MyApp = () => {
  const [data, setData] = useState();
  return (
    <JsonForms
      data={data}
      // other necessary declarations go here...
      onChange={({ data, errors }) => setData(data)}
    />
  );
};
```

#### Case 2: Use the Redux fallback

If you want to keep using the Redux variant of JSON Forms for now (which is not recommended), you have to change a few import paths.

The new imports are available at `@jsonforms/react/lib/redux`, i.e.

```ts
import {
  jsonformsReducer,
  JsonFormsReduxProvider,
} from '@jsonforms/react/lib/redux';
```

## Migrating from JSON Forms 1.x (AngularJS 1.x)

The complexity of the migration of an existing JSON Forms 1.x application, which is based on AngularJS, to JSON Forms 2.x depends on the feature set you use.

### Architectural changes in JSON Forms 2.x

There are two big changes between JSON Forms 1 and JSON Forms 2 you need to understand when migrating your existing application.

1. JSON Forms 2.x does not rely on any specific UI framework [or library].
   The `2.0.0` initial release featured renderers based on [React](https://reactjs.org).
   An [Angular](https://angular.io) based renderer set was released with `2.1.0`.

2. Since JSON Forms 2.x maintains its internal state via [redux](https://redux.js.org/), you will need to add it as a dependency to your application.

### Steps for upgrading your application to JSON Forms 2.x

#### Step 1: Update your UI schemata

There is only one minor change in the UI schemata.
The UI Schema for controls was simplified and the bulky `ref` object inside `scope` was removed.

Instead of:

```ts
const uischema = {
  type: 'Control',
  scope: {
    $ref: '#/properties/name',
  },
};
```

simply write:

```ts
const uischema = {
  type: 'Control',
  scope: '#/properties/name',
};
```

Otherwise the UI schema remains unchanged and works like in JSON Forms 1.x.

#### Step 2: Use JSON Forms 2.x in your application

As JSON Forms 2 does not rely on any specific UI framework or library you can choose which renderer set you want to use.
The React Material renderer set is the most polished one at the moment, followed by Angular Material and the Vanilla renderer sets.

##### Use with React

Please refer to the React [tutorial](http://jsonforms.io/docs/tutorial).

#### Step 3: Migrate Custom Renderers

Any custom renderer needs to be refactored to conform to the new custom renderer style in JSON Forms 2.x.
You can find instructions how to implement Custom controls based on React [here](http://jsonforms.io/docs/custom-renderers).
While you need to change a lot except for the template, the good news it that writing custom renderers became much simpler in JSON Forms 2 since the framework will trigger rendering and re-rendering in case of changes to the data or other state.
In many cases this means you will be able to streamline your code for custom renderers significantly.
