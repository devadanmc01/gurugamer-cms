import { queryIGDB } from '@/lib/igdb'

// ──── Taxonomía: opciones del quiz → IDs de IGDB ─────────────────────────────

export const PLATFORM_IDS = {
  pc: [6],
  playstation: [167, 48],
  xbox: [169, 49],
  nintendo: [508, 130],
  mobile: [39, 34],
} as const

const PLATFORM_LABELS: Record<number, string> = {
  6: 'PC',
  167: 'PS5',
  48: 'PS4',
  169: 'Xbox Series',
  49: 'Xbox One',
  508: 'Switch 2',
  130: 'Switch',
  39: 'iOS',
  34: 'Android',
}

const RHYTHM_FILTERS = {
  narrative: '(genres = (31,34,12) | themes = (31,43))',
  action: '(genres = (5,8,25,4,33) | themes = (1))',
  openworld: 'themes = (38,21,33)',
  strategy: '(genres = (15,11,16,24,9,35) | themes = (41))',
} as const

export type Platform = keyof typeof PLATFORM_IDS
export type Rhythm = keyof typeof RHYTHM_FILTERS

export const isPlatform = (v: string | null): v is Platform =>
  v !== null && Object.hasOwn(PLATFORM_IDS, v)
export const isRhythm = (v: string | null): v is Rhythm =>
  v !== null && Object.hasOwn(RHYTHM_FILTERS, v)

// ──── Candidatos ─────────────────────────────────────────────────────────────

/** Ficha mínima para puntuar en el cliente; la descripción va en los detalles. */
export interface Candidate {
  id: number
  name: string
  slug: string
  year?: number
  cover?: string
  platforms: string[]
  genres: number[]
  themes: number[]
  votes: number
  /** Duración media de la historia, en horas. */
  hours?: number
}

interface IgdbGameRow {
  id: number
  name: string
  slug: string
  first_release_date?: number
  cover?: { image_id?: string }
  platforms?: number[]
  genres?: number[]
  themes?: number[]
  rating_count?: number
}

interface TimeToBeatRow {
  game_id: number
  normally?: number
  hastily?: number
}

/** Con menos votos se cuelan notas infladas; con más, desaparecen las joyas ocultas. */
const MIN_VOTES = 40
const MIN_RATING = 70
const MAX_CANDIDATES = 500 // tope de IGDB por consulta

export function buildCandidatesQuery(platform: Platform, rhythm: Rhythm): string {
  const conditions = [
    `platforms = (${PLATFORM_IDS[platform].join(',')})`,
    RHYTHM_FILTERS[rhythm],
    `rating >= ${MIN_RATING}`,
    `total_rating >= ${MIN_RATING}`,
    `rating_count >= ${MIN_VOTES}`,
    'cover != null',
    'game_type = (0,4,8,9,10,11)', // sin DLC, mods, packs ni episodios
    'version_parent = null', // sin ediciones especiales duplicadas
    'themes != (42)', // sin contenido erótico
  ]
  return [
    'fields name, slug, first_release_date, cover.image_id, platforms, genres, themes, rating_count;',
    `where ${conditions.join(' & ')};`,
    'sort total_rating desc;',
    `limit ${MAX_CANDIDATES};`,
  ].join('\n')
}

export function toCandidate(game: IgdbGameRow, seconds?: number): Candidate {
  return {
    id: game.id,
    name: game.name,
    slug: game.slug,
    year: game.first_release_date
      ? new Date(game.first_release_date * 1000).getUTCFullYear()
      : undefined,
    cover: game.cover?.image_id,
    platforms: Object.values(PLATFORM_IDS)
      .flat()
      .filter((id) => game.platforms?.includes(id))
      .map((id) => PLATFORM_LABELS[id]),
    genres: game.genres ?? [],
    themes: game.themes ?? [],
    votes: game.rating_count ?? 0,
    hours: seconds ? Math.round((seconds / 3600) * 10) / 10 : undefined,
  }
}

async function fetchCandidates(platform: Platform, rhythm: Rhythm): Promise<Candidate[]> {
  const games: IgdbGameRow[] = await queryIGDB('games', buildCandidatesQuery(platform, rhythm))
  if (games.length === 0) return []

  // La duración es una mejora: si falla, el cliente la estima por género.
  const times: TimeToBeatRow[] = await queryIGDB(
    'game_time_to_beats',
    `fields game_id, normally, hastily; where game_id = (${games.map((g) => g.id).join(',')}); limit ${MAX_CANDIDATES};`,
  ).catch((error) => {
    console.error('[recommendations] time to beat:', error)
    return []
  })
  const secondsById = new Map(times.map((t) => [t.game_id, t.normally ?? t.hastily]))

  return games.map((game) => toCandidate(game, secondsById.get(game.id)))
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000
const cache = new Map<string, { expiresAt: number; value: Promise<Candidate[]> }>()

/**
 * Solo hay 20 combinaciones (plataforma × ritmo), así que con la caché nadie
 * puede agotar la cuota de IGDB llamando a este endpoint.
 */
export function getCandidates(platform: Platform, rhythm: Rhythm): Promise<Candidate[]> {
  const key = `${platform}:${rhythm}`
  const cached = cache.get(key)
  if (cached && cached.expiresAt > Date.now()) return cached.value

  const value = fetchCandidates(platform, rhythm)
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value })
  value.catch(() => cache.delete(key))
  return value
}

// ──── Detalles ───────────────────────────────────────────────────────────────

export type StoreKey = 'pc' | 'playstation' | 'xbox' | 'nintendo' | 'android' | 'ios'

/** Tipos de web de IGDB por tienda, en orden de preferencia. */
const STORE_WEBSITE_TYPES: Record<StoreKey, number[]> = {
  pc: [13, 17, 16, 15], // Steam, GOG, Epic, itch.io
  playstation: [23],
  xbox: [22],
  nintendo: [24],
  android: [12],
  ios: [10, 11],
}

export interface GameDetails {
  id: number
  summary?: string
  developer?: string
  stores: Partial<Record<StoreKey, string>>
}

interface IgdbDetailsRow {
  id: number
  summary?: string
  websites?: { type?: number; url?: string }[]
  involved_companies?: { developer?: boolean; company?: { name?: string } }[]
}

export function toDetails(game: IgdbDetailsRow): GameDetails {
  const stores: GameDetails['stores'] = {}
  for (const [store, types] of Object.entries(STORE_WEBSITE_TYPES) as [StoreKey, number[]][]) {
    const url = types
      .map((type) => game.websites?.find((w) => w.type === type)?.url)
      .find((u) => u?.startsWith('https://'))
    if (url) stores[store] = url
  }
  return {
    id: game.id,
    summary: game.summary,
    developer: game.involved_companies?.find((c) => c.developer)?.company?.name,
    stores,
  }
}

export const MAX_DETAIL_IDS = 4

/** Valida `ids=1,2,3`. Devuelve null si hay algo que no sea un ID o si son demasiados. */
export function parseIds(raw: string | null): number[] | null {
  if (!raw || !/^\d{1,9}(,\d{1,9})*$/.test(raw)) return null
  const ids = [...new Set(raw.split(',').map(Number))]
  return ids.length <= MAX_DETAIL_IDS ? ids : null
}

export async function getDetails(ids: number[]): Promise<GameDetails[]> {
  const rows: IgdbDetailsRow[] = await queryIGDB(
    'games',
    `fields summary, websites.type, websites.url, involved_companies.developer, involved_companies.company.name; where id = (${ids.join(',')}); limit ${MAX_DETAIL_IDS};`,
  )
  return rows.map(toDetails)
}
