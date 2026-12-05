import { siteName } from '../../app/data/site'
import { ContactError, validateEnquiry } from '../utils/contact'
import type { Enquiry } from '../utils/contact'
import type {
  ContactEmailBinding,
  ContactGateState,
} from '../types/contact-cloudflare'

const minute = 60_000
const retention = 24 * 60 * minute

interface Submission extends Record<string, unknown> {
  fingerprint: string
  status: 'pending' | 'accepted' | 'rejected' | 'unknown'
  expires: number
}

// Fetch-only Durable Objects do not need an RPC base class
// Each configured origin uses one object, so counters and reservations are global
export class ContactGate {
  constructor(
    private readonly state: ContactGateState,
    private readonly env: { CONTACT_EMAIL?: ContactEmailBinding }
  ) {
    state.storage.sql.exec(`CREATE TABLE IF NOT EXISTS counters (
      key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL
    )`)
    state.storage.sql.exec(`CREATE TABLE IF NOT EXISTS submissions (
      key TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, status TEXT NOT NULL,
      expires INTEGER NOT NULL
    )`)
  }

  async fetch(request: Request): Promise<Response> {
    try {
      if (request.method !== 'POST') {
        return new Response(null, { status: 405 })
      }

      const body: unknown = await request.json()

      if (!body || typeof body !== 'object') {
        throw new ContactError(400, 'invalid')
      }

      await this.scheduleCleanup()

      if (new URL(request.url).pathname === '/admit' && 'ip' in body) {
        if (typeof body.ip !== 'string' || !/^[a-f\d]{64}$/.test(body.ip)) {
          throw new ContactError(400, 'invalid')
        }

        this.admit(body.ip)

        return Response.json({ accepted: true })
      }

      if (new URL(request.url).pathname !== '/send') {
        throw new ContactError(400, 'invalid')
      }

      const input = body as Record<string, unknown>

      if (
        typeof input.key !== 'string' ||
        !/^[a-f\d]{64}$/.test(input.key) ||
        typeof input.fingerprint !== 'string' ||
        !/^[a-f\d]{64}$/.test(input.fingerprint) ||
        typeof input.from !== 'string' ||
        typeof input.to !== 'string'
      ) {
        throw new ContactError(400, 'invalid')
      }

      const enquiry = validateEnquiry(input.enquiry)

      const { key, fingerprint, from, to } = input
      const now = Date.now()

      const duplicate = this.state.storage.transactionSync(() => {
        const previous = Array.from(
          this.state.storage.sql.exec<Submission>(
            'SELECT fingerprint, status, expires FROM submissions WHERE key = ?',
            key
          )
        )[0]

        if (previous && previous.expires > now) {
          if (previous.fingerprint !== fingerprint) {
            throw new ContactError(422, 'invalid')
          }

          if (previous.status === 'accepted') {
            return true
          }

          // A timeout or crash after sending must never start a second send
          if (previous.status !== 'rejected') {
            throw new ContactError(502, 'failure')
          }
        }

        this.state.storage.sql.exec(
          `INSERT OR REPLACE INTO submissions (key, fingerprint, status, expires)
           VALUES (?, ?, 'pending', ?)`,
          key,
          fingerprint,
          now + retention
        )

        return false
      })

      if (duplicate) {
        return Response.json({ accepted: true })
      }

      // The durable reservation is committed before the email binding is called
      const work = this.send(key, enquiry, from, to)
      this.state.waitUntil(work.catch(() => {}))

      let timeout: ReturnType<typeof setTimeout> | undefined

      try {
        await Promise.race([
          work,
          new Promise<never>((_, reject) => {
            timeout = setTimeout(
              () => reject(new ContactError(502, 'failure')),
              8000
            )
          }),
        ])
      } finally {
        clearTimeout(timeout)
      }

      return Response.json({ accepted: true })
    } catch (error) {
      const failure =
        error instanceof ContactError
          ? error
          : new ContactError(503, 'unavailable', {}, 60)

      return Response.json(
        {
          accepted: false,
          error: { code: failure.code, fields: failure.fields },
        },
        {
          status: failure.statusCode,
          headers: failure.retryAfter
            ? { 'Retry-After': String(failure.retryAfter) }
            : {},
        }
      )
    }
  }

