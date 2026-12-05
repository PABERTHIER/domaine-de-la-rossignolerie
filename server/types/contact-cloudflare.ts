// Narrow binding contracts keep Cloudflare integrations mockable without a runtime SDK
export interface ContactEmailBinding {
  send(message: {
    from: string
    to: string
    replyTo: string
    subject: string
    text: string
  }): Promise<{ messageId: string }>
}

export interface ContactGateStub {
  fetch(request: Request): Promise<Response>
}

export interface ContactBindings {
  CONTACT_EMAIL: ContactEmailBinding
  CONTACT_GATE: {
    idFromName(name: string): unknown
    get(id: unknown): ContactGateStub
  }
}

export interface ContactSql {
  exec<T extends Record<string, unknown>>(
    query: string,
    ...bindings: (string | number)[]
  ): Iterable<T>
}

export interface ContactGateState {
  storage: {
    sql: ContactSql
    transactionSync<T>(callback: () => T): T
    getAlarm(): Promise<number | null>
    setAlarm(timestamp: number): Promise<void>
  }
  waitUntil(promise: Promise<unknown>): void
}
