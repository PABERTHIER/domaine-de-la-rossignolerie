import type { ContactFieldError } from '../../app/types/contact'

export const contactLimits = {
  name: 120,
  phone: 60,
  email: 254,
  message: 5000,
  website: 200,
} as const

export type ContactField = keyof typeof contactLimits
export type Enquiry = Record<ContactField, string> & { requestId: string }
export type ContactCode = 'invalid' | 'failure' | 'unavailable' | 'rate'

export class ContactError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: ContactCode,
    readonly fields: Partial<Record<ContactField, ContactFieldError>> = {},
    readonly retryAfter?: number
  ) {
    super(code)
  }
}

function hasContactControls(value: string, multiline = false) {
  return Array.from(value).some(character => {
    const code = character.charCodeAt(0)

    return (
      (code < 32 && !(multiline && [9, 10, 13].includes(code))) ||
      (code >= 127 && code <= 159)
    )
  })
}

export function validContactEmail(value: string) {
  return (
    value.length <= contactLimits.email &&
    value.indexOf('@') <= 64 &&
    /^[a-z\d!#$%&'*+/=?^_`{|}~.-]+@(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/i.test(
      value
    ) &&
    !value.includes('..') &&
    !value.startsWith('.') &&
    !value.includes('.@')
  )
}

export function validateEnquiry(input: unknown): Enquiry {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ContactError(422, 'invalid')
  }

  const source = input as Record<string, unknown>
  const fields: Partial<Record<ContactField, ContactFieldError>> = {}
  const result = {} as Enquiry

  if (
    Object.keys(source).some(
      key => key !== 'requestId' && !Object.hasOwn(contactLimits, key)
    )
  ) {
    throw new ContactError(422, 'invalid')
  }

  for (const field of Object.keys(contactLimits) as ContactField[]) {
    const value = source[field] === undefined ? '' : source[field]

    result[field] = ''

    if (typeof value !== 'string' || value.length > contactLimits[field]) {
      fields[field] = 'length_error'
    } else if (hasContactControls(value, field === 'message')) {
      fields[field] = 'characters_error'
    } else {
      result[field] = value.trim().replace(/\r\n?/g, '\n')
    }
  }

  if (!fields.email && !validContactEmail(result.email)) {
    fields.email = result.email ? 'email_error' : 'required_error'
  }

  if (!fields.message && !result.message) {
    fields.message = 'required_error'
  }

  if (Object.keys(fields).length) {
    throw new ContactError(422, 'invalid', fields)
  }

  if (
    result.website ||
    typeof source.requestId !== 'string' ||
    !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(
      source.requestId
    )
  ) {
    throw new ContactError(422, 'invalid')
  }

  result.requestId = source.requestId.toLowerCase()

  return result
}

export interface ContactConfiguration {
  origin: string
  from: string
  to: string
  rateLimitSecret: string
}

// Nuxt runtime environment overrides can arrive as strings
export function contactConfiguration(
  input: Record<string, unknown>
): ContactConfiguration | undefined {
  if (input.enabled !== true && input.enabled !== 'true') {
    return
  }

  const keys = ['origin', 'from', 'to', 'rateLimitSecret'] as const

  if (keys.some(key => typeof input[key] !== 'string' || !input[key])) {
    return
  }

  const config = Object.fromEntries(
    keys.map(key => [key, input[key]])
  ) as unknown as ContactConfiguration

  try {
    const origin = new URL(config.origin)
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)

    if (
      origin.origin !== config.origin ||
      (origin.protocol !== 'https:' && !(local && origin.protocol === 'http:'))
    ) {
      return
    }
  } catch {
    return
  }

  if (
    !validContactEmail(config.from) ||
    !validContactEmail(config.to) ||
    !/^[a-f\d]{64}$/i.test(config.rateLimitSecret)
  ) {
    return
  }

  return config
}
