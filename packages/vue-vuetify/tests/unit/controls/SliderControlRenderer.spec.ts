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

it('disables a grid when conversion loses a digit at a selectable endpoint', async () => {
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
    expect(form.getComponent(VSlider).props('disabled')).toBe(true);
    expect(form.text()).toContain(
      'This range cannot be represented accurately by the slider'
    );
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
      max: 2.9,
      step: 1,
    });
    expect(form.emitted('change')).toEqual([[{ data: 0.5, errors: [] }]]);
    expect(form.text()).not.toContain('Invalid value');
  } finally {
    form.unmount();
  }
});

it('disables a grid with interior precision loss and preserves its data', async () => {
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
    const slider = form.getComponent(VSlider);
    expect(slider.props('disabled')).toBe(true);
    expect(form.text()).toContain(
      'This range cannot be represented accurately by the slider'
    );
    slider.vm.$emit('update:modelValue', 0);
    await flushPromises();
    expect(form.emitted('change')).toEqual([
      [expect.objectContaining({ data: 567355943585.8864 })],
    ]);
  } finally {
    form.unmount();
  }
});

it('keeps a fractional range narrower than the default step operable', async () => {
  const form = mountSlider(
    { type: 'number', minimum: 0.1, maximum: 0.9, default: 0.1 },
    undefined
  );
  try {
    await flushPromises();
    expect(form.getComponent(VSlider).props()).toMatchObject({
      disabled: false,
      min: 0.1,
      max: 0.9,
      step: 1,
      modelValue: 0.1,
    });
    expect(
      form
        .emitted('change')
        ?.map(([event]) => (event as { data: unknown }).data)
    ).toEqual([undefined]);
    await form.get('[role="slider"]').trigger('keydown', { key: 'ArrowRight' });
    await flushPromises();
    expect(form.emitted('change')?.slice(1)).toEqual([
      [{ data: 0.9, errors: [] }],
    ]);
  } finally {
    form.unmount();
  }
});

it('keeps a short open interval editable without emitting its excluded bounds', async () => {
  const form = mountSlider(
    {
      type: 'number',
      minimum: 0.1,
      maximum: 0.9,
      exclusiveMinimum: 0.1,
      exclusiveMaximum: 0.9,
      default: 0.5,
    },
    0.5
  );
  try {
    await flushPromises();
    const slider = form.getComponent(VSlider);
    expect(slider.props()).toMatchObject({
      disabled: false,
      step: 0,
      modelValue: 0.5,
    });
    expect(slider.props('min')).toBeGreaterThan(0.1);
    expect(slider.props('max')).toBeLessThan(0.9);
    await form.get('[role="slider"]').trigger('keydown', { key: 'End' });
    await flushPromises();
    expect(form.emitted('change')?.at(-1)).toEqual([
      { data: slider.props('max'), errors: [] },
    ]);
  } finally {
    form.unmount();
  }
});

it('disables a subnormal grid whose rounded interior is off the grid', async () => {
  const form = mountSlider(
    {
      type: 'number',
      minimum: 0,
      maximum: 5e-323,
      multipleOf: 5e-324,
      default: 0,
    },
    4.4e-323
  );
  try {
    await flushPromises();
    expect(form.getComponent(VSlider).props('disabled')).toBe(true);
    expect(form.text()).toContain(
      'This range cannot be represented accurately by the slider'
    );
  } finally {
    form.unmount();
  }
});

it.each([
  { data: undefined, method: 'keyboard' },
  { data: 1, method: 'pointer' },
])(
  'commits the sole value from $data through $method on the slider',
  async ({ data, method }) => {
    const form = mountSlider(
      { type: 'number', minimum: 1, maximum: 2, multipleOf: 2, default: 2 },
      data
    );
    try {
      await flushPromises();
      expect(form.getComponent(VSlider).props()).toMatchObject({
        disabled: false,
        min: 2,
        max: 2,
        modelValue: 2,
      });
      expect(
        form
          .emitted('change')
          ?.map(([event]) => (event as { data: unknown }).data)
      ).toEqual([data]);
      const thumb = form.get('[role="slider"]');
      if (method === 'keyboard') {
        await thumb.trigger('keydown', { key: 'ArrowRight' });
      } else {
        await thumb.trigger('mousedown', { button: 0 });
        window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
      }
      await flushPromises();
      expect(form.emitted('change')?.slice(1)).toEqual([
        [{ data: 2, errors: [] }],
      ]);
    } finally {
      form.unmount();
    }
  }
);

