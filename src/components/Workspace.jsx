import { useEffect, useRef, useState } from 'react';
import { WorkspaceTheme } from './WorkspaceTheme';
import { WorkroomHome } from './WorkroomHome';
import { TOOL_META, recentRecords, monthlyRunning } from '../utils/workspaceData';
import { readFavoriteIds, toggleFavoriteId, writeFavoriteIds } from '../utils/favorites';
import { PORTAL_NAV_ITEMS, isRoutableModuleId, SIDEBAR_COLLAPSED_KEY } from '../constants/portalNav';
import { useNavLabels } from '../hooks/useNavLabels';
import { useNavOrder } from '../hooks/useNavOrder';
import NavLabelsModal from './NavLabelsModal';
import NavOrderModal from './NavOrderModal';
import { NavVisibilityModal } from './NavVisibilityModal';
import './Workspace.css';
const ids = Object.keys(TOOL_META);
const groups = ['기록','AI·지식','개인'];
const NAV_VISIBILITY_STORAGE_KEY = 'cxr542-portal-nav-hidden-v1';

function readHiddenNavIds() {
  try {
    const saved = JSON.parse(localStorage.getItem(NAV_VISIBILITY_STORAGE_KEY));
    return Array.isArray(saved) ? ids.filter((id) => saved.includes(id)) : [];
  } catch {
    return [];
  }
}

