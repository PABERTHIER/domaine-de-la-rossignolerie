// https://nuxt.com/docs/api/configuration/nuxt-config
import { appendFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { pageSeo, robotsContent } from './app/data/seo'
import type { PageSeoDefinition } from './app/types/seo'
import {
  contactEmail,
  externalLinks,
  siteName,
  socialLinks,
} from './app/data/site'

const development = process.env.NODE_ENV === 'development'

const siteUrl = development
  ? 'http://localhost:3000'
  : (
      process.env.NUXT_SITE_URL ||
      'https://domaine-de-la-rossignolerie.pierreantoinebrt.workers.dev'
    ).replace(/\/$/, '')

const indexable = !development && process.env.NUXT_SITE_ENV !== 'preview'

export default defineNuxtConfig({
  app: {
    head: {
      link: [
        {
          rel: 'icon',
          type: 'image/png',
          sizes: '64x64',
          href: '/favicon.png', // TODO: Replace with /favicon.ico
        },
      ],
      title: siteName,
      meta: [
        {
          name: 'viewport',
          content: 'width=device-width, initial-scale=1, viewport-fit=cover',
        },
        { name: 'application-name', content: siteName },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
        {
          name: 'apple-mobile-web-app-title',
          content: siteName,
        },
      ],
      templateParams: {
        separator: '-',
      },
    },
  },
  ssr: true,
  components: [
    {
      path: '~/components',
      pathPrefix: false,
    },
  ],
  plugins: [],
  build: {
    transpile: [],
  },
  nitro: {
    // Nuxt's bindings proxy cannot run same-Worker Durable Objects; preview uses Wrangler
    // The development plugin runs ContactGate separately from Nuxt's Node server
    preset: development ? 'nitro-dev' : 'cloudflare_module',
    cloudflare: {
      deployConfig: true,
      nodeCompat: true,
    },
  },
  hooks: {
    'nitro:init'(nitro) {
      if (nitro.options.dev) {
        // These Worker sources are compiled by Wrangler, outside Nitro's module graph
        nitro.options.devServer.watch.push(
          fileURLToPath(new URL('./server/durable', import.meta.url)),
          fileURLToPath(
            new URL('./server/dev/contact-worker.ts', import.meta.url)
          )
        )

        nitro.options.plugins.push(
          fileURLToPath(
            new URL('./server/dev/contact-plugin.ts', import.meta.url)
          )
        )

        return
      }

      if (nitro.options.preset !== 'cloudflare-module') {
        return
      }

      // Extend the Workers entry only; Nuxt dev and other build targets keep theirs
      nitro.options.entry = fileURLToPath(
        new URL('./server/worker.ts', import.meta.url)
      )

      nitro.hooks.hook('compiled', async () => {
        // Nitro 2 emits overlapping cache rules; Cloudflare combines them
        // Keep latest.json fresh and hashed metadata/fonts immutable
        await appendFile(
          join(nitro.options.output.publicDir, '_headers'),
          `
/_nuxt/builds/latest.json
  ! Cache-Control
  Cache-Control: public, max-age=1, immutable

/_nuxt/builds/meta/:filename
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable

/_nuxt/fonts/:filename
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
`
        )
      })
    },
  },
  typescript: {
    strict: true,
  },
  modules: [
    '@nuxt/icon',
    '@nuxtjs/i18n',
    '@nuxtjs/seo',
    '@nuxt/fonts',
    '@nuxt/eslint',
  ],
  imports: {
    dirs: [],
  },
  runtimeConfig: {
    contact: {
      enabled: false,
      devRemote: false,
      origin: siteUrl,
      from: 'site@domainedelarossignolerie.com',
      to: contactEmail,
      rateLimitSecret: '',
    },
    public: {
      i18n: {
        baseUrl: siteUrl,
      },
    },
  },
  icon: {
    mode: 'svg',
    provider: 'none',
    clientBundle: {
      // Include conditional and error-page icons without a runtime API request
      icons: [
        'lucide:arrow-up',
        'lucide:arrow-up-right',
        'lucide:arrow-left',
        'lucide:arrow-right',
        'lucide:check',
        'lucide:chevron-down',
        'lucide:languages',
        'lucide:menu',
        'lucide:monitor',
        'lucide:moon',
        'lucide:sun',
        'lucide:minus',
        'lucide:plus',
        'lucide:shrink',
        'lucide:x',
        ...socialLinks.map(link => link.icon),
      ],
    },
  },
  fonts: {
    defaults: {
      weights: [400, 700],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
    },
    families: [
      { name: 'Oswald', provider: 'google', weights: [400], global: true },
      { name: 'Roboto', provider: 'google', global: true },
    ],
  },
  i18n: {
    baseUrl: siteUrl,
    defaultLocale: 'fr',
    langDir: 'locales',
    strategy: 'prefix',
    locales: [
      { code: 'fr', language: 'fr-FR', name: 'Français', file: 'fr-FR.json' },
      { code: 'en', language: 'en-US', name: 'English', file: 'en-US.json' },
    ],
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'i18n_redirected',
      redirectOn: 'root',
    },
  },
  css: [
    '~/styles/default.scss',
    '~/styles/keyframes.scss',
    '~/styles/shared.scss',
  ],
  vite: {
    css: {
      preprocessorOptions: {
        scss: {
          additionalData: '@use "@/styles/variables.scss" as *;',
        },
      },
    },
    optimizeDeps: {
      include: [
        '@unhead/schema-org/vue',
        '@vue/devtools-core',
        '@vue/devtools-kit',
        'lenis',
      ],
    },
    plugins: [],
  },
  compatibilityDate: '2026-11-21',
  devtools: {
    enabled: true,
  },
  site: {
    // Resolve origin/indexing above once, ahead of the module's runtime-env priority (0)
    _priority: 1,
    url: siteUrl,
    name: siteName,
    defaultLocale: 'fr-FR',
    trailingSlash: false,
    indexable,
  },
  robots: {
    robotsEnabledValue: robotsContent.indexable,
    robotsDisabledValue: robotsContent.blocked,
  },
  aiReady: false, // SEO v6 bundles AI Ready; this SSR site does not publish AI content endpoints
  skewProtection: false, // No persistent local asset cache is configured for Workers
  sitemap: {
    // The registry covers every public page; avoid duplicate auto-discovered routes overriding their images
    excludeAppSources: ['nuxt:pages'],
    // Runtime SSR pages aren't crawled for images by the sitemap module
    // i18n expands each record into FR/EN with reciprocal alternates
    urls: Object.values(pageSeo)
      .filter((page: PageSeoDefinition) => page.indexable !== false)
      .map(page => ({
        loc: page.path,
        _i18nTransform: true,
        images: page.images.map(loc => ({ loc })),
      })),
  },
  schemaOrg: {
    reactive: true,
    identity: {
      type: 'Organization',
      name: siteName,
      url: siteUrl,
      logo: `${siteUrl}/images/brand/bird-320.webp`, // TODO: Need a svg logo
      image: `${siteUrl}/images/brand/bird-320.webp`,
      sameAs: [externalLinks.instagram],
    },
  },
  unhead: {
    vite: {
      // Preserve this helper's reactive useSchemaOrg call on the client
      // Other server-only composables can still be removed normally
      treeshake: {
        filter: {
          exclude: [/[/\\]app[/\\]composables[/\\]usePageSeo\.ts(?:\?|$)/],
        },
      },
    },
  },
  ogImage: {
    enabled: false,
  },
})
