<script setup>
/** What takes the person on. */
defineEmits(['press']);
</script>
<template><button type="button" class="ki-next" @click="$emit('press')"><slot /></button></template>
<style scoped>
.ki-next { width: 100%; min-height: 96px; padding: 16px 32px; border: 0; background: var(--ki-go); color: var(--ki-on-go); font: inherit; font-weight: 700; cursor: pointer; }
.ki-next:focus-visible { outline: 6px solid var(--ki-text); outline-offset: 4px; }
</style>
