import { after, NextResponse } from 'next/server'
import { isRateLimited } from '@/lib/rateLimit'
import { getDetails, parseIds } from '@/lib/recommendations'
import { translateToSpanish } from '@/lib/translate'

/** Pasado este tiempo se responde con el texto original en inglés. */
const TRANSLATION_BUDGET_MS = 3500

/** GET /api/recommendations/details?ids=1,2,3,4 → { games: [...] } (máx. 4) */
export async function GET(request: Request) {
  if (isRateLimited(request, 30)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }

  const ids = parseIds(new URL(request.url).searchParams.get('ids'))
  if (!ids) {
    return NextResponse.json({ error: 'Invalid ids' }, { status: 400 })
  }

  try {
    const details = await getDetails(ids)
    const deadline = new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), TRANSLATION_BUDGET_MS),
    )

    let complete = true
    const games = await Promise.all(
      details.map(async ({ summary, ...game }) => {
        if (!summary) return game
        const translation = translateToSpanish(summary)
        // Si no llega a tiempo, termina en segundo plano y queda en caché.
        after(() => translation)
        const translated = await Promise.race([translation, deadline])
        if (translated === null) complete = false
        return { ...game, description: translated ?? summary }
      }),
    )

    return NextResponse.json(
      { games },
      // No cachear respuestas a medio traducir.
      { headers: { 'Cache-Control': complete ? 'public, max-age=3600, s-maxage=86400' : 'no-store' } },
    )
  } catch (error) {
    console.error('[recommendations/details]', error)
    return NextResponse.json({ error: 'IGDB unavailable' }, { status: 502 })
  }
}
