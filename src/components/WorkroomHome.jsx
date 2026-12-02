import { useRef, useState } from 'react';
import { Workroom } from './Workroom';

export function WorkroomHome({ tools, labels, favorites, onOpenModule, onToggleFavorite, projects }) {
  const [editingFavorites, setEditingFavorites] = useState(false);
  const editFavoritesButton = useRef(null);
  const favoritesHeading = useRef(null);
  const favoriteItems = favorites.map((id) => tools.find((tool) => tool.id === id)).filter(Boolean);

  return (
    <div className="workroom-home">
      <section className="favorite-tools" aria-labelledby="favorite-tools-title">
        <div className="favorite-tools__head">
          <h3 ref={favoritesHeading} id="favorite-tools-title" tabIndex={-1}>자주 쓰는 도구</h3>
          {(favoriteItems.length > 0 || editingFavorites) && (
            <button
              type="button"
              ref={editFavoritesButton}
              className="favorite-tools__edit"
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
          <div className="favorite-tools__list">
            {favoriteItems.map((item) => {
              const label = labels[item.id] || item.defaultLabel;
              return (
                <article key={item.id} className="favorite-tool">
                  <button
                    type="button"
                    className="favorite-tool__open"
                    onClick={() => onOpenModule(item.id)}
                  >
                    <span className="favorite-tool__icon" aria-hidden="true">{item.icon}</span>
                    <span className="favorite-tool__label">{label}</span>
                    {!editingFavorites && <span className="favorite-tool__arrow" aria-hidden="true">›</span>}
                  </button>
                  {editingFavorites && (
                    <button
                      type="button"
                      className="favorite-tool__remove"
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
          <p className="favorite-tools__empty">자주 쓰는 도구를 추가해보세요.</p>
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
