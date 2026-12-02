export const ledgerRanges = ["'러닝화'!A:D", "'러닝 기록'!A:G"];

const shoeHeaders = ['신발 ID', '이름', '관리 시작일', '점검 메모'];
const runHeaders = ['날짜', '신발 ID', '거리(km)', '운동 유형', '착화·컨디션 메모', '비고'];
const photoDiaryHeader = '그림일기 링크';
const sheetsEpoch = Date.UTC(1899, 11, 30);
const dayMs = 86_400_000;

export class LedgerFormatError extends Error {
  constructor(tab, row) {
    super(`${tab} 탭의 ${row}행을 확인해 주세요.`);
  }
}

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function parsePhotoDiaryUrl(value) {
  const url = URL.parse(text(value));
  if (url?.origin !== 'https://photos.google.com' || url.username || url.password) return null;
  if (!/^\/(?:u\/\d+\/)?photo\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) return null;
  return `${url.origin}${url.pathname}`;
}

function calendarDate(value) {
  if (Number.isInteger(value) && value > 0 && value < 2_958_466) {
    return new Date(sheetsEpoch + value * dayMs).toISOString().slice(0, 10);
  }
  const date = text(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().startsWith(date) ? date : null;
}

function readRows(range, tab, headers, readRow) {
  const [header, ...rows] = range?.values ?? [];
  if (!headers.every((label, index) => text(header?.[index]) === label)) {
    throw new LedgerFormatError(tab, 1);
  }
  rows.forEach((row, index) => {
    if (row.slice(0, headers.length).some(value => value !== '' && value != null && (typeof value !== 'string' || value.trim()))) {
      readRow(row, new LedgerFormatError(tab, index + 2));
    }
  });
}

export function buildLedger(valueRanges) {
  const shoes = new Map();
  const runs = [];

  readRows(valueRanges?.[0], '러닝화', shoeHeaders, ([rawId, rawName, rawStart, rawMemo], error) => {
    const id = text(rawId);
    const name = text(rawName);
    const startedOn = calendarDate(rawStart);
    if (!id || !name || !startedOn || shoes.has(id)) throw error;
    shoes.set(id, { id, name, startedOn, memo: text(rawMemo), totalKm: 0, runCount: 0, lastRunOn: null });
  });

  const runRange = valueRanges?.[1];
  const hasPhotoDiaryColumn = text(runRange?.values?.[0]?.[runHeaders.length]) === photoDiaryHeader;
  readRows(runRange, '러닝 기록', runHeaders, (row, error) => {
    const [rawDate, rawShoeId, distanceKm, rawType, rawCondition, rawNote, rawPhotoDiaryUrl] = row;
    const date = calendarDate(rawDate);
    const shoe = shoes.get(text(rawShoeId));
    if (!date || !shoe || !Number.isFinite(distanceKm) || distanceKm <= 0 || date < shoe.startedOn) {
      throw error;
    }
    shoe.totalKm += distanceKm;
    shoe.runCount += 1;
    if (!shoe.lastRunOn || date > shoe.lastRunOn) shoe.lastRunOn = date;
    const photoDiaryUrl = hasPhotoDiaryColumn ? parsePhotoDiaryUrl(rawPhotoDiaryUrl) : null;
    runs.push({
      date, shoeId: shoe.id, distanceKm, type: text(rawType), condition: text(rawCondition), note: text(rawNote),
      ...(photoDiaryUrl ? { photoDiaryUrl } : {}),
    });
  });

  runs.sort((left, right) => right.date.localeCompare(left.date));
  return {
    shoes: Array.from(shoes.values(), shoe => ({ ...shoe, totalKm: Number(shoe.totalKm.toFixed(6)) })),
    runs,
  };
}
