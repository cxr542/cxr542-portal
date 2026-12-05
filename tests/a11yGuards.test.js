// 접근성 재발 방지: 모달은 네이티브 <dialog>로 만들고, 연한 글자 색을 다시 쓰지 않는다.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = new URL('../src/', import.meta.url).pathname;

function walk(dir, exts) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return walk(p, exts);
    return exts.some((e) => name.endsWith(e)) ? [p] : [];
  });
}

const jsxFiles = walk(SRC, ['.jsx']);
const cssFiles = walk(SRC, ['.css']);
const rel = (p) => relative(SRC, p);

describe('a11y: 대화상자', () => {
  it('div role="dialog" 대신 네이티브 <dialog>(+ useNativeDialog)를 쓴다', () => {
    const hits = jsxFiles.filter((f) => /role="dialog"/.test(readFileSync(f, 'utf8'))).map(rel);
    expect(hits, 'src/hooks/useNativeDialog.js와 <dialog>로 바꾸세요 (Esc·포커스 이동·복귀가 따라옵니다)').toEqual([]);
  });

  it('모든 <dialog>는 이름(aria-labelledby 또는 aria-label)을 가진다', () => {
    const problems = [];
    for (const f of jsxFiles) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/<dialog\b[^>]*>/g)) {
        if (!/aria-(labelledby|label)=/.test(m[0])) problems.push(`${rel(f)}: 이름 없음`);
      }
    }
    expect(problems).toEqual([]);
  });
});

describe('a11y: 글자 대비', () => {
  // 밝은 배경에서 대비가 부족한 색. 어두운 배경 위 글자는 이 목록의 대상이 아니므로 App.css의 어두운 면 규칙은 예외로 둔다.
  const BANNED = ['#9ca3af', '#94a3b8', '#d1d5db', '#fbbf24', '#fca5a5', '#999999', '#999', '#aaaaaa', '#aaa', '#bbb'];
  const re = new RegExp(`(^|[^-\\w])color\\s*:\\s*['"]?(${BANNED.join('|')})\\b`, 'i');

  it('src의 CSS·JSX 글자 색에 연한 회색 계열을 쓰지 않는다', () => {
    const hits = [...cssFiles, ...jsxFiles].flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .flatMap((line, i) => (re.test(line) ? [`${rel(f)}:${i + 1} ${line.trim()}`] : [])),
    );
    expect(hits).toEqual([]);
  });
});
