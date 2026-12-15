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

import React from 'react';
import Enzyme, { mount } from 'enzyme';
import { act } from 'react-dom/test-utils';
import Adapter from '@wojtekmaj/enzyme-adapter-react-17';
import {
  AllOfRendererProps,
  CellProps,
  ControlProps,
  DispatchPropsOfMultiEnumControl,
  JsonSchema,
  NOT_APPLICABLE,
  OwnPropsOfEnum,
  rankWith,
  StatePropsOfControlWithDetail,
} from '@jsonforms/core';

import { JsonForms } from '../src/JsonForms';
import {
  withJsonFormsAllOfProps,
  withJsonFormsDetailProps,
  withJsonFormsEnumCellProps,
  withJsonFormsEnumProps,
  withJsonFormsMultiEnumProps,
} from '../src/JsonFormsContext';

Enzyme.configure({ adapter: new Adapter() });

test('withJsonFormsEnumProps - constant: should supply control and enum props', () => {
  const MockEnumControlUnwrapped = (_: ControlProps & OwnPropsOfEnum) => {
    return <></>;
  };

  const MockEnumControl = withJsonFormsEnumProps(MockEnumControlUnwrapped);

  const schema = {
    type: 'object',
    properties: {
      name: {
        const: 'Cambodia',
      },
    },
    required: ['country'],
  };

  const renderers = [
    {
      tester: rankWith(1, () => true),
      renderer: MockEnumControl,
    },
  ];

  const uischema = {
    type: 'Control',
    scope: '#/properties/name',
  };

  const wrapper = mount(
    <JsonForms
      data={{}}
      schema={schema}
      uischema={uischema}
      renderers={renderers}
    />
  );
  const mockEnumControlUnwrappedProps = wrapper
    .find(MockEnumControlUnwrapped)
    .props();

  expect(mockEnumControlUnwrappedProps.uischema).toEqual(uischema);
  expect(mockEnumControlUnwrappedProps.schema).toEqual(schema.properties.name);
  expect(mockEnumControlUnwrappedProps.path).toEqual('name');
  expect(mockEnumControlUnwrappedProps.id).toEqual('#/properties/name');
  expect(mockEnumControlUnwrappedProps.options).toEqual([
    { value: 'Cambodia', label: 'Cambodia' },
  ]);
});

test('withJsonFormsEnumProps - enum: should supply control and enum props', () => {
  const MockEnumControlUnwrapped = (_: ControlProps & OwnPropsOfEnum) => {
    return <></>;
  };

  const MockEnumControl = withJsonFormsEnumProps(MockEnumControlUnwrapped);

  const schema = {
    type: 'object',
    properties: {
      color: {
        type: 'string',
        enum: ['red', 'amber', 'green', null],
      },
    },
    required: ['color'],
  };

  const renderers = [
    {
      tester: rankWith(1, () => true),
      renderer: MockEnumControl,
    },
  ];

  const uischema = {
    type: 'Control',
    scope: '#/properties/color',
  };

  const wrapper = mount(
    <JsonForms
      data={{}}
      schema={schema}
      uischema={uischema}
      renderers={renderers}
    />
  );
  const mockEnumControlUnwrappedProps = wrapper
    .find(MockEnumControlUnwrapped)
    .props();
  expect(mockEnumControlUnwrappedProps.uischema).toEqual(uischema);
  expect(mockEnumControlUnwrappedProps.schema).toEqual(schema.properties.color);
  expect(mockEnumControlUnwrappedProps.path).toEqual('color');
  expect(mockEnumControlUnwrappedProps.id).toEqual('#/properties/color');
  expect(mockEnumControlUnwrappedProps.options).toEqual([
    { value: 'red', label: 'red' },
    { value: 'amber', label: 'amber' },
    { value: 'green', label: 'green' },
    { value: null, label: 'null' },
  ]);
});

