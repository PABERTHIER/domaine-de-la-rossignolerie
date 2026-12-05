import { createHmac } from 'node:crypto'
import type { H3Event } from 'h3'
import { ContactError } from './contact'
import type { ContactConfiguration, Enquiry } from './contact'
import type { ContactBindings } from '../types/contact-cloudflare'

export function contactBindings(event: H3Event): ContactBindings | undefined {
  const env = event.context.cloudflare?.env as
    Partial<ContactBindings> | undefined

  if (
    typeof env?.CONTACT_EMAIL?.send !== 'function' ||
    typeof env.CONTACT_GATE?.idFromName !== 'function' ||
    typeof env.CONTACT_GATE.get !== 'function'
  ) {
    return
  }

  return env as ContactBindings
}

export function contactDigest(value: string, config: ContactConfiguration) {
  return createHmac('sha256', config.rateLimitSecret)
    .update(value)
    .digest('hex')
}

export async function contactGateRequest(
  path: '/admit' | '/send',
  body: Record<string, unknown>,
  config: ContactConfiguration,
  bindings: ContactBindings
) {
  try {
    const gate = bindings.CONTACT_GATE.get(
      bindings.CONTACT_GATE.idFromName(config.origin)
    )

    const response = await gate.fetch(
      new Request(`https://contact.internal${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(path === '/admit' ? 3000 : 10_000),
      })
    )

    const result: unknown = await response.json()

    if (
      response.ok &&
      result &&
      typeof result === 'object' &&
      'accepted' in result &&
      result.accepted === true
    ) {
      return { accepted: true as const }
    }

    if ([422, 429, 502, 503].includes(response.status)) {
      const code =
        response.status === 422
          ? 'invalid'
          : response.status === 429
            ? 'rate'
            : response.status === 502
              ? 'failure'
              : 'unavailable'

      const retry = Number(response.headers.get('Retry-After'))

      throw new ContactError(
        response.status,
        code,
        {},
        Number.isSafeInteger(retry) && retry > 0 && retry <= 86_400
          ? retry
          : undefined
      )
    }

    throw new ContactError(503, 'unavailable', {}, 60)
  } catch (error) {
    if (error instanceof ContactError) {
      throw error
    }

    throw new ContactError(503, 'unavailable', {}, 60)
  }
}

export function deliverEnquiry(
  enquiry: Enquiry,
  config: ContactConfiguration,
  bindings: ContactBindings
) {
  return contactGateRequest(
    '/send',
    {
      key: contactDigest(`request:${enquiry.requestId}`, config),
      fingerprint: contactDigest(
        JSON.stringify({ enquiry, from: config.from, to: config.to }),
        config
      ),
      enquiry,
      from: config.from,
      to: config.to,
    },
    config,
    bindings
  )
}
