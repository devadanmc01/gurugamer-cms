// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { isAllowedOrigin } from '@/lib/cors'
import { isRateLimited } from '@/lib/rateLimit'
import {
  buildCandidatesQuery,
  isPlatform,
  isRhythm,
  parseIds,
  toCandidate,
  toDetails,
} from '@/lib/recommendations'
import { splitForTranslation } from '@/lib/translate'

vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', () => ({ getPayload: vi.fn() }))

describe('entrada de /api/recommendations', () => {
  it('solo acepta valores del quiz', () => {
    expect(isPlatform('nintendo')).toBe(true)
    expect(isPlatform('toString')).toBe(false)
    expect(isPlatform(null)).toBe(false)
    expect(isRhythm('openworld')).toBe(true)
    expect(isRhythm('1) | id = (1')).toBe(false)
  })

  it('parseIds rechaza inyecciones y listas largas', () => {
    expect(parseIds('1,2,2,3')).toEqual([1, 2, 3])
    expect(parseIds('1); fields *;')).toBeNull()
    expect(parseIds('1,2,3,4,5')).toBeNull()
    expect(parseIds('')).toBeNull()
  })
})

describe('mapeo de IGDB', () => {
  it('la consulta incluye Switch 2 y filtra mundo abierto por temas', () => {
    const query = buildCandidatesQuery('nintendo', 'openworld')
    expect(query).toContain('platforms = (508,130)')
    expect(query).toContain('themes = (38,21,33)')
    expect(query).not.toContain('genres = (')
    expect(query).toContain('limit 500')
  })

  it('toCandidate reduce la ficha y convierte segundos a horas', () => {
    const candidate = toCandidate(
      { id: 1, name: 'A', slug: 'a', platforms: [6, 130, 9999], rating_count: 50 },
      5400,
    )
    expect(candidate.platforms).toEqual(['PC', 'Switch'])
    expect(candidate.hours).toBe(1.5)
  })

  it('toDetails prefiere Steam en PC y descarta enlaces que no sean https', () => {
    const details = toDetails({
      id: 1,
      websites: [
        { type: 17, url: 'https://gog.com/a' },
        { type: 13, url: 'https://store.steampowered.com/app/1' },
        { type: 23, url: 'javascript:alert(1)' },
      ],
      involved_companies: [
        { developer: false, company: { name: 'Editora' } },
        { developer: true, company: { name: 'Estudio' } },
      ],
    })
    expect(details.stores).toEqual({ pc: 'https://store.steampowered.com/app/1' })
    expect(details.developer).toBe('Estudio')
  })
})

describe('splitForTranslation', () => {
  it('respeta el límite de bytes de MyMemory y conserva el texto', () => {
    const text = 'Una frase con eñes y acentos. '.repeat(30).trim()
    const chunks = splitForTranslation(text)
    expect(chunks.length).toBeGreaterThan(1)
    expect(chunks.every((c) => Buffer.byteLength(c) <= 480)).toBe(true)
    expect(chunks.join(' ')).toBe(text)
  })

  it('recorta los textos enormes a 4 trozos', () => {
    expect(splitForTranslation('palabra '.repeat(2000))).toHaveLength(4)
  })
})

describe('CORS y límite de peticiones', () => {
  it('permite el dominio propio y sus previews, no cualquier vercel.app', () => {
    expect(isAllowedOrigin('https://gurugamer.app')).toBe(true)
    expect(isAllowedOrigin('https://guru-gamerfront.vercel.app')).toBe(true)
    expect(
      isAllowedOrigin(
        'https://guru-gamerfront-git-fix-modal-tecl-68a442-devadanmc01s-projects.vercel.app',
      ),
    ).toBe(true)
    expect(isAllowedOrigin('https://guru-gamerfront-otro.vercel.app')).toBe(false)
    expect(isAllowedOrigin('https://otra-app.vercel.app')).toBe(false)
    expect(isAllowedOrigin('https://otra-app.vercel.app', 'https://otra-app.vercel.app')).toBe(true)
  })

  it('corta al superar el máximo y se recupera al minuto', () => {
    const request = new Request('http://x', { headers: { 'x-forwarded-for': '1.2.3.4' } })
    expect(isRateLimited(request, 2, 0)).toBe(false)
    expect(isRateLimited(request, 2, 1)).toBe(false)
    expect(isRateLimited(request, 2, 2)).toBe(true)
    expect(isRateLimited(request, 2, 60_001)).toBe(false)
  })
})
