/**
 * Génère une clé d'idempotence unique par tentative de création de commande.
 */
export function generateIdempotencyKey(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  const timePart = Date.now().toString(36)
  const randomPart = Math.random().toString(36).slice(2, 14)
  return `bm-${timePart}-${randomPart}`
}
