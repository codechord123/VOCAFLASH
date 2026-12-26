// 디자인 방향 시안 3가지 — 같은 세 화면(오늘 · 문제 · 대사 카드)을 서로 다른 얼굴로 그린다.
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const font = (w) =>
  fs.readFileSync(path.join(__dirname, `node_modules/@fontsource/courier-prime/files/courier-prime-latin-${w}-normal.woff2`)).toString('base64')

const base = `
@font-face{font-family:'Courier Prime';font-weight:400;src:url(data:font/woff2;base64,${font(400)}) format('woff2')}
@font-face{font-family:'Courier Prime';font-weight:700;src:url(data:font/woff2;base64,${font(700)}) format('woff2')}
*{box-sizing:border-box}
body{margin:0;padding:36px 36px 28px;width:1330px;font-family:system-ui,'Noto Sans CJK KR','Apple SD Gothic Neo',sans-serif;background:#e9e7e2;color:#1c1a17}
h1{font-size:34px;margin:0 0 6px;font-weight:800;letter-spacing:-0.02em}
.lead{font-size:19px;margin:0 0 24px;color:#4d4840;line-height:1.5;max-width:1100px}
.phones{display:flex;gap:28px}
.col{flex:1}
.cap{font-size:17px;font-weight:700;margin:12px 0 0;text-align:center;color:#4d4840}
.phone{width:400px;height:820px;border-radius:38px;overflow:hidden;position:relative;border:1px solid #bdb8ae;box-shadow:0 18px 40px rgba(0,0,0,.16)}
.screen{position:absolute;inset:0;display:flex;flex-direction:column}
.grow{flex:1}
.mono{font-family:'Courier Prime',monospace}
button{font:inherit;border:0;cursor:pointer}
`

