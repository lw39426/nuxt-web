<script setup lang="ts">
import { computed, ref, useId } from 'vue';

defineOptions({ inheritAttrs: false });
const props = withDefaults(
  defineProps<{
    label: string;
    type?: string;
    error?: string;
    disabled?: boolean;
    required?: boolean;
  }>(),
  { type: 'text', error: '', disabled: false, required: false }
);
const model = defineModel<string>({ default: '' });
const emit = defineEmits<{ blur: [event: FocusEvent] }>();
const id = useId();
const visible = ref(false);
const inputType = computed(() =>
  props.type === 'password' && visible.value ? 'text' : props.type
);
</script>

<template>
  <div>
    <label :for="id" class="sr-only"
      >{{ label
      }}<span v-if="required" class="ml-0.5 text-red-500" aria-hidden="true">*</span></label
    >
    <div class="relative">
      <input
        :id="id"
        v-model="model"
        v-bind="$attrs"
        :type="inputType"
        :disabled="disabled"
        :required="required"
        :aria-invalid="!!error"
        :aria-describedby="error ? `${id}-error` : undefined"
        class="h-12 w-full rounded-xl border bg-surface px-4 text-base text-fg placeholder:text-fg-subtle outline-none transition-colors duration-200 focus:border-blue-500 focus:ring-3 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:opacity-60 lg:h-11 lg:text-sm"
        :class="[error ? 'border-red-500' : 'border-line', { 'pr-12': type === 'password' }]"
        @blur="emit('blur', $event)"
      />
      <button
        v-if="type === 'password'"
        type="button"
        :disabled="disabled"
        class="absolute inset-y-0 right-0 inline-flex w-12 items-center justify-center rounded-r-xl text-fg-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-blue-500"
        :aria-label="visible ? '隐藏密码' : '显示密码'"
        :aria-pressed="visible"
        @mousedown.prevent
        @click="visible = !visible"
      >
        <span
          :class="visible ? 'i-carbon-view-off' : 'i-carbon-view'"
          class="size-5"
          aria-hidden="true"
        />
      </button>
    </div>
    <p v-if="error" :id="`${id}-error`" class="mt-1 text-xs leading-4 text-red-500" role="status">
      {{ error }}
    </p>
  </div>
</template>
