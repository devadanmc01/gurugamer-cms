const ALLOWED_ORIGINS = new Set([
  'https://gurugamer.app',
  'https://www.gurugamer.app',
  'https://guru-gamerfront.vercel.app',
  'http://localhost:5173',
  'http://localhost:3000',
])

/** Previews de Vercel del frontend (guru-gamerfront-<hash|git-rama>-devadanmc01s-projects.vercel.app). */
const PREVIEW_ORIGIN = /^https:\/\/guru-gamerfront-[\w-]+-devadanmc01s-projects\.vercel\.app$/

/** `extra`: orígenes adicionales separados por comas (variable CORS_ORIGINS). */
export function isAllowedOrigin(
  origin: string | null,
  extra = process.env.CORS_ORIGINS ?? '',
): boolean {
  if (!origin) return false
  if (ALLOWED_ORIGINS.has(origin) || PREVIEW_ORIGIN.test(origin)) return true
  return extra
    .split(',')
    .map((o) => o.trim())
    .includes(origin)
}
