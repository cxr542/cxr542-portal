import { useEffect, useRef } from 'react';

/**
 * `isOpen`으로 열고 닫는 모달을 브라우저 기본 <dialog>로 띄운다.
 * showModal()이 Esc 닫기(cancel 이벤트), 배경 비활성화, Tab 포커스 가두기를 맡고,
 * 이 훅은 열릴 때 첫 조작 요소로 포커스를 옮기고 닫히면 연 버튼으로 돌려준다.
 *
 * const dialogRef = useNativeDialog({ isOpen, focusSelector: 'input' });
 * if (!isOpen) return null;
 * <dialog ref={dialogRef} onCancel={(e) => { e.preventDefault(); onClose(); }}>…</dialog>
 *
 * 훅은 early return보다 먼저 호출해야 한다.
 */
export function useNativeDialog({ isOpen, focusSelector }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const dialog = dialogRef.current;
    const opener = document.activeElement;
    if (dialog && !dialog.open) dialog.showModal();
    if (dialog && focusSelector) dialog.querySelector(focusSelector)?.focus();
    return () => {
      if (dialog?.open) dialog.close();
      if (opener && opener !== document.body && typeof opener.focus === 'function' && document.contains(opener)) {
        opener.focus();
      }
    };
  }, [isOpen, focusSelector]);

  return dialogRef;
}

/** 대화상자 바깥(::backdrop)을 눌렀을 때만 닫는다. 대화상자 안쪽 여백을 누른 것은 닫지 않는다. */
export function closeOnBackdropClick(event, onClose) {
  const dialog = event.currentTarget;
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  const inside =
    event.clientX >= rect.left && event.clientX <= rect.right &&
    event.clientY >= rect.top && event.clientY <= rect.bottom;
  if (!inside) onClose();
}
