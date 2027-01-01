<script setup>
import { ref } from 'vue';
import KiChoice from '../src/components/KiChoice.vue';
import KiHelp from '../src/components/KiHelp.vue';
import KiNext from '../src/components/KiNext.vue';
import KiTitle from '../src/components/KiTitle.vue';

const why = ref('visit'), done = ref(false);
</script>

<template>
  <main style="padding: var(--ki-step-l) var(--ki-step-s)">
    <div style="max-width: var(--ki-screen-stand); margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--ki-step-m)">
      <template v-if="!done">
        <div style="display: grid; gap: var(--ki-step-s)">
          <KiTitle>Why are you here today?</KiTitle>
          <KiHelp>Choose one, then press Go on.</KiHelp>
        </div>
        <div role="radiogroup" aria-label="Why are you here today?" style="display: grid; gap: var(--ki-step-s)">
          <KiChoice v-model="why" name="why" value="visit" label="I am visiting someone" />
          <KiChoice v-model="why" name="why" value="parcel" label="I bring a parcel" />
          <KiChoice v-model="why" name="why" value="work" label="I work here" />
        </div>
        <KiNext @press="done = true">Go on</KiNext>
      </template>
      <template v-else>
        <div style="display: grid; gap: var(--ki-step-s)">
          <KiTitle>Please take a seat</KiTitle>
          <KiHelp>Someone comes for you in about five minutes.</KiHelp>
        </div>
        <KiNext @press="done = false">Start again</KiNext>
      </template>
    </div>
  </main>
</template>
