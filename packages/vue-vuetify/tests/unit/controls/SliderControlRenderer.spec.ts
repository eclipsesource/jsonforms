import type { ControlElement, JsonSchema } from '@jsonforms/core';
import { JsonForms } from '@jsonforms/vue';
import { flushPromises, mount } from '@vue/test-utils';
import { markRaw } from 'vue';
import { createVuetify } from 'vuetify';
import { VSlider } from 'vuetify/components';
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
  options: ControlElement['options'] = {},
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
    },
  );
});

afterEach(() => vi.unstubAllGlobals());

it('selects zero-based multiples when both bounds are off-grid', async () => {
  const form = mountSlider(
    { type: 'integer', minimum: 1, maximum: 9, multipleOf: 2, default: 2 },
    2,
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
    0.1,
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
      initial,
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
      'true',
    );
  } finally {
    unusable.unmount();
    readonly.unmount();
  }
});

it('presents the default position as unset until the user edits it', async () => {
  const form = mountSlider(
    { type: 'integer', minimum: 1, maximum: 9, multipleOf: 2, default: 2 },
    undefined,
  );
  try {
    await flushPromises();
    const thumb = form.get('[role="slider"]');
    expect(thumb.attributes('aria-valuenow')).toBe('2');
    expect(thumb.attributes('aria-valuetext')).toBe('Not set');
    expect(form.text()).toContain('Not set');
    expect(
      (form.emitted('change') ?? []).some(
        ([event]) => (event as { data?: unknown }).data !== undefined,
      ),
    ).toBe(false);
  } finally {
    form.unmount();
  }
});

it('disables a decimal grid when conversion loses a digit at a selectable endpoint', async () => {
  const form = mountSlider(
    {
      type: 'number',
      minimum: 0.10000000000000002,
      maximum: 0.10000000000000006,
      multipleOf: 1.3e-17,
      default: 0.10000000000000002,
    },
    undefined,
  );
  try {
    await flushPromises();
    expect(form.getComponent(VSlider).props('disabled')).toBe(true);
    expect(form.text()).toContain('No selectable values in this range');
  } finally {
    form.unmount();
  }
});