const readSetting = (key,fallback) => globalThis.PortalStorage.getItem(key) ?? fallback;
const initialModule = () => { const id = new URLSearchParams(location.search).get('m'); return ['tools','projects','ai-office'].includes(id) || isRoutableModuleId(id) ? id : 'home'; };
export function ToolIcon({id}) { return <img className="object-icon" src={`/workspace/icons/${TOOL_META[id]?.[0] || 'wiki'}.svg`} alt="" width="48" height="48" />; }
export default function Workspace({renderModule}) {
  const [page,setPage] = useState(initialModule);
  const [theme,setTheme] = useState(() => readSetting('cxr542-portal-theme','light') === 'dark' ? 'dark' : 'light');
  const [compact,setCompact] = useState(() => readSetting(SIDEBAR_COLLAPSED_KEY,'0') === '1');
  const [mobile,setMobile] = useState(false);
  const [favorites,setFavorites] = useState(() => readFavoriteIds(ids));
  const [query,setQuery] = useState('');
  const [group,setGroup] = useState('전체');
  const [activity,setActivity] = useState('전체');
  const [dialog,setDialog] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [revision,setRevision] = useState(0);
  const [labelsOpen,setLabelsOpen] = useState(false);
  const [orderOpen,setOrderOpen] = useState(false);
  const [visibilityOpen, setVisibilityOpen] = useState(false);
  const [hiddenNavIds, setHiddenNavIds] = useState(readHiddenNavIds);
  const [fontScale,setFontScale] = useState(() => readSetting('cxr542-portal-font-scale','normal'));
  const { labels, updateLabels, resetLabels, defaults } = useNavLabels();
  const { navItems, order, setOrder, resetOrder } = useNavOrder();
  const dialogRef=useRef(null), menuRef=useRef(null), mainRef=useRef(null), sideRef=useRef(null), triggerRef=useRef(null);
  const tools=navItems.filter(t=>ids.includes(t.id));
  const visibleNavTools = tools.filter((tool) => !hiddenNavIds.includes(tool.id));
  const saveHiddenNavIds = (hidden) => {
    localStorage.setItem(NAV_VISIBILITY_STORAGE_KEY, JSON.stringify(hidden));
    setHiddenNavIds(hidden);
  };
  const label=id=>labels[id] || PORTAL_NAV_ITEMS.find(t=>t.id===id)?.defaultLabel || id;
  const navigate=async id=>{if(ids.includes(page)&&!ids.includes(id)){try{await globalThis.PortalCloud.flush();await globalThis.PortalCloud.load();setRevision(v=>v+1);}catch{setNotice('최신 기록을 불러오지 못했습니다. 계정·저장에서 다시 불러와 주세요.');}}setPage(id);setMobile(false);setQuery('');window.scrollTo({top:0});};
  const openDialog=type=>{triggerRef.current=document.activeElement;setError('');setQuery('');setDialog(type);};
  const closeDialog=()=>{if(busy)return;setDialog(null);triggerRef.current?.focus();};
  useEffect(()=>{document.documentElement.dataset.theme=theme;document.documentElement.dataset.palette=theme==='dark'?'blackred':'blue';globalThis.PortalStorage.setItem('cxr542-portal-theme',theme);},[theme]);
  useEffect(()=>{globalThis.PortalStorage.setItem(SIDEBAR_COLLAPSED_KEY,compact?'1':'0');},[compact]);
  useEffect(()=>{globalThis.PortalStorage.setItem('cxr542-portal-font-scale',fontScale);document.documentElement.style.fontSize=({small:'93.75%',normal:'100%',large:'112.5%'})[fontScale]||'100%';},[fontScale]);
  useEffect(()=>{const url=new URL(location.href);if(page==='home')url.searchParams.delete('m');else url.searchParams.set('m',page);history.replaceState(null,'',url);mainRef.current?.focus({preventScroll:true});},[page]);
  useEffect(()=>{if(dialog){dialogRef.current?.showModal();dialogRef.current?.querySelector('input')?.focus();}else dialogRef.current?.close();},[dialog]);
  useEffect(()=>{const key=e=>{if(visibilityOpen)return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();triggerRef.current=document.activeElement;setQuery('');setDialog('search');}if(e.key==='Escape'&&mobile){setMobile(false);menuRef.current?.focus();}};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[mobile,visibilityOpen]);
  useEffect(()=>{const media=matchMedia('(max-width:760px)');const update=()=>{sideRef.current.inert=media.matches&&!mobile;if(!media.matches&&mobile)setMobile(false);};update();media.addEventListener('change',update);const body=document.querySelector('.app-body'),nav=document.querySelector('.mobile-nav');body.inert=mobile;nav.inert=mobile;if(mobile)sideRef.current?.querySelector('button')?.focus();document.body.classList.toggle('nav-modal',mobile);return()=>{media.removeEventListener('change',update);body.inert=false;nav.inert=false;document.body.classList.remove('nav-modal');};},[mobile]);
  useEffect(()=>{if(!notice)return;const id=setTimeout(()=>setNotice(''),3000);return()=>clearTimeout(id);},[notice]);
  useEffect(()=>{const channel=new BroadcastChannel('cxr542-portal-cloud');channel.onmessage=()=>setRevision(v=>v+1);return()=>channel.close();},[]);
  const fav=id=>{const next=toggleFavoriteId(favorites,id,ids);writeFavoriteIds(next,ids);setFavorites(next);};
  const tile=t=><article className={`tool-tile pastel-${TOOL_META[t.id][2]}`} key={t.id}><button className="tile-open" onClick={()=>navigate(t.id)}><span className="tool-icon"><ToolIcon id={t.id}/></span><span className="tile-title">{label(t.id)}</span><span className="tile-description">{TOOL_META[t.id][3]}</span></button><button className="icon-button favourite-toggle" aria-label={`${label(t.id)} 즐겨찾기 ${favorites.includes(t.id)?'해제':'추가'}`} aria-pressed={favorites.includes(t.id)} onClick={()=>fav(t.id)}>{favorites.includes(t.id)?'★':'☆'}</button></article>;
  const projectList = <div className="project-list">{tools.map(t=><article className="project-row" key={t.id}><div className="project-name"><span className="tool-icon"><ToolIcon id={t.id}/></span><div><strong>{label(t.id)}</strong><small>{TOOL_META[t.id][3]}</small></div></div><span className="project-status">{t.boardStatus}</span><button className="icon-button" onClick={()=>navigate(t.id)} aria-label={`${label(t.id)} 열기`}>→</button></article>)}</div>;
  const nav=(id,name,glyph)=><button key={id} className="nav-row" aria-current={page===id?'page':undefined} onClick={()=>navigate(id)} title={name}><span className="nav-glyph" aria-hidden="true">{glyph}</span><span>{name}</span></button>;
  const themeButton=<button className="icon-button" onClick={()=>setTheme(theme==='light'?'dark':'light')} aria-label={`${theme==='light'?'다크':'라이트'} 모드로 전환`}>{theme==='light'?'☾':'☀'}</button>;
  const cloud=globalThis.PortalCloud;
  const records=recentRecords(cloud).filter(r=>activity==='전체'||TOOL_META[r.tool]?.[1]===activity);
  const running=monthlyRunning(cloud);
  const maxKm=Math.max(1,...running.weeks);
  const title=({home:'홈',tools:'전체 도구',projects:'프로젝트 관리','ai-office':'AI 사무실','release-notes':'변경 이력'})[page]||label(page);
  const capture=async e=>{e.preventDefault();setBusy(true);setError('');const fields=new FormData(e.currentTarget);const now=new Date().toISOString();const row={id:crypto.randomUUID(),title:String(fields.get('title')).trim(),body:String(fields.get('body')||'').trim(),createdAt:now,updatedAt:now,status:'inbox',source:'quick-capture',tags:[],images:[]};try{await cloud.write('idea-bank',row.id,row);await cloud.flush();setDialog(null);setRevision(revision+1);setNotice('아이디어를 Supabase에 저장했어요.');triggerRef.current?.focus();}catch(err){setError(err.message);}finally{setBusy(false);}};
  const searchMatches=tools.filter(t=>`${label(t.id)} ${TOOL_META[t.id][3]}`.toLowerCase().includes(query.toLowerCase()));
  const filtered=tools.filter(t=>(group==='전체'||TOOL_META[t.id][1]===group)&&`${label(t.id)} ${TOOL_META[t.id][3]}`.toLowerCase().includes(query.toLowerCase()));
  const intro=(heading,sub,quick=false)=><div className="intro"><div><div className="date-line">{new Date().toLocaleDateString('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'long'})}</div><h1>{heading}</h1>{sub&&<p>{sub}</p>}</div>{quick&&<button className="primary" onClick={()=>openDialog('capture')}>＋ 빠른 기록</button>}</div>;
  return <WorkspaceTheme.Provider value={{theme,setTheme}}><div className={`workspace-shell${compact?' compact':''}${mobile?' menu-open':''}`}>
    <a className="skip-link" href="#main">본문으로 건너뛰기</a><aside className="sidebar" id="workspace-sidebar" ref={sideRef} aria-label="주 메뉴" role={mobile?'dialog':undefined} aria-modal={mobile||undefined} onKeyDown={e=>{if(!mobile||e.key!=='Tab')return;const buttons=[...sideRef.current.querySelectorAll('button,a,select')].filter(x=>x.getClientRects().length);const first=buttons[0],last=buttons.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}}>
      <div className="brand"><img src="/workspace/bear.svg" alt="" width="32" height="32"/><div className="brand-text"><span className="brand-name">cxr542.</span><small>PERSONAL WORKSPACE</small></div><button className="icon-button" onClick={()=>setCompact(!compact)} aria-label={compact?'사이드바 펼치기':'사이드바 접기'}>◧</button><button className="icon-button drawer-close" onClick={()=>{setMobile(false);menuRef.current?.focus();}} aria-label="메뉴 닫기">×</button></div>
      <nav className="navigation">
        <div className="nav-section">{nav('home','홈','⌂')}{nav('tools','전체 도구','▦')}{nav('ai-office','AI 사무실','▥')}{nav('projects','프로젝트 관리','▱')}</div>
        {groups.map((group) => {
          const groupTools = visibleNavTools.filter((tool) => TOOL_META[tool.id][1] === group);
          if (!groupTools.length) return null;
          return (
            <section className="nav-section" key={group}>
              <h2 className="nav-label">{group}</h2>
              {groupTools.map(({ id }) => (
                <button type="button" className="nav-row" key={id} title={label(id)} aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}>
                  <ToolIcon id={id} />
                  <span>{label(id)}</span>
                </button>
              ))}
            </section>
          );
        })}
      </nav>
      <div className="sidebar-footer">
        <details className="workspace-settings">
          <summary>설정</summary>
          <button type="button" onClick={() => setLabelsOpen(true)}>메뉴 이름 변경</button>
          <button type="button" onClick={() => setOrderOpen(true)}>메뉴 순서 변경</button>
          <button type="button" onClick={(event) => {
            event.currentTarget.focus();
            setVisibilityOpen(true);
          }}>메뉴 표시 설정</button>
          <label>글자 크기<select value={fontScale} onChange={e=>setFontScale(e.target.value)}><option value="small">작게</option><option value="normal">기본</option><option value="large">크게</option></select></label>
          <button type="button" onClick={() => navigate('release-notes')}>변경 이력</button>
        </details>
        <div className="profile"><span className="avatar"><img src="/workspace/bear.svg" alt="" width="34" height="34"/></span><div className="profile-copy"><strong>admin</strong><small>개인 워크스페이스</small></div>{themeButton}</div>
      </div>
    </aside>
    {mobile&&<button className="backdrop" onClick={()=>{setMobile(false);menuRef.current?.focus();}} aria-label="메뉴 닫기"/>}
    <div className="app-body"><header className="topbar"><button className="icon-button mobile-toggle" ref={menuRef} onClick={()=>setMobile(true)} aria-label="메뉴 열기" aria-expanded={mobile} aria-controls="workspace-sidebar">☰</button><div className="breadcrumb"><span>워크스페이스</span><span>›</span><strong>{title}</strong></div><div className="header-actions"><button className="search-launch" onClick={()=>openDialog('search')} aria-label="도구 검색">⌕ <span>도구 검색</span><kbd>⌘ K</kbd></button>{themeButton}</div></header>
    <main id="main" className="main-content" ref={mainRef} tabIndex="-1">
    {page==='home'?<>{intro('내 작업공간','',true)}
      <WorkroomHome
        tools={tools}
        labels={labels}
        favorites={favorites}
        onOpenModule={navigate}
        onToggleFavorite={fav}
        projects={projectList}
      />
      <div className="dashboard-grid"><section className="panel"><div className="panel-head"><h2>최근 기록</h2><button className="text-button" onClick={()=>openDialog('capture')}>기록 추가 ＋</button></div><div className="activity-tabs" role="group" aria-label="최근 기록 분류">{['전체','AI·지식','기록'].map(g=><button className={`activity-tab${activity===g?' active':''}`} key={g} aria-pressed={activity===g} onClick={()=>setActivity(g)}>{g}</button>)}</div><div className="activity-list">{records.length?records.slice(0,4).map(r=><button className="activity-row" key={`${r.tool}-${r.id}`} onClick={()=>navigate(r.tool)}><span className="tool-icon"><ToolIcon id={r.tool}/></span><span className="record-copy"><strong>{r.title}</strong><small>{label(r.tool)} · {Number.isFinite(Date.parse(r.at))?new Date(r.at).toLocaleDateString('ko-KR'):'날짜 없음'}</small></span><span>›</span></button>):<p className="empty">아직 기록이 없어요. 빠른 기록으로 생각을 남겨보세요.</p>}</div></section><section className="panel"><div className="panel-head"><h2>이번 달 러닝</h2><button className="text-button" onClick={()=>navigate('marathon')} aria-label="마라톤 기록장 보기">→</button></div><div className="running"><div className="running-number"><strong>{running.totalKm.toFixed(1)}</strong><span>km</span></div><p className="running-meta">완료 기록 {running.count}건 · 나만의 페이스로, 꾸준히</p><div className="chart" role="img" aria-label={`이번 달 완료 기록 ${running.totalKm.toFixed(1)}km`}>{running.weeks.map((n,i)=><div className="bar-column" key={i}><span className={`bar${n?' filled':''}`} style={{height:`${n?Math.max(4,n/maxKm*72):4}px`}}/><small>{i+1}주</small></div>)}</div><p className="running-note">대회와 러닝 기록을 함께 집계해요.</p></div></section></div><div className="section-heading"><h2>도구 둘러보기</h2><button className="text-button" onClick={()=>navigate('tools')}>전체 도구 →</button></div><div className="directory-grid">{groups.map(g=><section className="directory-group" key={g}><h3 className="group-label">{g}</h3>{tools.filter(t=>TOOL_META[t.id][1]===g).map(t=><button className="tool-list-row" key={t.id} onClick={()=>navigate(t.id)}><span className="tool-icon"><ToolIcon id={t.id}/></span><strong>{label(t.id)}</strong><span>›</span></button>)}</section>)}</div></>:
    page==='tools'?<>{intro('모든 도구','별을 눌러 자주 쓰는 도구를 모아두세요.')}<div className="filters">{['전체',...groups].map(g=><button className={`filter${g===group?' active':''}`} key={g} onClick={()=>setGroup(g)} aria-pressed={g===group}>{g}</button>)}<label className="inline-search"><span className="sr-only">도구 이름 검색</span><input type="search" placeholder="도구 이름 검색" value={query} onChange={e=>setQuery(e.target.value)}/></label></div><div className="all-tools">{filtered.length?filtered.map(tile):<p className="empty">일치하는 도구가 없어요. 다른 이름으로 찾아보세요.</p>}</div></>:
    page==='projects'?<>{intro('프로젝트 관리','개인 도구와 프로젝트 상태를 살펴보세요.')}{projectList}</>:
    page==='ai-office'?<>{intro('AI 사무실','Claude와 Codex가 함께 일하는 작은 사무실입니다.')}<div className="office-toolbar"><span className="sample">데모 · 예시 활동</span><p>데모를 둘러보거나, 내 컴퓨터의 실시간 사무실을 열어보세요.</p><a className="text-button" href="http://127.0.0.1:4777" target="_blank" rel="noopener noreferrer">내 컴퓨터 실시간 열기 ↗</a><a className="text-button" href={`/ai-office/index.html?theme=${theme}`} target="_blank" rel="noopener noreferrer">넓게 보기 ↗</a></div><iframe className="office-frame" src={`/ai-office/index.html?theme=${theme}`} title="AI 사무실 예시 활동" sandbox="allow-scripts"/><p className="office-credit">참고 소스 <a href="https://github.com/cxr542/claude-office" target="_blank" rel="noopener noreferrer">cxr542/claude-office</a> · MIT © 2026 TOPLAIN SOFT</p></>:
    renderModule(page,()=>navigate('home'))}
    </main></div>
    <nav className="mobile-nav" aria-label="하단 메뉴">{[['home','⌂','홈'],['tools','▦','도구'],['ai-office','▥','사무실']].map(([id,g,n])=><button key={id} onClick={()=>navigate(id)} aria-current={page===id?'page':undefined}><span aria-hidden="true">{g}</span><span>{n}</span></button>)}<button onClick={()=>openDialog('search')}><span aria-hidden="true">⌕</span><span>검색</span></button></nav>
    <dialog ref={dialogRef} aria-labelledby="workspace-dialog-title" onCancel={e=>{e.preventDefault();closeDialog();}}><button className="icon-button dialog-close" onClick={closeDialog} disabled={busy} aria-label="닫기">×</button><h2 id="workspace-dialog-title">{dialog==='capture'?'생각을 가볍게 남겨요':'어떤 도구를 찾으세요?'}</h2>{dialog==='capture'?<form onSubmit={capture}><label className="capture-field">제목<input name="title" required maxLength="200" autoFocus/></label><label className="capture-field">메모<textarea name="body" rows="4"/></label><p className="capture-note">아이디어 뱅크에 저장됩니다.</p>{error&&<p role="alert">{error}</p>}<button className="primary" disabled={busy}>{busy?'저장 중…':'아이디어 저장'}</button></form>:<><label className="capture-field">도구 검색<input type="search" value={query} onChange={e=>setQuery(e.target.value)} autoFocus/></label><div className="search-results">{searchMatches.map(t=><button className="search-result" key={t.id} onClick={()=>{closeDialog();navigate(t.id);}}><span className="tool-icon"><ToolIcon id={t.id}/></span><strong>{label(t.id)}</strong></button>)}{!searchMatches.length&&<p className="empty">일치하는 도구가 없어요. 다른 검색어로 찾아보세요.</p>}</div></>}</dialog>
    {notice&&<div id="toast" className="visible" role="status">{notice}</div>}
    <NavLabelsModal isOpen={labelsOpen} onClose={()=>setLabelsOpen(false)} labels={labels} defaults={defaults} onSave={updateLabels} onReset={resetLabels}/><NavOrderModal isOpen={orderOpen} onClose={()=>setOrderOpen(false)} order={order} labels={labels} defaults={defaults} onSave={setOrder} onReset={resetOrder}/>
    {visibilityOpen && (
      <NavVisibilityModal
        items={tools}
        labels={labels}
        hiddenIds={hiddenNavIds}
        onSave={saveHiddenNavIds}
        onClose={() => setVisibilityOpen(false)}
      />
    )}
  </div></WorkspaceTheme.Provider>;
}
