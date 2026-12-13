// A chip only the code has: the Vue component the control center's code-only tests add to Harbor, which Figma never drew.
// Shared by test/control-center-code-only*.test.mjs, which were one file until 13 December 2026, when its 15 minutes were
// the floor of a CI machine's time: a test file runs on one core, so no file may take longer than a sixth of the suite.
export const chipVue = `<script setup lang="ts">\nwithDefaults(defineProps<{ tone?: 'quiet' | 'loud'; label?: string }>(), { tone: 'quiet', label: 'Filter' });\n</script>\n<template><button :class="['hb-chip', \`hb-chip--\${tone}\`]" type="button">{{ label }}</button></template>\n`;
