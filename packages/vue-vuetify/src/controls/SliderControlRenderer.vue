<template>
  <control-wrapper
    v-bind="controlWrapper"
    :styles="styles"
    :isFocused="isFocused"
    :appliedOptions="appliedOptions"
  >
    <v-slider
      :thumb-label="true"
      :id="control.id + '-input'"
      :class="styles.control.input"
      :disabled="
        !control.enabled || !slider.usable || slider.minimum === slider.maximum
      "
      :readonly="control.readonly"
      :autofocus="appliedOptions.focus"
      :placeholder="appliedOptions.placeholder"
      :label="computedLabel"
      :hint="control.description"
      :persistent-hint="persistentHint()"
      :required="control.required"
      :error-messages="control.errors"
      v-bind="vuetifyProps('v-slider')"
      :step="slider.step"
      :min="slider.minimum"
      :max="slider.maximum"
      :model-value="slider.position"
      @update:model-value="commit"
      @focus="handleFocus"
      @blur="handleBlur"
    >
      <template v-slot:prepend v-if="$slots.prepend">
        <slot name="prepend" />
      </template>
      <template v-slot:append v-if="$slots.append">
        <slot name="append" />
      </template>
    </v-slider>
  </control-wrapper>
</template>

<script lang="ts">
import type { ControlElement, JsonSchema } from '@jsonforms/core';
import { computed, defineComponent } from 'vue';
import {
  rendererProps,
  useJsonFormsControl,
  type RendererProps,
} from '@jsonforms/vue';
import { default as ControlWrapper } from './ControlWrapper.vue';
import { useVuetifyControl } from '../util';
import { VSlider } from 'vuetify/components';

function numericBounds(schema: JsonSchema) {
  const bound = (
    inclusive: number | undefined,
    exclusive: number | boolean | undefined,
    lower: boolean,
  ) => {
    const limit = Number.isFinite(inclusive) ? inclusive : undefined;
    if (
      typeof exclusive === 'number' &&
      Number.isFinite(exclusive) &&
      (limit === undefined || (lower ? exclusive >= limit : exclusive <= limit))
    ) {
      return { value: exclusive, exclusive: true };
    }
    return limit === undefined
      ? undefined
      : { value: limit, exclusive: exclusive === true };
  };
  return {
    minimum: bound(schema.minimum, schema.exclusiveMinimum, true),
    maximum: bound(schema.maximum, schema.exclusiveMaximum, false),
  };
}

/** Exact decimal arithmetic for the slider's zero-based multipleOf grid. */
function decimal(value: number) {
  const [mantissa, exponent = '0'] = String(value).split('e');
  const [whole, fraction = ''] = mantissa.split('.');
  const scale = fraction.length - Number(exponent);
  return {
    numerator:
      BigInt(whole + fraction) * (scale < 0 ? 10n ** BigInt(-scale) : 1n),
    denominator: scale > 0 ? 10n ** BigInt(scale) : 1n,
    scale: Math.max(0, scale),
  };
}
function floor(n: bigint, d: bigint) {
  return n / d - (n < 0 && n % d !== 0n ? 1n : 0n);
}
function gcd(a: bigint, b: bigint): bigint {
  return b === 0n ? a : gcd(b, a % b);
}

function sliderState(schema: JsonSchema, data: unknown) {
  const bounds = numericBounds(schema);
  const lower = bounds.minimum ?? { value: 0, exclusive: false };
  const upper = bounds.maximum ?? { value: 100, exclusive: false };
  const authoredStep = schema.multipleOf ?? 1;
  const invalidStep = !Number.isFinite(authoredStep) || authoredStep <= 0;
  let increment = decimal(invalidStep ? 1 : authoredStep);
  if (schema.type === 'integer') {
    increment = {
      numerator:
        increment.numerator / gcd(increment.numerator, increment.denominator),
      denominator: 1n,
      scale: 0,
    };
  }
  const quotient = (value: number) => {
    const input = decimal(value);
    return {
      numerator: input.numerator * increment.denominator,
      denominator: input.denominator * increment.numerator,
    };
  };
  const minRatio = quotient(lower.value);
  const maxRatio = quotient(upper.value);
  const first =
    -floor(-minRatio.numerator, minRatio.denominator) +
    (lower.exclusive && minRatio.numerator % minRatio.denominator === 0n
      ? 1n
      : 0n);
  const last =
    floor(maxRatio.numerator, maxRatio.denominator) -
    (upper.exclusive && maxRatio.numerator % maxRatio.denominator === 0n
      ? 1n
      : 0n);
  const at = (index: bigint) =>
    Number(`${index * increment.numerator}e-${increment.scale}`);
  const minimum = at(first);
  const maximum = at(last);
  const step = at(1n);
  const usable =
    !invalidStep &&
    first <= last &&
    (minimum === maximum ||
      (minimum + step > minimum && maximum - step < maximum)) &&
    [minimum, maximum, step].every(
      (value) =>
        Number.isFinite(value) &&
        (!Number.isInteger(value) || Number.isSafeInteger(value)),
    );
  const accepts = (value: unknown): value is number => {
    if (!usable || typeof value !== 'number' || !Number.isFinite(value))
      return false;
    const ratio = quotient(value);
    return (
      ratio.numerator % ratio.denominator === 0n &&
      value >= minimum &&
      value <= maximum
    );
  };
  const fallback =
    typeof schema.default === 'number' && Number.isFinite(schema.default)
      ? schema.default
      : minimum;
  const candidate =
    typeof data === 'number' && Number.isFinite(data) ? data : fallback;
  const ratio = quotient(Number.isFinite(candidate) ? candidate : 0);
  const rounded = floor(
    ratio.numerator * 2n + ratio.denominator,
    ratio.denominator * 2n,
  );
  const position = usable
    ? at(rounded < first ? first : rounded > last ? last : rounded)
    : 0;
  return {
    minimum: usable ? minimum : 0,
    maximum: usable ? maximum : 1,
    step: usable ? step : 1,
    position,
    usable,
    missing: data === undefined,
    invalid: data !== undefined && !accepts(data),
    accepts,
  };
}

const controlRenderer = defineComponent({
  name: 'slider-control-renderer',
  components: {
    ControlWrapper,
    VSlider,
  },
  props: {
    ...rendererProps<ControlElement>(),
  },
  setup(props: RendererProps<ControlElement>) {
    const binding = useVuetifyControl(useJsonFormsControl(props));
    const slider = computed(() =>
      sliderState(binding.control.value.schema, binding.control.value.data),
    );
    const commit = (value: number) => {
      const { enabled, readonly } = binding.control.value;
      if (enabled && !readonly && slider.value.accepts(value)) {
        binding.onChange(value);
      }
    };
    return { ...binding, slider, commit };
  },
});

export default controlRenderer;
</script>
