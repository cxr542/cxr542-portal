import { useEffect, useRef, useState } from 'react';
import EnvironmentBadge from './EnvironmentBadge';
import { NavVisibilityModal } from './NavVisibilityModal';
import { NAV_IDS } from '../constants/portalNav';
import { RELEASE_NOTES_LABEL, RELEASE_NOTES_MODULE_ID } from '../constants/releaseNotes';
import { getWorkspaceUrl } from '../constants/workspaceUrl';

const NAV_VISIBILITY_STORAGE_KEY = 'cxr542-portal-nav-hidden-v1';

function readHiddenNavIds() {
  try {
    const saved = JSON.parse(localStorage.getItem(NAV_VISIBILITY_STORAGE_KEY));
    return Array.isArray(saved) ? NAV_IDS.filter((id) => id !== 'home' && saved.includes(id)) : [];
  } catch {
    return [];
  }
}

export default function PortalSidebar({
  activeModule,
  onModuleChange,
  navItems,
  labels,
  onOpenNavLabels,
  onOpenNavOrder,
  collapsed,
  onCollapsedChange,
  fontScale,
  onFontScaleChange,
  favoriteIds,
  onToggleFavorite,
}) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [visibilityOpen, setVisibilityOpen] = useState(false);
  const [hiddenNavIds, setHiddenNavIds] = useState(readHiddenNavIds);
  const settingsButton = useRef(null);

  useEffect(() => {
    if (!settingsOpen) return undefined;
    const onDocClick = () => setSettingsOpen(false);
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, [settingsOpen]);

  const navTooltipProps = (item) => {
    const text = item.tooltip || labels[item.id] || item.defaultLabel;
    return collapsed
      ? { 'data-nav-tooltip': text, 'aria-label': text }
      : { title: text };
  };

  const collapseLabel = collapsed ? '메뉴 펼치기' : '메뉴 접기';
  const workspaceUrl = getWorkspaceUrl();
  const projectNavItems = navItems.filter((item) => item.id !== 'home');
  const visibleProjectItems = projectNavItems.filter((item) => !hiddenNavIds.includes(item.id));
  const favoritesById = new Map(visibleProjectItems.map((item) => [item.id, item]));
  const favoriteItems = favoriteIds.map((id) => favoritesById.get(id)).filter(Boolean);

  const saveHiddenNavIds = (ids) => {
    localStorage.setItem(NAV_VISIBILITY_STORAGE_KEY, JSON.stringify(ids));
    setHiddenNavIds(ids);
  };

  const renderProjectMenuItem = (item) => {
    const label = labels[item.id] || item.defaultLabel;
    const isFavorite = favoriteIds.includes(item.id);

    return (
      <div key={item.id} className="sidebar-menu-item">
        <button
          type="button"
          className={`nav-btn nav-btn--module${activeModule === item.id ? ' active' : ''}`}
          onClick={() => onModuleChange(item.id)}
          {...navTooltipProps(item)}
        >
          <span className="nav-btn__icon" aria-hidden="true">{item.icon}</span>
          <span className="nav-btn__label">{label}</span>
        </button>
        <button
          type="button"
          className={`sidebar-favorite-toggle${isFavorite ? ' is-favorite' : ''}`}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onToggleFavorite(item.id);
          }}
          aria-label={`${label} ${isFavorite ? '자주 쓰는 도구에서 제거' : '자주 쓰는 도구에 추가'}`}
          aria-pressed={isFavorite}
          title={isFavorite ? '자주 쓰는 도구에서 제거' : '자주 쓰는 도구에 추가'}
        >
          {isFavorite ? '★' : '☆'}
        </button>
      </div>
    );
  };

  return (
    <aside className="sidebar" id="portal-sidebar" aria-label="포털 메뉴">
      <div className="sidebar__head">
        <h1>
          <span className="sidebar__logo-icon" aria-hidden="true">
            🧭
          </span>
          <span className="sidebar__logo-text">cxr542</span>
        </h1>
        <div className="sidebar__env-row">
          <p className="sidebar__sub">개인 개발 포털</p>
          <EnvironmentBadge className="portal-env-badge--sidebar" compact />
        </div>
      </div>

      <nav className="sidebar__nav" aria-label="주 메뉴">
        {visibleProjectItems.length > 0 && <section className="sidebar-favorites" aria-labelledby="sidebar-favorites-title">
          <span id="sidebar-favorites-title" className="sidebar-favorites__title">자주 쓰는 도구</span>
          {favoriteItems.length > 0 ? (
            favoriteItems.map(renderProjectMenuItem)
          ) : (
            <p className="sidebar-favorites__empty">자주 쓰는 도구를 추가해보세요.</p>
          )}
        </section>}
        <button
          type="button"
          className={`nav-btn${activeModule === 'home' ? ' active' : ''}`}
          onClick={() => onModuleChange('home')}
          {...navTooltipProps(navItems.find((item) => item.id === 'home') || navItems[0])}
        >
          <span className="nav-btn__icon" aria-hidden="true">🧭</span>
          <span className="nav-btn__label">{labels.home || '포털 홈'}</span>
        </button>
        {visibleProjectItems.length > 0 && <section className="sidebar-all-tools" aria-labelledby="sidebar-all-tools-title">
          <span id="sidebar-all-tools-title" className="sidebar-favorites__title">전체 도구</span>
          {visibleProjectItems.map(renderProjectMenuItem)}
        </section>}
      </nav>

      <div className="sidebar__bottom">
        <a
          className="nav-btn nav-btn--workspace"
          href={workspaceUrl}
          title="cxr542 Workspace 랜딩"
          {...navTooltipProps({
            id: 'workspace',
            icon: '↩',
            defaultLabel: '← Workspace',
            tooltip: 'Workspace 랜딩으로',
          })}
        >
          <span className="nav-btn__icon" aria-hidden="true">
            ↩
          </span>
          <span className="nav-btn__label">← Workspace</span>
        </a>
        <button
          type="button"
          className={`nav-btn nav-btn--utility${activeModule === RELEASE_NOTES_MODULE_ID ? ' active' : ''}`}
          onClick={() => onModuleChange(RELEASE_NOTES_MODULE_ID)}
          {...navTooltipProps({
            id: RELEASE_NOTES_MODULE_ID,
            icon: '📋',
            defaultLabel: RELEASE_NOTES_LABEL,
            tooltip: '포털·모듈 변경 이력',
          })}
        >
          <span className="nav-btn__icon" aria-hidden="true">
            📋
          </span>
          <span className="nav-btn__label">{RELEASE_NOTES_LABEL}</span>
        </button>

        <button
          type="button"
          className="nav-btn nav-btn--utility nav-btn--collapse"
          onClick={() => onCollapsedChange(!collapsed)}
          aria-expanded={!collapsed}
          aria-controls="portal-sidebar"
          {...navTooltipProps({
            id: 'collapse',
            icon: collapsed ? '📖' : '📕',
            defaultLabel: collapseLabel,
            tooltip: collapseLabel,
          })}
        >
          <span className="nav-btn__icon" aria-hidden="true">
            {collapsed ? '📖' : '📕'}
          </span>
          <span className="nav-btn__label">{collapseLabel}</span>
        </button>

        <div className="sidebar__settings-wrap">
          <button
            type="button"
            ref={settingsButton}
            className={`nav-btn nav-btn--utility${settingsOpen ? ' is-open' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              setSettingsOpen((open) => !open);
            }}
            {...navTooltipProps({
              id: 'settings',
              icon: '⚙️',
              defaultLabel: '설정',
              tooltip: '메뉴 이름·순서·표시와 글자 크기 설정',
            })}
            aria-expanded={settingsOpen}
            aria-haspopup="menu"
          >
            <span className="nav-btn__icon" aria-hidden="true">
              ⚙️
            </span>
            <span className="nav-btn__label">설정</span>
            <span className="nav-btn__caret" aria-hidden="true">
              ▾
            </span>
          </button>
          {settingsOpen && (
            <div
              className="sidebar__settings-popover"
              role="menu"
              aria-label="설정"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="sidebar__settings-item"
                role="menuitem"
                onClick={() => {
                  setSettingsOpen(false);
                  onOpenNavLabels();
                }}
              >
                <span aria-hidden="true">✏️</span>
                <span>메뉴 이름 변경</span>
              </button>
              <button
                type="button"
                className="sidebar__settings-item"
                role="menuitem"
                onClick={() => {
                  setSettingsOpen(false);
                  onOpenNavOrder();
                }}
              >
                <span aria-hidden="true">↕️</span>
                <span>메뉴 순서 변경</span>
              </button>
              <button
                type="button"
                className="sidebar__settings-item"
                role="menuitem"
                onClick={() => {
                  settingsButton.current.focus();
                  setSettingsOpen(false);
                  setVisibilityOpen(true);
                }}
              >
                <span aria-hidden="true">👁️</span>
                <span>메뉴 표시 설정</span>
              </button>
              <div className="sidebar__settings-field" role="group" aria-label="글자 크기">
                <span className="sidebar__settings-field-label">글자 크기</span>
                <div className="sidebar__font-options">
                  {[
                    ['small', '작게'],
                    ['normal', '기본'],
                    ['large', '크게'],
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      className={`sidebar__font-option${fontScale === value ? ' is-active' : ''}`}
                      onClick={() => onFontScaleChange(value)}
                      aria-pressed={fontScale === value}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      {visibilityOpen && (
        <NavVisibilityModal
          items={projectNavItems}
          labels={labels}
          hiddenIds={hiddenNavIds}
          onSave={saveHiddenNavIds}
          onClose={() => setVisibilityOpen(false)}
        />
      )}
    </aside>
  );
}
