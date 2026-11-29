<template>
  <nav
    class="site-navigation__links"
    data-lenis-prevent
    :aria-label="t('components.header.nav')">
    <ul class="site-navigation__list">
      <li v-for="item in navigationLinks" :key="item.path">
        <NuxtLink
          class="site-navigation__link"
          :to="localePath(item.path)"
          @click="emit('navigate')">
          {{ t(item.label) }}
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>

<script setup lang="ts">
import { navigationLinks } from '~/data/navigation'

const emit = defineEmits<{ navigate: [] }>()

const { t } = useI18n()
const localePath = useLocalePath()
</script>

<style lang="scss" scoped>
.site-navigation {
  &__list {
    display: flex;
    flex-wrap: wrap;
    gap: $space-4 $space-12;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__link {
    display: flex;
    align-items: center;
    min-height: $control-size;
    min-width: $control-size;
    padding: $space-8 $space-12;
    font-size: 0.875rem;
    text-decoration: none;

    &:hover,
    &[aria-current='page'] {
      text-decoration: underline;
    }

    &[aria-current='page'] {
      font-weight: 700;
    }
  }
}

@media (max-width: $breakpoint-laptop) {
  .site-navigation__list {
    flex-direction: column;
  }
}
</style>
