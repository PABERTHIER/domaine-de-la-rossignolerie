<template>
  <a
    class="photo-preview"
    :href="src"
    :aria-label="openLabel"
    :data-tooltip="openLabel"
    @click="openPhoto">
    <Image
      class="photo-preview__image"
      :class="{ 'photo-preview__image--failed': failed }"
      :src="src"
      :alt="alt"
      :sizes="sizes"
      :priority="priority"
      @failure="failed = $event" />
    <ImageUnavailable v-if="failed" />
    <span class="photo-preview__enlarge" aria-hidden="true">
      <Icon name="lucide:plus" />
    </span>
    <PhotoViewer
      v-if="viewerImage"
      :image="viewerImage"
      :images="images"
      :visible="viewerVisible"
      :opener="viewerOpener"
      @close="closeViewer" />
  </a>
</template>

<script setup lang="ts">
import type { ImageSource } from '~/types/image'

const {
  src,
  alt,
  title,
  sizes = '100vw',
  priority = false,
} = defineProps<{
  src: string
  alt: string
  title: string
  sizes?: string
  priority?: boolean
}>()

const { t } = useI18n()
const failed = ref(false)

const openLabel = computed(() => {
  const label = t('components.photo_preview.open', { caption: alt })

  return failed.value
    ? t('components.image_unavailable.label', { label })
    : label
})
const images = computed<readonly ImageSource[]>(() => [{ src, title, alt }])

const { viewerImage, viewerVisible, viewerOpener, openViewer, closeViewer } =
  useImagePreview(() => images.value)

function openPhoto(event: MouseEvent) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey ||
    !(event.currentTarget instanceof HTMLElement) ||
    typeof HTMLDialogElement === 'undefined' ||
    typeof HTMLDialogElement.prototype.showModal !== 'function'
  ) {
    return
  }

  event.preventDefault()

  openViewer(0, event)
}
</script>

<style lang="scss" scoped>
.photo-preview {
  position: relative;
  display: block;
  min-width: 0;
  overflow: hidden;
  object-fit: cover;

  &__image {
    width: 100%;
    height: 100%;
    max-height: inherit;
    aspect-ratio: inherit;
    object-fit: inherit;

    &--failed {
      visibility: hidden;
    }
  }

  &__enlarge {
    position: absolute;
    right: $space-8;
    bottom: $space-8;
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    color: $green;
    background: $paper;
    font-size: 1.125rem;
    line-height: 1;
    pointer-events: none;
  }
}

@media (min-width: $breakpoint-tablet) {
  .photo-preview__enlarge {
    right: $space-12;
    bottom: $space-12;
    width: 36px;
    height: 36px;
    font-size: 1.25rem;
  }
}

@media (min-width: $breakpoint-desktop) {
  .photo-preview__enlarge {
    width: $control-size;
    height: $control-size;
    font-size: 1.5rem;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .photo-preview__image {
    transition: transform 0.65s cubic-bezier(0.2, 0.7, 0.2, 1);
  }

  @media (hover: hover) and (pointer: fine) {
    .photo-preview:focus-visible .photo-preview__image,
    .photo-preview:hover .photo-preview__image {
      transform: scale(1.04);
    }
  }
}
</style>
