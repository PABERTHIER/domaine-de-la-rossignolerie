# domaine-de-la-rossignolerie

[![Build][build-badge]][build-link]
[![Website][release-badge]][release-link]

A French-first website project for Domaine de la Rossignolerie, a wine estate in Chalonnes-sur-Loire, Anjou.

The current deployment is [domainedelarossignolerie][release-link].

The source uses Nuxt 4, Vue 3, TypeScript, SCSS, French/US English locales and Cloudflare Workers SSR output.

## Routes And Shared Shell

| Entry           | URL                  | Current behavior                                                          |
| --------------- | -------------------- | ------------------------------------------------------------------------- |
| Language entry  | `/`                  | Nuxt I18n selects a locale from browser language or its preference cookie |
| French pages    | `/fr`, `/fr/...`     | French content and metadata using file-based paths                        |
| English pages   | `/en`, `/en/...`     | Equivalent US English content on the same page paths                      |
| Legacy home     | `/home`              | One-hop permanent redirect to the French home                             |
| Unknown content | Unmatched URL        | Localized 404 shell and home recovery                                     |
| Former services | Recorded legacy path | One-hop permanent redirect to the French home                             |

The default layout owns the skip link, focusable `main-content` landmark and content-driven flex shell.
It also mounts [SiteTooltip](app/components/common/SiteTooltip.vue), which reads localized `data-tooltip` text on mouse hover or deliberate keyboard focus.
Controls remain understandable on touch without hints; viewer hints stay inside the visible panel marked with `data-tooltip-boundary`.
Page compositions and their metadata calls live in [app/pages](app/pages/).
The header brand returns home; primary destinations belong in [navigation.ts](app/data/navigation.ts).
Compact navigation uses a native details/summary disclosure from the first render and opens below the header without moving page content.
Its links remain available through that disclosure without JavaScript; CSS selects the compact or desktop presentation.
The independent error shell has its own skip link, main, status heading, proportional bird mark and localized recovery.
Native modified clicks remain available on recovery links.

Route scrolling and completed-navigation focus share one Lenis instance and overlay-release contract.
Saved positions take priority over anchors and can wait briefly for delayed content height.
Native touch, Ctrl-wheel zoom, reduced motion and cleanup on navigation/unmount remain part of that contract.
The focus-visible plugin distinguishes pointer interaction from deliberate keyboard input.

## Develop Locally

Use Node.js 24 and the Yarn release pinned in [package.json](package.json).
The [Yarn configuration](.yarnrc.yml) uses the `node-modules` linker and a three-day minimum package age.
Enable Corepack during launcher setup, then reproduce the dependency lockfile:

```sh
corepack enable
yarn install --immutable
```

Use `corepack yarn <command>` when the Yarn launcher is unavailable.
On PowerShell hosts that block `yarn.ps1`, use `yarn.cmd <command>`.

Start development, normally on `http://localhost:3000`:

```sh
yarn dev
```

