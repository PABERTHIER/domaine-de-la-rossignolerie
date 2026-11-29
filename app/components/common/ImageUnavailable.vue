<template>
  <span class="image-unavailable" aria-hidden="true">
    {{ t('components.image_unavailable.message') }}
  </span>
</template>

<script setup lang="ts">
const { t } = useI18n()
</script>

<style lang="scss" scoped>
.image-unavailable {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  border: $border-width solid $divider-color;
  padding: $space-16;
  color: $ink;
  background: $cream;
  font-size: 1rem;
  line-height: 1.5;
  text-align: center;
  pointer-events: none;
}
</style>