  private admit(ip: string) {
    const now = Date.now()
    const limits = [
      { key: 'hour', maximum: 30, duration: 60 * minute },
      { key: 'day', maximum: 100, duration: retention },
      { key: `ip:${ip}`, maximum: 5, duration: 15 * minute },
    ]

    this.state.storage.transactionSync(() => {
      const counters = limits.map(limit => {
        const previous = Array.from(
          this.state.storage.sql.exec<{ count: number; expires: number }>(
            'SELECT count, expires FROM counters WHERE key = ?',
            limit.key
          )
        )[0]

        return {
          ...limit,
          count: previous && previous.expires > now ? previous.count : 0,
          expires:
            previous && previous.expires > now
              ? previous.expires
              : now + limit.duration,
        }
      })

      const retry = Math.max(
        0,
        ...counters
          .filter(counter => counter.count >= counter.maximum)
          .map(counter => counter.expires - now)
      )

      if (retry > 0) {
        throw new ContactError(429, 'rate', {}, Math.ceil(retry / 1000))
      }

      for (const counter of counters) {
        this.state.storage.sql.exec(
          'INSERT OR REPLACE INTO counters (key, count, expires) VALUES (?, ?, ?)',
          counter.key,
          counter.count + 1,
          counter.expires
        )
      }
    })
  }

  private async send(key: string, enquiry: Enquiry, from: string, to: string) {
    try {
      if (!this.env.CONTACT_EMAIL) {
        throw Object.assign(new Error('Email binding unavailable'), {
          code: 'E_EMAIL_SENDING_NOT_READY',
        })
      }

      const result = await this.env.CONTACT_EMAIL.send({
        from,
        to,
        replyTo: enquiry.email,
        subject: `Demande depuis le site du ${siteName}`,
        text: `Nom : ${enquiry.name}\nTéléphone : ${enquiry.phone}\nE-mail : ${enquiry.email}\n\n${enquiry.message}`,
      })

      if (
        typeof result?.messageId !== 'string' ||
        !result.messageId.trim() ||
        result.messageId.length > 200
      ) {
        throw new ContactError(502, 'failure')
      }
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? error.code
          : undefined

      const rejected =
        typeof code === 'string' &&
        [
          'E_SENDER_NOT_VERIFIED',
          'E_SENDER_DOMAIN_NOT_AVAILABLE',
          'E_SENDER_DOMAIN_NOT_CONFIGURED',
          'E_EMAIL_SENDING_NOT_READY',
          'E_RECIPIENT_NOT_ALLOWED',
          'E_RECIPIENT_PLAN_RESTRICTED',
          'E_RECIPIENT_SUPPRESSED',
          'E_ACCOUNT_SUSPENDED',
          'E_RATE_LIMIT_EXCEEDED',
          'E_DAILY_LIMIT_EXCEEDED',
          'E_VALIDATION_ERROR',
          'E_TOO_MANY_RECIPIENTS',
          'E_CONTENT_TOO_LARGE',
        ].includes(code)

      this.state.storage.sql.exec(
        'UPDATE submissions SET status = ? WHERE key = ?',
        rejected ? 'rejected' : 'unknown',
        key
      )

      throw new ContactError(
        rejected ? 503 : 502,
        rejected ? 'unavailable' : 'failure',
        {},
        rejected ? 60 : undefined
      )
    }

    this.state.storage.sql.exec(
      "UPDATE submissions SET status = 'accepted' WHERE key = ?",
      key
    )
  }

  private async scheduleCleanup() {
    if ((await this.state.storage.getAlarm()) === null) {
      await this.state.storage.setAlarm(Date.now() + 15 * minute)
    }
  }

  async alarm() {
    const now = Date.now()

    this.state.storage.sql.exec('DELETE FROM counters WHERE expires <= ?', now)
    this.state.storage.sql.exec(
      'DELETE FROM submissions WHERE expires <= ?',
      now
    )

    const remaining = Array.from(
      this.state.storage.sql.exec<{ total: number }>(
        'SELECT (SELECT COUNT(*) FROM counters) + (SELECT COUNT(*) FROM submissions) AS total'
      )
    )[0]?.total

    if (remaining) {
      await this.state.storage.setAlarm(now + 15 * minute)
    }
  }
}
