<template>
  <img
    :key="src"
    ref="image"
    class="image"
    :class="{ 'image--loading': skeleton && pending }"
    :src="src"
    :srcset="resolvedSrcset"
    :sizes="resolvedSrcset ? sizes : undefined"
    :width="width ?? dimensions?.[0]"
    :height="height ?? dimensions?.[1]"
    :alt="alt"
    :loading="priority ? 'eager' : loading"
    :fetchpriority="priority ? 'high' : 'auto'"
    decoding="async"
    @load="syncImageState"
    @error="syncImageState" />
</template>

<script setup lang="ts">
import { imageDimensions } from '~/data/imageDimensions'
import media from '~/data/media.json'
import type { ImageDimensions } from '~/types/image'

const {
  src,
  alt,
  width = undefined,
  height = undefined,
  srcset = undefined,
  sizes = '100vw',
  priority = false,
  loading = 'lazy',
  skeleton = true,
  ssrSkeleton = true,
} = defineProps<{
  src: string
  alt: string
  width?: number | string
  height?: number | string
  srcset?: string
  sizes?: string
  priority?: boolean
  loading?: 'lazy' | 'eager'
  skeleton?: boolean
  // Transparent images can defer the placeholder until completion is detectable
  ssrSkeleton?: boolean
}>()

const emit = defineEmits<{ failure: [failed: boolean] }>()

const dimensions = computed(() => {
  const catalog: Readonly<Record<string, ImageDimensions | undefined>> =
    imageDimensions

  return Object.hasOwn(catalog, src) ? catalog[src] : undefined
})

const resolvedSrcset = computed(() => {
  if (srcset !== undefined) {
    return srcset
  }

  const entry = Object.values(media).find(item => item.src === src)

  return entry?.variants
    .map(variant => `${variant.src} ${variant.width}w`)
    .join(', ')
})

const image = useTemplateRef('image')
const pending = ref(ssrSkeleton)

let reportedFailure: boolean | undefined

function reportFailure(failed: boolean) {
  if (failed === reportedFailure) {
    return
  }

  reportedFailure = failed

  emit('failure', failed)
}

function syncImageState(event?: Event) {
  const element = image.value

  if (!element || (event && event.target !== element)) {
    return
  }

  // Read the current request, including cached completion and responsive-image changes
  // An event from an earlier request must not override a successful current image
  pending.value = !element.complete

  reportFailure(element.complete && element.naturalWidth === 0)
}

onMounted(syncImageState)

watch(
  [() => src, resolvedSrcset, () => sizes, () => skeleton],
  () => syncImageState(),
  { flush: 'post' }
)
</script>

<style lang="scss" scoped>
.image {
  display: block;
  min-width: 0;
  max-width: 100%;
  height: auto;
  object-fit: contain;

  &--loading {
    background: linear-gradient(110deg, $cream 20%, $paper 50%, $cream 80%);
    background-size: 200% 100%;
    animation: skeletonReveal 0s 0.15s backwards;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .image--loading {
    animation:
      skeletonReveal 0s 0.15s backwards,
      skeletonShimmer 1.8s ease-in-out 0.15s infinite;
  }
}

@media (scripting: none) {
  .image--loading {
    background: none;
    animation: none;
  }
}
</style>
