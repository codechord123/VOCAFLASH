// 깔끔한 방향 시안 — 컨셉·장식 없이 여백, 큰 글씨, 한 화면에 한 가지.
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const F = path.join(__dirname, 'node_modules/pretendard/dist/web/static/woff2')
const face = (w, name) => `@font-face{font-family:'Pretendard';font-weight:${w};src:url(file://${F}/Pretendard-${name}.woff2) format('woff2')}`

const I = {
  home: '<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>',
  cards: '<rect x="4" y="6" width="13" height="14" rx="2.5"/><path d="M8 3.5h9.5A2.5 2.5 0 0 1 20 6v11"/>',
  book: '<path d="M12 6.5C10 5 7.5 4.5 4 4.5v13c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-13c-3.5 0-6 .5-8 2z"/><path d="M12 6.5v13"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  sound: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  note: '<path d="M6 4h9l4 4v12H6z"/><path d="M9 12h7M9 16h5"/>',
  map: '<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6z"/><path d="M9 4v14M15 6v14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.600 5.600l1.8 1.8M16.600 16.600l1.8 1.8M5.600 18.400l1.8-1.8M16.600 7.400l1.8-1.8"/>',
  flame: '<path d="M12 3c1 3.5 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.5 1.5 2 1.5 2C10.5 8 11 5 12 3z"/>',
}
const ic = (n, s = 24, w = 1.9) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${I[n]}</svg>`

const css = `
${face(400, 'Regular')}${face(500, 'Medium')}${face(600, 'SemiBold')}${face(700, 'Bold')}
*{box-sizing:border-box}
body{margin:0;padding:40px 40px 30px;width:1400px;font-family:'Pretendard',sans-serif;background:#dfe2e6;color:#191f28;-webkit-font-smoothing:antialiased}
h1{font-size:34px;margin:0 0 8px;font-weight:700;letter-spacing:-0.02em}
.lead{font-size:19px;margin:0 0 26px;color:#4e5968;line-height:1.55;max-width:1180px}
.phones{display:flex;gap:34px}
.col{flex:1}
.cap{font-size:17px;font-weight:600;margin:14px 0 0;text-align:center;color:#4e5968;line-height:1.45}
.cap small{display:block;font-size:14.5px;font-weight:400;color:#6b7684;margin-top:2px}
.phone{width:416px;height:880px;border-radius:44px;overflow:hidden;position:relative;box-shadow:0 24px 50px rgba(20,30,50,.18);
  --bg:#f2f4f6;--surface:#fff;--text:#191f28;--sub:#4e5968;--mute:#8b95a1;--line:#e5e8eb;--fill:#f2f4f6;--fill2:#f7f8fa;
  --accent:#2f6df6;--accent-soft:#e9f1ff;--on:#fff;--good:#0aa56f;--good-soft:#e5f7ef;--bad:#f04452;--bad-soft:#feeceb;
  background:var(--surface);color:var(--text)}
.phone.dark{--bg:#101014;--surface:#17171c;--text:#f2f4f6;--sub:#c3c8d0;--mute:#8b95a1;--line:#2a2b33;--fill:#202027;--fill2:#202027;
  --accent:#4f8cff;--accent-soft:#1b2c4d;--good:#2fd492;--good-soft:#12312a;--bad:#ff6b75;--bad-soft:#3a1c20}
.phone.g{--accent:#0aa56f;--accent-soft:#e5f7ef}.phone.v{--accent:#6b5cff;--accent-soft:#eeecff}.phone.k{--accent:#191f28;--accent-soft:#eceef1}
.screen{position:absolute;inset:0;display:flex;flex-direction:column}
.grow{flex:1}
.home{background:var(--bg)}
.pad{padding:0 22px}
.date{display:flex;justify-content:space-between;align-items:center;padding:62px 24px 0;font-size:14.5px;color:var(--mute);font-weight:500}
.date svg{color:var(--mute)}
.hello{padding:14px 24px 0;font-size:28px;line-height:38px;font-weight:700;letter-spacing:-0.025em}
.card{margin:18px 16px 0;padding:22px;background:var(--surface);border-radius:24px}
.card .k{display:flex;justify-content:space-between;font-size:14px;font-weight:500;color:var(--mute)}
.card .t{margin-top:8px;font-size:21px;font-weight:700;letter-spacing:-0.02em}
.steps{display:flex;gap:6px;margin-top:18px}
.steps i{flex:var(--w);height:6px;border-radius:3px;background:var(--line)}
.steplbl{display:flex;gap:6px;margin-top:8px;font-size:12.5px;color:var(--mute);font-weight:500}
.steplbl span{flex:var(--w);white-space:nowrap}
.btn{height:58px;border-radius:18px;background:var(--accent);color:var(--on);font-size:17.5px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px;letter-spacing:-0.01em}
.phone.k .btn,.phone.k .tab.on{color:#fff}
.btn.gray{background:var(--fill);color:var(--sub)}
.week{display:flex;justify-content:space-between;margin-top:16px}
.week div{display:flex;flex-direction:column;align-items:center;gap:8px;font-size:12.5px;color:var(--mute);font-weight:500}
.week b{width:34px;height:34px;border-radius:50%;background:var(--fill);display:flex;align-items:center;justify-content:center;color:var(--on)}
.week .d b{background:var(--accent)}
.week .n b{background:var(--surface);box-shadow:inset 0 0 0 2px var(--accent)}
.week .n{color:var(--text);font-weight:700}
.rows{margin:12px 16px 0;background:var(--surface);border-radius:24px;padding:6px 0}
.row{display:flex;align-items:center;gap:14px;padding:13px 20px;font-size:16.5px;font-weight:600;letter-spacing:-0.01em}
.row .i{width:40px;height:40px;border-radius:13px;background:var(--fill);display:flex;align-items:center;justify-content:center;color:var(--sub);flex:none}
.row em{font-style:normal;margin-left:auto;font-size:15px;font-weight:500;color:var(--mute)}
.row .c{color:#c4cad1;display:flex}
.tabs{display:flex;height:88px;padding:8px 8px 22px;background:var(--surface);border-top:1px solid var(--line)}
.tab{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:11.5px;font-weight:500;color:#b0b8c1}
.tab.on{color:var(--text);font-weight:700}
.top{display:flex;align-items:center;gap:16px;padding:60px 20px 0;color:var(--sub)}
.bar{flex:1;height:6px;border-radius:3px;background:var(--fill);position:relative;overflow:hidden}
.bar i{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:var(--accent)}
.top span{font-size:14px;font-weight:500;color:var(--mute)}
.chip{display:inline-flex;align-items:center;height:28px;padding:0 10px;border-radius:9px;background:var(--accent-soft);color:var(--accent);font-size:13.5px;font-weight:600}
.phone.k .chip{color:#191f28}
.q{padding:30px 24px 0}
.q h2{margin:14px 0 0;font-size:27px;line-height:38px;font-weight:700;letter-spacing:-0.025em}
.q p{margin:10px 0 0;font-size:16px;line-height:24px;color:var(--mute)}
.opts{padding:0 16px 30px;display:grid;gap:10px}
.opt{height:68px;border-radius:20px;background:var(--fill2);display:flex;align-items:center;padding:0 22px;font-size:18px;font-weight:600;letter-spacing:-0.01em}
.opt.ok{background:var(--good-soft);color:var(--good)}
.opt.ok svg{margin-left:auto}
.opt.dim{color:var(--mute)}
.scrim{position:absolute;inset:0;background:rgba(10,14,22,.28)}
.sheet{position:absolute;left:0;right:0;bottom:0;background:var(--surface);border-radius:30px 30px 0 0;padding:14px 22px 30px}
.sheet .h{width:40px;height:5px;border-radius:3px;background:var(--line);margin:0 auto 22px}
.sheet .r{display:flex;align-items:center;gap:12px}
.badge{width:40px;height:40px;border-radius:50%;background:var(--good);color:#fff;display:flex;align-items:center;justify-content:center;flex:none}
.sheet h3{margin:0;font-size:23px;font-weight:700;letter-spacing:-0.02em}
.sheet .s{margin-left:auto;display:flex;align-items:center;gap:4px;font-size:14px;font-weight:600;color:var(--mute)}
.sheet p{margin:16px 0 22px;font-size:16px;line-height:25px;color:var(--sub)}
.src{font-size:14.5px;font-weight:500;color:var(--mute)}
.say{margin:14px 0 0;font-size:27px;line-height:39px;font-weight:600;letter-spacing:-0.02em}
.say b{font-weight:600;color:var(--accent)}
.phone.k .say b{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:5px}
.ko{margin:14px 0 0;font-size:17px;line-height:26px;color:var(--sub)}
.play{display:flex;gap:10px;margin-top:22px}
.play .p{height:48px;padding:0 18px;border-radius:24px;background:var(--accent-soft);color:var(--accent);display:flex;align-items:center;gap:8px;font-size:15.5px;font-weight:600}
.phone.k .play .p{color:#191f28}
.play .s{height:48px;padding:0 16px;border-radius:24px;background:var(--fill);color:var(--sub);display:flex;align-items:center;font-size:15px;font-weight:600}
.why{margin:26px 16px 0;padding:20px;border-radius:20px;background:var(--fill2)}
.why b{display:block;font-size:14.5px;font-weight:700;color:var(--text)}
.why span{display:block;margin-top:6px;font-size:15.5px;line-height:24px;color:var(--sub)}
.foot{padding:0 16px 30px}
.word{margin:26px 16px 0;flex:1;border-radius:30px;background:var(--fill2);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px}
.word h2{margin:0;font-size:44px;font-weight:700;letter-spacing:-0.03em}
.word .m{font-size:15px;color:var(--mute);font-weight:500}
.two{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:16px 16px 30px}
.done{padding:120px 24px 0;text-align:center}
.done .big{width:76px;height:76px;border-radius:50%;background:var(--accent);color:#fff;display:inline-flex;align-items:center;justify-content:center}
.done h2{margin:24px 0 0;font-size:29px;line-height:40px;font-weight:700;letter-spacing:-0.025em}
.done p{margin:10px 0 0;font-size:16px;color:var(--mute)}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:34px 16px 0}
.stat{padding:18px 8px;border-radius:20px;background:var(--fill2);text-align:center}
.stat b{display:block;font-size:25px;font-weight:700;letter-spacing:-0.02em}
.stat span{display:block;margin-top:4px;font-size:13.5px;color:var(--mute);font-weight:500}
.nextday{margin:12px 16px 0;padding:18px 20px;border-radius:20px;background:var(--fill2);display:flex;align-items:center;font-size:16px;font-weight:600}
.nextday em{font-style:normal;margin-left:auto;color:var(--mute);font-weight:500;font-size:15px}
.sw{display:flex;gap:34px;margin-top:6px}
.sw .phone{width:318px;height:290px;border-radius:34px}
.sw{gap:24px}.sw .col{flex:none}
.sw .cap{margin-top:12px}
`

const steps = `<div class="steps"><i style="--w:3"></i><i style="--w:8"></i><i style="--w:3"></i><i style="--w:3"></i><i style="--w:6"></i></div>
<div class="steplbl"><span style="--w:3">복습</span><span style="--w:8">구문 써먹기</span><span style="--w:3">표현</span><span style="--w:3">단어</span><span style="--w:6">읽기</span></div>`
const week = `<div class="week">${['월', '화', '수', '목', '금', '토', '일'].map((d, i) => `<div class="${i < 5 ? 'd' : i === 5 ? 'n' : ''}"><b>${i < 5 ? ic('check', 18, 2.6) : ''}</b>${i === 5 ? '오늘' : d}</div>`).join('')}</div>`
const tabs = `<div class="tabs"><div class="tab on">${ic('home', 26, 2)}홈</div><div class="tab">${ic('cards', 26)}단어</div><div class="tab">${ic('book', 26)}읽기</div><div class="tab">${ic('grid', 26)}전체</div></div>`
const home = (cls = '') => `<div class="phone ${cls}"><div class="screen home">
  <div class="date"><span>12월 27일 토요일</span>${ic('gear', 24, 1.8)}</div>
  <div class="hello">12일차예요.<br>오늘은 배운 걸 써먹는 날</div>
  <div class="card"><div class="k"><span>오늘 수업</span><span>약 23분</span></div><div class="t">구문 2 · 담화표지와 축약</div>${steps}
    <div class="btn" style="margin-top:22px">수업 시작하기</div></div>
  <div class="card" style="margin-top:12px;padding-bottom:20px"><div class="k"><span>이번 주</span><span style="color:var(--text);font-weight:600">5일 연속</span></div>${week}</div>
  <div class="rows"><div class="row"><span class="i">${ic('cards', 22)}</span>복습할 단어<em>20장</em><span class="c">${ic('chev', 18, 2.2)}</span></div>
    <div class="row"><span class="i">${ic('note', 22)}</span>오답 노트<em>3개</em><span class="c">${ic('chev', 18, 2.2)}</span></div>
    <div class="row"><span class="i">${ic('map', 22)}</span>100일 커리큘럼<em>12 / 100</em><span class="c">${ic('chev', 18, 2.2)}</span></div></div>
  <div class="grow"></div>${tabs}</div></div>`
const top = (pct, t) => `<div class="top">${ic('x', 26, 2)}<div class="bar"><i style="width:${pct}%"></i></div><span>${t}</span></div>`
const quiz = (cls = '', answered = false) => `<div class="phone ${cls}"><div class="screen">
  ${top(13, '19분')}
  <div class="q"><span class="chip">먼저 맞혀 보기</span><h2>‘나 요즘 빈에서 지내’는<br>영어로 뭘까요?</h2><p>원래 집은 서울이고, 요즘만 빈에서 지내요</p></div>
  <div class="grow"></div>
  ${answered
    ? `<div class="opts" style="padding-bottom:318px"><div class="opt ok">I'm living in Vienna.${ic('check', 24, 2.6)}</div><div class="opt dim">I live in Vienna.</div></div>
  <div class="scrim"></div>
  <div class="sheet"><div class="h"></div><div class="r"><span class="badge">${ic('check', 22, 2.8)}</span><h3>맞았어요</h3><span class="s">${ic('flame', 18, 2)}3연속</span></div>
    <p>-ing에는 ‘한동안, 임시로’라는 뜻이 깔려 있어요. I live in Vienna라고 하면 빈이 집이라는 말이 돼요.</p><div class="btn">다음</div></div>`
    : `<div class="opts"><div class="opt">I'm living in Vienna.</div><div class="opt">I live in Vienna.</div></div>`}
</div></div>`
const line = (cls = '') => `<div class="phone ${cls}"><div class="screen">
  ${top(27, '17분')}
  <div class="q"><div class="src">Before Sunrise · 2장 · 셀린</div>
    <div class="say">So, <b>has</b> this trip, around Europe, <b>been</b> good for you?</div>
    <div class="ko">그래서, 이번 유럽 여행은 좋았어요?</div>
    <div class="play"><div class="p">${ic('sound', 22, 2)}듣기</div><div class="s">천천히</div></div></div>
  <div class="why"><b>왜 현재완료일까요?</b><span>여행이 아직 안 끝났으니까요. 지금까지의 소감을 묻는 자리예요.</span></div>
  <div class="grow"></div><div class="foot"><div class="btn">다음</div></div></div></div>`
const word = `<div class="phone"><div class="screen">
  ${top(15, '3 / 20')}
  <div class="word"><span class="chip">Before Sunrise</span><h2>nullify</h2><span class="m">눌러서 뜻 보기</span></div>
  <div class="two"><div class="btn gray">모르겠어요</div><div class="btn">알아요</div></div></div></div>`
const done = `<div class="phone"><div class="screen">
  <div class="done"><span class="big">${ic('check', 40, 2.8)}</span><h2>12일차 끝!<br>6일 연속이에요</h2><p>내일도 같은 시간에 만나요</p></div>
  <div class="stats"><div class="stat"><b>87%</b><span>정답률</span></div><div class="stat"><b>3문장</b><span>소리 내어 말함</span></div><div class="stat"><b>22분</b><span>걸린 시간</span></div></div>
  <div class="nextday">내일<em>문법 6 · 배우는 날</em></div>
  <div class="grow"></div><div class="foot"><div class="btn">홈으로</div></div></div></div>`
const swatch = (cls, name) => `<div class="col"><div class="phone ${cls}"><div class="screen" style="padding:26px 18px 0"><span class="chip" style="align-self:flex-start">먼저 맞혀 보기</span>
  <div class="say" style="font-size:22px;line-height:32px;margin-top:12px">So, <b>has</b> this trip <b>been</b> good?</div><div class="bar" style="flex:none;margin:20px 0 0"><i style="width:40%"></i></div><div class="btn" style="margin-top:20px">수업 시작하기</div></div></div><p class="cap">${name}</p></div>`

const pages = {
  'clean-1': `<h1>새 시안 ① 홈과 수업</h1>
<p class="lead">컨셉과 장식을 모두 뺐어요. 흰 바탕, 큰 글씨, 넉넉한 여백에 강조색은 하나만 써요. 화면 구성도 바꿨어요 — 탭은 아래로 내려가고, 홈은 ‘오늘 할 일 하나’만 크게 보여 주고, 수업 중에는 탭이 사라져 문제 하나만 남아요.</p>
<div class="phones"><div class="col">${home()}<p class="cap">홈<small>오늘 수업 카드 하나 · 탭은 엄지가 닿는 아래</small></p></div>
<div class="col">${quiz()}<p class="cap">수업 — 문제<small>탭 없이 한 화면에 질문 하나</small></p></div>
<div class="col">${quiz('', true)}<p class="cap">수업 — 답한 뒤<small>결과가 아래에서 올라와요</small></p></div></div>`,
  'clean-2': `<h1>새 시안 ② 대사 · 단어 · 마무리</h1>
<p class="lead">영어 문장도 같은 글씨로 크게 보여 줘요(타자기 글씨·명조 글씨 없음). 배울 곳만 강조색으로 표시해요. 수업이 끝나면 오늘 결과를 한 화면으로 정리해요.</p>
<div class="phones"><div class="col">${line()}<p class="cap">대사<small>문장은 크게, 설명은 회색 상자 하나</small></p></div>
<div class="col">${word}<p class="cap">단어 카드<small>카드 하나, 버튼 둘</small></p></div>
<div class="col">${done}<p class="cap">수업 끝<small>오늘 결과와 내일 할 것</small></p></div></div>`,
  'clean-3': `<h1>새 시안 ③ 어두운 화면과 강조색</h1>
<p class="lead">기기 설정을 따라 어두운 화면도 같은 구성으로 나와요. 아래는 강조색 후보 네 가지예요 — 색은 이것 하나만 바꾸면 앱 전체가 따라 바뀌어요.</p>
<div class="phones"><div class="col">${home('dark')}<p class="cap">홈 — 어두운 화면</p></div>
<div class="col">${quiz('dark', true)}<p class="cap">답한 뒤 — 어두운 화면</p></div>
<div class="col">${line('dark')}<p class="cap">대사 — 어두운 화면</p></div></div>
<h1 style="margin-top:44px;font-size:26px">강조색 후보</h1>
<div class="sw">${swatch('', '① 블루')}${swatch('g', '② 그린')}${swatch('v', '③ 바이올렛')}${swatch('k', '④ 블랙')}</div>`,
}

;(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
  for (const [name, html] of Object.entries(pages)) {
    const file = path.join(__dirname, `${name}.html`)
    fs.writeFileSync(file, `<html><head><meta charset="utf-8"><style>${css}</style></head><body>${html}</body></html>`)
    const p = await b.newPage({ viewport: { width: 1480, height: 1000 }, deviceScaleFactor: 1.5 })
    await p.goto('file://' + file)
    await p.evaluate(() => document.fonts.ready)
    await p.waitForTimeout(400)
    await p.screenshot({ path: path.join(__dirname, `${name}.png`), fullPage: true })
    await p.close()
  }
  await b.close()
})()