test('withJsonFormsMultiEnumProps - should update options when an externally supplied options own prop changes after mount', () => {
  let setExternalOptions: (options: OwnPropsOfEnum['options']) => void;

  const MockMultiEnumControlUnwrapped = (
    _: ControlProps & OwnPropsOfEnum & DispatchPropsOfMultiEnumControl
  ) => {
    return <></>;
  };

  const MockMultiEnumControl = withJsonFormsMultiEnumProps(
    MockMultiEnumControlUnwrapped
  );

  const ExternalOptionsProvider = (ownProps: any) => {
    const [options, setOptions] = React.useState<OwnPropsOfEnum['options']>([
      { value: 'red', label: 'Red' },
    ]);
    React.useEffect(() => {
      setExternalOptions = setOptions;
    }, []);
    return <MockMultiEnumControl {...ownProps} options={options} />;
  };

  const schema = {
    type: 'object',
    properties: {
      colors: {
        type: 'array',
        items: {
          type: 'string',
          oneOf: [
            { const: 'red', title: 'Schema Red' },
            { const: 'green', title: 'Schema Green' },
            { const: 'blue', title: 'Schema Blue' },
          ],
        },
      },
    },
  };

  const renderers = [
    {
      tester: rankWith(1, () => true),
      renderer: ExternalOptionsProvider,
    },
  ];

  const uischema = {
    type: 'Control',
    scope: '#/properties/colors',
  };

  const wrapper = mount(
    <JsonForms
      data={{}}
      schema={schema}
      uischema={uischema}
      renderers={renderers}
    />
  );

  expect(wrapper.find(MockMultiEnumControlUnwrapped).props().options).toEqual([
    { value: 'red', label: 'Red' },
  ]);

  act(() => {
    setExternalOptions([
      { value: 'red', label: 'Red' },
      { value: 'green', label: 'Green' },
    ]);
  });
  wrapper.update();

  expect(wrapper.find(MockMultiEnumControlUnwrapped).props().options).toEqual([
    { value: 'red', label: 'Red' },
    { value: 'green', label: 'Green' },
  ]);
});

test('withJsonFormsEnumCellProps - constant: should supply control and enum props', () => {
  const MockEnumCellUnwrapped = (_: CellProps & OwnPropsOfEnum) => {
    return <></>;
  };

  const MockEnumControl = withJsonFormsEnumCellProps(MockEnumCellUnwrapped);

  const schema = {
    const: 'Cambodia',
  };

  const renderers = [
    {
      tester: rankWith(1, () => true),
      renderer: MockEnumControl,
    },
  ];

  const uischema = {
    type: 'Control',
    scope: '#/properties/name',
  };

  const wrapper = mount(
    <JsonForms
      data={{}}
      schema={schema}
      uischema={uischema}
      renderers={renderers}
    />
  );
  const mockEnumControlUnwrappedProps = wrapper
    .find(MockEnumCellUnwrapped)
    .props();

  expect(mockEnumControlUnwrappedProps.uischema).toEqual(uischema);
  expect(mockEnumControlUnwrappedProps.schema).toEqual(schema);
  expect(mockEnumControlUnwrappedProps.options).toEqual([
    { label: 'Cambodia', value: 'Cambodia' },
  ]);
});

test('withJsonFormsEnumCellProps - enum: should supply control and enum props', () => {
  const MockEnumCellUnwrapped = (_: CellProps & OwnPropsOfEnum) => {
    return <></>;
  };

  const MockEnumControl = withJsonFormsEnumCellProps(MockEnumCellUnwrapped);

  const schema = {
    type: 'string',
    enum: ['red', 'amber', 'green', null],
  };

  const renderers = [
    {
      tester: rankWith(1, () => true),
      renderer: MockEnumControl,
    },
  ];

  const uischema = {
    type: 'Control',
    scope: '#/properties/color',
  };

  const wrapper = mount(
    <JsonForms
      data={{}}
      schema={schema}
      uischema={uischema}
      renderers={renderers}
    />
  );
  const mockEnumControlUnwrappedProps = wrapper
    .find(MockEnumCellUnwrapped)
    .props();
  expect(mockEnumControlUnwrappedProps.uischema).toEqual(uischema);
  expect(mockEnumControlUnwrappedProps.schema).toEqual(schema);
  expect(mockEnumControlUnwrappedProps.options).toEqual([
    { value: 'red', label: 'red' },
    { value: 'amber', label: 'amber' },
    { value: 'green', label: 'green' },
    { value: null, label: 'null' },
  ]);
});

