import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'

/**
 * CSS를 index.html 안에 통째로 넣는다.
 *
 * 배포된 화면에서 스타일만 통째로 빠진 적이 있다(스크립트는 정상 동작).
 * 별도 파일로 나간 CSS는 캐시·MIME 타입·경로 재작성 어디에서든 조용히
 * 실패할 수 있고, 실패해도 화면은 '뜨긴 뜨는' 상태라 알아채기 어렵다.
 * 13KB짜리 스타일시트를 굳이 따로 받아올 이유가 없으므로 HTML에 심는다 —
 * 요청이 하나로 줄고, 스타일 없는 화면이 나오는 경우의 수가 사라진다.
 */
function inlineCss() {
  return {
    name: 'inline-css',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const html = bundle['index.html']
      if (!html) return

      const cssFiles = Object.keys(bundle).filter((f) => f.endsWith('.css'))
      if (cssFiles.length === 0) return

      let css = ''
      for (const file of cssFiles) {
        // CSS는 assets/ 안에 있을 것으로 보고 글꼴을 '../'로 가리킨다. 여기서는
        // 맨 위의 HTML에 심으므로 한 단계 내린다.
        css += String(bundle[file].source).replace(/url\((['"]?)\.\.\//g, 'url($1./')
        delete bundle[file] // 따로 내보내지 않는다
      }

      html.source = html.source
        .replace(/<link[^>]+rel="stylesheet"[^>]*>/g, '')
        .replace('</head>', `<style>${css}</style></head>`)
    },
  }
}

/**
 * 서비스 워커(sw.js)를 만든다 — 빌드가 내놓은 파일 목록을 끼워 넣어서,
 * 설치할 때 앱 전체를 기기에 받아 두게 한다(scripts/sw-template.js).
 * CSS를 HTML에 심은 뒤에 돌아야 목록이 맞으므로 inlineCss 다음에 둔다.
 */
function serviceWorker() {
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((f) => f !== 'index.html' && !f.endsWith('.map'))
      const copied = existsSync('public') ? readdirSync('public') : [] // 아이콘·매니페스트
      const assets = ['./', ...built, ...copied].sort()
      // 파일 이름이 그대로여도 HTML(심어 둔 CSS)이 바뀌면 새 버전이다
      const version = createHash('sha256')
        .update(assets.join('|'))
        .update(String(bundle['index.html']?.source ?? ''))
        .digest('hex')
        .slice(0, 12)
      const source = readFileSync('scripts/sw-template.js', 'utf8')
        .replace("const VERSION = '__VERSION__'", `const VERSION = ${JSON.stringify(version)}`)
        .replace('const ASSETS = __ASSETS__', `const ASSETS = ${JSON.stringify(assets)}`)
      if (source.includes('__ASSETS__') || source.includes('__VERSION__')) {
        this.error('sw-template.js의 자리 표시가 채워지지 않았습니다')
      }
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

export default defineConfig({
  plugins: [react(), inlineCss(), serviceWorker()],
  // 서브경로 배포(GitHub Pages)도 대비해 상대경로로 둔다.
  base: './',
})
