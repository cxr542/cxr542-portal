import { useEffect, useRef, useState } from 'react';

export function NavVisibilityModal({ items, labels, hiddenIds, onSave, onClose }) {
  const dialog = useRef(null);
  const firstCheckbox = useRef(null);
  const [draft, setDraft] = useState(hiddenIds);
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    const modal = dialog.current;
    if (!modal.open) {
      modal.showModal();
      firstCheckbox.current?.focus();
    }
  }, []);

  const handleSubmit = (event) => {
    event.preventDefault();
    try {
      onSave(draft);
    } catch {
      setSaveError(true);
      return;
    }
    dialog.current.close();
  };

  return (
    <dialog
      ref={dialog}
      className="portal-modal nav-visibility-modal"
      aria-labelledby="nav-visibility-title"
      onClose={onClose}
    >
      <div className="portal-modal__header">
        <h1 id="nav-visibility-title">메뉴 표시 설정</h1>
        <button type="button" className="portal-modal__close" onClick={() => dialog.current.close()} aria-label="닫기">
          ✕
        </button>
      </div>
      <form onSubmit={handleSubmit}>
        <p className="portal-modal__hint" id="nav-visibility-hint">
          사이드바에 표시할 도구를 선택하세요. 포털 홈은 항상 표시됩니다.
        </p>
        <div className="portal-modal__body" role="group" aria-label="표시할 도구" aria-describedby="nav-visibility-hint">
          {items.map((item, index) => (
            <label className="nav-visibility-row" key={item.id}>
              <input
                ref={index === 0 ? firstCheckbox : undefined}
                type="checkbox"
                checked={!draft.includes(item.id)}
                onChange={(event) => {
                  const visible = event.target.checked;
                  setDraft((ids) => visible ? ids.filter((id) => id !== item.id) : [...ids, item.id]);
                }}
              />
              <span aria-hidden="true">{item.icon}</span>
              <span>{labels[item.id] || item.defaultLabel}</span>
            </label>
          ))}
        </div>
        {saveError && <p className="portal-modal__hint" role="alert">메뉴 표시 설정을 저장할 수 없어요. 다시 시도해 주세요.</p>}
        <div className="portal-modal__actions">
          <button type="button" className="btn-ghost" onClick={() => setDraft([])}>모두 표시</button>
          <button type="submit" className="btn-primary">저장</button>
        </div>
      </form>
    </dialog>
  );
}
