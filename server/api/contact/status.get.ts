import { defineEventHandler } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import { contactConfiguration } from '../../utils/contact'
import { contactBindings } from '../../utils/contact-cloudflare'
import { contactResponseHeaders } from '../../utils/contact-request'

export default defineEventHandler(event => {
  contactResponseHeaders(event)

  const available = Boolean(
    contactConfiguration(useRuntimeConfig(event).contact) &&
    contactBindings(event)
  )

  // Readiness permits an attempt; this endpoint never probes or sends mail
  return {
    available,
    delivery: available ? ('unverified' as const) : ('disabled' as const),
  }
})
