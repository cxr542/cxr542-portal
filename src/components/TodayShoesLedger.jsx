import { useCallback, useEffect, useId, useRef, useState } from 'react';
import './TodayShoesLedger.css';

const api = '/api/today-shoes';
const km = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 });
const koreanTime = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul',
});

let googleScript;

function loadGoogleSignIn() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  googleScript ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    function scriptFailed() {
      script.remove();
      googleScript = undefined;
      reject(new Error('Google 로그인 서비스를 불러오지 못했습니다.'));
    }
    script.onload = () => {
      const signIn = window.google?.accounts?.id;
      if (signIn) resolve(signIn);
      else scriptFailed();
    };
    script.onerror = scriptFailed;
    document.head.append(script);
  });
  return googleScript;
}

function GoogleSignIn({ clientId, onSuccess }) {
  const button = useRef(null);
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function submit({ credential }) {
      setMessage('로그인 중…');
      try {
        const response = await fetch(api, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ credential }),
          signal: AbortSignal.timeout(12_000),
        });
        if (!active) return;
        if (response.ok) onSuccess();
        else if (response.status === 403) setMessage('대장에 연결된 Google 계정으로 로그인해 주세요.');
        else setMessage('로그인하지 못했습니다. 다시 시도해 주세요.');
      } catch {
        if (active) setMessage('로그인하지 못했습니다. 다시 시도해 주세요.');
      }
    }

    loadGoogleSignIn().then(signIn => {
      if (!active) return;
      signIn.initialize({ client_id: clientId, callback: submit, auto_select: false });
      button.current.replaceChildren();
      signIn.renderButton(button.current, { theme: 'outline', size: 'large', locale: 'ko' });
    }).catch(() => {
      if (active) setMessage('Google 로그인 버튼을 불러오지 못했습니다.');
    });
    return () => { active = false; };
  }, [clientId, onSuccess, attempt]);

  return (
    <>
      <div ref={button} />
      <p className="running-ledger__feedback" role="status">{message}</p>
      {message.includes('버튼') && (
        <button className="btn-ghost" type="button" onClick={() => { setMessage(''); setAttempt(value => value + 1); }}>
          다시 시도
        </button>
      )}
    </>
  );
}

