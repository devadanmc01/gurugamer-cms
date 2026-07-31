import { NextResponse } from 'next/server'
import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { createHash } from 'node:crypto'

const MAX_TEXTS_PER_REQUEST = 30
const MYMEMORY_TIMEOUT_MS = 5000
const MYMEMORY_URL = 'https://api.mymemory.translated.net/get'

function makeKey(text: string, langpair: string): string {
  return createHash('sha1').update(`${text}:${langpair}`).digest('hex')
}

async function callMyMemory(
  text: string,
  langpair: string,
  email: string | undefined,
): Promise<string | null> {
  const params = new URLSearchParams({ q: text, langpair })
  if (email) params.set('de', email)

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), MYMEMORY_TIMEOUT_MS)

  try {
    const response = await fetch(`${MYMEMORY_URL}?${params.toString()}`, {
      method: 'GET',
      signal: controller.signal,
    })
    if (!response.ok) return null
    const json = (await response.json()) as {
      responseData?: { translatedText?: string }
      responseStatus?: number
    }
    if (json.responseStatus && json.responseStatus >= 400) return null
    const translated = json.responseData?.translatedText?.trim()
    return translated && translated.length > 0 ? translated : null
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

export async function POST(request: Request) {
  let body: { texts?: unknown; langpair?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const texts = Array.isArray(body.texts) ? (body.texts as unknown[]) : null
  if (!texts) {
    return NextResponse.json(
      { error: 'Body field "texts" (string[]) is required' },
      { status: 400 },
    )
  }
  const langpair = typeof body.langpair === 'string' ? body.langpair : 'en|es'
  const sanitized = texts
    .filter((t): t is string => typeof t === 'string')
    .map((t) => t.trim())
    .filter((t) => t.length > 0)
    .slice(0, MAX_TEXTS_PER_REQUEST)

  if (sanitized.length === 0) {
    return NextResponse.json({ translations: [] })
  }

  const unique = [...new Set(sanitized)]
  const keys = unique.map((t) => makeKey(t, langpair))

  const payload = await getPayload({ config: configPromise })

  const existing = await payload.find({
    collection: 'translations',
    where: {
      and: [
        { key: { in: keys } },
        { langpair: { equals: langpair } },
      ],
    },
    limit: keys.length,
    depth: 0,
  })

  const cache = new Map<string, string>()
  for (const doc of existing.docs) {
    cache.set(doc.key as string, doc.translated as string)
  }

  const misses = unique.filter((_, i) => !cache.has(keys[i]))
  const email = process.env.MYMEMORY_EMAIL

  if (misses.length > 0) {
    const now = new Date().toISOString()
    await Promise.all(
      misses.map(async (text) => {
        const key = makeKey(text, langpair)
        const translated = (await callMyMemory(text, langpair, email)) ?? text
        cache.set(key, translated)
        try {
          await payload.create({
            collection: 'translations',
            data: {
              key,
              langpair,
              original: text,
              translated,
              source: 'mymemory',
              fetchedAt: now,
              hits: 0,
            },
          })
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err)
          if (!message.includes('duplicate key') && !message.includes('E11000')) {
            console.error('[translate] upsert failed:', message)
          }
        }
      }),
    )
  }

  if (existing.docs.length > 0) {
    const ids = existing.docs.map((d) => d.id)
    await Promise.all(
      ids.map((id) =>
        payload
          .update({
            collection: 'translations',
            id,
            data: { hits: ((existing.docs.find((d) => d.id === id)?.hits as number) ?? 0) + 1 },
          })
          .catch(() => undefined),
      ),
    )
  }

  const translations = sanitized.map((text) => ({
    original: text,
    translated: cache.get(makeKey(text, langpair)) ?? text,
  }))

  return NextResponse.json({ translations })
}
