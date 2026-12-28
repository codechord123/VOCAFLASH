// 화면 스모크 테스트 — 빌드한 앱을 띄워 수업의 핵심 화면을 실제로 지나가 본다.
//
//   npm run build && npm run e2e
//
// Playwright는 이 저장소의 의존성이 아니다(브라우저까지 받으면 무겁다).
// 전역에 깔려 있거나 NODE_PATH로 찾을 수 있으면 돌고, 없으면 건너뛴다.
// 크로미움 경로는 PW_CHROMIUM으로 줄 수 있다.
const { spawn } = require('node:child_process')
const path = require('node:path')

let chromium
try {
  ;({ chromium } = require('playwright'))
} catch {
  console.log('playwright 없음 — 화면 테스트를 건너뜁니다')
  process.exit(0)
}

const PORT = 4300 + Math.floor(Math.random() * 500)
const URL = `http://localhost:${PORT}/`
const ROOT = path.join(__dirname, '..', '..')
const SHOTS = process.env.E2E_SHOTS || null
let failed = 0
const say = (cond, msg) => {
  if (!cond) failed += 1
  return `${cond ? '  ✓' : '  ✗ FAIL'} ${msg}`
}

// 기기 음성 대역 — 읽으라고 한 문장을 기록하고 곧 끝났다고 알린다
const stubSpeech = () => {
  window.__spoken = []
  class U { constructor(t) { this.text = t; this.rate = 1 } }
  window.SpeechSynthesisUtterance = U
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: {
      getVoices: () => [{ name: 'Samantha', lang: 'en-US', localService: true }],
      cancel() {},
      speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 20) },
      addEventListener() {},
    },
  })
}

const session = (day, idx, extra = {}) => ({
  day, idx, right: 0, total: 0, wrong: [], review: {}, speak: [], combo: 0, bestCombo: 0, retries: [], warmupIds: [], ...extra,
})

async function main() {
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' })
  const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {})
  const errors = []
  try {
    for (let i = 0; i < 40; i += 1) {
      try { if ((await fetch(URL)).ok) break } catch { /* 아직 안 떴다 */ }
      await new Promise((r) => setTimeout(r, 250))
    }

    /** 저장본을 심고 앱을 연다. */
    const open = async (seed) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
      const page = await ctx.newPage()
      page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))
      await page.addInitScript(stubSpeech)
      await page.addInitScript((s) => {
        if (localStorage.getItem('e2e')) return
        localStorage.setItem('e2e', '1')
        localStorage.setItem('script-study.v1', JSON.stringify(s))
      }, seed)
      await page.goto(URL, { waitUntil: 'networkidle' })
      await page.waitForTimeout(700)
      return { ctx, page }
    }
    /** 그날 수업의 idx번째 화면을 바로 연다. */
    const openAt = async (day, idx, extra = {}) => {
      const r = await open({ plan: { day, checks: {}, history: {}, session: session(day, idx), ...extra.plan }, ...extra.state })
      await r.page.waitForTimeout(500)
      return r
    }
    const title = (page) => page.evaluate(() => document.querySelector('[data-screen]')?.dataset.screen ?? '')
    const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }) }

    // 장면마다 브라우저 저장소가 따로라 서로 영향이 없다 — 넷씩 같이 돈다.
    // 줄이 섞이지 않게 장면이 끝날 때 한꺼번에 찍는다.
    const queue = Object.entries(require('./cases.cjs'))
    const only = process.env.E2E_ONLY
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const [name, run] = next
        if (only && !name.includes(only)) continue
        const lines = [`[${name}]`]
        const ok = (cond, msg) => { lines.push(say(cond, msg)) }
        try {
          await run({ open, openAt, title, shot, ok })
        } catch (e) {
          ok(false, `중간에 멈춤 — ${e.message.split('\n')[0]}`)
        }
        console.log(lines.join('\n'))
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()])
  } finally {
    await browser.close()
    server.kill()
  }
  console.log(say(errors.length === 0, `화면 오류 없음 ${errors.join(' | ')}`))
  process.exit(failed ? 1 : 0)
}

main().catch((e) => { console.error(e); process.exit(1) })
