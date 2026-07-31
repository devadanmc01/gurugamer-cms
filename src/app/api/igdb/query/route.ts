import { NextResponse } from 'next/server'
import { queryIGDB } from '@/lib/igdb'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { endpoint = 'games', query } = body

    if (!query) {
      return NextResponse.json({ error: 'Body field "query" (APICALYPSE string) is required' }, { status: 400 })
    }

    const data = await queryIGDB(endpoint, query)

    return NextResponse.json({ data })
  } catch (error: any) {
    console.error('Error in IGDB query route:', error)
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    )
  }
}
