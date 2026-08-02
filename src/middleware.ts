import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const PRODUCTION_ORIGIN = 'https://guru-gamer.vercel.app'
const DEV_ORIGINS = ['http://localhost:5173', 'http://localhost:3000']

const ALLOWED_METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
const ALLOWED_HEADERS = 'Content-Type, Authorization'

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false
  if (origin === PRODUCTION_ORIGIN) return true
  if (DEV_ORIGINS.includes(origin)) return true
  if (/^https:\/\/[\w-]+\.vercel\.app$/.test(origin)) return true
  return false
}

function buildCorsHeaders(origin: string | null): HeadersInit {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': ALLOWED_METHODS,
    'Access-Control-Allow-Headers': ALLOWED_HEADERS,
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
  if (isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin as string
  }
  return headers
}

export function middleware(request: NextRequest) {
  const origin = request.headers.get('origin')

  if (request.method === 'OPTIONS') {
    return new NextResponse(null, {
      status: 204,
      headers: buildCorsHeaders(origin),
    })
  }

  const response = NextResponse.next()
  for (const [key, value] of Object.entries(buildCorsHeaders(origin))) {
    response.headers.set(key, value)
  }
  return response
}

export const config = {
  matcher: '/api/:path*',
}
