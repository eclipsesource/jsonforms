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
import { type ControlElement } from '@jsonforms/core';
import { computed, defineComponent } from 'vue';
import { sliderState } from './sliderState';
import {
  rendererProps,
  useJsonFormsControl,
  type RendererProps,
} from '@jsonforms/vue';
import { default as ControlWrapper } from './ControlWrapper.vue';
import { useVuetifyControl } from '../util';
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
