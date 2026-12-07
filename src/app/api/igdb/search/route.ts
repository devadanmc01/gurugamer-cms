import { NextResponse } from 'next/server'
import { queryIGDB } from '@/lib/igdb'
import { isRateLimited } from '@/lib/rateLimit'

export async function GET(request: Request) {
  if (isRateLimited(request, 30)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }

  try {
    const { searchParams } = new URL(request.url)
    const query = searchParams.get('q')
    const limit = Math.min(Math.max(Math.trunc(Number(searchParams.get('limit'))) || 10, 1), 50)

    if (!query) {
      return NextResponse.json({ error: 'Query parameter "q" is required' }, { status: 400 })
    }

    // Consulta APICALYPSE a IGDB
    const apicalypseQuery = `
      search "${query.replace(/["\\;]/g, ' ').slice(0, 100)}";
      fields name, slug, summary, storyline, rating, total_rating, rating_count, first_release_date, cover.url, cover.image_id, platforms.name, platforms.slug, genres.name, genres.slug, screenshots.url, screenshots.image_id;
      limit ${limit};
    `

    const data = await queryIGDB('games', apicalypseQuery)

    return NextResponse.json({ games: data })
  } catch (error) {
    console.error('Error in IGDB search route:', error)
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 }
    )
  }
}
