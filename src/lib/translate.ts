import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { createHash } from 'node:crypto'

const LANGPAIR = 'en|es'
const MYMEMORY_URL = 'https://api.mymemory.translated.net/get'
const MYMEMORY_TIMEOUT_MS = 5000
/** MyMemory rechaza textos de más de 500 bytes. */
const MAX_CHUNK_BYTES = 480
/** Las sinopsis más largas se recortan por frases completas. */
const MAX_CHUNKS = 4

const byteLength = (text: string) => Buffer.byteLength(text, 'utf8')

/** Parte el texto en trozos traducibles, cortando por frases y, si no cabe, por palabras. */
export function splitForTranslation(text: string): string[] {
  const sentences = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/)
  const pieces = sentences.flatMap((s) => (byteLength(s) > MAX_CHUNK_BYTES ? s.split(' ') : [s]))

  const chunks: string[] = []
  for (const piece of pieces) {
    const last = chunks.at(-1)
    if (last !== undefined && byteLength(`${last} ${piece}`) <= MAX_CHUNK_BYTES) {
      chunks[chunks.length - 1] = `${last} ${piece}`
    } else if (chunks.length === MAX_CHUNKS) {
      break
    } else {
      chunks.push(piece)
    }
  }
  return chunks.filter(Boolean)
}

const ENTITIES: Record<string, string> = {
  '&quot;': '"',
  '&#39;': "'",
  '&lt;': '<',
  '&gt;': '>',
  '&amp;': '&',
}

async function translateChunk(text: string): Promise<string | null> {
  const params = new URLSearchParams({ q: text, langpair: LANGPAIR })
  if (process.env.MYMEMORY_EMAIL) params.set('de', process.env.MYMEMORY_EMAIL)

  try {
    const response = await fetch(`${MYMEMORY_URL}?${params}`, {
      signal: AbortSignal.timeout(MYMEMORY_TIMEOUT_MS),
    })
    if (!response.ok) return null
    const json = (await response.json()) as {
      responseData?: { translatedText?: string }
      responseStatus?: number | string
    }
    if (Number(json.responseStatus ?? 200) >= 400) return null
    const translated = json.responseData?.translatedText?.trim()
    // Con la cuota agotada responde 200 y mete el aviso en la "traducción".
    if (!translated || translated.startsWith('MYMEMORY WARNING')) return null
    return translated.replace(/&(?:quot|#39|lt|gt|amp);/g, (entity) => ENTITIES[entity])
  } catch {
    return null
  }
}

async function translateWithService(text: string): Promise<string | null> {
  const chunks = await Promise.all(splitForTranslation(text).map(translateChunk))
  return chunks.length > 0 && chunks.every((c) => c !== null) ? chunks.join(' ') : null
}

/**
 * Traduce un texto al español usando la colección `translations` como caché.
 * Devuelve null si no se pudo traducir; los fallos nunca se guardan.
 */
export async function translateToSpanish(text: string): Promise<string | null> {
  const key = createHash('sha1').update(`${text}:${LANGPAIR}`).digest('hex')

  try {
    const payload = await getPayload({ config: configPromise })
    const { docs } = await payload.find({
      collection: 'translations',
      where: { and: [{ key: { equals: key } }, { langpair: { equals: LANGPAIR } }] },
      limit: 1,
      depth: 0,
    })
    const cached = docs[0]
    // La versión anterior guardaba los fallos como original === translated: se reintentan.
    if (cached && cached.translated !== cached.original) {
      await payload.update({
        collection: 'translations',
        id: cached.id,
        data: { hits: (cached.hits ?? 0) + 1 },
      })
      return cached.translated
    }

    const translated = await translateWithService(text)
    if (translated === null) return null

    const data = { translated, source: 'mymemory', fetchedAt: new Date().toISOString() }
    if (cached) {
      await payload.update({ collection: 'translations', id: cached.id, data })
    } else {
      await payload
        .create({
          collection: 'translations',
          data: { ...data, key, langpair: LANGPAIR, original: text, hits: 0 },
        })
        // Otra petición simultánea pudo guardarla antes (índice único).
        .catch((error) => console.error('[translate] no se pudo guardar:', error))
    }
    return translated
  } catch (error) {
    console.error('[translate]', error)
    return null
  }
}
