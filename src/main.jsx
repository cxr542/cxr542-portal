import { StrictMode, useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { ready, finishStartup } from './cloud/bootstrap.js'
import { externalConnectionsAllowed } from './cloud/client.js'

function showMountFailure(error, phase) {
  console.error(`포털 ${phase} 실패`, error)
  const notice = document.createElement('main')
  notice.setAttribute('role', 'alert')
  const message = document.createElement('p')
  message.textContent = '포털 화면을 표시하지 못했습니다. 다시 시도해 주세요.'
  const retry = document.createElement('button')
  retry.textContent = '다시 시도'
  retry.onclick = () => location.reload()
  notice.append(message, retry)
  document.body.append(notice)
  finishStartup()
}

ready.then(() => {
  function StartupCommit({ children }) {
    useLayoutEffect(() => { finishStartup() }, [])
    return children
  }
  try {
    createRoot(document.getElementById('root'), {
      onUncaughtError: error => showMountFailure(error, 'React 렌더링'),
    }).render(<StrictMode><StartupCommit>{externalConnectionsAllowed ? <App /> : <main><h1>외부 연결이 중지된 검증 화면</h1><p>이 환경에서는 로그인·데이터 조회·저장·외부 알림을 사용할 수 없습니다.</p></main>}</StartupCommit></StrictMode>)
  } catch (error) { // React root creation/render scheduling fails synchronously.
    showMountFailure(error, '마운트')
  }
}, error => {
  // Bootstrap owns its connection failure and retry panel.
  console.error('포털 초기 연결 실패', error)
})
