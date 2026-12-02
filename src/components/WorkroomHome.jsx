import { useRef, useState } from 'react';
import { Workroom } from './Workroom';

export function WorkroomHome({ tools, labels, favorites, onOpenModule, onToggleFavorite, projects }) {
  const [editingFavorites, setEditingFavorites] = useState(false);
  const editFavoritesButton = useRef(null);
  const favoritesHeading = useRef(null);
  const favoriteItems = favorites.map((id) => tools.find((tool) => tool.id === id)).filter(Boolean);

  return (
    <div className="workroom-home">
      <section className="workroom-favorites" aria-labelledby="workroom-favorites-title">
        <div className="workroom-favorites__head">
          <h3 ref={favoritesHeading} id="workroom-favorites-title" tabIndex={-1}>자주 쓰는 도구</h3>
          {(favoriteItems.length > 0 || editingFavorites) && (
            <button
              type="button"
              ref={editFavoritesButton}
              className="workroom-favorites__edit"
              onClick={() => {
                if (!favoriteItems.length) favoritesHeading.current.focus();
                setEditingFavorites((editing) => !editing);
              }}
            >
              {editingFavorites ? '완료' : '편집'}
            </button>
          )}
        </div>
        {favoriteItems.length > 0 ? (
          <div className="workroom-favorites__list">
            {favoriteItems.map((item) => {
              const label = labels[item.id] || item.defaultLabel;
              return (
                <article key={item.id} className="workroom-favorite">
                  <button
                    type="button"
                    className="workroom-favorite__open"
                    onClick={() => onOpenModule(item.id)}
                  >
                    <span className="workroom-favorite__icon" aria-hidden="true">{item.icon}</span>
                    <span className="workroom-favorite__label">{label}</span>
                    {!editingFavorites && <span className="workroom-favorite__arrow" aria-hidden="true">›</span>}
                  </button>
                  {editingFavorites && (
                    <button
                      type="button"
                      className="workroom-favorite__remove"
                      onClick={() => {
                        editFavoritesButton.current.focus();
                        onToggleFavorite(item.id);
                      }}
                      aria-label={`${label} 자주 쓰는 도구에서 제거`}
                      title="자주 쓰는 도구에서 제거"
                    >
                      ×
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <p className="workroom-favorites__empty">자주 쓰는 도구를 추가해보세요.</p>
        )}
      </section>

      <Workroom navItems={tools} labels={labels} onOpenModule={onOpenModule} />

      <details className="workroom-projects">
        <summary>프로젝트 현황</summary>
        {projects}
      </details>
    </div>
  );
}
