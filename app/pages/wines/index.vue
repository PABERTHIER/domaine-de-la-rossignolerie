<template>
  <div class="wines-page">
    <div class="page-intro">
      <h1 id="wines-title">{{ t('pages.wines.title') }}</h1>
      <p>{{ t('pages.wines.intro') }}</p>
    </div>
    <div class="wines-page__collection">
      <div
        class="wines-page__tabs"
        :role="interactive ? 'tablist' : 'navigation'"
        aria-labelledby="wines-title">
        <a
          v-for="(wine, index) in wines"
          :id="`wine-tab-${wine.id}`"
          :key="wine.id"
          ref="tabs"
          class="wines-page__tab"
          :href="wineLinks[index]"
          :role="interactive ? 'tab' : undefined"
          :aria-selected="interactive ? active === index : undefined"
          :aria-current="!interactive && active === index ? 'page' : undefined"
          :aria-controls="interactive ? `wine-panel-${wine.id}` : undefined"
          :tabindex="interactive ? (active === index ? 0 : -1) : undefined"
          @click="onTabClick($event, index)"
          @keydown="onTabKey($event, index)">
          {{ t(`pages.wines.items.${wine.id}.title`) }}
        </a>
      </div>
      <section
        v-for="(wine, index) in wines"
        :id="`wine-panel-${wine.id}`"
        :key="wine.id"
        class="wines-page__panel"
        :role="interactive ? 'tabpanel' : undefined"
        :aria-labelledby="
          interactive ? `wine-tab-${wine.id}` : `wine-title-${wine.id}`
        "
        :hidden="active !== index"
        :tabindex="interactive ? 0 : undefined">
        <div class="wines-page__identity">
          <p class="wines-page__grape">{{ wine.grape }}</p>
          <h2 :id="`wine-title-${wine.id}`">
            {{ t(`pages.wines.items.${wine.id}.title`) }}
          </h2>
        </div>
        <Image
          class="wines-page__bottle"
          :src="media[wine.image].src"
          :alt="t(`pages.wines.items.${wine.id}.alt`)"
          sizes="6rem"
          :ssr-skeleton="false"
          :priority="active === index" />
        <div class="wines-page__notes">
          <p>{{ t(`pages.wines.items.${wine.id}.origin`) }}</p>
          <p>{{ t(`pages.wines.items.${wine.id}.notes`) }}</p>
          <p class="wines-page__production">
            {{ t('pages.wines.production', { count: n(wine.production) }) }}
          </p>
          <NuxtLink :to="localePath('/contact')">
            {{ t('pages.wines.enquiry') }}
            <Icon name="lucide:arrow-right" aria-hidden="true" />
          </NuxtLink>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import media from '~/data/media.json'
import { wines } from '~/data/wines'

const { t, n } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
const router = useRouter()
const nuxtApp = useNuxtApp()

const tabs = useTemplateRef<HTMLAnchorElement[]>('tabs')

const interactive = ref(false)

const active = computed(() => {
  const requested = route.query.wine
  const index =
    typeof requested === 'string'
      ? wines.findIndex(wine => wine.id === requested)
      : -1

  return index >= 0 ? index : 0
})

const wineLinks = computed(() =>
  wines.map(
    wine =>
      router.resolve({
        path: localePath('/wines'),
        query: { ...route.query, wine: wine.id },
        hash: interactive.value ? route.hash : '',
      }).href
  )
)

function selectWine(index: number) {
  const wine = wines[index]

  if (!wine) {
    return
  }

  if (route.query.wine !== wine.id) {
    void router.replace({
      path: route.path,
      query: { ...route.query, wine: wine.id },
      hash: route.hash,
    })
  }
}

