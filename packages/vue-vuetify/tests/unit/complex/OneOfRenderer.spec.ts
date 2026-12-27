import { describe, it, expect, beforeEach } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { nextTick } from 'vue';
import {
  clearAllIds,
  createAjv,
  createTranslator,
  type JsonSchema,
} from '@jsonforms/core';
import OneOfControlRenderer from '../../../src/complex/OneOfRenderer.vue';
import { entry as oneOfControlRendererEntry } from '../../../src/complex/OneOfRenderer.entry';
import { mountJsonForms } from '../util';

describe('OneOfRenderer.vue', () => {
  const renderers = [oneOfControlRendererEntry];

  const data: unknown[] = [[{ name: 'foo', done: false }]];
  const schema = {
    oneOf: [
      {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            done: { type: 'boolean' },
          },
        },
      },
      {
        type: 'object',
        properties: {
          name: { type: 'string' },
          done: { type: 'boolean' },
        },
      },
    ],
  };
  const uischema = {
    type: 'Control',
    scope: '#',
  };

  let wrapper: ReturnType<typeof mountJsonForms>;

  beforeEach(() => {
    // clear all ids to guarantee that the snapshots will always be generated with the same ids
    clearAllIds();
    wrapper = mountJsonForms(data, schema, renderers, uischema, undefined, {
      translate: createTranslator((id, defaultMessage) => {
        if (id.endsWith('clearDialogAccept')) {
          return 'Do the clear!';
        }
        return defaultMessage;
      }),
    });
  });

  it('check if child OneOfControl exists', () => {
    expect(wrapper.getComponent(OneOfControlRenderer));
  });

  it('respects translations', async () => {
    // trigger the selection change
    wrapper.getComponent(OneOfControlRenderer).vm.handleSelectChange(0);
    // wait until the dialog is rendered
    await wrapper.vm.$nextTick();
    // dialog is rendered in document outside of the wrapper
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();

    // search for text in children of the add buton
    let found = false;
    document
      .querySelector('[data-testid="clear-dialog-accept"]')
      ?.querySelectorAll('*')
      .forEach((el) => {
        if (el.textContent?.includes('Do the clear!')) {
          found = true;
        }
      });
    expect(found).toBeTruthy();

    // Cleanup: Close the dialog and flush pending Vuetify animations
    // to prevent JSDOM from throwing an error during teardown.
    wrapper.getComponent(OneOfControlRenderer).vm.cancel();
    await wrapper.vm.$nextTick();
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });

  it('should render component and match snapshot', () => {
    expect(wrapper.html()).toMatchSnapshot();
  });
});

describe('OneOfRenderer.vue initial selection', () => {
  const renderers = [oneOfControlRendererEntry];

  const schema: JsonSchema = {
    'x-jsf-type-property': 'variant',
    oneOf: [
      {
        title: 'Variant A',
        type: 'object',
        properties: {
          variant: { const: 'a' },
          a: { type: 'string' },
        },
      },
      {
        title: 'Variant B',
        type: 'object',
        properties: {
          variant: { const: 'b' },
          b: { type: 'string' },
        },
      },
    ],
  };
  const uischema = {
    type: 'Control',
    scope: '#',
  };

  beforeEach(() => {
    clearAllIds();
  });

  it('selects the subschema identified by the type property', () => {
    const wrapper = mountJsonForms(
      { variant: 'b', b: 'b' },
      schema,
      renderers,
      uischema,
    );
    expect(wrapper.getComponent(OneOfControlRenderer).vm.selectedIndex).toBe(
      1,
    );
  });

  it('selects the first subschema if no subschema is identified', () => {
    const wrapper = mountJsonForms({ b: 'b' }, schema, renderers, uischema);
    expect(wrapper.getComponent(OneOfControlRenderer).vm.selectedIndex).toBe(
      0,
    );
  });

  it('selects no subschema without data', () => {
    const wrapper = mountJsonForms(undefined, schema, renderers, uischema);
    expect(
      wrapper.getComponent(OneOfControlRenderer).vm.selectedIndex,
    ).toBeNull();
  });

  it('renders without subschemas', () => {
    // an empty oneOf is an invalid schema, so AJV must not validate the schema
    const wrapper = mountJsonForms(
      { a: 'a' },
      { oneOf: [] },
      renderers,
      uischema,
      undefined,
      undefined,
      createAjv({ validateSchema: false }),
    );
    expect(wrapper.getComponent(OneOfControlRenderer).exists()).toBe(true);
  });
});

describe('OneOfRenderer.vue subschema switching', () => {
  const renderers = [oneOfControlRendererEntry];

  const schema: JsonSchema = {
    'x-jsf-type-property': 'variant',
    oneOf: [
      {
        title: 'Variant A',
        type: 'object',
        properties: {
          variant: { const: 'a', default: 'a' },
          a: { type: 'string' },
        },
      },
      {
        title: 'Variant B',
        type: 'object',
        properties: {
          variant: { const: 'b', default: 'b' },
          b: { type: 'string' },
        },
      },
    ],
  };
  const uischema = {
    type: 'Control',
    scope: '#',
  };

  beforeEach(() => {
    clearAllIds();
  });

  it('selects the subschema again after switching to it and remounting', async () => {
    const wrapper = mountJsonForms(
      { variant: 'a', a: 'a' },
      schema,
      renderers,
      uischema,
    );
    const renderer = wrapper.getComponent(OneOfControlRenderer);
    expect(renderer.vm.selectedIndex).toBe(0);

    // select the second subschema and confirm the dialog
    renderer.vm.handleSelectChange(1);
    await nextTick();
    ((renderer.vm.$refs.confirm as any).$el as HTMLElement).click();
    await flushPromises();

    // the default value of the selected subschema contains its type property
    expect(renderer.vm.selectedIndex).toBe(1);
    const data = wrapper.vm.event.data;
    expect(data).toEqual({ variant: 'b' });

    // flush pending Vuetify animations to prevent JSDOM errors during teardown
    await new Promise((resolve) => requestAnimationFrame(resolve));
    wrapper.unmount();

    const remounted = mountJsonForms(data, schema, renderers, uischema);
    expect(
      remounted.getComponent(OneOfControlRenderer).vm.selectedIndex,
    ).toBe(1);
    remounted.unmount();
  });
});
