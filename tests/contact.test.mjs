import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { createApp, defineEventHandler, toWebHandler } from 'h3'

// Test existing TypeScript modules with Node 24 and the project's compiler
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && context.parentURL) {
      const moduleUrl = new URL(specifier + '.ts', context.parentURL)

      if (existsSync(moduleUrl)) {
        return nextResolve(moduleUrl.href, context)
      }
    }

    return nextResolve(specifier, context)
  },
  load(moduleUrl, context, nextLoad) {
    if (moduleUrl.endsWith('.ts')) {
      return {
        format: 'module',
        shortCircuit: true,
        source: ts.transpileModule(
          readFileSync(fileURLToPath(moduleUrl), 'utf8'),
          {
            compilerOptions: {
              module: ts.ModuleKind.ESNext,
              target: ts.ScriptTarget.ES2022,
            },
          }
        ).outputText,
      }
    }

    return nextLoad(moduleUrl, context)
  },
})

const { ContactGate } = await import('../server/durable/contact-gate.ts')
const { ContactError, contactConfiguration, validateEnquiry } =
  await import('../server/utils/contact.ts')
const { contactBindings, deliverEnquiry } =
  await import('../server/utils/contact-cloudflare.ts')
const { limitContactRequest } =
  await import('../server/utils/contact-rate-limit.ts')
const { readContactStream } = await import('../server/utils/contact-body.ts')
const {
  checkContactRequest,
  contactClientIp,
  contactFailure,
  readContactBody,
} = await import('../server/utils/contact-request.ts')

const contactConfig = {
  origin: 'https://estate.example',
  from: 'site@estate.example',
  to: 'owner@example.net',
  rateLimitSecret: 'a'.repeat(64),
}

const createEnquiry = () =>
  validateEnquiry({
    email: 'visitor@example.net',
    message: 'A question about the wines.\nMerci !',
    name: 'Visitor',
    phone: '',
    website: '',
    requestId: crypto.randomUUID(),
  })

function createContactFixture(
  sendEmail = async () => ({ messageId: 'mock-email-id' })
) {
  const database = new DatabaseSync(':memory:')

  let scheduledAlarm = null
  const backgroundTasks = []

  const durableObjectState = {
    storage: {
      sql: {
        exec(query, ...values) {
          const statement = database.prepare(query)

          if (statement.columns().length) {
            return statement.all(...values)
          }

          statement.run(...values)

          return []
        },
      },
      transactionSync(callback) {
        database.exec('BEGIN')

        try {
          const transactionResult = callback()

          database.exec('COMMIT')

          return transactionResult
        } catch (error) {
          database.exec('ROLLBACK')

          throw error
        }
      },
      async getAlarm() {
        return scheduledAlarm
      },
      async setAlarm(timestamp) {
        scheduledAlarm = timestamp
      },
    },
    waitUntil(promise) {
      backgroundTasks.push(promise)
    },
  }

  const sentMessages = []

  const emailEnvironment = {
    CONTACT_EMAIL: {
      async send(message) {
        sentMessages.push(message)

        return sendEmail(message)
      },
    },
  }

  let contactGate = new ContactGate(durableObjectState, emailEnvironment)

  return {
    database,
    durableObjectState,
    sentMessages,
    backgroundTasks,
    emailEnvironment,
    restart() {
      contactGate = new ContactGate(durableObjectState, emailEnvironment)
    },
    bindings: {
      ...emailEnvironment,
      CONTACT_GATE: {
        idFromName: name => name,
        get: () => ({ fetch: request => contactGate.fetch(request) }),
      },
    },
    async alarm() {
      await contactGate.alarm()
    },
  }
}

test('streamed bodies enforce the byte cap and total read deadline', async context => {
  const oversizedStream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(24_001))
      controller.close()
    },
  })

  await assert.rejects(
    readContactStream(oversizedStream),
    error => error.statusCode === 413
  )

  context.mock.timers.enable({ apis: ['setTimeout'] })

  const stalledStream = new ReadableStream({ start() {} })

  const timeoutAssertion = assert.rejects(
    readContactStream(stalledStream),
    error => error.statusCode === 408
  )

  context.mock.timers.tick(5000)

  await timeoutAssertion
})

