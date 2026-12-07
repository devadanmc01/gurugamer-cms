const WINDOW_MS = 60_000
const MAX_TRACKED_IPS = 10_000

const hits = new Map<string, { count: number; resetAt: number }>()

/**
 * Límite por IP en ventana fija de 1 minuto. Vive en memoria, así que en
 * serverless es por instancia: frena abusos simples, no un ataque distribuido.
 */
export function isRateLimited(request: Request, maxPerMinute: number, now = Date.now()): boolean {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const entry = hits.get(ip)

  if (!entry || now >= entry.resetAt) {
    if (hits.size >= MAX_TRACKED_IPS) hits.clear()
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS })
    return false
  }

  entry.count++
  return entry.count > maxPerMinute
}
