// Nitro 2 ships this runtime entry without a declaration file
declare module 'nitropack/presets/cloudflare/runtime/cloudflare-module' {
  const handler: {
    fetch(request: Request, env: unknown, context: unknown): Promise<Response>
  }

  export default handler
}
