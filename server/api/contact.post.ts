import { defineEventHandler } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import {
  ContactError,
  contactConfiguration,
  validateEnquiry,
} from '../utils/contact'
import { contactBindings, deliverEnquiry } from '../utils/contact-cloudflare'
import { limitContactRequest } from '../utils/contact-rate-limit'
import {
  checkContactRequest,
  contactClientIp,
  contactFailure,
  contactResponseHeaders,
  readContactBody,
} from '../utils/contact-request'

export default defineEventHandler(async event => {
  contactResponseHeaders(event)

  try {
    const runtime = useRuntimeConfig(event)

    checkContactRequest(event, runtime.contact.origin)

    const config = contactConfiguration(runtime.contact)
    const bindings = contactBindings(event)

    if (!config || !bindings) {
      throw new ContactError(503, 'unavailable')
    }

    await limitContactRequest(contactClientIp(event), config, bindings)

    const enquiry = validateEnquiry(await readContactBody(event))

    return await deliverEnquiry(enquiry, config, bindings)
  } catch (error) {
    return contactFailure(event, error)
  }
})
