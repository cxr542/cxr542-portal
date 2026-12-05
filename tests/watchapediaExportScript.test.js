import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { describe, expect, it } from 'vitest'

const scriptSource = readFileSync(
  new URL('../public/how-many-points/assets/watchapedia_export_v2.js', import.meta.url),
  'utf8',
)

const USER = '/api/users/tester/contents'

function rating(code, value, extra = {}) {
  return {
    user_content_action: {
      rating: value,
      content_code: code,
      watched_at: '2026-11-29T00:00:00+09:00',
    },
    content: {
      code,
      content_type: 'movies',
      title: `작품 ${code}`,
      year: 2024,
      director_names: [],
      ...extra,
    },
  }
}

function page(list, total, nextUri = null) {
  return { metadata: { total_count: total }, result: { result: list, next_uri: nextUri } }
}

function comment(contentCode, extra = {}) {
  return {
    content_code: contentCode,
    text: '',
    spoiler: false,
    watched_at: null,
    content: { code: contentCode, director_names: [] },
    user_content_action: { watched_at: null },
    ...extra,
  }
}

const complete = {
  [`${USER}/movies/ratings?order=recent&page=1&size=30`]: page(
    [rating('m1', 8), rating('m2', 7, { title: '따옴표 "제목"' })],
    2,
  ),
  [`${USER}/movies/comments?order=recent&page=1&size=30`]: page(
    [comment('m1', {
      text: '시스템이 사람을 "만든다"',
      spoiler: true,
      content: { code: 'm1', director_names: ['감독A', '감독B'] },
    })],
    1,
  ),
  [`${USER}/tv_seasons/ratings?order=recent&page=1&size=30`]: page(
    [rating('t1', 6, { content_type: 'tv_seasons', title: '시리즈 1' })],
    1,
  ),
  [`${USER}/tv_seasons/comments?order=recent&page=1&size=30`]: page([], 0),
  [`${USER}/books/ratings?order=recent&page=1&size=30`]: page(
    [rating('b1', 9, { content_type: 'books', title: '책 1', year: null })],
    1,
  ),
  [`${USER}/books/comments?order=recent&page=1&size=30`]: page([], 0),
  [`${USER}/webtoons/ratings?order=recent&page=1&size=30`]: page(
    [rating('w1', 5, { content_type: 'webtoons', title: '웹툰 1', year: 2020 })],
    1,
  ),
  [`${USER}/webtoons/comments?order=recent&page=1&size=30`]: page([], 0),
}

const CALLS = Object.keys(complete).length

const paginated = {
  [`${USER}/movies/ratings?page=2&size=30`]: page([rating('m3', 10)], 3),
  ...complete,
  [`${USER}/movies/ratings?order=recent&page=1&size=30`]: page(
    [rating('m1', 8), rating('m2', 7)],
    3,
    `${USER}/movies/ratings?page=2&size=30`,
  ),
}

async function runScript(responses, { rateLimitFirst = 0, failAll = 0 } = {}) {
  const requests = []
  const alerts = []
  const downloads = []
  const blobs = new Map()
  let call = 0

  const context = {
    location: { pathname: '/ko/users/tester', href: 'https://pedia.watcha.com/ko/users/tester' },
    console: { warn() {} },
    alert: message => alerts.push(message),
    setTimeout: fn => { fn(); return 0 },
    fetch: async (url, options = {}) => {
      requests.push({ url, headers: options.headers || {}, credentials: options.credentials })
      call += 1
      if (call <= rateLimitFirst) return { ok: false, status: 429, json: async () => ({}) }
      if (call <= rateLimitFirst + failAll) return { ok: false, status: 403, json: async () => ({}) }
      const path = new URL(url).pathname + new URL(url).search
      const match = Object.keys(responses).find(key => path.startsWith(key))
      if (!match) return { ok: false, status: 404, json: async () => ({}) }
      return { ok: true, status: 200, json: async () => responses[match] }
    },
    Blob: class Blob { constructor(parts) { this.parts = parts } },
    URL: {
      createObjectURL(blob) { const id = `blob:${blobs.size}`; blobs.set(id, blob); return id },
    },
    document: {
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement(tag) {
        const element = {
          tag,
          style: {},
          href: '',
          download: '',
          textContent: '',
          click() {
            downloads.push({ name: element.download, text: blobs.get(element.href).parts.join('') })
          },
        }
        return element
      },
      body: { appendChild() {}, removeChild() {}, scrollHeight: 0 },
    },
  }
  context.window = context
  context.scrollTo = () => {}

  await vm.runInNewContext(scriptSource, context)
  return { requests, alerts, downloads }
}

