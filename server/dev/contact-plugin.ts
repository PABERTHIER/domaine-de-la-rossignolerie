/* eslint-disable no-console -- Development-only runtime and simulated email diagnostics. */
import { isIP } from 'node:net'
import { getRequestURL } from 'h3'
import { defineNitroPlugin, useRuntimeConfig } from 'nitropack/runtime'
import { contactConfiguration } from '../utils/contact'
import type { ContactBindings } from '../types/contact-cloudflare'

async function startContactRuntime() {
  const runtime = useRuntimeConfig()
  const config = contactConfiguration(runtime.contact)

  if (!config) {
    return
  }

  // Keep Wrangler's Node tooling external to Nitro's runtime transformations
  const wranglerPackage = 'wrangler'

  const { createTestHarness } = (await import(
    wranglerPackage
  )) as typeof import('wrangler')

  const remote = String(runtime.contact.devRemote) === 'true'

  const server = createTestHarness({
    root: process.cwd(),
    workers: [
      {
        config: {
          name: 'rossignolerie-contact-dev',
          main: 'server/dev/contact-worker.ts',
          compatibility_date: '2026-11-21',
          compatibility_flags: ['nodejs_compat'],
          send_email: [
            {
              name: 'CONTACT_EMAIL',
              destination_address: config.to,
              allowed_sender_addresses: [config.from],
              remote,
            },
          ],
          durable_objects: {
            bindings: [{ name: 'CONTACT_GATE', class_name: 'ContactGate' }],
          },
          migrations: [
            { tag: 'contact-dev-v1', new_sqlite_classes: ['ContactGate'] },
          ],
        },
      },
    ],
  })

  let bindings: ContactBindings

  try {
    await server.listen()
    bindings = await server.getWorker<ContactBindings>().getEnv()
  } catch (error) {
    await server.close()

    throw error
  }

  console.info(
    remote
      ? '[contact:dev] Real email delivery enabled; submissions send to the configured test recipient.'
      : '[contact:dev] Email delivery is simulated; no real messages are sent.'
  )

  return { server, bindings }
}

// Registered only for Nuxt development; Wrangler stays out of production output
export default defineNitroPlugin(app => {
  // Nitro 2 does not await plugin functions; contact requests await setup instead
  const ready = startContactRuntime().catch(error => {
    console.error(
      '[contact:dev] Could not start the local contact runtime.',
      error
    )
  })

  app.hooks.hook('close', async () => {
    const local = await ready

    await local?.server.close()
  })

  app.hooks.hook('request', async event => {
    const path = getRequestURL(event).pathname

    if (path !== '/api/contact' && path !== '/api/contact/status') {
      return
    }

    const local = await ready

    if (!local) {
      return
    }

    // Nuxt may proxy over a Unix socket. Local tests then share a loopback identity.
    // Browser-supplied forwarding headers remain ignored.
    const peer = event.node.req.socket.remoteAddress
    const ip = peer && isIP(peer) ? peer : '127.0.0.1'
    const headers = new Headers({ 'cf-connecting-ip': ip })

    event.context.cloudflare = {
      env: local.bindings,
      request: new Request(getRequestURL(event), { headers }),
    }
  })

  app.hooks.hook('afterResponse', async event => {
    if (!event.path.startsWith('/api/contact')) {
      return
    }

    const local = await ready

    if (!local) {
      return
    }

    for (const log of local.server.getLogs()) {
      console.info(`[contact:dev] ${log.message}`)
    }

    local.server.clearLogs()
  })
})
