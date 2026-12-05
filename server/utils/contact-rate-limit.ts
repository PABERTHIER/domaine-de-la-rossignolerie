import type { ContactConfiguration } from './contact'
import type { ContactBindings } from '../types/contact-cloudflare'
import { contactDigest, contactGateRequest } from './contact-cloudflare'

export async function limitContactRequest(
  ip: string,
  config: ContactConfiguration,
  bindings: ContactBindings
) {
  await contactGateRequest(
    '/admit',
    { ip: contactDigest(`ip:${ip}`, config) },
    config,
    bindings
  )
}