test('configuration is disabled by default and requires complete private settings and native bindings', () => {
  assert.equal(contactConfiguration(contactConfig), undefined)
  assert.equal(
    contactConfiguration({
      ...contactConfig,
      enabled: true,
      rateLimitSecret: '',
    }),
    undefined
  )
  assert.equal(
    contactConfiguration({
      ...contactConfig,
      enabled: true,
      from: 'visitor\n@example.net',
    }),
    undefined
  )
  assert.equal(
    contactConfiguration({
      ...contactConfig,
      enabled: true,
      origin: contactConfig.origin + '/path',
    }),
    undefined
  )
  assert.deepEqual(
    contactConfiguration({ ...contactConfig, enabled: 'true' }),
    contactConfig
  )
  assert.equal(contactBindings({ context: {} }), undefined)
})

test('native mail uses the fixed sender and recipient, visitor Reply-To, and plain text', async () => {
  const contactFixture = createContactFixture()
  const submittedEnquiry = createEnquiry()

  assert.deepEqual(
    await deliverEnquiry(
      submittedEnquiry,
      contactConfig,
      contactFixture.bindings
    ),
    {
      accepted: true,
    }
  )
  assert.equal(contactFixture.sentMessages.length, 1)
  assert.equal(contactFixture.sentMessages[0].from, contactConfig.from)
  assert.equal(contactFixture.sentMessages[0].to, contactConfig.to)
  assert.equal(contactFixture.sentMessages[0].replyTo, submittedEnquiry.email)
  assert.ok(
    contactFixture.sentMessages[0].text.includes(submittedEnquiry.message)
  )
  assert.ok(!('html' in contactFixture.sentMessages[0]))

  const storedSubmissions = JSON.stringify(
    contactFixture.database.prepare('SELECT * FROM submissions').all()
  )

  for (const value of [
    submittedEnquiry.email,
    submittedEnquiry.message,
    submittedEnquiry.requestId,
    contactConfig.from,
  ]) {
    assert.ok(!storedSubmissions.includes(value))
  }
})

test('retries and concurrent submissions send once, including after object recreation', async () => {
  let resolveSend

  const contactFixture = createContactFixture(
    () =>
      new Promise(resolve => {
        resolveSend = resolve
      })
  )

  const submittedEnquiry = createEnquiry()
  const firstDelivery = deliverEnquiry(
    submittedEnquiry,
    contactConfig,
    contactFixture.bindings
  )

  while (!resolveSend) {
    await new Promise(resolve => setImmediate(resolve))
  }

  await assert.rejects(
    deliverEnquiry(submittedEnquiry, contactConfig, contactFixture.bindings),
    error => error.statusCode === 502
  )

  resolveSend({ messageId: 'accepted-id' })

  await firstDelivery

  contactFixture.restart()

  assert.deepEqual(
    await deliverEnquiry(
      submittedEnquiry,
      contactConfig,
      contactFixture.bindings
    ),
    {
      accepted: true,
    }
  )

  assert.equal(contactFixture.sentMessages.length, 1)

  await assert.rejects(
    deliverEnquiry(
      { ...submittedEnquiry, message: 'Changed payload' },
      contactConfig,
      contactFixture.bindings
    ),
    error => error.statusCode === 422
  )
})

test('ambiguous errors and malformed provider results do not report success or resend', async () => {
  for (const sendEmail of [
    async () => {
      throw new Error('transport failed')
    },
    async () => ({}),
  ]) {
    const contactFixture = createContactFixture(sendEmail)
    const submittedEnquiry = createEnquiry()

    for (let attemptIndex = 0; attemptIndex < 2; attemptIndex++) {
      await assert.rejects(
        deliverEnquiry(
          submittedEnquiry,
          contactConfig,
          contactFixture.bindings
        ),
        error => error.statusCode === 502
      )
    }

    assert.equal(contactFixture.sentMessages.length, 1)
  }
})

