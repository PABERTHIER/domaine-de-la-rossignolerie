export { ContactGate } from '../durable/contact-gate'

// Only the Durable Object is used by Nuxt's development bridge
export default {
  fetch() {
    return new Response(null, { status: 404 })
  },
}
