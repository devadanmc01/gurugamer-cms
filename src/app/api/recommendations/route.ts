import { NextResponse } from 'next/server'
import { getCandidates, isPlatform, isRhythm } from '@/lib/recommendations'

/** GET /api/recommendations?platform=pc&rhythm=action → { games: Candidate[] } */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const platform = searchParams.get('platform')
  const rhythm = searchParams.get('rhythm')

  if (!isPlatform(platform) || !isRhythm(rhythm)) {
    return NextResponse.json({ error: 'Invalid platform or rhythm' }, { status: 400 })
  }

  try {
    const games = await getCandidates(platform, rhythm)
    return NextResponse.json(
      { games },
      {
        headers: {
          'Cache-Control':
            'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
        },
      },
    )
  } catch (error) {
    console.error('[recommendations]', error)
    return NextResponse.json({ error: 'IGDB unavailable' }, { status: 502 })
  }
}
