import { NextResponse } from 'next/server'
import { queryIGDB } from '@/lib/igdb'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    if (!id) {
      return NextResponse.json({ error: 'Game ID is required' }, { status: 400 })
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
  } catch (error: any) {
    console.error('Error in IGDB game by ID route:', error)
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    )
  }
}
