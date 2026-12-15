import { describe, it, expect, beforeEach } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { clearAllIds, type JsonSchema } from '@jsonforms/core';
import OneOfTabRenderer from '../../../src/complex/OneOfTabRenderer.vue';
import { entry as oneOfTabRendererEntry } from '../../../src/complex/OneOfTabRenderer.entry';
import { mountJsonForms } from '../util';

describe('OneOfTabRenderer.vue', () => {
  const renderers = [oneOfTabRendererEntry];

  const schema: JsonSchema = {
    oneOf: [
      {
        title: 'Variant A',
        type: 'object',
        properties: {
          type: { const: 'a', default: 'a' },
          a: { type: 'string' },
        },
      },
      {
        title: 'Variant B',
        type: 'object',
        properties: {
          type: { const: 'b', default: 'b' },
          b: { type: 'string' },
        },
      },
    ],
  };
  const uischema = {
    type: 'Control',
    scope: '#',
    options: { variant: 'tab' },
  };

  beforeEach(() => {
    clearAllIds();
  });

  it('selects the tab identified by the type property', () => {
    const wrapper = mountJsonForms(
      { type: 'b', b: 'b' },
      schema,
      renderers,
      uischema,
    );
    expect(wrapper.getComponent(OneOfTabRenderer).vm.selectedIndex).toBe(1);
    wrapper.unmount();
  });

  it('selects the tab again after switching to it and remounting', async () => {
    const wrapper = mountJsonForms(
      { type: 'a', a: 'a' },
      schema,
      renderers,
      uischema,
    );
    const renderer = wrapper.getComponent(OneOfTabRenderer);
    expect(renderer.vm.selectedIndex).toBe(0);

    // click the second tab and confirm the dialog
    await wrapper.findAll('.v-tab')[1].trigger('click');
    ((renderer.vm.$refs.confirm as any).$el as HTMLElement).click();
    await flushPromises();

    // the default value of the selected subschema contains its type property
    expect(renderer.vm.selectedIndex).toBe(1);
    const data = wrapper.vm.event.data;
    expect(data).toEqual({ type: 'b' });

    // flush pending Vuetify animations to prevent JSDOM errors during teardown
    await new Promise((resolve) => requestAnimationFrame(resolve));
    wrapper.unmount();

    const remounted = mountJsonForms(data, schema, renderers, uischema);
    expect(remounted.getComponent(OneOfTabRenderer).vm.selectedIndex).toBe(1);
    remounted.unmount();
  });
});
