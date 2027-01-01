<script setup>
/** One answer among a few, as large as a hand. */
defineProps({ modelValue: { type: String, default: '' }, value: { type: String, required: true }, name: { type: String, required: true }, label: { type: String, required: true } });
defineEmits(['update:modelValue']);
</script>
<template>
  <label class="ki-choice"><input type="radio" :name="name" :value="value" :checked="modelValue === value" @change="$emit('update:modelValue', value)"><span>{{ label }}</span></label>
</template>
<style scoped>
.ki-choice { display: flex; align-items: center; gap: 24px; min-height: 96px; padding: 16px 24px; border: 3px solid var(--ki-line); cursor: pointer; }
.ki-choice:has(:checked) { background: var(--ki-pick); }
.ki-choice:focus-within { outline: 6px solid var(--ki-go); outline-offset: 4px; }
.ki-choice input { flex: none; width: 36px; height: 36px; margin: 0; accent-color: var(--ki-go); }
</style>