it('keeps a readonly singleton from committing through the native handlers', async () => {
  const form = mountSlider(
    { type: 'number', minimum: 1, maximum: 2, multipleOf: 2, default: 2 },
    undefined,
    { readonly: true }
  );
  try {
    await flushPromises();
    await form.get('[role="slider"]').trigger('keydown', { key: 'ArrowRight' });
    form.getComponent(VSlider).vm.$emit('end', 2);
    await flushPromises();
    expect(
      form
        .emitted('change')
        ?.map(([event]) => (event as { data: unknown }).data)
    ).toEqual([undefined]);
  } finally {
    form.unmount();
  }
});

it('commits exact decimal multiples from actual Vuetify arrow keys', async () => {
  const form = mountSlider(
    { type: 'number', minimum: 0, maximum: 1, multipleOf: 0.1, default: 0.2 },
    0.2
  );
  try {
    const thumb = form.get('[role="slider"]');
    await thumb.trigger('keydown', { key: 'ArrowRight' });
    await flushPromises();
    await thumb.trigger('keydown', { key: 'ArrowRight' });
    await flushPromises();
    expect(
      form
        .emitted('change')
        ?.map(([event]) => (event as { data: unknown }).data)
    ).toEqual([0.2, 0.3, 0.4]);
  } finally {
    form.unmount();
  }
});

it('disables a scientific-notation grid whose native pointer rounding would lose positions', async () => {
  const form = mountSlider(
    {
      type: 'number',
      minimum: 0,
      maximum: 1e-6,
      multipleOf: 2e-7,
      default: 2e-7,
    },
    2e-7
  );
  try {
    await flushPromises();
    expect(form.getComponent(VSlider).props('disabled')).toBe(true);
    expect(form.text()).toContain(
      'This range cannot be represented accurately by the slider'
    );
    await form
      .get('[role="slider"]')
      .trigger('mousedown', { button: 0, clientX: 40 });
    window.dispatchEvent(new MouseEvent('mouseup', { button: 0, clientX: 40 }));
    await flushPromises();
    expect(
      form
        .emitted('change')
        ?.map(([event]) => (event as { data: unknown }).data)
    ).toEqual([2e-7]);
  } finally {
    form.unmount();
  }
});

it('preserves a scientific-notation minimum for unconstrained pointer input', async () => {
  const form = mountSlider(
    { type: 'number', minimum: 1e-7, maximum: 1, default: 0.5 },
    0.5
  );
  try {
    await flushPromises();
    const slider = form.getComponent(VSlider);
    expect(slider.props()).toMatchObject({ disabled: false, step: 0 });
    await form
      .get('.v-slider-track')
      .trigger('mousedown', { button: 0, clientX: 0 });
    window.dispatchEvent(new MouseEvent('mouseup', { button: 0, clientX: 0 }));
    await flushPromises();
    expect(form.emitted('change')?.at(-1)).toEqual([
      { data: 1e-7, errors: [] },
    ]);
  } finally {
    form.unmount();
  }
});

it.each([
  { data: undefined, action: 'keyboard' },
  { data: 0.15, action: 'pointer' },
])(
  'confirms a displayed provisional position from $data with $action',
  async ({ data, action }) => {
    const form = mountSlider(
      {
        type: 'number',
        minimum: 0.2,
        maximum: 1,
        multipleOf: 0.1,
        default: 0.2,
      },
      data
    );
    try {
      await flushPromises();
      expect(
        form
          .emitted('change')
          ?.map(([event]) => (event as { data: unknown }).data)
      ).toEqual([data]);
      const thumb = form.get('[role="slider"]');
      if (action === 'keyboard') {
        await thumb.trigger('keydown', { key: 'Home' });
        await thumb.trigger('keyup', { key: 'Home' });
      } else {
        await thumb.trigger('mousedown', { button: 0, clientX: 0 });
        window.dispatchEvent(
          new MouseEvent('mouseup', { button: 0, clientX: 0 })
        );
      }
      await flushPromises();
      expect(
        form
          .emitted('change')
          ?.slice(1)
          .map(([event]) => (event as { data: unknown }).data)
      ).toEqual([0.2]);
    } finally {
      form.unmount();
    }
  }
);

it('writes only once if pointer completion also updates the model', async () => {
  const form = mountSlider(
    { type: 'number', minimum: 0.2, maximum: 1, multipleOf: 0.1, default: 0.2 },
    undefined
  );
  try {
    await flushPromises();
    const widget = form.getComponent(VSlider);
    widget.vm.$emit('update:modelValue', 0.4);
    widget.vm.$emit('end', 0.4);
    await flushPromises();
    expect(
      form
        .emitted('change')
        ?.slice(1)
        .map(([event]) => (event as { data: unknown }).data)
    ).toEqual([0.4]);
  } finally {
    form.unmount();
  }
});
