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
      :disabled="
        !control.enabled || !slider.usable || slider.minimum === slider.maximum
      "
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
      @update:model-value="commit"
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
      sliderState(binding.control.value.schema, binding.control.value.data),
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
          : t.value(
              'slider.noValidValues',
              'No selectable values in this range',
            ),
        binding.control.value.errors,
      ].filter((message): message is string => !!message),
    );
    const commit = (value: number) => {
      const { enabled, readonly } = binding.control.value;
      if (enabled && !readonly && slider.value.accepts(value)) {
        binding.onChange(value);
      }
    };
    return { ...binding, slider, sliderErrors, valueStatus, commit };
  },
});

export default controlRenderer;
</script>
