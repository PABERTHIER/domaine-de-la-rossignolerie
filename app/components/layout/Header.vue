<template>
  <header
    id="page-top"
    ref="header"
    class="site-header"
    :style="
      headerHeight ? { '--site-header-height': `${headerHeight}px` } : undefined
    ">
    <div class="site-header__inner">
      <NuxtLink
        class="site-header__brand"
        :to="localePath({ name: 'index' })"
        :data-tooltip="t('components.header.back_home')"
        :aria-label="t('app.logo_alt')">
        <Logo loading="eager" />
        <span class="site-header__name">{{ siteName }}</span>
      </NuxtLink>
      <div class="site-header__actions">
        <Navigation />
        <LanguageSwitcher />
        <ThemeSwitcher />
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { siteName } from '~/data/site'

const { t } = useI18n()
const localePath = useLocalePath()

const header = useTemplateRef('header')

const headerHeight = ref(0)

let headerObserver: ResizeObserver | undefined

onMounted(() => {
  if (header.value) {
    headerObserver = new ResizeObserver(() => {
      headerHeight.value = header.value?.offsetHeight ?? 0
    })

    headerObserver.observe(header.value)
  }
})

onBeforeUnmount(() => {
  headerObserver?.disconnect()
})
</script>

<style lang="scss" scoped>
.site-header {
  position: relative;
  z-index: $header-z-index;
  padding: calc(#{$space-8} + env(safe-area-inset-top, 0px)) $page-gutter
    $space-8;
  padding-inline: calc(#{$page-gutter} + env(safe-area-inset-left, 0px))
    calc(#{$page-gutter} + env(safe-area-inset-right, 0px));
  border-bottom: 1px solid $divider-color;
  background: $cream;

  &__inner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: $space-12;
    max-width: $content-max-width;
    margin-inline: auto;
  }

  &__brand {
    display: flex;
    flex: 0 1 auto;
    align-items: center;
    gap: $space-12;
    min-width: 0;
    min-height: $control-size;
    max-width: 100%;
    margin-inline: auto;
    text-align: center;
    text-decoration: none;
    font: 400 1.5rem / 1.25 $heading-font;
    letter-spacing: 0.025em;
  }

  &__name {
    min-width: 0;
  }

  &__actions {
    display: flex;
    flex: 0 1 auto;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: $space-12;
    min-width: 0;
    max-width: 100%;
  }
}

@media (min-width: ($breakpoint-laptop + 1px)) {
  .site-header {
    &__inner {
      display: grid;
      grid-template-columns: minmax(min-content, 1fr) auto;
    }

    &__brand {
      margin-inline: 0;
      overflow-wrap: normal;
      text-align: start;
    }

    &__actions {
      justify-content: flex-end;
    }
  }
}

@media (max-width: $breakpoint-laptop) {
  .site-header__brand {
    font-size: 1.3rem;
  }
}

@media (min-width: ($breakpoint-mobile + 1px)) and (max-width: $breakpoint-laptop) {
  .site-header__brand {
    margin-inline: 0 auto;
    text-align: start;
  }
}

@media (max-width: $breakpoint-mobile) {
  .site-header__actions :deep(.theme-switcher) {
    position: static;
  }

  .site-header__actions :deep(.theme-switcher__options) {
    inset-inline-end: calc(#{$page-gutter} + env(safe-area-inset-right, 0px));
    max-width: min(
      18rem,
      calc(
        100% - 2 *
          #{$page-gutter} - env(safe-area-inset-left, 0px) - env(
            safe-area-inset-right,
            0px
          )
      )
    );
  }

  .site-header__actions :deep(.site-navigation) {
    flex: 0 0 auto;
    max-width: 100%;
  }

  .site-header__actions {
    gap: $space-4;
  }

  .site-header__brand {
    gap: $space-8;
    font-size: 1.05rem;
  }
}
</style>
