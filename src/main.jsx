import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)

// 오프라인 지원 — 한 번 연 뒤에는 인터넷이 끊겨도 열린다(scripts/sw-template.js).
// 개발 서버에서는 켜지 않는다(받아 둔 옛 파일이 고친 코드를 가린다).
// 나중에 앱으로 포장하면(웹뷰) 파일이 앱 안에 들어 있어 이 기능이 필요
// 없고, 그 환경에는 serviceWorker가 없어서 이 줄은 저절로 건너뛴다.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