test('explicit pre-acceptance rejection allows a manual retry and returns a safe error', async () => {
  let shouldRejectSend = true

  const contactFixture = createContactFixture(async () => {
    if (shouldRejectSend) {
      throw Object.assign(new Error('private provider details'), {
        code: 'E_RATE_LIMIT_EXCEEDED',
      })
    }

    return { messageId: 'accepted-id' }
  })

  const submittedEnquiry = createEnquiry()

  await assert.rejects(
    deliverEnquiry(submittedEnquiry, contactConfig, contactFixture.bindings),
    error =>
      error.statusCode === 503 &&
      error.retryAfter === 60 &&
      !error.message.includes('private')
  )

  shouldRejectSend = false

  assert.deepEqual(
    await deliverEnquiry(
      submittedEnquiry,
      contactConfig,
      contactFixture.bindings
    ),
    {
      accepted: true,
    }
  )

  assert.equal(contactFixture.sentMessages.length, 2)
})

test('storage failure fails closed before sending', async () => {
  const contactFixture = createContactFixture()

  contactFixture.durableObjectState.storage.transactionSync = () => {
    throw new Error('storage unavailable')
  }

  await assert.rejects(
    deliverEnquiry(createEnquiry(), contactConfig, contactFixture.bindings),
    error => error.statusCode === 503
  )

  assert.equal(contactFixture.sentMessages.length, 0)
})

test('a provider acceptance followed by a storage failure cannot trigger a duplicate send', async () => {
  const contactFixture = createContactFixture()
  const executeSql = contactFixture.durableObjectState.storage.sql.exec

  contactFixture.durableObjectState.storage.sql.exec = (query, ...values) => {
    if (query.includes("status = 'accepted'")) {
      throw new Error('storage acknowledgement failed')
    }

    return executeSql(query, ...values)
  }

  const submittedEnquiry = createEnquiry()

  await assert.rejects(
    deliverEnquiry(submittedEnquiry, contactConfig, contactFixture.bindings),
    error => error.statusCode === 503
  )
  await assert.rejects(
    deliverEnquiry(submittedEnquiry, contactConfig, contactFixture.bindings),
    error => error.statusCode === 502
  )

  assert.equal(contactFixture.sentMessages.length, 1)
})

test('timeout preserves the reservation while late acceptance completes', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })

  let resolveSend

  const contactFixture = createContactFixture(
    () =>
      new Promise(resolve => {
        resolveSend = resolve
      })
  )

  const submittedEnquiry = createEnquiry()
  const firstDelivery = deliverEnquiry(
    submittedEnquiry,
    contactConfig,
    contactFixture.bindings
  )

  while (!resolveSend) {
    await new Promise(resolve => setImmediate(resolve))
  }

  const timeoutAssertion = assert.rejects(
    firstDelivery,
    error => error.statusCode === 502
  )

  context.mock.timers.tick(8000)

  await timeoutAssertion

  await assert.rejects(
    deliverEnquiry(submittedEnquiry, contactConfig, contactFixture.bindings),
    error => error.statusCode === 502
  )

  resolveSend({ messageId: 'late-acceptance' })

  await Promise.all(contactFixture.backgroundTasks)

  assert.deepEqual(
    await deliverEnquiry(
      submittedEnquiry,
      contactConfig,
      contactFixture.bindings
    ),
    {
      accepted: true,
    }
  )

  assert.equal(contactFixture.sentMessages.length, 1)
})

