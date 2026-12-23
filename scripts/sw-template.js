// 서비스 워커 — 한 번 연 뒤에는 인터넷이 끊겨도 앱이 열리게 한다.
//
// 지하철 터널에서 앱을 열면 흰 화면이었다. 수업 자료도 그날 필요한 조각을
// 그때그때 받아 와서, 역 사이에서 '자료실'을 누르면 멈췄다. 진도는 원래
// 기기에 저장되므로, 앱 파일만 기기에 있으면 수업은 끝까지 된다.
//
// 방식
//   · 설치할 때 앱 파일 전부를 받아 둔다(이름에 내용 해시가 붙은 파일들).
//   · 화면(HTML)은 인터넷 먼저 — 새 버전을 바로 받는다. 2.5초 안에 답이
//     없거나 끊겨 있으면 받아 둔 것으로 연다.
//   · 나머지 파일은 받아 둔 것 먼저. 이름이 곧 내용이라 낡을 일이 없다.
//   · 다른 주소(로그인·클라우드 저장)는 건드리지 않는다.
//
// 이 파일은 틀이다. 빌드(vite.config.js)가 아래 두 상수 — 버전과 파일
// 목록 — 를 채워서 sw.js로 내보낸다.

const VERSION = '__VERSION__'
const PREFIX = 'script-study-'
const CACHE = PREFIX + VERSION
const ASSETS = __ASSETS__

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key)
      }
      await self.clients.claim()
    })()
  )
})

// 받아 둔 파일은 주소만 같으면 같은 파일이다. 서버가 Vary 헤더(Origin,
// Accept-Encoding …)를 붙이면 브라우저는 '요청 헤더가 달라서 다른 응답'
// 이라며 받아 둔 것을 못 찾는다 — 끊긴 채로 열면 스크립트가 안 와서
// 흰 화면이 된다. 헤더 차이는 보지 않는다.
const SAME_FILE = { ignoreVary: true }

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms)
    promise.then(
      (v) => { clearTimeout(timer); resolve(v) },
      (e) => { clearTimeout(timer); reject(e) }
    )
  })
}

/** 화면 — 인터넷 먼저, 안 되면 받아 둔 것. */
async function page(request) {
  const cache = await caches.open(CACHE)
  const saved = await cache.match('./', SAME_FILE)
  try {
    const fresh = await withTimeout(fetch(request), saved ? 2500 : 20000)
    if (fresh.ok) return fresh
    throw new Error(`status ${fresh.status}`)
  } catch (err) {
    if (saved) return saved
    throw err
  }
}

/** 파일 — 받아 둔 것 먼저, 없으면 받아서 넣어 둔다. */
async function asset(request) {
  const saved = await caches.match(request, SAME_FILE)
  if (saved) return saved
  const fresh = await fetch(request)
  if (fresh.ok && new URL(request.url).pathname.includes('/assets/')) {
    const cache = await caches.open(CACHE)
    cache.put(request, fresh.clone())
  }
  return fresh
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  if (new URL(request.url).origin !== self.location.origin) return
  event.respondWith(request.mode === 'navigate' ? page(request) : asset(request))
})