function RunTable({ runs, shoeNames }) {
  return (
    <div className="running-ledger__table-scroll" tabIndex={0} role="region" aria-label="러닝 기록 표 스크롤 영역">
      <table>
        <thead>
          <tr>{['날짜', '신발', '거리', '운동 유형', '착화·컨디션', '비고'].map(label => <th key={label} scope="col">{label}</th>)}</tr>
        </thead>
        <tbody>
          {runs.map((run, index) => (
            <tr key={`${run.date}-${run.shoeId}-${index}`}>
              <th scope="row"><time dateTime={run.date}>{run.date}</time></th>
              <td>
                {shoeNames.get(run.shoeId)}
                {run.photoDiaryUrl && (
                  <a className="running-ledger__photo-link" href={run.photoDiaryUrl} target="_blank" rel="noopener noreferrer">
                    그림일기 열기
                  </a>
                )}
              </td>
              <td className="running-ledger__number">{km.format(run.distanceKm)} km</td>
              <td>{run.type || '—'}</td>
              <td>{run.condition || '—'}</td>
              <td>{run.note || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function TodayShoesLedger({ onGoHome }) {
  const headingId = useId();
  const filterId = useId();
  const [data, setData] = useState(null);
  const [clientId, setClientId] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [pending, setPending] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [failure, setFailure] = useState('');
  const [filter, setFilter] = useState('');
  const reload = useCallback(() => setRefresh(value => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setPending(true);
    setFailure('');
    async function load() {
      try {
        const response = await fetch(api, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]), cache: 'no-store' });
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          setData(null);
          setFilter('');
          setClientId(result.clientId ?? '');
        } else if (response.ok) {
          setData(result);
          setClientId('');
        } else {
          if (result.error === 'not_configured') setFailure('Google Sheets 연결 설정을 기다리고 있습니다.');
          else if (result.error === 'mock_live_access_denied') setFailure('미리보기에서는 실제 러닝 기록을 조회할 수 없습니다.');
          else setFailure(result.message || '러닝 기록을 불러오지 못했습니다.');
        }
      } catch {
        if (!controller.signal.aborted) setFailure('러닝 기록을 불러오지 못했습니다.');
      } finally {
        if (!controller.signal.aborted) setPending(false);
      }
    }
    load();
    return () => controller.abort();
  }, [refresh]);

  async function signOut() {
    setSigningOut(true);
    try {
      const response = await fetch(api, { method: 'DELETE', signal: AbortSignal.timeout(12_000) });
      if (!response.ok) {
        setFailure('로그아웃하지 못했습니다. 다시 시도해 주세요.');
        return;
      }
      setData(null);
      setFilter('');
      reload();
    } catch {
      setFailure('로그아웃하지 못했습니다. 다시 시도해 주세요.');
    } finally {
      setSigningOut(false);
    }
  }

  const shoeNames = new Map(data?.shoes.map(shoe => [shoe.id, shoe.name]));
  const selectedShoe = shoeNames.has(filter) ? filter : '';
  const visibleRuns = data?.runs.filter(run => !selectedShoe || run.shoeId === selectedShoe) ?? [];

  return (
    <section className="running-ledger" aria-labelledby={headingId}>
      <header className="running-ledger__header">
        <div>
          <h1 id={headingId}>러닝 관리 대장</h1>
          <p>신발별 누적거리와 착용 기록</p>
        </div>
        <button className="btn-ghost" type="button" onClick={onGoHome}>← 포털 홈</button>
      </header>

      {failure && (
        <div className="running-ledger__error">
          <p role="status">{failure}{data && ' 화면에 마지막으로 조회한 기록을 표시하고 있습니다.'}</p>
          {!data && <button type="button" className="btn-ghost" onClick={reload} disabled={pending}>다시 시도</button>}
        </div>
      )}
      {!data && pending && <p className="running-ledger__panel" role="status">대장을 불러오는 중…</p>}
      {!data && !pending && clientId && (
        <div className="running-ledger__panel">
          <h2>Google 계정으로 로그인</h2>
          <p>대장에 연결된 계정으로 기록을 볼 수 있습니다.</p>
          <GoogleSignIn clientId={clientId} onSuccess={reload} />
        </div>
      )}

      {data && (
        <>
          <div className="running-ledger__toolbar">
            <p role="status">
              {pending ? '최신 기록을 확인하는 중…' : <>마지막 조회 시각 <time dateTime={data.fetchedAt}>{koreanTime.format(new Date(data.fetchedAt))}</time></>}
            </p>
            <div className="running-ledger__actions">
              <button className="btn-ghost" type="button" onClick={reload} disabled={pending || signingOut}>새로고침</button>
              <a className="btn-primary" href={data.spreadsheetUrl} target="_blank" rel="noopener noreferrer">Google Sheets에서 열기</a>
              <button className="btn-ghost" type="button" onClick={signOut} disabled={pending || signingOut}>로그아웃</button>
            </div>
          </div>

          <section className="running-ledger__section">
            <h2>신발별 마일리지</h2>
            <p>관리 시작 이후 확인된 거리만 합산합니다.</p>
            {!data.shoes.length && <p className="running-ledger__panel">등록된 러닝화가 없습니다.</p>}
            <div className="running-ledger__cards">
              {data.shoes.map(shoe => (
                <article className="running-ledger__card" key={shoe.id}>
                  <h3>{shoe.name}</h3>
                  <p className="running-ledger__distance">{km.format(shoe.totalKm)} <span>km</span></p>
                  <dl>
                    <div><dt>착용</dt><dd>{shoe.runCount}회</dd></div>
                    <div><dt>최근 착용</dt><dd>{shoe.lastRunOn ? <time dateTime={shoe.lastRunOn}>{shoe.lastRunOn}</time> : '기록 없음'}</dd></div>
                  </dl>
                  {shoe.memo && <p className="running-ledger__memo">{shoe.memo}</p>}
                </article>
              ))}
            </div>
          </section>

          <section className="running-ledger__section">
            <div className="running-ledger__list-header">
              <h2>러닝 기록 <span>{visibleRuns.length}건</span></h2>
              <div className="running-ledger__filter">
                <label htmlFor={filterId}>신발</label>
                <select id={filterId} value={selectedShoe} onChange={event => setFilter(event.target.value)}>
                  <option value="">전체</option>
                  {data.shoes.map(shoe => <option key={shoe.id} value={shoe.id}>{shoe.name}</option>)}
                </select>
              </div>
            </div>
            {visibleRuns.length
              ? <RunTable runs={visibleRuns} shoeNames={shoeNames} />
              : <p className="running-ledger__panel">표시할 러닝 기록이 없습니다.</p>}
          </section>
        </>
      )}
    </section>
  );
}