function rows(text) {
  return text.replace(/^\uFEFF/, '').trim().split('\n').slice(1)
}

describe('watchapedia export v2 script', () => {
  it('sends the x-frograms client headers instead of the blocked x-watcha-client', async () => {
    const { requests } = await runScript(complete)
    expect(requests.length).toBe(CALLS)
    for (const request of requests) {
      expect(request.headers['x-frograms-client']).toBe('Galaxy-Web-App')
      expect(request.headers['x-frograms-app-code']).toBe('Galaxy')
      expect(request.headers['x-frograms-client-version']).toBe('2.1.0')
      expect(request.headers['x-frograms-version']).toBe('2.1.0')
      expect(request.headers.accept).toBe('application/vnd.frograms+json;version=2.1.0')
      expect(request.headers['x-watcha-client']).toBeUndefined()
      expect(request.credentials).toBe('include')
    }
  })

  it('collects movies, series, books and webtoons into the 10-column CSV', async () => {
    const { downloads, alerts } = await runScript(complete)

    expect(downloads).toHaveLength(1)
    expect(downloads[0].name).toBe('tester-watcha.csv')

    const text = downloads[0].text
    expect(text.replace(/^\uFEFF/, '').startsWith(
      'ID,URL,Title,Type,Year,Directors,WatchedAt,Rating,Review,Spoiler',
    )).toBe(true)

    const lines = rows(text)
    expect(lines).toHaveLength(5)
    expect(lines.map(line => line.split(',')[3])).toEqual(
      ['"MOVIE"', '"MOVIE"', '"TV"', '"BOOK"', '"WEBTOON"'],
    )

    // 10점 척도 → 5점, 따옴표 이스케이프, 감독·리뷰·스포일러·본 날짜 병합
    expect(lines[0]).toBe(
      '"m1","https://pedia.watcha.com/ko-KR/contents/m1","작품 m1","MOVIE","2024","감독A,감독B","2026-11-29","4","시스템이 사람을 ""만든다""","true"',
    )
    expect(lines[1]).toContain('"따옴표 ""제목"""')
    expect(lines[1]).toContain('"3.5"')
    expect(lines[2]).toContain('"3"')
    expect(lines[3]).toContain('"4.5"')
    expect(lines[4]).toContain('"2.5"')

    expect(alerts[alerts.length - 1]).toContain('5건 CSV 저장했습니다.')
    expect(alerts[alerts.length - 1]).toContain('영화 2 · 시리즈 1 · 책 1 · 웹툰 1')
  })

  it('follows next_uri until total_count without duplicating rows', async () => {
    const { downloads } = await runScript(paginated)
    const lines = rows(downloads[0].text)
    expect(lines).toHaveLength(6)
    const ids = lines.map(line => line.split(',')[0])
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain('"m3"')
  })

  it('retries rate-limited requests instead of failing the export', async () => {
    const { requests, downloads } = await runScript(complete, { rateLimitFirst: 2 })
    expect(requests).toHaveLength(CALLS + 2)
    expect(downloads).toHaveLength(1)
    expect(rows(downloads[0].text)).toHaveLength(5)
  })

  it('stops immediately on 403 and reports the failure', async () => {
    const { requests, alerts, downloads } = await runScript(complete, { failAll: 1 })
    expect(requests).toHaveLength(1)
    expect(downloads).toHaveLength(0)
    expect(alerts.join('\n')).toContain('403')
  })
})
