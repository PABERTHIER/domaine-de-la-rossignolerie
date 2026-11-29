<template>
  <div class="theme-switcher">
    <details
      v-if="mounted"
      ref="root"
      @keydown.esc="handleEscape"
      @focusout="handleFocusOut">
      <summary
        ref="trigger"
        class="theme-switcher__trigger"
        :aria-label="label"
        :data-tooltip="label">
        <Icon :name="currentIcon" aria-hidden="true" />
      </summary>
      <div
        class="theme-switcher__options"
        role="group"
        :aria-label="t('components.theme_switcher.label')">
        <button
          v-for="option in options"
          :key="option.value"
          type="button"
          class="theme-switcher__option"
          :aria-pressed="preference === option.value"
          @click="choose(option.value)">
          <Icon :name="option.icon" aria-hidden="true" />
          <span>{{ t(`components.theme_switcher.${option.value}`) }}</span>
          <Icon
            class="theme-switcher__check"
            name="lucide:check"
            aria-hidden="true" />
        </button>
      </div>
    </details>
  </div>
</template>

<script setup lang="ts">
const { t } = useI18n()
const { theme, setTheme } = useSiteTheme()
const route = useRoute()

const root = useTemplateRef('root')
const trigger = useTemplateRef('trigger')

const mounted = ref(false)

const options = [
  { value: 'system', icon: 'lucide:monitor' },
  { value: 'light', icon: 'lucide:sun' },
  { value: 'dark', icon: 'lucide:moon' },
] as const

const preference = computed(() => theme.value ?? 'system')

const label = computed(() =>
  t('components.theme_switcher.current', {
    theme: t(`components.theme_switcher.${preference.value}`),
  })
)

const currentIcon = computed(
  () =>
    options.find(option => option.value === preference.value)?.icon ??
    'lucide:monitor'
)

function close(restoreFocus = false) {
  if (root.value) {
    root.value.open = false
  }

  if (restoreFocus) {
    trigger.value?.focus({ preventScroll: true })
  }
}

function choose(value: (typeof options)[number]['value']) {
  setTheme(value === 'system' ? null : value)

  close(true)
}

function handleEscape(event: KeyboardEvent) {
  if (root.value?.open) {
    event.preventDefault()

    close(true)
  }
}

function handleFocusOut(event: FocusEvent) {
  if (
    event.relatedTarget instanceof Node &&
    !root.value?.contains(event.relatedTarget)
  ) {
    close()
  }
}

function handleOutsidePointer(event: PointerEvent) {
  if (event.target instanceof Node && !root.value?.contains(event.target)) {
    close()
  }
}

watch(
  () => route.fullPath,
  () => close()
)

onMounted(() => {
  mounted.value = true
  document.addEventListener('pointerdown', handleOutsidePointer)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleOutsidePointer)
})
</script>

<style lang="scss" scoped>
.theme-switcher {
  position: relative;
  flex: none;
  width: $control-size;
  min-height: $control-size;

  &__trigger {
    display: flex;
    align-items: center;
    justify-content: center;
    width: $control-size;
    min-height: $control-size;
    border-radius: 4px;
    color: var(--color-accent);
    list-style: none;
    cursor: pointer;

    &::-webkit-details-marker {
      display: none;
    }

    &:hover {
      background: var(--color-hover);
    }
  }

  .iconify {
    flex: none;
    width: 1.25rem;
    height: 1.25rem;
  }

  &__options {
    position: absolute;
    z-index: 1;
    inset-inline-end: 0;
    top: calc(100% + #{$space-8});
    width: max-content;
    max-width: min(18rem, calc(100vw - 2 * #{$page-gutter}));
    padding: $space-8;
    border: 1px solid var(--color-border);
    border-radius: $radius-control;
    background: var(--color-surface);
    box-shadow: 0 8px 24px rgba($shadow-color, 0.2);
  }

  &__option {
    display: flex;
    align-items: center;
    gap: $space-8;
    width: 100%;
    padding: $space-8;
    border: 0;
    border-radius: 4px;
    text-align: start;

    &:hover,
    &[aria-pressed='true'] {
      background: var(--color-secondary);
    }
  }

  &__check {
    margin-inline-start: auto;
    visibility: hidden;
  }

  &__option[aria-pressed='true'] &__check {
    visibility: visible;
  }
}

@media (forced-colors: active) {
  .theme-switcher__option[aria-pressed='true'] {
    outline: 1px solid Highlight;
    outline-offset: -1px;
  }
}
</style>
