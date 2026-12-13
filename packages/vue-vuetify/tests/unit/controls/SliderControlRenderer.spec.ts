import type { ControlElement, JsonSchema } from '@jsonforms/core';
import { JsonForms } from '@jsonforms/vue';
import { flushPromises, mount } from '@vue/test-utils';
import { markRaw } from 'vue';
import { createVuetify } from 'vuetify';
import { VNumberInput, VSlider } from 'vuetify/components';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { entry } from '../../../src/controls/SliderControlRenderer.entry';

const uischema: ControlElement = {
  type: 'Control',
  scope: '#',
  options: { slider: true },
};

const mountSlider = (
  schema: JsonSchema,
  data: number | undefined,
  options: ControlElement['options'] = {}
) =>
  mount(JsonForms, {
    props: {
      schema,
      uischema: { ...uischema, options: { ...uischema.options, ...options } },
      data,
      renderers: markRaw([entry]),
    },
    global: { plugins: [createVuetify()] },
  });

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

afterEach(() => vi.unstubAllGlobals());

it('selects zero-based multiples when both bounds are off-grid', async () => {
  const form = mountSlider(
    { type: 'integer', minimum: 1, maximum: 9, multipleOf: 2, default: 2 },
    2
  );
  try {
    await flushPromises();
    const slider = form.getComponent(VSlider);
    expect(slider.props()).toMatchObject({
      min: 2,
      max: 8,
      step: 2,
      modelValue: 2,
    });
    const thumb = form.get('[role="slider"]');

    await thumb.trigger('keydown', { key: 'ArrowRight' });
    await flushPromises();
    expect(form.emitted('change')).toContainEqual([{ data: 4, errors: [] }]);

    await thumb.trigger('keydown', { key: 'End' });
    await flushPromises();
    expect(form.emitted('change')).toContainEqual([{ data: 8, errors: [] }]);
  } finally {
    form.unmount();
  }
});

it('preserves imported data and rejects changes outside exclusive decimal bounds', async () => {
  const form = mountSlider(
    {
      type: 'number',
      minimum: -0.5,
      maximum: 0.5,
      exclusiveMinimum: -0.4,
      exclusiveMaximum: 0.4,
      multipleOf: 0.2,
      default: 0,
    },
    0.1
  );
  try {
    await flushPromises();
    const slider = form.getComponent(VSlider);
    expect(slider.props()).toMatchObject({
      min: -0.2,
      max: 0.2,
      step: 0.2,
      modelValue: 0.2,
    });
    const initial = (form.emitted('change') ?? []).map((args) => args[0]);
    expect(initial).toEqual([expect.objectContaining({ data: 0.1 })]);

    slider.vm.$emit('update:modelValue', -0.4);
    await flushPromises();
    expect((form.emitted('change') ?? []).map((args) => args[0])).toEqual(
      initial
    );

    slider.vm.$emit('update:modelValue', -0.2);
    await flushPromises();
    expect(form.emitted('change')).toContainEqual([{ data: -0.2, errors: [] }]);
  } finally {
    form.unmount();
  }
});

it('keeps authored widget options from lifting readonly or unusable state', async () => {
  const grid = {
    type: 'number',
    minimum: 1,
    maximum: 1.5,
    multipleOf: 2,
    default: 1,
  };
  const vuetify = { 'v-slider': { disabled: false, readonly: false } };
  const unusable = mountSlider(grid, 1, { vuetify });
  const readonly = mountSlider({ ...grid, maximum: 10 }, 2, {
    readonly: true,
    vuetify,
  });
  try {
    await flushPromises();
    expect(unusable.getComponent(VSlider).props('disabled')).toBe(true);
    expect(unusable.text()).toContain('No selectable values in this range');
    expect(readonly.get('[role="slider"]').attributes('aria-readonly')).toBe(
      'true'
    );
  } finally {
    unusable.unmount();
    readonly.unmount();
  }
});

it('presents the default position as unset until the user edits it', async () => {
  const form = mountSlider(
    { type: 'integer', minimum: 1, maximum: 9, multipleOf: 2, default: 2 },
    undefined
  );
  try {
    await flushPromises();
    const thumb = form.get('[role="slider"]');
    expect(thumb.attributes('aria-valuenow')).toBe('2');
    expect(thumb.attributes('aria-valuetext')).toBe('Not set');
    expect(form.text()).toContain('Not set');
    expect(
      (form.emitted('change') ?? []).some(
        ([event]) => (event as { data?: unknown }).data !== undefined
      )
    ).toBe(false);
  } finally {
    form.unmount();
  }
});

it('uses numeric editing when conversion loses a digit at a selectable endpoint', async () => {
  const form = mountSlider(
    {
      type: 'number',
      minimum: 0.10000000000000002,
      maximum: 0.10000000000000006,
      multipleOf: 1.3e-17,
      default: 0.10000000000000002,
    },
    undefined
  );
  try {
    await flushPromises();
    expect(form.findComponent(VSlider).exists()).toBe(false);
    expect(form.findComponent(VNumberInput).exists()).toBe(true);
  } finally {
    form.unmount();
  }
});

it('anchors fallback steps at a fractional minimum and preserves in-bounds data', async () => {
  const form = mountSlider(
    { type: 'number', minimum: 0.1, maximum: 2.9, default: 0.1 },
    0.5
  );
  try {
    await flushPromises();
    expect(form.getComponent(VSlider).props()).toMatchObject({
      min: 0.1,
      max: 2.1,
      step: 1,
    });
    expect(form.emitted('change')).toEqual([[{ data: 0.5, errors: [] }]]);
    expect(form.text()).not.toContain('Invalid value');
  } finally {
    form.unmount();
  }
});

it('uses numeric editing for precision loss inside a grid with exact endpoints', async () => {
  const form = mountSlider(
    {
      type: 'number',
      minimum: 0,
      maximum: 600000000000,
      multipleOf: 0.0003,
      default: 0,
    },
    567355943585.8864
  );
  try {
    await flushPromises();
    expect(form.findComponent(VSlider).exists()).toBe(false);
    const editor = form.getComponent(VNumberInput);
    expect(editor.props('modelValue')).toBe(567355943585.8864);
    editor.vm.$emit('update:modelValue', 0);
    await flushPromises();
    expect(form.emitted('change')).toContainEqual([{ data: 0, errors: [] }]);
  } finally {
    form.unmount();
  }
});

it.each([undefined, 1])(
  'explicitly commits the sole selectable value from %s',
  async (data) => {
    const form = mountSlider(
      { type: 'number', minimum: 1, maximum: 2, multipleOf: 2, default: 2 },
      data
    );
    try {
      await flushPromises();
      const initial = form.emitted('change') ?? [];
      expect(
        initial.map(([event]) => (event as { data: unknown }).data)
      ).toEqual([data]);
      const button = form.get('button');
      expect(button.text()).toBe('Set to 2');
      await button.trigger('click');
      await flushPromises();
      expect(form.emitted('change')).toContainEqual([{ data: 2, errors: [] }]);
    } finally {
      form.unmount();
    }
  }
);

it('allows the fractional minimum to be committed when it is the sole position', async () => {
  const form = mountSlider(
    { type: 'number', minimum: 0.1, maximum: 0.9, default: 0.1 },
    undefined
  );
  try {
    await flushPromises();
    const button = form.get('button');
    expect(button.text()).toBe('Set to 0.1');
    await button.trigger('click');
    await flushPromises();
    expect(form.emitted('change')).toContainEqual([{ data: 0.1, errors: [] }]);
  } finally {
    form.unmount();
  }
});
