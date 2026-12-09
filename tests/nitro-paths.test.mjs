import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadNuxtConfig } from 'nuxt/kit'

const config = await loadNuxtConfig({
  cwd: fileURLToPath(new URL('../', import.meta.url)),
  dotenv: false,
})

function assertNitroPath(path) {
  // Nitro interpolates these paths into generated imports without escaping them
  assert.doesNotMatch(path, /\\/)
  assert.ok(existsSync(path), `Missing Nitro source: ${path}`)
}

test('development registers a bundle-safe contact plugin and Worker watch paths', () => {
  const nitro = {
    options: {
      dev: true,
      preset: 'nitro-dev',
      entry: 'existing-entry',
      plugins: ['existing-plugin'],
      devServer: { watch: ['existing-watch'] },
    },
  }

  config.hooks['nitro:init'](nitro)

  assert.equal(nitro.options.entry, 'existing-entry')
  assert.equal(nitro.options.plugins[0], 'existing-plugin')
  assert.equal(nitro.options.plugins.length, 2)

  assertNitroPath(nitro.options.plugins[1])

  assert.ok(nitro.options.plugins[1].endsWith('/server/dev/contact-plugin.ts'))
  assert.equal(nitro.options.devServer.watch[0], 'existing-watch')
  assert.equal(nitro.options.devServer.watch.length, 3)

  for (const path of nitro.options.devServer.watch.slice(1)) {
    assertNitroPath(path)
  }
})

test('production uses a normalized Worker entry without registering the dev plugin', () => {
  const hooks = []

  const nitro = {
    options: {
      dev: false,
      preset: 'cloudflare-module',
      entry: 'existing-entry',
      plugins: [],
    },
    hooks: {
      hook(name) {
        hooks.push(name)
      },
    },
  }

  config.hooks['nitro:init'](nitro)

  assertNitroPath(nitro.options.entry)

  assert.ok(nitro.options.entry.endsWith('/server/worker.ts'))
  assert.deepEqual(nitro.options.plugins, [])
  assert.deepEqual(hooks, ['compiled'])
})

test('other production presets retain their entry and plugins', () => {
  const nitro = {
    options: {
      dev: false,
      preset: 'node-server',
      entry: 'existing-entry',
      plugins: ['existing-plugin'],
    },
  }

  config.hooks['nitro:init'](nitro)

  assert.equal(nitro.options.entry, 'existing-entry')
  assert.deepEqual(nitro.options.plugins, ['existing-plugin'])
})