/* ───────────────────────── A. 밤에서 새벽까지 ───────────────────────── */
const A_css = `
.A .phone{background:#0b1026;color:#efe6d6;border-color:#20264a}
.A .sky{position:relative;height:292px;background:linear-gradient(180deg,#070a1c 0%,#101742 58%,#27285e 82%,#4a3566 100%)}
.A .sky svg{position:absolute;inset:0;width:100%;height:100%}
.A .sky .t{position:absolute;left:24px;top:54px}
.A .sky .day{font-size:56px;font-weight:800;letter-spacing:-0.03em;line-height:1}
.A .sky .day small{font-size:22px;font-weight:600;margin-left:4px;color:#b9bfe0}
.A .sky .sub{margin-top:8px;font-size:14.5px;color:#b9bfe0}
.A .sky .clock{position:absolute;right:22px;top:58px;text-align:right;font-size:12.5px;color:#8f96c2;line-height:1.5}
.A .sky .clock b{display:block;font-family:'Courier Prime',monospace;font-size:22px;color:#f2b45a;font-weight:700}
.A .body{padding:20px 22px 0}
.A .slug{font-family:'Courier Prime',monospace;font-size:12.5px;letter-spacing:.08em;color:#8f96c2;text-transform:uppercase}
.A .scenes{list-style:none;margin:12px 0 0;padding:0}
.A .scenes li{display:flex;gap:14px;align-items:baseline;padding:11px 0;border-bottom:1px solid #1c2247;font-size:16px}
.A .scenes li:last-child{border-bottom:0}
.A .scenes i{font-style:normal;font-family:'Courier Prime',monospace;font-size:13px;color:#f2b45a;width:26px;flex:none}
.A .scenes em{font-style:normal;color:#8f96c2;font-size:13.5px;margin-left:auto;flex:none}
.A .cta{margin:0 22px 14px;height:58px;border-radius:16px;background:#f2b45a;color:#1d1304;font-weight:800;font-size:17px;display:flex;align-items:center;justify-content:center;gap:10px;box-shadow:0 0 34px rgba(242,180,90,.32)}
.A .cta span{font-weight:600;opacity:.72;font-size:14.5px}
.A .nav{display:flex;height:74px;padding-bottom:12px;background:#080c20;border-top:1px solid #1c2247}
.A .nav div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;font-size:12.5px;color:#737aa6}
.A .nav div b{width:6px;height:6px;border-radius:50%;background:transparent}
.A .nav .on{color:#efe6d6;font-weight:700}
.A .nav .on b{background:#f2b45a;box-shadow:0 0 10px #f2b45a}
.A .strip{height:92px;position:relative;background:linear-gradient(90deg,#070a1c 0%,#131a48 45%,#3b2f66 78%,#b56a6a 100%)}
.A .strip svg{position:absolute;inset:0;width:100%;height:100%}
.A .strip .meta{position:absolute;left:22px;right:22px;top:40px;display:flex;justify-content:space-between;font-size:13px;color:#c9cdea}
.A .strip .meta .mono{color:#f2b45a}
.A .q{padding:26px 22px 0}
.A .q h2{margin:10px 0 0;font-size:25px;line-height:1.4;font-weight:700;letter-spacing:-0.01em}
.A .q p{margin:10px 0 0;color:#8f96c2;font-size:14.5px;line-height:1.5}
.A .opts{padding:0 22px;display:grid;gap:10px}
.A .opt{height:60px;border-radius:16px;border:1px solid #2a3166;background:#131a3d;color:#efe6d6;display:flex;align-items:center;padding:0 20px;font-family:'Courier Prime',monospace;font-size:17.5px}
.A .opt.ok{border-color:#7fd1a6;background:#11302f;color:#a6ecc7}
.A .sheet{margin:14px 12px 12px;padding:18px;border-radius:22px;background:#11302f;border:1px solid #2c6857}
.A .sheet h3{margin:0;font-size:18px;color:#a6ecc7}
.A .sheet p{margin:8px 0 14px;font-size:14.5px;line-height:1.55;color:#cfe9dc}
.A .next{height:56px;border-radius:14px;background:#f2b45a;color:#1d1304;font-weight:800;font-size:17px;display:flex;align-items:center;justify-content:center}
.A .script{margin:22px 22px 0;padding:26px 22px 22px;border-radius:20px;background:#131a3d;border:1px solid #2a3166}
.A .cue{text-align:center;font-family:'Courier Prime',monospace;letter-spacing:.14em;font-size:14px;color:#f2b45a}
.A .line{margin:12px 0 0;font-family:'Courier Prime',monospace;font-size:20.5px;line-height:1.55;color:#f6efe2}
.A .line u{text-decoration:none;border-bottom:2px solid #f2b45a}
.A .ko{margin:16px 0 0;font-size:15.5px;color:#b9bfe0;line-height:1.5}
.A .note{margin:22px 22px 0;padding-left:14px;border-left:2px solid #f2b45a;font-size:14.5px;line-height:1.6;color:#b9bfe0}
.A .listen{margin:18px auto 0;width:64px;height:64px;border-radius:50%;border:1px solid #f2b45a;display:flex;align-items:center;justify-content:center;color:#f2b45a}
`
const stars = Array.from({ length: 46 }, (_, i) => {
  const x = (i * 97 + 31) % 400, y = (i * 53 + 17) % 170, r = i % 7 === 0 ? 1.5 : 0.9
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="#dfe3ff" opacity="${0.35 + (i % 5) * 0.13}"/>`
}).join('')
const skyline = `
<defs><radialGradient id="dawn" cx="100%" cy="100%" r="62%"><stop offset="0" stop-color="#f08a6b" stop-opacity=".85"/><stop offset=".5" stop-color="#b0567c" stop-opacity=".35"/><stop offset="1" stop-color="#b0567c" stop-opacity="0"/></radialGradient></defs>
${stars}
<rect width="400" height="292" fill="url(#dawn)"/>
<g fill="#060918">
<path d="M0 292V236h18v-16h14v16h20v-30h12v30h16v-10h22v10h14v-44l6-22 6 22v44h20v-18h26v18h18v-8h20v8h160v56z"/>
<path d="M0 292v-38h400v38z"/>
</g>
<g stroke="#060918" stroke-width="2.4" fill="none"><circle cx="300" cy="198" r="40"/>
${[0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5].map((d) => `<line x1="${300 - 40 * Math.cos((d * Math.PI) / 180)}" y1="${198 - 40 * Math.sin((d * Math.PI) / 180)}" x2="${300 + 40 * Math.cos((d * Math.PI) / 180)}" y2="${198 + 40 * Math.sin((d * Math.PI) / 180)}" stroke-width="1.2"/>`).join('')}
<path d="M280 254l20-56 20 56" stroke-width="3"/></g>
${Array.from({ length: 12 }, (_, i) => { const a = (i * 30 * Math.PI) / 180; return `<rect x="${300 + 40 * Math.cos(a) - 3.5}" y="${198 + 40 * Math.sin(a) - 3}" width="7" height="6" rx="1" fill="#060918"/>` }).join('')}
<line x1="22" y1="270" x2="378" y2="270" stroke="#3a4180" stroke-width="2" stroke-dasharray="1 7" stroke-linecap="round"/>
<line x1="22" y1="270" x2="64" y2="270" stroke="#f2b45a" stroke-width="2.5" stroke-linecap="round"/>
<circle cx="64" cy="270" r="16" fill="#f2b45a" opacity=".2"/><circle cx="64" cy="270" r="6" fill="#f2b45a"/>
`
const A = `
<div class="A"><h1>A. 밤에서 새벽까지</h1>
<p class="lead">100일을 〈비포 선라이즈〉의 하룻밤으로 봅니다. 첫날은 깊은 밤이고, 하루를 마칠 때마다 가로등 불빛이 한 칸씩 걸어가 100일째에 해가 뜹니다. 영어 대사는 실제 영화 대본에 쓰는 타자기 글씨로 나옵니다.</p>
<div class="phones">
<div class="col"><div class="phone"><div class="screen">
  <div class="sky"><svg viewBox="0 0 400 292" preserveAspectRatio="none">${skyline}</svg>
    <div class="t"><div class="day">12<small>일차</small></div><div class="sub">해 뜰 때까지 88일</div></div>
    <div class="clock">비엔나의 밤<b>PM 7:52</b></div></div>
  <div class="body"><div class="slug">Tonight · 오늘 밤의 장면</div>
    <ul class="scenes">
      <li><i>S1</i>돌아온 문법 1 — 복습<em>3분</em></li>
      <li><i>S2</i>구문 2 · 담화표지와 축약<em>8분</em></li>
      <li><i>S3</i>영화 표현 5개<em>3분</em></li>
      <li><i>S4</i>단어 카드 20장<em>3분</em></li>
      <li><i>S5</i>대본 2b장 읽기<em>6분</em></li>
    </ul></div>
  <div class="grow"></div>
  <div class="cta">오늘 밤 걷기 <span>약 23분</span></div>
  <div class="nav"><div class="on"><b></b>오늘</div><div><b></b>단어</div><div><b></b>대본</div><div><b></b>자료실</div></div>
</div></div><p class="cap">오늘 — 밤하늘이 곧 진도표</p></div>

<div class="col"><div class="phone"><div class="screen">
  <div class="strip"><svg viewBox="0 0 400 92" preserveAspectRatio="none"><line x1="22" y1="74" x2="378" y2="74" stroke="#4a5196" stroke-width="2" stroke-dasharray="1 7" stroke-linecap="round"/><line x1="22" y1="74" x2="70" y2="74" stroke="#f2b45a" stroke-width="2.5" stroke-linecap="round"/><circle cx="70" cy="74" r="13" fill="#f2b45a" opacity=".22"/><circle cx="70" cy="74" r="5" fill="#f2b45a"/></svg>
    <div class="meta"><span><span class="mono">4/30</span> · 약 19분</span><span>잠시 멈춤</span></div></div>
  <div class="q"><div class="slug">먼저 감으로 맞혀 보기</div>
    <h2>‘나 요즘 빈에서 지내’는?</h2><p>원래 집은 서울, 요즘은 빈에서 지낸다</p></div>
  <div class="grow"></div>
  <div class="opts"><div class="opt ok">I'm living in Vienna.</div><div class="opt">I live in Vienna.</div></div>
  <div class="sheet"><h3>맞았습니다 · 3연속</h3><p>-ing에는 ‘한동안, 임시로’라는 뜻이 깔린다. I live in Vienna는 빈이 집이라는 말이 된다.</p><div class="next">다음</div></div>
</div></div><p class="cap">문제 — 수업 중엔 탭을 숨기고 하늘 띠만</p></div>

<div class="col"><div class="phone"><div class="screen">
  <div class="strip"><svg viewBox="0 0 400 92" preserveAspectRatio="none"><line x1="22" y1="74" x2="378" y2="74" stroke="#4a5196" stroke-width="2" stroke-dasharray="1 7" stroke-linecap="round"/><line x1="22" y1="74" x2="118" y2="74" stroke="#f2b45a" stroke-width="2.5" stroke-linecap="round"/><circle cx="118" cy="74" r="13" fill="#f2b45a" opacity=".22"/><circle cx="118" cy="74" r="5" fill="#f2b45a"/></svg>
    <div class="meta"><span><span class="mono">8/30</span> · 약 17분</span><span>잠시 멈춤</span></div></div>
  <div style="padding:24px 22px 0"><div class="slug">Int. 기차 라운지 — Before Sunrise · 2장</div></div>
  <div class="script"><div class="cue">CÉLINE</div>
    <div class="line">So, <u>has</u> this trip, around Europe, <u>been</u> good for you?</div>
    <div class="ko">그래서, 이번 유럽 여행은 좋았어요?</div>
    <div class="listen"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg></div></div>
  <div class="note">여행이 아직 안 끝났으니 현재완료로 묻는다. 지금까지의 소감을 묻는 자리다.</div>
  <div class="grow"></div>
  <div class="next" style="margin:0 22px 26px">다음</div>
</div></div><p class="cap">대사 — 진짜 영화 대본처럼</p></div>
</div></div>`

/* ───────────────────────── B. 빨간펜 대본 ───────────────────────── */
const B_css = `
.B .phone{background:#f6f6f1;color:#15171c;border-color:#c9c9c0}
.B .phone::before{content:'';position:absolute;left:44px;top:0;bottom:0;width:1px;background:#e9b4ad;z-index:1}
.B .pad{padding:0 22px 0 60px}
.B .top{padding:52px 22px 0 60px;display:flex;justify-content:space-between;align-items:baseline;font-family:'Courier Prime',monospace;font-size:13px;letter-spacing:.06em;color:#6d6f76}
.B .big{margin:18px 0 0;font-size:64px;font-weight:800;letter-spacing:-0.04em;line-height:1}
.B .big small{font-size:22px;font-weight:700;margin-left:6px;letter-spacing:0}
.B .bigsub{margin:8px 0 0;font-size:14.5px;color:#6d6f76}
.B .week{display:grid;grid-template-columns:repeat(10,1fr);gap:0;margin:22px 0 0;border:1.5px solid #15171c}
.B .week div{height:44px;display:flex;align-items:center;justify-content:center;font-family:'Courier Prime',monospace;font-size:14px;border-right:1px solid #15171c;position:relative;color:#9a9ca3}
.B .week div:last-child{border-right:0}
.B .week .done{color:#15171c}
.B .week .now{background:#ffe45c;color:#15171c;font-weight:700}
.B .week svg{position:absolute;inset:-6px -3px;width:calc(100% + 6px);height:calc(100% + 12px)}
.B .label{margin:26px 0 0;font-family:'Courier Prime',monospace;font-size:12.5px;letter-spacing:.1em;color:#6d6f76;text-transform:uppercase}
.B .todo{list-style:none;margin:8px 0 0;padding:0}
.B .todo li{display:flex;gap:12px;align-items:center;padding:11px 0;border-bottom:1px dashed #c9c9c0;font-size:16px}
.B .todo li::before{content:'';width:17px;height:17px;border:1.5px solid #15171c;flex:none}
.B .todo em{font-style:normal;margin-left:auto;font-family:'Courier Prime',monospace;font-size:13px;color:#6d6f76}
.B .hl{background:linear-gradient(transparent 52%,#ffe45c 52%,#ffe45c 92%,transparent 92%)}
.B .cta{margin:0 22px 14px 60px;height:58px;background:#15171c;color:#f6f6f1;font-weight:800;font-size:17px;display:flex;align-items:center;justify-content:center;gap:10px;border-radius:4px}
.B .cta span{font-weight:500;opacity:.7;font-size:14.5px}
.B .nav{display:flex;height:74px;padding-bottom:12px;border-top:1.5px solid #15171c;background:#f6f6f1;position:relative;z-index:2}
.B .nav div{flex:1;display:flex;align-items:center;justify-content:center;font-size:13.5px;color:#6d6f76;border-right:1px solid #c9c9c0}
.B .nav div:last-child{border-right:0}
.B .nav .on{color:#15171c;font-weight:800;background:#ffe45c}
.B .bar{padding:52px 22px 0 60px}
.B .bar .row{display:flex;justify-content:space-between;font-family:'Courier Prime',monospace;font-size:13px;color:#6d6f76}
.B .ticks{margin-top:10px;display:grid;grid-template-columns:repeat(30,1fr);gap:2px}
.B .ticks i{height:8px;background:#dcdcd3}.B .ticks i.f{background:#15171c}
.B .qno{position:absolute;left:10px;font-family:'Courier Prime',monospace;font-size:15px;color:#d8442f;font-weight:700}
.B h2{margin:8px 0 0;font-size:25px;line-height:1.4;font-weight:800;letter-spacing:-0.01em}
.B .hint{margin:8px 0 0;font-size:14.5px;color:#6d6f76;line-height:1.5}
.B .opts{padding:0 22px 0 60px;display:grid;gap:0}
.B .opt{min-height:62px;display:flex;align-items:center;gap:14px;border-top:1.5px solid #15171c;font-family:'Courier Prime',monospace;font-size:18px;position:relative}
.B .opt:last-child{border-bottom:1.5px solid #15171c}
.B .opt b{width:26px;height:26px;border:1.5px solid #15171c;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:14px;font-family:system-ui,sans-serif;flex:none}
.B .opt svg{position:absolute;left:-22px;top:-10px;width:300px;height:84px;pointer-events:none}
.B .mark{margin:18px 22px 0 60px;font-size:19px;font-weight:800;color:#d8442f}
.B .why{margin:8px 22px 0 60px;padding-left:12px;border-left:2.5px solid #2f5bd8;font-size:14.5px;line-height:1.6;color:#27355f}
.B .next{margin:18px 22px 26px 60px;height:56px;background:#15171c;color:#f6f6f1;font-weight:800;font-size:17px;display:flex;align-items:center;justify-content:center;border-radius:4px}
.B .cue{margin:26px 0 0;text-align:center;font-family:'Courier Prime',monospace;letter-spacing:.14em;font-size:14px}
.B .line{margin:10px 0 0;font-family:'Courier Prime',monospace;font-size:20.5px;line-height:1.6}
.B .ko{margin:16px 0 0;font-size:15.5px;color:#4a4d55;line-height:1.5}
.B .listen{margin:20px 0 0;display:inline-flex;gap:10px;align-items:center;height:48px;padding:0 18px;border:1.5px solid #15171c;border-radius:4px;font-weight:700;font-size:15px}
.B .hole{position:absolute;left:14px;width:16px;height:16px;border-radius:50%;background:#e9e7e2;box-shadow:inset 0 1px 2px rgba(0,0,0,.25);z-index:2}
`
const redCircle = (w, h) => `<svg viewBox="0 0 ${w} ${h}" fill="none"><path d="M${w * 0.52} ${h * 0.1}C${w * 0.2} ${h * 0.02} ${w * 0.03} ${h * 0.3} ${w * 0.06} ${h * 0.56}C${w * 0.1} ${h * 0.9} ${w * 0.5} ${h * 0.98} ${w * 0.76} ${h * 0.86}C${w * 1.0} ${h * 0.74} ${w * 0.99} ${h * 0.28} ${w * 0.72} ${h * 0.13}C${w * 0.62} ${h * 0.07} ${w * 0.5} ${h * 0.06} ${w * 0.4} ${h * 0.1}" stroke="#d8442f" stroke-width="2.6" stroke-linecap="round"/></svg>`
const holes = `<span class="hole" style="top:150px"></span><span class="hole" style="top:400px"></span><span class="hole" style="top:650px"></span>`
const B = `
<div class="B"><h1>B. 빨간펜 대본</h1>
<p class="lead">영화 대본 원고에 선생님이 빨간펜으로 채점하는 학습지입니다. 맞으면 빨간 동그라미, 중요한 곳은 형광펜, 설명은 파란 볼펜 메모. 밝은 종이 바탕에 선이 또렷해서 햇빛 아래나 지하철 조명에서 가장 잘 읽힙니다.</p>
<div class="phones">
<div class="col"><div class="phone">${holes}<div class="screen">
  <div class="top"><span>SCRIPT STUDY</span><span>12 / 100</span></div>
  <div class="pad"><div class="big">12<small>일차</small></div><div class="bigsub">2사이클 · 구문 2 <span class="hl">써먹는 날</span></div>
    <div class="week"><div class="done">11${redCircle(46, 56)}</div><div class="now">12</div><div>13</div><div>14</div><div>15</div><div>16</div><div>17</div><div>18</div><div>19</div><div>20</div></div>
    <div class="label">오늘 할 것</div>
    <ul class="todo"><li>돌아온 문법 1 — 복습<em>3분</em></li><li>구문 2 · 담화표지와 축약<em>8분</em></li><li>영화 표현 5개<em>3분</em></li><li>단어 카드 20장<em>3분</em></li><li>대본 2b장 읽기<em>6분</em></li></ul></div>
  <div class="grow"></div>
  <div class="cta">오늘 수업 펴기 <span>약 23분</span></div>
  <div class="nav"><div class="on">오늘</div><div>단어</div><div>대본</div><div>자료실</div></div>
</div></div><p class="cap">오늘 — 출석부처럼 찍히는 동그라미</p></div>

<div class="col"><div class="phone">${holes}<div class="screen">
  <div class="bar"><div class="row"><span>4 / 30 · 약 19분</span><span>잠시 멈춤</span></div>
    <div class="ticks">${Array.from({ length: 30 }, (_, i) => `<i class="${i < 4 ? 'f' : ''}"></i>`).join('')}</div></div>
  <div class="pad" style="margin-top:34px;position:relative"><span class="qno" style="left:-50px;top:10px">Q4.</span>
    <h2>‘나 요즘 빈에서 지내’는?</h2><div class="hint">원래 집은 서울, 요즘은 빈에서 지낸다</div></div>
  <div class="grow"></div>
  <div class="opts"><div class="opt"><b>1</b>I'm living in Vienna.${redCircle(300, 84)}</div><div class="opt"><b>2</b>I live in Vienna.</div></div>
  <div class="mark">맞았어요 · 3연속</div>
  <div class="why">-ing에는 ‘한동안, 임시로’라는 뜻이 깔린다. I live in Vienna는 빈이 집이라는 말이 된다.</div>
  <div class="next">다음</div>
</div></div><p class="cap">문제 — 맞으면 빨간 동그라미</p></div>

<div class="col"><div class="phone">${holes}<div class="screen">
  <div class="bar"><div class="row"><span>8 / 30 · 약 17분</span><span>잠시 멈춤</span></div>
    <div class="ticks">${Array.from({ length: 30 }, (_, i) => `<i class="${i < 8 ? 'f' : ''}"></i>`).join('')}</div></div>
  <div class="pad"><div class="label" style="margin-top:30px">INT. 기차 라운지 — BEFORE SUNRISE, 2장</div>
    <div class="cue">CÉLINE</div>
    <div class="line">So, <span class="hl">has</span> this trip, around Europe, <span class="hl">been</span> good for you?</div>
    <div class="ko">그래서, 이번 유럽 여행은 좋았어요?</div>
    <div class="listen"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>듣기</div></div>
  <div class="why" style="margin-top:26px">여행이 아직 안 끝났으니 현재완료로 묻는다. 지금까지의 소감을 묻는 자리다.</div>
  <div class="grow"></div>
  <div class="next">다음</div>
</div></div><p class="cap">대사 — 형광펜과 파란 메모</p></div>
</div></div>`

/* ───────────────────────── C. 노선도 ───────────────────────── */
const C_css = `
.C .phone{background:#f3f4f6;color:#111318;border-color:#bfc3cb}
.C .led{background:#111318;color:#ffd400;padding:50px 22px 16px}
.C .led .k{font-size:12.5px;font-weight:700;color:#9aa0ad;letter-spacing:.04em}
.C .led .v{margin-top:4px;font-size:27px;font-weight:900;letter-spacing:-0.02em;line-height:1.25}
.C .led .n{margin-top:6px;font-size:13.5px;color:#c9ccd4;font-weight:600}
.C .card{margin:16px 16px 0;padding:18px 18px 16px;background:#fff;border-radius:18px}
.C .card h4{margin:0;font-size:13.5px;font-weight:800;color:#5b606b;display:flex;align-items:center;gap:8px}
.C .pill{display:inline-flex;align-items:center;height:22px;padding:0 9px;border-radius:11px;background:#00a84d;color:#fff;font-size:12px;font-weight:800}
.C .linemap{margin-top:18px;position:relative;height:56px}
.C .linemap::before{content:'';position:absolute;left:6px;right:6px;top:11px;height:6px;border-radius:3px;background:#cfd3da}
.C .linemap::after{content:'';position:absolute;left:6px;width:calc((100% - 12px) / 9 * 1);top:11px;height:6px;border-radius:3px;background:#00a84d}
.C .st{position:absolute;top:5px;width:18px;height:18px;margin-left:-9px;border-radius:50%;background:#fff;border:4px solid #cfd3da;z-index:1}
.C .st.d{border-color:#00a84d;background:#00a84d}
.C .st.now{top:-2px;width:32px;height:32px;margin-left:-16px;border:5px solid #00a84d;background:#fff;font-size:13px;font-weight:900;display:flex;align-items:center;justify-content:center}
.C .st span{position:absolute;top:30px;left:50%;transform:translateX(-50%);font-size:11.5px;font-weight:700;color:#8a8f9a;white-space:nowrap}
.C .st.now span{top:36px;color:#111318}
.C .route{list-style:none;margin:14px 0 0;padding:0;position:relative}
.C .route::before{content:'';position:absolute;left:9px;top:14px;bottom:14px;width:5px;border-radius:3px;background:#dfe2e7}
.C .route li{display:flex;align-items:center;gap:14px;padding:8.5px 0;font-size:16px;font-weight:700;position:relative}
.C .route li i{width:23px;height:23px;border-radius:50%;border:5px solid var(--c);background:#fff;flex:none;position:relative;z-index:1}
.C .route em{font-style:normal;margin-left:auto;font-size:13px;font-weight:700;color:#8a8f9a}
.C .cta{margin:0 16px 14px;height:62px;border-radius:16px;background:#ffd400;color:#111318;font-weight:900;font-size:19px;display:flex;align-items:center;justify-content:center;gap:10px}
.C .cta span{font-weight:700;font-size:14.5px;opacity:.7}
.C .nav{display:flex;height:76px;padding-bottom:12px;background:#fff;border-top:1px solid #dfe2e7}
.C .nav div{flex:1;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;color:#8a8f9a;border-top:5px solid transparent}
.C .nav .on{color:#111318;font-weight:900;border-top-color:#00a84d}
.C .prog{background:#111318;color:#fff;padding:50px 22px 18px}
.C .prog .row{display:flex;justify-content:space-between;font-size:13.5px;font-weight:700;color:#c9ccd4}
.C .prog .row b{color:#ffd400}
.C .track{margin-top:14px;height:8px;border-radius:4px;background:#3a3e48;position:relative}
.C .track i{position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:#00a84d}
.C .track u{position:absolute;top:-6px;width:20px;height:20px;margin-left:-10px;border-radius:50%;background:#fff;border:5px solid #00a84d}
.C .q{padding:26px 20px 0}
.C .tag{display:inline-flex;height:26px;align-items:center;padding:0 11px;border-radius:13px;background:#111318;color:#fff;font-size:12.5px;font-weight:800}
.C .q h2{margin:14px 0 0;font-size:27px;line-height:1.35;font-weight:900;letter-spacing:-0.02em}
.C .q p{margin:8px 0 0;font-size:14.5px;font-weight:600;color:#6b707b}
.C .opts{padding:0 16px;display:grid;gap:10px}
.C .opt{height:66px;border-radius:16px;background:#fff;display:flex;align-items:center;gap:14px;padding:0 16px;font-size:18px;font-weight:700;border:2.5px solid transparent}
.C .opt b{width:34px;height:34px;border-radius:7px;background:#ffd400;display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:900;flex:none}
.C .opt.ok{border-color:#00a84d}.C .opt.ok b{background:#00a84d;color:#fff}
.C .sheet{margin:14px 0 0;padding:20px 20px 26px;background:#00a84d;color:#fff;border-radius:26px 26px 0 0}
.C .sheet h3{margin:0;font-size:21px;font-weight:900}
.C .sheet p{margin:8px 0 16px;font-size:14.5px;line-height:1.55;font-weight:600;opacity:.95}
.C .next{height:58px;border-radius:14px;background:#111318;color:#fff;font-weight:900;font-size:18px;display:flex;align-items:center;justify-content:center}
.C .src{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:800;color:#5b606b}
.C .src i{width:26px;height:26px;border-radius:50%;background:#ef7c1c;color:#fff;font-style:normal;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:900}
.C .line{margin:14px 0 0;font-size:25px;line-height:1.42;font-weight:800;letter-spacing:-0.015em}
.C .line u{text-decoration:none;background:#ffd400;padding:0 4px;border-radius:5px}
.C .ko{margin:14px 0 0;font-size:16px;font-weight:600;color:#5b606b}
.C .listen{margin:18px 0 0;display:inline-flex;gap:10px;align-items:center;height:50px;padding:0 20px;border-radius:25px;background:#111318;color:#fff;font-weight:800;font-size:15px}
.C .note{margin:16px 16px 0;padding:16px 18px;background:#fff;border-radius:16px;font-size:14.5px;line-height:1.6;font-weight:600;color:#3d414a;border-left:6px solid #ef7c1c}
`
const C = `
<div class="C"><h1>C. 노선도</h1>
<p class="lead">공부하는 자리가 지하철이니, 100일을 노선도로 그립니다. 하루가 한 역이고 오늘 할 일은 갈아타는 순서입니다. 안내 표지판처럼 굵은 글씨와 원색을 써서, 흔들리는 차 안에서 한눈에 읽히는 것이 목표입니다. 보기는 출구 번호처럼 고릅니다.</p>
<div class="phones">
<div class="col"><div class="phone"><div class="screen">
  <div class="led"><div class="k">이번 역</div><div class="v">12일차 · 구문 2 써먹기</div><div class="n">종착역까지 88역 · 다음 역은 문법 6</div></div>
  <div class="card"><h4><span class="pill">2사이클선</span>11 → 20일차</h4>
    <div class="linemap">${Array.from({ length: 10 }, (_, i) => `<div class="st ${i === 0 ? 'd' : i === 1 ? 'now' : ''}" style="left:calc(6px + (100% - 12px) / 9 * ${i})">${i === 1 ? '12' : ''}<span>${i === 1 ? '오늘' : i === 6 ? '시험' : i === 9 ? '마무리' : ''}</span></div>`).join('')}</div></div>
  <div class="card"><h4>오늘 가는 길 · 약 23분</h4>
    <ul class="route"><li style="--c:#0052a4"><i></i>돌아온 문법 1<em>3분</em></li><li style="--c:#00a84d"><i></i>구문 2 · 담화표지와 축약<em>8분</em></li><li style="--c:#ef7c1c"><i></i>영화 표현 5개<em>3분</em></li><li style="--c:#996cac"><i></i>단어 카드 20장<em>3분</em></li><li style="--c:#cd7c2f"><i></i>대본 2b장 읽기<em>6분</em></li></ul></div>
  <div class="grow"></div>
  <div class="cta">출발 <span>약 23분</span></div>
  <div class="nav"><div class="on">오늘</div><div>단어</div><div>대본</div><div>자료실</div></div>
</div></div><p class="cap">오늘 — 전광판과 노선도</p></div>

<div class="col"><div class="phone"><div class="screen">
  <div class="prog"><div class="row"><span><b>4</b> / 30 · 약 19분</span><span>잠시 멈춤</span></div><div class="track"><i style="width:13%"></i><u style="left:13%"></u></div></div>
  <div class="q"><span class="tag">먼저 감으로</span><h2>‘나 요즘 빈에서 지내’는?</h2><p>원래 집은 서울, 요즘은 빈에서 지낸다</p></div>
  <div class="grow"></div>
  <div class="opts"><div class="opt ok"><b>1</b>I'm living in Vienna.</div><div class="opt"><b>2</b>I live in Vienna.</div></div>
  <div class="sheet"><h3>정답 · 3연속</h3><p>-ing에는 ‘한동안, 임시로’라는 뜻이 깔린다. I live in Vienna는 빈이 집이라는 말이 된다.</p><div class="next">다음</div></div>
</div></div><p class="cap">문제 — 출구 번호처럼 고르기</p></div>

<div class="col"><div class="phone"><div class="screen">
  <div class="prog"><div class="row"><span><b>8</b> / 30 · 약 17분</span><span>잠시 멈춤</span></div><div class="track"><i style="width:27%"></i><u style="left:27%"></u></div></div>
  <div class="q"><div class="src"><i>2</i>Before Sunrise · 2장 · 기차 라운지</div>
    <div class="line">So, <u>has</u> this trip, around Europe, <u>been</u> good for you?</div>
    <div class="ko">그래서, 이번 유럽 여행은 좋았어요?</div>
    <div class="listen"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>듣기</div></div>
  <div class="note">여행이 아직 안 끝났으니 현재완료로 묻는다. 지금까지의 소감을 묻는 자리다.</div>
  <div class="grow"></div>
  <div class="next" style="margin:0 16px 26px">다음</div>
</div></div><p class="cap">대사 — 굵고 크게</p></div>
</div></div>`

;(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
  for (const [name, css, html] of [['A-night', A_css, A], ['B-redpen', B_css, B], ['C-metro', C_css, C]]) {
    const p = await b.newPage({ viewport: { width: 1402, height: 1000 }, deviceScaleFactor: 1.5 })
    await p.setContent(`<html><head><style>${base}${css}</style></head><body>${html}</body></html>`)
    await p.waitForTimeout(500)
    await p.screenshot({ path: path.join(__dirname, `${name}.png`), fullPage: true })
    await p.close()
  }
  await b.close()
})()
