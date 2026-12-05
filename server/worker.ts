import nitroHandler from 'nitropack/presets/cloudflare/runtime/cloudflare-module'
import { ContactError } from './utils/contact'
import { maxContactBodyBytes, readContactStream } from './utils/contact-body'

export { ContactGate } from './durable/contact-gate'

// Bound contact bodies before Nitro 2 buffers the original Worker request
export default {
  ...nitroHandler,
  async fetch(request: Request, env: unknown, context: unknown) {
    let path = new URL(request.url).pathname

    try {
      path = decodeURIComponent(path).replace(/\/+$/, '')
    } catch {
      // Nitro handles malformed route encoding through its normal error response
    }

    if (request.method === 'POST' && path === '/api/contact') {
      try {
        const length = request.headers.get('content-length')

        if (
          length &&
          (!/^\d+$/.test(length) || Number(length) > maxContactBodyBytes)
        ) {
          throw new ContactError(413, 'invalid')
        }

        const body = await readContactStream(request.body)
        request = new Request(request, { body })
      } catch (error) {
        const failure =
          error instanceof ContactError
            ? error
            : new ContactError(400, 'invalid')

        return Response.json(
          { accepted: false, error: { code: failure.code, fields: {} } },
          {
            status: failure.statusCode,
            headers: {
              'Cache-Control': 'no-store',
              'X-Robots-Tag': 'noindex, nofollow',
              'X-Content-Type-Options': 'nosniff',
            },
          }
        )
      }
    }

    return nitroHandler.fetch(request, env, context)
  },
}