Development loads `.env`, then the optional ignored `.dev.vars` overrides.
The contact form can run with simulated or explicitly enabled real email delivery during `yarn dev`, without a production build.
See [local contact testing](.agents/docs/contact-processing.md#local-verification-and-policy-review) for configuration and sending-domain requirements.

### Production

Build SSR output:

```sh
yarn build
```

Preview the corresponding output locally:

```sh
yarn preview
```

| Command             | Purpose                                                                    |
| ------------------- | -------------------------------------------------------------------------- |
| `yarn dev`          | Start the Nuxt development server                                          |
| `yarn format:check` | Check application Vue, TypeScript, SCSS and locale JSON formatting         |
| `yarn format`       | Format application/locale files; prefer changed-file scope for small edits |
| `yarn typecheck`    | Check Nuxt and Vue types                                                   |
| `yarn test:contact` | Check contact validation, shared protection and delivery using mocks       |
| `yarn lint`         | Run ESLint with its Prettier integration                                   |
| `yarn lint:fix`     | Apply lint fixes and review the result                                     |
| `yarn build`        | Build production Nuxt SSR output                                           |
| `yarn generate`     | Generate static output for a deliberate route/asset-delivery check         |
| `yarn preview`      | Run Nuxt preview for the built target; Workers output uses Wrangler        |
| `yarn deploy`       | Build and deploy to Cloudflare Workers                                     |
| `yarn postinstall`  | Prepare generated Nuxt types; also runs after installation                 |
| `yarn profile`      | Profile a production build                                                 |

There is no `test` script in the package file.
`format` and `format:check` exclude Markdown and root configuration files.
Check changed Markdown explicitly with Prettier using `--check --prose-wrap preserve --end-of-line lf`, and check root configuration/workflow files separately.
Run type checking and lint sequentially because Nuxt regenerates their shared configuration.
Use [shared verification](AGENTS.md#verification) for checks appropriate to the task.

## Direct Dependencies

Consult [package.json](package.json) for declared versions and [yarn.lock](yarn.lock) for resolved versions.

| Dependencies                                                                             | Purpose or current status                                                 |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `nuxt`                                                                                   | Routing, Vue application build, SSR and prerendering                      |
| `@nuxtjs/i18n`                                                                           | French/English messages, prefixed routes and language preference          |
| `@nuxtjs/seo`                                                                            | Site configuration, metadata, robots, sitemap and structured-data modules |
| `@nuxt/fonts`                                                                            | Oswald/Roboto resolution and locally served font files                    |
| `@nuxt/icon`, `@iconify-json/lucide`                                                     | Icon component and locally bundled Lucide icons                           |
| `lenis`                                                                                  | Smooth wheel scrolling and coordinated history restoration                |
| `rolldown`                                                                               | Nuxt bundler peer dependency                                              |
| `@nuxt/eslint`, `eslint`, `eslint-config-prettier`, `eslint-plugin-prettier`, `prettier` | Linting and formatting configuration/tooling                              |
| `typescript`, `vue-tsc`, `@types/node`                                                   | Nuxt, Vue and Node API declarations and type checking                     |
| `sass`                                                                                   | Global and scoped SCSS compilation                                        |
| `wrangler`                                                                               | Cloudflare Workers local preview and deployment                           |

Verify runtime API availability against Node 24 independently of the declaration package version.
Nuxt Fonts resolves Oswald 400 and Roboto 400/700, normal style, with Latin/Latin Extended subsets.
Rendered heading/body rules select the families; inspect computed styles and actual font requests when changing typography.

## Project Map

| Location                                                          | Responsibility                                                                               |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [app.vue](app/app.vue)                                            | Root page/layout composition, route announcements and locale head ownership                  |
| [Default layout](app/layouts/default.vue)                         | Skip link, focusable main and safe-area-aware flex shell                                     |
| [Pages](app/pages/)                                               | File-based page compositions and localized page metadata                                     |
| [Error shell](app/error.vue)                                      | Status-preserving localized error metadata and recovery                                      |
| [Common components](app/components/common/)                       | Shared image, photo grid/viewer, logo and language controls                                  |
| [Layout components](app/components/layout/)                       | Header, primary navigation and footer                                                        |
| [Composables](app/composables/)                                   | Page SEO, media queries, screen-size state and overlay-lease lifecycle                       |
| [Data](app/data/)                                                 | Site/wine/project identities, responsive media, measured dimensions, SEO and legacy mappings |
| [Navigation catalogue](app/data/navigation.ts)                    | Ordered primary destinations and translation keys                                            |
| [Shared types](app/types/)                                        | Image/media and page SEO contracts                                                           |
| [Styles](app/styles/)                                             | CSS-free tokens, global defaults/focus/motion and reusable classes                           |
| [Plugins](app/plugins/), [router options](app/router.options.ts)  | Lenis, overlay coordination, completed focus and pointer/keyboard modality                   |
| [Server legacy middleware](server/middleware/legacy-redirects.ts) | Permanent redirects from recorded source URLs to French pages                                |
| [Error response plugin](server/plugins/error-robots.ts)           | Non-indexable HTTP error responses, including JSON errors                                    |
| [Contact API](server/api/), [utilities](server/utils/)            | Native Cloudflare email, request validation, shared limits and duplicate protection          |
| [Locale files](i18n/locales/)                                     | Matching `fr-FR.json` and `en-US.json` message ownership                                     |
| [Public files](public/)                                           | Estate imagery, favicon, licenses and authored crawler policy                                |
| [Nuxt configuration](nuxt.config.ts)                              | Modules, fonts, stylesheet injection, origins, sitemap and organization schema               |

## Public Assets And Fonts

The [media manifest](app/data/media.json) defines image identities and responsive sources; the [dimension catalog](app/data/imageDimensions.ts) records measured file dimensions.
Image organization, naming and preservation rules live in [AGENTS.md](AGENTS.md#public-assets-and-fonts).

Nuxt Fonts resolves Oswald and Roboto at build time and emits locally served font files.
The [Oswald](public/licenses/oswald.txt) and [Roboto](public/licenses/roboto.txt) license notices are included in `public/licenses/`.

## Deploy On Cloudflare Workers

The existing Worker is `domaine-de-la-rossignolerie`, served at `https://domaine-de-la-rossignolerie.pierreantoinebrt.workers.dev`.
Use the connected Cloudflare Workers project rather than creating a Cloudflare Pages project.
The [Wrangler configuration](wrangler.jsonc) owns the Worker name, compatibility date, observability and runtime variables.
Keep non-secret runtime variables in this file; Wrangler deployment uses repository configuration instead of dashboard-only variable edits.
Nuxt uses Nitro's `cloudflare_module` preset with Node compatibility and generates `.output/server/wrangler.json` plus the `.wrangler/deploy/config.json` pointer.
The build appends three cache overrides: `latest.json` stays fresh, while metadata named by build ID and fonts remain immutable.
Nitro 2 otherwise generates overlapping rules that Cloudflare combines into conflicting `Cache-Control` directives.
See Cloudflare's [header override rules](https://developers.cloudflare.com/workers/static-assets/headers/#detach-a-header).
Nitro owns the generated entry point and static asset binding; do not edit those generated files or set an Output Directory override.
`yarn generate` is an optional static-delivery check; Workers deployment uses the SSR build.

For the already connected Workers Builds project, configure:

| Setting                           | Value                                                |
| --------------------------------- | ---------------------------------------------------- |
| Root directory                    | Repository root                                      |
| Node.js version                   | `24` (build variable `NODE_VERSION`)                 |
| Automatic dependency installation | Enabled (Yarn is detected from the project)          |
| Build command                     | `corepack yarn build`                                |
| Production deploy command         | `corepack yarn wrangler deploy`                      |
| Preview deploy command            | `corepack yarn wrangler preview`                     |
| Optional origin override          | `NUXT_SITE_URL`; defaults to the current Workers URL |

Cloudflare's [build settings](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) distinguish build variables from Worker runtime variables.
The [build image](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/) reads the Yarn version from `packageManager`; leave automatic dependency installation enabled.
Production needs no site-environment variable.
For preview deployments, set build variable `NUXT_SITE_ENV=preview` to disable indexing; branch names are not used to infer the environment.
`NUXT_SITE_URL` is optional in every environment: when omitted, preview metadata also uses the current Workers URL.
Set it to the preview's exact origin if you want preview-specific canonical, sharing and sitemap URLs.
Uploading a production artifact to a version URL retains that artifact's production metadata; build separately for a non-indexable preview.

For local verification and manual deployment:

```sh
yarn build
yarn preview
# Validate the generated deployment without uploading it:
yarn wrangler deploy --dry-run
# Authenticate once when you want to deploy from your machine:
yarn wrangler login
yarn deploy
```

`yarn preview` retains Nuxt's preview command and selects the runtime for the built target.
For Workers output it delegates to Wrangler; it cannot run a Workers bundle as a plain Node server.
Wrangler is a development dependency for consistent local emulation and deployment tooling; it is not included in the browser or production Worker bundle.
It adds dependency-install time and disk usage, not visitor download weight.
Cloudflare deployments use Wrangler too; declaring it locally pins the CLI through `yarn.lock` rather than relying on whichever version an on-demand CLI invocation resolves.

The canonical origin defaults to the current Workers URL and can be overridden with build-time `NUXT_SITE_URL` when changing the public domain.
Development uses localhost and is non-indexable; builds marked with `NUXT_SITE_ENV=preview` are also non-indexable.
Production and local production builds are indexable.
This build-time selection takes priority over the SEO module's environment defaults so locale links, social metadata, schema and sitemaps use the same origin.
Rebuild after changing origin or environment settings and check the actual URLs and response directives.
Store local Worker secrets only in ignored `.dev.vars` files, and production secrets through Cloudflare; never commit them.

French/English routes use `/fr` and `/en`.
The root is a language-detection entry point, with French default and the `i18n_redirected` preference cookie.
Explicit localized URLs remain authoritative.
Only implemented pages belong in the typed SEO registry and sitemap.

The [page helper](app/composables/usePageSeo.ts) supplies reactive page metadata, sharing image details and structured data.
[app.vue](app/app.vue) owns canonical/hreflang links, HTML language and OG locale.
The [registry](app/data/seo.ts) owns page paths, schema types, image descriptions and sitemap images; [types/seo.ts](app/types/seo.ts) owns its contracts.
The narrow Unhead transform exclusion retains client schema updates from the helper.

[public/_robots.txt](public/_robots.txt) is merged by Nuxt Robots and retains `Content-Usage: train-ai=n`.
Nuxt supplies the sitemap declaration; do not add a duplicate public `robots.txt` or hardcoded sitemap origin.
Inspect production-style rules locally with `/robots.txt?mockProductionEnv`.
AI Ready, Skew Protection and generated OG images are disabled.
See [SEO guidance](.agents/docs/SEO.md) for metadata, environment and crawler checks.

## Configuration And CI

The [contact setup and processing guide](.agents/docs/contact-processing.md) covers Cloudflare email/domain setup, Durable Object protection, private environment variables, API contracts and policy facts to confirm.
The recommended sender is `site@domainedelarossignolerie.com`; the visitor's mandatory email is used as Reply-To.
The website can remain on its Workers URL while the separate sending domain is onboarded in the Worker's Cloudflare account.
Configure the sending domain, recipient and private HMAC secret through that guide before enabling production delivery.
The contact API is disabled by default; configuration readiness does not establish provider health or inbox delivery.

| Location                                                                                           | Responsibility                                                               |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [package.json](package.json), [yarn.lock](yarn.lock), [.yarnrc.yml](.yarnrc.yml)                   | Commands, declared/resolved dependencies and package-manager settings        |
| [tsconfig.json](tsconfig.json)                                                                     | Strict TypeScript compiler options                                           |
| [eslint.config.mjs](eslint.config.mjs), [.prettierrc](.prettierrc), [.editorconfig](.editorconfig) | Linting, formatting and file conventions                                     |
| [CI workflow](.github/workflows/ci.yml)                                                            | Node 24, pinned Yarn, immutable installation, lint and mocked contact checks |
| [Editor settings](.vscode/settings.json)                                                           | ESLint save actions and French-source localization assistance                |

CI uses the same Yarn pin as the manifest.
Its build-named job installs dependencies and runs lint and mocked contact tests; it does not replace local type, production-build or generation checks.
For shared behavior, inspect the different consumers and direct/client navigation in both locales.
For presentation changes, include keyboard, touch, short screens, enlarged text and reduced motion.
Report unavailable deployment, crawler, real-device and assistive-technology coverage instead of treating a build as a full-site audit.

## Project Guidance

| Resource                                               | Purpose                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------- |
| [AGENTS.md](AGENTS.md)                                 | Shared constraints, current architecture, commands and verification |
| [.agents/README.md](.agents/README.md)                 | Guide/skill/instruction catalogs and evidence levels                |
| [Copilot entry point](.github/copilot-instructions.md) | Access to the same shared requirements                              |
| [Brand context](.agents/docs/brand-context.md)         | Estate identity and factual boundaries                              |
| [Content direction](.agents/docs/content-direction.md) | French-first copy, wine facts and US English                        |
| [Design system](.agents/docs/design-system.md)         | Palette, fonts, stylesheet ownership and visual conventions         |
| [UX principles](.agents/docs/ux-principles.md)         | Responsive journeys and mobile acceptance                           |
| [Accessibility](.agents/docs/accessibility.md)         | Current ownership and manual audit coverage                         |
| [SEO](.agents/docs/SEO.md)                             | Head ownership, origins, indexing and discovery                     |

Codex uses `AGENTS.md` and repository skills; Copilot enters through its dedicated file.
Select focused workflows from the [skill catalog](AGENTS.md#available-skills) and read matching [scoped instructions](AGENTS.md#tool-integration-and-scoped-instructions).
All Git commands remain prohibited unless the user explicitly lifts the restriction.

[build-badge]: https://github.com/PABERTHIER/domaine-de-la-rossignolerie/actions/workflows/ci.yml/badge.svg
[build-link]: https://github.com/PABERTHIER/domaine-de-la-rossignolerie/actions/workflows/ci.yml

[release-badge]: https://img.shields.io/badge/website-Domaine%20de%20la%20Rossignolerie-285a5b
[release-link]: https://domaine-de-la-rossignolerie.pierreantoinebrt.workers.dev