test('withJsonFormsDetailProps - should use uischemas props', () => {
  const MockUISchemas = (_: StatePropsOfControlWithDetail) => {
    return <></>;
  };

  const MockBasicRenderer = withJsonFormsDetailProps(MockUISchemas);

  const schema = {
    type: 'object',
    properties: {
      foo: {
        type: 'string',
      },
      bar: {
        type: 'number',
      },
    },
  };

  const renderers = [
    {
      tester: rankWith(1, () => true),
      renderer: MockBasicRenderer,
    },
  ];

  const uischemas = [
    {
      tester: (_jsonSchema: JsonSchema, schemaPath: string) => {
        return schemaPath === '#/properties/color' ? 2 : NOT_APPLICABLE;
      },
      uischema: {
        type: 'HorizontalLayout',
        elements: [
          {
            type: 'Control',
            scope: '#/properties/foo',
          },
          {
            type: 'Control',
            scope: '#/properties/bar',
          },
        ],
      },
    },
  ];

  const uischema = {
    type: 'Control',
    scope: '#',
  };

  const wrapper = mount(
    <JsonForms
      data={{}}
      schema={schema}
      uischema={uischema}
      renderers={renderers}
      uischemas={uischemas}
    />
  );
  const mockUISchemasProps = wrapper.find(MockUISchemas).props();
  expect(mockUISchemasProps.uischema).toEqual(uischema);
  expect(mockUISchemasProps.schema).toEqual(schema);
  expect(mockUISchemasProps.uischemas).toEqual(uischemas);
});

test('withJsonFormsDetailProps - should update uischemas after change', () => {
  const MockUISchemas = (_: StatePropsOfControlWithDetail) => {
    return <></>;
  };

  const MockBasicRenderer = withJsonFormsDetailProps(MockUISchemas);

  const schema = {
    type: 'object',
    properties: {
      foo: {
        type: 'string',
      },
      bar: {
        type: 'number',
      },
    },
  };

  const renderers = [
    {
      tester: rankWith(1, () => true),
      renderer: MockBasicRenderer,
    },
  ];

  const newUischemas = [
    {
      tester: (_jsonSchema: JsonSchema, schemaPath: string) => {
        return schemaPath === '#/properties/color' ? 2 : NOT_APPLICABLE;
      },
      uischema: {
        type: 'HorizontalLayout',
        elements: [
          {
            type: 'Control',
            scope: '#/properties/foo',
          },
          {
            type: 'Control',
            scope: '#/properties/bar',
          },
        ],
      },
    },
  ];

  const uischema = {
    type: 'Control',
    scope: '#',
  };

  const wrapper = mount(
    <JsonForms
      data={{}}
      schema={schema}
      uischema={uischema}
      renderers={renderers}
    />
  );

  wrapper.setProps({ uischemas: newUischemas });
  wrapper.update();
  const mockUISchemasProps = wrapper.find(MockUISchemas).props();
  expect(mockUISchemasProps.uischemas).toEqual(newUischemas);
});

const allOfSchema = {
  type: 'object',
  properties: {
    foo: {
      allOf: [{ type: 'string' }, { minLength: 2 }],
    },
  },
};

const allOfUISchema = {
  type: 'Control',
  scope: '#/properties/foo',
};

test('withJsonFormsAllOfProps - should supply allOf props without indexOfFittingSchema', () => {
  const MockAllOf = (_: AllOfRendererProps) => {
    return <></>;
  };

  const renderers = [
    {
      tester: rankWith(1, () => true),
      renderer: withJsonFormsAllOfProps(MockAllOf),
    },
  ];

  const wrapper = mount(
    <JsonForms
      data={{ foo: 'bar' }}
      schema={allOfSchema}
      uischema={allOfUISchema}
      renderers={renderers}
    />
  );
  const props = wrapper.find(MockAllOf).props();
  expect(props.path).toBe('foo');
  expect(props.data).toBe('bar');
  expect(props.schema).toEqual(allOfSchema.properties.foo);
  expect(props.rootSchema).toEqual(allOfSchema);
  expect(props).not.toHaveProperty('indexOfFittingSchema');
});

test('withJsonFormsAllOfProps - should infer the props of inline components', () => {
  // This test fails to compile if the props of the inline component can not be inferred
  const MockAllOfRenderer = withJsonFormsAllOfProps((props) => (
    <div className='allOf'>
      {props.path}: {props.schema.allOf.length}
    </div>
  ));

  const renderers = [
    {
      tester: rankWith(1, () => true),
      renderer: MockAllOfRenderer,
    },
  ];

  const wrapper = mount(
    <JsonForms
      data={{ foo: 'bar' }}
      schema={allOfSchema}
      uischema={allOfUISchema}
      renderers={renderers}
    />
  );
  expect(wrapper.find('.allOf').text()).toBe('foo: 2');
});
