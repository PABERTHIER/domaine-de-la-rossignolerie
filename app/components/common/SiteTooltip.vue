<template>
  <Teleport :to="container">
    <div
      v-if="visible"
      :id="tooltipId"
      ref="tooltip"
      class="site-tooltip"
      :class="{
        'site-tooltip--dialog': container !== 'body',
        'site-tooltip--above': position.above,
      }"
      role="tooltip"
      :style="{
        left: `${position.x}px`,
        top: `${position.y}px`,
        visibility: positioned ? 'visible' : 'hidden',
      }">
      {{ label }}
    </div>
  </Teleport>
</template>

<script setup lang="ts">
const route = useRoute()

const visible = ref(false)
const positioned = ref(false)
const label = ref('')

const container = shallowRef<HTMLElement | 'body'>('body')
const tooltip = useTemplateRef('tooltip')

const tooltipId = useId()
const position = ref({ x: 0, y: 0, above: true })

let activeTarget: HTMLElement | null = null
let pendingTarget: HTMLElement | null = null
let openedByFocus = false
let delayTimer: ReturnType<typeof setTimeout> | undefined
let leaveTimer: ReturnType<typeof setTimeout> | undefined
let positionFrame = 0
let hoverMedia: MediaQueryList | undefined
let observer: MutationObserver | undefined
let resizeObserver: ResizeObserver | undefined

function isAvailable(target: HTMLElement) {
  const modal = document.querySelector('dialog:modal')

  return (
    target.isConnected &&
    !!target.dataset.tooltip?.trim() &&
    !!target.getClientRects().length &&
    !target.matches(':disabled, [aria-disabled="true"]') &&
    !target.closest('[inert]') &&
    (!modal || modal.contains(target))
  )
}

function tooltipTarget(event: Event) {
  const target =
    event.target instanceof Element
      ? event.target.closest<HTMLElement>('[data-tooltip]')
      : null

  return target && isAvailable(target) ? target : null
}

function cancelLeave() {
  clearTimeout(leaveTimer)
  leaveTimer = undefined
}

function hide() {
  clearTimeout(delayTimer)
  cancelLeave()

  observer?.disconnect()
  resizeObserver?.disconnect()

  if (activeTarget) {
    const descriptions = (activeTarget.getAttribute('aria-describedby') ?? '')
      .split(/\s+/)
      .filter(id => id && id !== tooltipId)

    if (descriptions.length) {
      activeTarget.setAttribute('aria-describedby', descriptions.join(' '))
    } else {
      activeTarget.removeAttribute('aria-describedby')
    }
  }

  delayTimer = undefined
  pendingTarget = null
  activeTarget = null
  openedByFocus = false

  visible.value = false
  positioned.value = false
  container.value = 'body'

  if (positionFrame) {
    cancelAnimationFrame(positionFrame)
    positionFrame = 0
  }
}

