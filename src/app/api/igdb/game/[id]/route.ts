import { NextResponse } from 'next/server'
import { queryIGDB } from '@/lib/igdb'
import { isRateLimited } from '@/lib/rateLimit'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (isRateLimited(request, 30)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }

  try {
    const { id } = await params

    if (!/^\d{1,9}$/.test(id)) {
      return NextResponse.json({ error: 'A numeric game ID is required' }, { status: 400 })
    }

    const apicalypseQuery = `
      fields name, slug, summary, storyline, rating, total_rating, rating_count, first_release_date, cover.url, cover.image_id, platforms.name, platforms.slug, genres.name, genres.slug, screenshots.url, screenshots.image_id, artworks.url, artworks.image_id, videos.video_id, websites.url, websites.category;
      where id = ${id};
    `

    const data = await queryIGDB('games', apicalypseQuery)

    if (!data || data.length === 0) {
      return NextResponse.json({ error: 'Game not found' }, { status: 404 })
    }

    return NextResponse.json({ game: data[0] })
  } catch (error) {
    console.error('Error in IGDB game by ID route:', error)
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 }
    )
  }
}
