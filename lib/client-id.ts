let clientId: string | null = null

/**
 * A stable per-tab id. It tags outgoing mutations (X-Client-Id) and the SSE
 * connection, so this client can drop realtime echoes of its own changes —
 * they were already applied from the REST response.
 */
export function getClientId(): string {
  if (!clientId) clientId = crypto.randomUUID()
  return clientId
}
