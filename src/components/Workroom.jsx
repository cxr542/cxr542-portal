import { useRef } from 'react';
import workroomImage from '../assets/workroom.webp';
import './Workroom.css';

const AREAS = [
  { id: 'knowledge', label: 'AI·지식', moduleIds: ['ai-synapse-wiki', 'prompt-collection', 'idea-bank'] },
  { id: 'lab', label: '개발 실험', moduleIds: ['vision-font', 'gemini-tuner', 'github-repos'] },
  { id: 'records', label: '생활·기록', moduleIds: ['today-shoes', 'marathon', 'how-many-points'] },
  { id: 'career', label: '커리어', moduleIds: ['who-are-you'] },
];

function WorkroomArea({ area, tools, labels, onOpenModule }) {
  const dialog = useRef(null);
  const dialogId = `workroom-${area.id}`;

  return (
    <div className={`workroom-area workroom-area--${area.id}`}>
      <button
        type="button"
        className="workroom-pin"
        aria-haspopup="dialog"
        aria-controls={dialogId}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          dialog.current.showModal();
        }}
      >
        {area.label}
      </button>

      <dialog ref={dialog} id={dialogId} className="workroom-dialog" aria-labelledby={`${dialogId}-title`}>
        <div className="workroom-dialog__header">
          <form method="dialog">
            <button type="submit" className="workroom-dialog__close" aria-label="닫기, 작업공간으로 돌아가기">
              <span className="workroom-dialog__mobile-back">← 작업공간</span>
              <span className="workroom-dialog__desktop-close" aria-hidden="true">×</span>
            </button>
          </form>
          <h2 id={`${dialogId}-title`}>{area.label}</h2>
        </div>
        <div className="workroom-dialog__image" aria-hidden="true" />
        <ul className="workroom-dialog__tools">
          {tools.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="workroom-dialog__tool"
                onClick={() => {
                  dialog.current.close();
                  onOpenModule(item.id);
                }}
              >
                <span className="workroom-dialog__icon" aria-hidden="true">{item.icon}</span>
                <span>{labels[item.id] || item.defaultLabel}</span>
              </button>
            </li>
          ))}
        </ul>
      </dialog>
    </div>
  );
}

export function Workroom({ navItems, labels, onOpenModule }) {
  return (
    <section
      className="workroom-scene"
      aria-label="작업실 메뉴"
      style={{ '--workroom-image': `url("${workroomImage}")` }}
    >
      <img src={workroomImage} alt="" width="1200" height="1200" fetchPriority="high" />
      {AREAS.map((area) => (
        <WorkroomArea
          key={area.id}
          area={area}
          tools={navItems.filter((item) => area.moduleIds.includes(item.id))}
          labels={labels}
          onOpenModule={onOpenModule}
        />
      ))}
      <a className="workroom-pin workroom-pin--ai-office" href="/?m=ai-office">
        AI 사무실
      </a>
    </section>
  );
}