watch(
  active,
  async (index, _previous, onCleanup) => {
    let frame = 0
    let cancelled = false

    onCleanup(() => {
      cancelled = true
      cancelAnimationFrame(frame)
    })

    await nuxtApp.$overlayScroll.whenUnlocked()

    if (cancelled) {
      return
    }

    // Let selected-label styling settle before measuring wrapped tab rows
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const tab = tabs.value?.find(
          tab => tab.id === `wine-tab-${wines[index]?.id}`
        )

        if (
          active.value !== index ||
          !tab?.isConnected ||
          document.activeElement !== tab
        ) {
          return
        }

        const header = document.querySelector<HTMLElement>('.site-header')

        const top =
          header && getComputedStyle(header).position === 'sticky'
            ? Math.max(0, header.getBoundingClientRect().bottom) + 16
            : 16

        const bounds = tab.getBoundingClientRect()
        const bottom = window.innerHeight - 16

        const delta =
          bounds.top < top
            ? bounds.top - top
            : bounds.bottom > bottom
              ? bounds.bottom - bottom
              : 0

        if (delta) {
          nuxtApp.$lenis.resize()
          nuxtApp.$lenis.scrollTo(window.scrollY + delta, { immediate: true })
        }
      })
    })
  },
  { flush: 'post' }
)

function onTabClick(event: MouseEvent, index: number) {
  if (
    !interactive.value ||
    event.defaultPrevented ||
    event.button !== 0 ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return
  }

  event.preventDefault()

  selectWine(index)
}

function onTabKey(event: KeyboardEvent, index: number) {
  if (!interactive.value || event.altKey || event.ctrlKey || event.metaKey) {
    return
  }

  let next: number

  switch (event.key) {
    case ' ':
      event.preventDefault()
      selectWine(index)

      return
    case 'ArrowRight':
      next = (index + 1) % wines.length
      break
    case 'ArrowLeft':
      next = (index + wines.length - 1) % wines.length
      break
    case 'Home':
      next = 0
      break
    case 'End':
      next = wines.length - 1
      break
    default:
      return
  }

  event.preventDefault()

  selectWine(next)
  tabs.value?.find(tab => tab.id === `wine-tab-${wines[next]?.id}`)?.focus()
}

onMounted(() => {
  interactive.value = true
})

useHead(usePageSeo('wines'))
</script>

<style lang="scss" scoped>
.wines-page {
  &__collection {
    width: calc(100% - 2 * #{$page-gutter});
    max-width: 70rem;
    margin: 0 auto clamp(32px, 8vw, 96px);
    color: $ink;
    background: $sage;
  }

  &__tabs {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr));
    background: $cream;
  }

  &__tab {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
    min-height: $control-size;
    padding: $space-16 $space-8;
    border: 0;
    border-bottom: 3px solid transparent;
    color: $ink;
    line-height: 1.4;
    text-align: center;
    text-decoration: none;
    overflow-wrap: anywhere;

    &[aria-selected='true'],
    &[aria-current='page'] {
      border-bottom-color: $green;
      background: $sage;
      font-weight: 700;
    }

    &:focus-visible {
      position: relative;
      z-index: 1;
      outline-offset: -4px;
    }
  }

  &__panel {
    display: grid;
    gap: $space-32;
    padding: clamp(24px, 4vw, 64px);

    &[hidden] {
      display: none;
    }

    h2 {
      margin: $space-8 0 0;
      color: $ink;
      font-size: clamp(2.3rem, 4vw, 3.6rem);
      text-transform: uppercase;
      overflow-wrap: anywhere;
    }
  }

  &__identity,
  &__notes {
    min-width: 0;
  }

  &__grape {
    margin: 0;
    letter-spacing: 0.08em;
  }

  &__bottle {
    justify-self: center;
    width: auto;
    height: 21rem;
    max-width: 100%;
    object-fit: contain;
  }

  &__notes {
    p:first-child {
      margin-top: 0;
    }

    a {
      display: inline-flex;
      align-items: center;
      gap: $space-8;
      min-height: $control-size;
      color: $ink;

      svg {
        flex-shrink: 0;
      }
    }
  }

  &__production {
    margin-top: $space-32;
  }
}

@media (min-width: $breakpoint-tablet) {
  .wines-page {
    &__panel {
      grid-template-columns: minmax(0, 1fr) minmax(0, 0.65fr) minmax(0, 1.4fr);
      align-items: center;
    }
  }
}

@media (forced-colors: active) {
  .wines-page__tab[aria-selected='true'],
  .wines-page__tab[aria-current='page'] {
    border-bottom-color: Highlight;
  }
}
</style>
