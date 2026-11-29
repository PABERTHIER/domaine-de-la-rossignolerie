<template>
  <div
    ref="root"
    class="site-navigation"
    :class="{
      'site-navigation--compact': mounted && compact,
      'site-navigation--open': open,
      'site-navigation--animated': mounted,
    }"
    @keydown.esc="handleEscape"
    @focusout="handleFocusOut">
    <NavigationLinks
      class="site-navigation__desktop"
      @navigate="closeMenu(true)" />
    <details
      ref="menu"
      class="site-navigation__disclosure"
      @toggle="syncMenuState">
      <summary
        ref="trigger"
        class="site-navigation__trigger"
        :aria-label="
          t(open ? 'components.header.close_menu' : 'components.header.menu')
        "
        :data-tooltip="
          t(open ? 'components.header.close_menu' : 'components.header.menu')
        "
        :aria-controls="navigationId"
        @click="toggleMenu">
        <Icon
          class="site-navigation__menu-icon"
          name="lucide:menu"
          aria-hidden="true" />
        <Icon
          class="site-navigation__close-icon"
          name="lucide:x"
          aria-hidden="true" />
      </summary>
      <NavigationLinks
        :id="navigationId"
        :inert="mounted && !open"
        @navigate="closeMenu(true)" />
    </details>
  </div>
</template>

<script setup lang="ts">
const { t } = useI18n()
const route = useRoute()
const navigationId = useId()

const root = useTemplateRef('root')
const menu = useTemplateRef('menu')
const trigger = useTemplateRef('trigger')
const compact = useNativeMediaQuery('(max-width: 1024px)')

const mounted = ref(false)
const open = ref(false)

function syncMenuState() {
  open.value = menu.value?.open ?? false
}

function focusTrigger() {
  // WebKit does not consistently focus summaries after pointer activation
  trigger.value?.focus({ preventScroll: true })
}

function toggleMenu(event: MouseEvent) {
  focusTrigger()

  if (!mounted.value || !menu.value) {
    return
  }

  // Update interaction state immediately while CSS finishes the visual exit
  event.preventDefault()

  menu.value.open = !menu.value.open

  syncMenuState()
}

function closeMenu(restoreFocus = false) {
  if (menu.value) {
    menu.value.open = false
  }

  open.value = false

  if (restoreFocus && compact.value) {
    trigger.value?.focus({ preventScroll: true })
  }
}

function handleEscape(event: KeyboardEvent) {
  if (menu.value?.open) {
    event.preventDefault()
    closeMenu(true)
  }
}

function handleFocusOut(event: FocusEvent) {
  if (
    event.relatedTarget instanceof Node &&
    !root.value?.contains(event.relatedTarget)
  ) {
    closeMenu()

    return
  }

  const previous = event.target

  // CSS can hide the focused branch before the media-query change is delivered
  if (
    !event.relatedTarget &&
    previous instanceof HTMLElement &&
    previous.isConnected &&
    !previous.getClientRects().length &&
    menu.value
  ) {
    const showingDesktop = getComputedStyle(menu.value).display === 'none'
    const hiddenDesktop = previous.closest('.site-navigation__desktop')
    const hiddenDisclosure = previous.closest('.site-navigation__disclosure')

    if (
      (hiddenDesktop && !showingDesktop) ||
      (hiddenDisclosure && showingDesktop)
    ) {
      focusNavigation(!showingDesktop)
    }
  }
}

function focusNavigation(isCompact: boolean) {
  const desktop = root.value?.querySelector('.site-navigation__desktop')

  const target = isCompact
    ? trigger.value
    : (desktop?.querySelector<HTMLAnchorElement>('a[aria-current="page"]') ??
      desktop?.querySelector<HTMLAnchorElement>('a'))

  target?.focus({ preventScroll: true })
}

function handleOutsidePointer(event: PointerEvent) {
  if (event.target instanceof Node && !root.value?.contains(event.target)) {
    closeMenu()
  }
}

watch(
  () => route.fullPath,
  () => closeMenu()
)

watch(
  compact,
  async isCompact => {
    // The initial media-query sync must preserve a menu opened before hydration
    if (!mounted.value) {
      return
    }

    const active = document.activeElement

    const moveFocus =
      root.value?.contains(active) &&
      (isCompact || menu.value?.contains(active))

    closeMenu()

    if (moveFocus) {
      await nextTick()

      if (compact.value !== isCompact) {
        return
      }

      focusNavigation(isCompact)
    }
  },
  { flush: 'sync' }
)

onMounted(() => {
  mounted.value = true
  syncMenuState()

  document.addEventListener('pointerdown', handleOutsidePointer)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleOutsidePointer)
})
</script>

<style lang="scss" scoped>
.site-navigation {
  min-width: 0;

  &__desktop {
    display: none;
  }

  &__trigger {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: $control-size;
    min-height: $control-size;
    padding: $space-8;
    border-radius: 4px;
    color: $green;
    font-size: 0.875rem;
    font-weight: 700;
    list-style: none;
    cursor: pointer;

    &::-webkit-details-marker {
      display: none;
    }

    .iconify {
      width: 22px;
      height: 22px;
    }

    &:hover {
      background: $control-hover;
    }
  }

  &__close-icon,
  &__disclosure[open] &__menu-icon {
    display: none;
  }

  &__disclosure[open] &__close-icon {
    display: block;
  }

  &__disclosure > :deep(.site-navigation__links) {
    position: absolute;
    top: 100%;
    inset-inline: 0;
    max-height: max(
      44px,
      calc(100dvh - var(--site-header-height, 160px) - 16px)
    );
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: $space-12 $page-gutter $space-20;
    padding-inline: calc(#{$page-gutter} + env(safe-area-inset-left, 0px))
      calc(#{$page-gutter} + env(safe-area-inset-right, 0px));
    border-bottom: 1px solid $divider-color;
    background: $cream;
    box-shadow: 0 8px 16px rgba($shadow-color, 0.1);
  }
}

@supports selector(::details-content) and (transition-behavior: allow-discrete) {
  .site-navigation__disclosure {
    &::details-content {
      position: absolute;
      top: 100%;
      inset-inline: 0;
      opacity: 0;
      transform: translateY(-$space-8);
      pointer-events: none;
    }

    &[open]::details-content {
      opacity: 1;
      transform: translateY(0);
      pointer-events: auto;
    }

    > :deep(.site-navigation__links) {
      position: static;
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    .site-navigation--animated .site-navigation__disclosure {
      &::details-content {
        transition:
          opacity $transition-ui,
          transform $transition-ui,
          content-visibility 0.2s allow-discrete;
      }
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .site-navigation__disclosure::details-content {
      opacity: 1;
      transform: none;
      transition: none;
    }
  }
}

@media (min-width: ($breakpoint-laptop + 1px)) {
  .site-navigation {
    &__desktop {
      display: block;
    }

    &__disclosure {
      display: none;
    }
  }
}
</style>