test('global/IP quotas are atomic and retain the established windows', async () => {
  const contactFixture = createContactFixture()

  const attempts = await Promise.allSettled(
    Array.from({ length: 10 }, () =>
      limitContactRequest('192.0.2.1', contactConfig, contactFixture.bindings)
    )
  )

  assert.equal(
    attempts.filter(attempt => attempt.status === 'fulfilled').length,
    5
  )

  const rateLimitError = attempts.find(
    attempt => attempt.status === 'rejected'
  ).reason

  assert.equal(rateLimitError.statusCode, 429)
  assert.ok(rateLimitError.retryAfter > 0 && rateLimitError.retryAfter <= 900)
  assert.ok(
    !JSON.stringify(
      contactFixture.database.prepare('SELECT * FROM counters').all()
    ).includes('192.0.2.1')
  )

  contactFixture.database
    .prepare('DELETE FROM counters WHERE key LIKE ?')
    .run('ip:%')

  for (let ipIndex = 0; ipIndex < 25; ipIndex++) {
    await limitContactRequest(
      '198.51.100.' + ipIndex,
      contactConfig,
      contactFixture.bindings
    )
  }

  await assert.rejects(
    limitContactRequest('203.0.113.1', contactConfig, contactFixture.bindings),
    error => error.statusCode === 429 && error.retryAfter > 900
  )

  contactFixture.database
    .prepare("UPDATE counters SET expires = 0 WHERE key = 'hour'")
    .run()

  for (let round = 0; round < 3; round++) {
    if (round) {
      contactFixture.database
        .prepare("UPDATE counters SET expires = 0 WHERE key = 'hour'")
        .run()
    }

    for (
      let requestIndex = 0;
      requestIndex < (round === 2 ? 10 : 30);
      requestIndex++
    ) {
      await limitContactRequest(
        `round-${round}-${requestIndex}`,
        contactConfig,
        contactFixture.bindings
      )
    }
  }

  await assert.rejects(
    limitContactRequest('fresh-ip', contactConfig, contactFixture.bindings),
    error => error.statusCode === 429 && error.retryAfter > 3600
  )
})

test('cleanup removes expired counters and deduplication records', async () => {
  const contactFixture = createContactFixture()

  await limitContactRequest('192.0.2.1', contactConfig, contactFixture.bindings)
  await deliverEnquiry(createEnquiry(), contactConfig, contactFixture.bindings)

  contactFixture.database.prepare('UPDATE counters SET expires = 0').run()
  contactFixture.database.prepare('UPDATE submissions SET expires = 0').run()

  await contactFixture.alarm()

  assert.equal(
    contactFixture.database.prepare('SELECT COUNT(*) AS n FROM counters').get()
      .n,
    0
  )
  assert.equal(
    contactFixture.database
      .prepare('SELECT COUNT(*) AS n FROM submissions')
      .get().n,
    0
  )
})

test('Cloudflare IP context is required and untrusted forwarding headers are ignored', () => {
  assert.throws(
    () =>
      contactClientIp({
        context: {},
        node: { req: { headers: { 'cf-connecting-ip': '192.0.2.1' } } },
      }),
    ContactError
  )

  const createCloudflareEvent = ipAddress => ({
    context: {
      cloudflare: {
        request: new Request('https://estate.example', {
          headers: { 'cf-connecting-ip': ipAddress },
        }),
      },
    },
  })

  assert.equal(contactClientIp(createCloudflareEvent('192.0.2.1')), '192.0.2.1')
  assert.equal(
    contactClientIp(createCloudflareEvent('2001:0db8:0:0:0:0:0:1')),
    '[2001:db8::1]'
  )
  assert.throws(
    () => contactClientIp(createCloudflareEvent('192.0.2.1, 198.51.100.1')),
    ContactError
  )
})

test('request validation rejects hostile origin, unknown fields, honeypot, invalid UTF-8 and oversized streamed bodies', async () => {
  const app = createApp().use(
    defineEventHandler(async event => {
      try {
        checkContactRequest(event, contactConfig.origin)

        return validateEnquiry(await readContactBody(event))
      } catch (error) {
        return contactFailure(event, error)
      }
    })
  )

  const handleRequest = toWebHandler(app)

  const createRequest = (body, headerOverrides = {}) =>
    new Request('https://estate.example/api/contact', {
      method: 'POST',
      headers: {
        origin: contactConfig.origin,
        'Content-Type': 'application/json',
        ...headerOverrides,
      },
      body,
    })

  assert.equal(
    (await handleRequest(createRequest(JSON.stringify(createEnquiry()))))
      .status,
    200
  )

  for (const [body, headers] of [
    [JSON.stringify(createEnquiry()), { origin: 'https://attacker.example' }],
    [JSON.stringify({ ...createEnquiry(), to: 'attacker@example.net' }), {}],
    [JSON.stringify({ ...createEnquiry(), website: 'bot' }), {}],
    [new Uint8Array([0xff, 0xfe]), {}],
    [' '.repeat(24_001), {}],
  ]) {
    assert.ok((await handleRequest(createRequest(body, headers))).status >= 400)
  }
})
