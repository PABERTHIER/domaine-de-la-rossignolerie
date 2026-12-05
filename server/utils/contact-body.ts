import { ContactError } from './contact'

export const maxContactBodyBytes = 24_000

export async function readContactStream(
  stream: ReadableStream<Uint8Array> | null
): Promise<Uint8Array<ArrayBuffer>> {
  if (!stream) {
    throw new ContactError(400, 'invalid')
  }

  const reader = stream.getReader()
  const chunks: Uint8Array[] = []

  let bytes = 0
  let timeout: ReturnType<typeof setTimeout> | undefined

  const deadline = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => reject(new ContactError(408, 'invalid')), 5000)
  })

  try {
    while (true) {
      const { done, value } = await Promise.race([reader.read(), deadline])

      if (done) {
        break
      }

      bytes += value.byteLength

      if (bytes > maxContactBodyBytes) {
        throw new ContactError(413, 'invalid')
      }

      chunks.push(value)
    }

    const body = new Uint8Array(bytes)
    let offset = 0

    for (const chunk of chunks) {
      body.set(chunk, offset)
      offset += chunk.byteLength
    }

    return body
  } catch (error) {
    throw error instanceof ContactError
      ? error
      : new ContactError(400, 'invalid')
  } finally {
    clearTimeout(timeout)

    void reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
