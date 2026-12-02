import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JWT, OAuth2Client } from 'google-auth-library';
import handler from '../api/today-shoes.mjs';
import { buildLedger, LedgerFormatError } from '../lib/todayShoesLedger.mjs';

const shoeHeader = ['신발 ID', '이름', '관리 시작일', '점검 메모'];
const runHeader = ['날짜', '신발 ID', '거리(km)', '운동 유형', '착화·컨디션 메모', '비고'];
const photoRunHeader = [...runHeader, '그림일기 링크'];
const ranges = (rows = []) => [
  { values: [shoeHeader, ['shoe-a', '러닝화 A', '2026-11-07'], ['shoe-b', '러닝화 B', '2026-11-07']] },
  { values: [runHeader, ...rows] },
];

describe('running ledger', () => {
  it('joins stable shoe IDs and computes totals and latest dates from unsorted runs', () => {
    const input = ranges([[46357, 'shoe-a', 7.05], [46355, 'shoe-b', 11.33], [], ['2026-11-07', 'shoe-a', 8.25]]);
    const ledger = buildLedger(input);

    expect(ledger.shoes.map(({ totalKm, runCount, lastRunOn }) => [totalKm, runCount, lastRunOn]))
      .toEqual([[15.3, 2, '2026-12-01'], [11.33, 1, '2026-11-29']]);
    expect(ledger.runs.map(({ date }) => date)).toEqual(['2026-12-01', '2026-11-29', '2026-11-07']);
  });

  it('reports an empty run list when no runs have been recorded', () => {
    expect(buildLedger(ranges()).runs).toEqual([]);
  });

  it('keeps a valid diary link on its own run when another run shares the date', () => {
    const fixture = ranges();
    fixture[1].values = [
      photoRunHeader,
      [46357, 'shoe-a', 7.05, '', '', '', 'https://photos.google.com/u/0/photo/diary-123?pli=1#preview'],
      [46357, 'shoe-a', 2.95],
      ['', '', '', '', '', '', 'not a recorded run'],
    ];
    const ledger = buildLedger(fixture);

    expect(ledger.runs.map(({ distanceKm, photoDiaryUrl }) => [distanceKm, photoDiaryUrl])).toEqual([
      [7.05, 'https://photos.google.com/u/0/photo/diary-123'],
      [2.95, undefined],
    ]);
    expect(ledger.shoes[0]).toMatchObject({ totalKm: 10, runCount: 2 });
  });

  it.each([
    'not a URL',
    'javascript:alert(1)',
    'http://photos.google.com/photo/diary',
    'https://photos.google.com.example/photo/diary',
    'https://photos.google.com:444/photo/diary',
    'https://user@photos.google.com/photo/diary',
    'https://photos.app.goo.gl/diary',
    'https://photos.google.com/share/diary',
    'https://photos.google.com/photo/diary/extra',
  ])('keeps the run without an unsafe or unsupported diary URL (%s)', (url) => {
    const fixture = ranges();
    fixture[1].values = [photoRunHeader, [46357, 'shoe-a', 7.05, '', '', '', url]];

    const [run] = buildLedger(fixture).runs;

    expect(run.distanceKm).toBe(7.05);
    expect(run).not.toHaveProperty('photoDiaryUrl');
  });

  it.each([
    ['invalid calendar date', ['2026-02-30', 'shoe-a', 4]],
    ['unknown shoe ID', ['2026-11-08', 'wrong-id', 4]],
    ['non-numeric distance', ['2026-11-08', 'shoe-a', '4 km']],
    ['distance before tracking started', ['2026-11-06', 'shoe-a', 4]],
  ])('rejects a run with %s', (_reason, row) => {
    expect(() => buildLedger(ranges([row]))).toThrow(LedgerFormatError);
  });
});

function request(method, { origin = 'https://portal.example', cookie, body } = {}) {
  const result = { headers: {} };
  const response = {
    setHeader(name, value) { result.headers[name] = value; },
    status(code) { result.status = code; return this; },
    json(value) { result.body = value; },
  };
  return handler({ method, headers: { host: 'portal.example', origin, cookie }, body }, response).then(() => result);
}

describe('running ledger access', () => {
  beforeEach(() => {
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('PORTAL_DATA_MODE', '');
    vi.stubEnv('TODAY_SHOES_GOOGLE_CLIENT_ID', 'client');
    vi.stubEnv('TODAY_SHOES_OWNER_SUB', 'owner');
    vi.stubEnv('TODAY_SHOES_SESSION_SECRET', 'test-session-secret-not-for-production');
    vi.stubEnv('TODAY_SHOES_SPREADSHEET_ID', 'private-test-sheet');
    vi.stubEnv('TODAY_SHOES_SERVICE_EMAIL', 'sheets@example.com');
    vi.stubEnv('TODAY_SHOES_SERVICE_KEY', 'test-key');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('returns no sheet URL or data to a signed-out reader', async () => {
    const response = await request('GET');

    expect(response).toEqual({
      status: 401,
      headers: { 'Cache-Control': 'private, no-store' },
      body: { error: 'sign_in_required', clientId: 'client' },
    });
  });

  it('blocks the live endpoint in a mock Preview even with authentication configured', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('PORTAL_DATA_MODE', 'mock');

    expect((await request('GET')).body).toEqual({ error: 'mock_live_access_denied' });
  });

  it('denies a different Google account and does not issue a cookie', async () => {
    vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue({ getPayload: () => ({ sub: 'visitor' }) });
    const response = await request('POST', { body: { credential: 'valid-token-for-visitor' } });

    expect(response.status).toBe(403);
    expect(response.headers['Set-Cookie']).toBeUndefined();
  });

  it('rejects cross-origin sign-in requests', async () => {
    const response = await request('POST', { origin: 'https://other.example', body: { credential: 'token' } });

    expect(response.body).toEqual({ error: 'invalid_origin' });
  });

  it('reads fresh sheet rows with the signed session and rejects that session at expiry', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-02T00:00:00Z') });
    vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue({ getPayload: () => ({ sub: 'owner' }) });
    const diaryUrl = 'https://photos.google.com/photo/synthetic-diary';
    const updated = ranges();
    updated[1].values = [photoRunHeader, [46357, 'shoe-a', 7.05], [46358, 'shoe-a', 2.95, '', '', '', diaryUrl]];
    const sheet = vi.spyOn(JWT.prototype, 'request')
      .mockResolvedValueOnce({ data: { valueRanges: ranges([[46357, 'shoe-a', 7.05]]) } })
      .mockResolvedValueOnce({ data: { valueRanges: updated } });
    const login = await request('POST', { body: { credential: 'valid-owner-token' } });
    const cookie = login.headers['Set-Cookie'].split(';')[0];

    expect((await request('GET', { cookie })).body.shoes[0]).toMatchObject({ totalKm: 7.05, runCount: 1 });
    const refreshed = await request('GET', { cookie });
    expect(refreshed.body.shoes[0]).toMatchObject({ totalKm: 10, runCount: 2, lastRunOn: '2026-12-02' });
    expect(refreshed.body.runs[0]).toMatchObject({ date: '2026-12-02', photoDiaryUrl: diaryUrl });
    sheet.mockRejectedValueOnce(Object.assign(new Error('private Google context'), { code: 'ETIMEDOUT' }));
    expect((await request('GET', { cookie })).body).toEqual({ error: 'sheet_unavailable' });

    vi.setSystemTime(new Date('2026-12-02T08:00:00Z'));
    expect((await request('GET', { cookie })).status).toBe(401);
  });
});