function updatePosition(target: HTMLElement) {
  const surface = container.value === 'body' ? null : container.value
  const dialog = surface?.closest('dialog')

  if (
    !isAvailable(target) ||
    (target.closest<HTMLElement>('[data-tooltip-boundary], dialog[open]') ??
      null) !== surface ||
    (dialog && !dialog.open)
  ) {
    hide()

    return
  }

  const text = target.dataset.tooltip?.trim() ?? ''

  if (text !== label.value) {
    label.value = text
    positioned.value = false

    // Measure the new text after Vue renders it, avoiding a stale-width flash
    void nextTick(schedulePosition)

    return
  }

  const rect = target.getBoundingClientRect()
  const bounds = surface?.getBoundingClientRect()
  const viewport = window.visualViewport

  // Page hints stay clear of the shell, while shell hints stay free
  const header =
    !surface && !target.closest('.site-header')
      ? document.querySelector('.site-header')?.getBoundingClientRect()
      : null

  const footer =
    !surface && !target.closest('.site-footer')
      ? document.querySelector('.site-footer')?.getBoundingClientRect()
      : null

  const left = Math.max(viewport?.offsetLeft ?? 0, bounds?.left ?? 0)

  const top = Math.max(
    viewport?.offsetTop ?? 0,
    bounds?.top ?? header?.bottom ?? 0
  )

  const right = Math.min(
    (viewport?.offsetLeft ?? 0) + (viewport?.width ?? window.innerWidth),
    bounds?.right ?? window.innerWidth
  )

  const bottom = Math.min(
    (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight),
    bounds?.bottom ?? footer?.top ?? window.innerHeight
  )

  if (
    rect.bottom <= top ||
    rect.top >= bottom ||
    rect.right <= left ||
    rect.left >= right
  ) {
    // Native focus may scroll after its focus event and first layout frame
    if (
      openedByFocus &&
      !positioned.value &&
      document.activeElement === target
    ) {
      return
    }

    hide()

    return
  }

  const width = tooltip.value?.offsetWidth ?? 0
  const height = tooltip.value?.offsetHeight ?? 0
  const gap = 18
  const gutter = 12

  const above =
    rect.top - top >= height + gap + gutter ||
    rect.top - top > bottom - rect.bottom

  const x = Math.max(
    left + gutter,
    Math.min(rect.left + (rect.width - width) / 2, right - width - gutter)
  )

  const y = Math.max(
    top + gutter,
    Math.min(
      above ? rect.top - height - gap : rect.bottom + gap,
      bottom - height - gutter
    )
  )

  position.value = {
    x:
      x -
      (bounds?.left ?? 0) -
      (surface?.clientLeft ?? 0) +
      (surface?.scrollLeft ?? 0),
    y:
      y -
      (bounds?.top ?? 0) -
      (surface?.clientTop ?? 0) +
      (surface?.scrollTop ?? 0),
    above,
  }
  positioned.value = true
}

function schedulePosition() {
  if (!visible.value || !activeTarget || positionFrame) {
    return
  }

  positionFrame = requestAnimationFrame(() => {
    positionFrame = 0

    if (activeTarget) {
      updatePosition(activeTarget)
    }
  })
}

function show(target: HTMLElement, fromFocus = false) {
  delayTimer = undefined
  pendingTarget = null

  if (!isAvailable(target)) {
    return
  }

  activeTarget = target
  openedByFocus = fromFocus

  label.value = target.dataset.tooltip?.trim() ?? ''

  // A body teleport cannot appear above a native modal's top layer
  container.value =
    target.closest<HTMLElement>('[data-tooltip-boundary], dialog[open]') ??
    'body'

  visible.value = true

  const descriptions = target.getAttribute('aria-describedby')?.trim()

  target.setAttribute(
    'aria-describedby',
    [descriptions, tooltipId].filter(Boolean).join(' ')
  )

  // Also catch ancestor removal, inertness and modal closure while a hint is open
  observer?.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: [
      'data-tooltip',
      'disabled',
      'aria-disabled',
      'inert',
      'open',
    ],
  })

  void nextTick(() => {
    if (activeTarget === target) {
      // Let native keyboard-focus scrolling settle before the first measurement
      schedulePosition()

      resizeObserver?.observe(target)

      if (tooltip.value) {
        resizeObserver?.observe(tooltip.value)
      }
    }
  })
}

function handlePointerOver(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || !hoverMedia?.matches) {
    return
  }

  if (event.target instanceof Node && tooltip.value?.contains(event.target)) {
    cancelLeave()

    return
  }

  const target = tooltipTarget(event)

  if (target && target === activeTarget) {
    cancelLeave()

    return
  }

  if (!target || target === pendingTarget) {
    return
  }

  hide()

  pendingTarget = target

  delayTimer = setTimeout(() => show(target), 450)
}

function handlePointerOut(event: PointerEvent) {
  if (event.pointerType !== 'mouse') {
    return
  }

  const target = tooltipTarget(event)

  const fromTooltip =
    event.target instanceof Node && tooltip.value?.contains(event.target)

  const related = event.relatedTarget

  if (
    related instanceof Node &&
    (activeTarget?.contains(related) ||
      tooltip.value?.contains(related) ||
      pendingTarget?.contains(related))
  ) {
    return
  }

  if (target && target === pendingTarget) {
    hide()
  } else if ((target === activeTarget || fromTooltip) && !openedByFocus) {
    cancelLeave()
    leaveTimer = setTimeout(hide, 150)
  }
}

