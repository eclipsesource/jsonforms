<template>
  <control-wrapper
    v-bind="controlWrapper"
    :styles="styles"
    :isFocused="isFocused"
    :appliedOptions="appliedOptions"
  >
    <v-slider
      v-bind="{
        ...vuetifyProps('v-slider'),
        ...(valueStatus ? { 'aria-valuetext': valueStatus } : {}),
      }"
      :thumb-label="valueStatus ? 'always' : true"
      :id="control.id + '-input'"
      :class="styles.control.input"
      :disabled="!control.enabled || !slider.usable"
      :readonly="control.readonly"
      :autofocus="appliedOptions.focus"
      :label="computedLabel"
      :hint="control.description"
      :persistent-hint="persistentHint()"
      :error-messages="sliderErrors"
      :step="slider.step"
      :min="slider.minimum"
      :max="slider.maximum"
      :model-value="slider.position"
      @update:model-value="commitPosition"
      @end="commitEnd"
      @keydown.capture="commitSingleKey"
      @keyup="confirmKey"
      @focus="handleFocus"
      @blur="handleBlur"
    >
      <template v-if="valueStatus" #thumb-label>{{ valueStatus }}</template>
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
import type { ControlElement } from '@jsonforms/core';
import { computed, defineComponent } from 'vue';
import {
  rendererProps,
  useJsonFormsControl,
  useTranslator,
  type RendererProps,
} from '@jsonforms/vue';
import { default as ControlWrapper } from './ControlWrapper.vue';
import { useVuetifyControl } from '../util';
import { sliderState } from '../util/slider';
import { VSlider } from 'vuetify/components';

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
      sliderState(binding.control.value.schema, binding.control.value.data)
    );
    const t = useTranslator();
    const valueStatus = computed(() => {
      if (!slider.value.usable) return undefined;
      if (slider.value.missing) return t.value('control.notSet', 'Not set');
      if (slider.value.invalid) {
        const value = JSON.stringify(binding.control.value.data);
        return t.value('slider.invalidValue', `Invalid value: ${value}`, {
          value,
        });
      }
      return undefined;
    });
    const sliderErrors = computed(() =>
      [
        slider.value.usable
          ? undefined
          : slider.value.precisionLimited
          ? t.value(
              'slider.precisionLimit',
              'This range cannot be represented accurately by the slider'
            )
          : t.value(
              'slider.noValidValues',
              'No selectable values in this range'
            ),
        binding.control.value.errors,
      ].filter((message): message is string => !!message)
    );
    const commit = (value: number | undefined) => {
      const { enabled, readonly, data } = binding.control.value;
      if (
        enabled &&
        !readonly &&
        slider.value.usable &&
        value !== undefined &&
        value !== data
      ) {
        binding.onChange(value);
      }
    };
    const commitPosition = (value: number) => {
      if (!slider.value.singleValue) commit(slider.value.normalize(value));
    };
    const commitEnd = (value: number) => {
      const { singleValue, missing, invalid, position, normalize } =
        slider.value;
      if (singleValue) commit(position);
      else if ((missing || invalid) && value === position) commit(position);
    };
    const sliderKey = (event: KeyboardEvent) =>
      event.target instanceof Element &&
      event.target.getAttribute('role') === 'slider' &&
      !binding.vuetifyProps('v-slider').noKeyboard &&
      [
        'ArrowLeft',
        'ArrowRight',
        'ArrowDown',
        'ArrowUp',
        'Home',
        'End',
        'PageUp',
        'PageDown',
      ].includes(event.key);
    const commitSingleKey = (event: KeyboardEvent) => {
      if (slider.value.singleValue && sliderKey(event)) {
        event.preventDefault();
        commit(slider.value.position);
      }
    };
    const confirmKey = (event: KeyboardEvent) => {
      const { missing, invalid, singleValue, position } = slider.value;
      // Keyup runs after the native keydown can update the model. If the
      // field is still provisional the thumb did not commit a new position.
      if (!singleValue && (missing || invalid) && sliderKey(event))
        commit(position);
    };
    return {
      ...binding,
      slider,
      sliderErrors,
      valueStatus,
      commitPosition,
      commitEnd,
      commitSingleKey,
      confirmKey,
    };
  },
});

export default controlRenderer;
</script>
