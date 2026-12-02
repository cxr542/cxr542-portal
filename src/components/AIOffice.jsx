import { useState } from 'react';

export function AIOffice({ theme }) {
  const [showDemo, setShowDemo] = useState(false);

  return (
    <section className="panel office-panel" aria-label="AI 사무실 열기">
      <a
        className="primary office-launch"
        href="http://127.0.0.1:4778/"
        target="_blank"
        rel="noopener noreferrer"
      >
        이 Mac의 AI 사무실 열기 ↗
      </a>
      <p>사무실이 열리지 않으면 Mac의 <code>claude-office</code> 폴더에서 아래 명령을 실행하세요.</p>
      <pre><code>node server.js --codex-only</code></pre>
      <button
        className="text-button"
        type="button"
        aria-expanded={showDemo}
        aria-controls="office-demo"
        onClick={() => setShowDemo(visible => !visible)}
      >
        {showDemo ? '데모 닫기' : '데모 보기'}
      </button>
      <div id="office-demo" hidden={!showDemo}>
        {showDemo && (
          <>
            <p>데모 · 예시 활동</p>
            <iframe
              className="office-frame"
              src={`/ai-office/index.html?theme=${theme}`}
              title="AI 사무실 예시 활동"
              sandbox="allow-scripts"
            />
          </>
        )}
      </div>
    </section>
  );
}