function handleFocusIn(event: FocusEvent) {
  const target = tooltipTarget(event)

  if (
    document.documentElement.hasAttribute('data-pointer-input') ||
    !target?.matches(':focus-visible')
  ) {
    return
  }

  const previousDialog =
    event.relatedTarget instanceof Element
      ? event.relatedTarget.closest('dialog')
      : null

  // Suppress automatic modal entry/return focus, but show deliberate Tab focus
  if (target.closest('dialog') !== previousDialog) {
    return
  }

  hide()
  show(target, true)
}

function handleFocusOut(event: FocusEvent) {
  if (event.target === activeTarget) {
    hide()
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') {
    return
  }

  if (visible.value && positioned.value) {
    // Capture before the viewer so the first Escape dismisses only the hint
    event.preventDefault()
    event.stopPropagation()
  }

  hide()
}

onMounted(() => {
  hoverMedia = window.matchMedia('(hover: hover) and (pointer: fine)')
  observer = new MutationObserver(schedulePosition)
  resizeObserver = new ResizeObserver(schedulePosition)

  document.addEventListener('pointerover', handlePointerOver)
  document.addEventListener('pointerout', handlePointerOut)
  document.addEventListener('focusin', handleFocusIn)
  document.addEventListener('focusout', handleFocusOut)
  document.addEventListener('pointerdown', hide, true)
  document.addEventListener('click', hide, true)
  document.addEventListener('keydown', handleKeydown, true)
  document.addEventListener('close', hide, true)
  window.addEventListener('scroll', schedulePosition, {
    capture: true,
    passive: true,
  })
  window.addEventListener('resize', schedulePosition)

  window.visualViewport?.addEventListener('resize', schedulePosition)
  window.visualViewport?.addEventListener('scroll', schedulePosition)
})

onBeforeUnmount(() => {
  hide()

  document.removeEventListener('pointerover', handlePointerOver)
  document.removeEventListener('pointerout', handlePointerOut)
  document.removeEventListener('focusin', handleFocusIn)
  document.removeEventListener('focusout', handleFocusOut)
  document.removeEventListener('pointerdown', hide, true)
  document.removeEventListener('click', hide, true)
  document.removeEventListener('keydown', handleKeydown, true)
  document.removeEventListener('close', hide, true)
  window.removeEventListener('scroll', schedulePosition, true)
  window.removeEventListener('resize', schedulePosition)

  window.visualViewport?.removeEventListener('resize', schedulePosition)
  window.visualViewport?.removeEventListener('scroll', schedulePosition)
})

watch(() => route.fullPath, hide)
</script>

<style lang="scss" scoped>
.site-tooltip {
  position: fixed;
  z-index: $tooltip-z-index;
  width: max-content;
  max-width: min(17.5rem, calc(100vw - #{$space-24}));
  padding: $space-8 $space-12;
  border: $border-width solid $tooltip-border;
  border-radius: $radius-control;
  background: $tooltip-background;
  color: $tooltip-text;
  box-shadow: 0 $space-4 $space-12 rgba($tooltip-background, 0.2);
  font-family: $body-font;
  font-size: 0.875rem;
  font-weight: 400;
  line-height: 1.5;
  text-align: center;
  overflow-wrap: anywhere;

  // Bridge the gap so pointer users can move onto the hint without losing it
  &::before {
    position: absolute;
    right: 0;
    bottom: 100%;
    left: 0;
    height: 18px;
    content: '';
  }

  &--above::before {
    top: 100%;
    bottom: auto;
  }

  &--dialog {
    position: absolute;
    max-width: min(17.5rem, calc(100% - #{$space-24}));
  }
}

@media (forced-colors: active) {
  .site-tooltip {
    border-color: CanvasText;
    background: Canvas;
    color: CanvasText;
    box-shadow: none;
  }
}
</style>
