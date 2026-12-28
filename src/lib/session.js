// 세션 엔진 — 하루치를 하나의 수업으로 컴파일한다.
//
// 예전 '오늘'은 길 안내였다. 체크리스트가 각 탭으로 보내 주면 학습은
// 거기서 알아서 하는 구조 — 계획은 있는데 수업이 없었다. 여기서는
// 하루가 활동 원자(atom)의 수열로 컴파일되고, 학습자는 화면 안에서
// 다음만 누르며 그 수열을 통과한다.
//
// 수열의 뼈대는 학습과학의 검증된 순서다:
//   회수(오답 되잡기) → 제시(앵커·규칙) → 인출(문항, 즉시 채점)
//   → 간격 복습(단어) → 적용(원문 읽기) → 정리(요약)
//
// 원자는 데이터일 뿐이다. 렌더링은 SessionRunner가 하고, 진행 위치는
// 저장본에 남아 중간에 닫아도 그 자리에서 이어진다.

import { PLAN_DAYS, dayPlan } from './plan.js'
import { ensureUnitSrs, pickItems } from './unitSrs.js'
import { CAN_DO } from './cando.js'
import { dictationAtoms } from './dictation.js'

/** 결정적 셔플. 같은 날 안에서는 순서가 유지되어야 이어하기가 성립한다. */
function seededShuffle(items, seed) {
  const out = [...items]
  let s = seed
  for (let i = out.length - 1; i > 0; i -= 1) {
    s = (s * 9301 + 49297) % 233280
    const j = Math.floor((s / 233280) * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * 하루를 원자 수열로 컴파일한다.
 *
 * @param day        일차
 * @param unitData   그날 유닛의 원자료 (문법: course 유닛 / 구문: units.json 유닛)
 * @param quizzes    구문 유닛의 퀴즈 문항 (문법이면 [])
 * @param mistakeDue 오늘 due인 오답 카드
 * @param review     누적 복습 몫 — unitSrs.buildReview의 결과
 * @param cycleData  사이클 날(test·fluency·produce·milestone)의 재료
 *                   {cycleUnits, pastUnits, weakUnits} — 각각 {id, kind, src, pool}
 * @param scene      콜드 오픈 대사 {en, ko, speaker} — 오늘 챕터의 명장면
 */
export function compileSession(day, { unitData, quizzes = [], mistakeDue = [], review = [], cycleData = null, scene = null, exprs = [], prevExprs = [], respeak = [] }) {
  const today = dayPlan(day)
  const { unit, step, chapter, kind } = today
  const atoms = []

  // 0) 콜드 오픈 — 오늘 만날 장면의 한 줄. 수업은 영화의 밤에서 시작한다.
  if (scene) atoms.push({ type: 'scene-open', scene, chapter })

  // 1) 회수 — 어제까지 틀린 것을 먼저 되잡는다. 새것보다 먼저다.
  //    마일스톤 날은 되잡기가 본업이라 몫이 크다.
  for (const card of mistakeDue.slice(0, kind === 'milestone' ? 6 : 4)) {
    atoms.push({ type: 'warmup', card })
  }

  // 2) 누적 복습 — 끝낸 유닛이 간격을 두고 돌아온다. 전부 맞히면
  //    승급(간격이 넓어짐), 틀리면 강등(내일 다시). 새것보다 먼저다.
  //    관문 시험 날은 시험 자체가 이 역할이라 슬롯을 쉰다.
  if (kind !== 'test' && review.length > 0) {
    atoms.push({ type: 'review-head', review })
    for (const r of review) {
      for (const q of r.items) {
        const atom = r.kind === 'grammar' ? practiceAtom(r.src, q, true) : syntaxAtom(r.src, q)
        atoms.push({ ...atom, reviewUnit: r.unitId })
      }
    }
  }

  if (kind === 'learn') {
    if (unit?.kind === 'grammar' && unitData) {
      compileGrammar(atoms, unitData, step, day)
    } else if (unit?.kind === 'syntax' && unitData) {
      compileSyntax(atoms, unitData, quizzes, step, day)
    }
    // 배우는 첫날도 입은 한 번 연다 — 고르기만 하다 끝나면 아는 것과
    // 말할 수 있는 것 사이가 벌어진다. 오늘 문장 하나를 듣고 따라 말한다.
    const line = step === 1 && unitData ? speakLine(unitData, day) : null
    if (line) atoms.push({ type: 'shadow', anchor: line, quick: true })
  } else if (kind === 'test') {
    compileTest(atoms, today, cycleData, day)
  } else if (kind === 'fluency') {
    compileFluency(atoms, cycleData, day)
  } else if (kind === 'produce') {
    compileProduce(atoms, cycleData, day)
  } else if (kind === 'milestone') {
    compileMilestone(atoms, today, cycleData, day, respeak)
  }

  // 듣고 조립하기 — 어제 만난 표현의 예문을 소리로만 듣고 다시 세운다.
  // 매일 한 번은 귀로만 푸는 문항이 있다(배우는 날 1, 그 밖의 날 2).
  // 첫날은 어제가 없으니 방금 배운 예문으로 한다.
  const heard = prevExprs.map((e) => ({ en: e.example, ko: e.translation, phrase: e.phrase, meaning: e.meaning }))
  const dictPool = heard.length > 0 ? heard : unitData?.present?.examples ?? []
  atoms.push(...dictationAtoms(dictPool, day, kind === 'learn' ? 1 : 2, heard.length > 0 ? 'expr' : 'unit'))

  // 새 표현 — 영화·드라마 회화 표현 하루 5개. 소개된 것은 카드가 되어
  // 다음부터 아래 단어 복습이 데려온다.
  exprs.forEach((expr, i) => atoms.push({ type: 'expr', expr, n: i + 1, of: exprs.length }))

  // 간격 복습 — 단어. 카드 목록은 러너가 그 시점의 due로 채운다.
  atoms.push({ type: 'swipe' })

  // 적용 — 원문. 읽기는 리더의 일이라 여기서만 밖으로 나간다.
  atoms.push({
    type: 'read',
    chapter,
    reread: kind === 'fluency', // 유창성 날은 이미 읽은 챕터를 빠르게 다시
    deep: kind === 'milestone', // 마일스톤 날은 챕터 퀴즈까지
  })

  atoms.push({ type: 'recap' })
  return { today, atoms }
}

/** 유닛에서 오늘 몫의 시험 문항을 뽑아 원자로 만든다.
 *
 * preferGate면 관문 전용 풀(학습 흐름에 한 번도 안 나온 문항)에서 먼저
 * 뽑는다 — 전이 측정은 처음 보는 문장이어야 한다. 모자라면 일반 풀로
 * 채운다.
 */
function unitQuizAtoms(u, day, n, extraSeed = 0, preferGate = false) {
  const key = (Number(u.id.replace(/\D/g, '')) || 1) * 7
  let items = []
  if (preferGate && (u.gate?.length ?? 0) > 0) {
    items = pickItems(u.gate, day + extraSeed, key + 3, n)
  }
  if (items.length < n) {
    items = [...items, ...pickItems(u.pool, day + extraSeed, key, n - items.length)]
  }
  return items.map((q) => ({
    ...(u.kind === 'grammar' ? practiceAtom(u.src, q, true) : syntaxAtom({ unitId: u.id }, q)),
    reviewUnit: u.id, // 시험·약점 문항도 유닛 SRS 판정에 실린다
  }))
}

/**
 * 관문 시험 — 이번 사이클 유닛 2문항씩 + 지난 유닛에서 채워 12문항.
 * 교차 출제라 '어느 문법을 쓸지 고르는 판별' 자체가 훈련된다.
 */
function compileTest(atoms, today, cycleData, day) {
  const { cycleUnits = [], pastUnits = [] } = cycleData ?? {}
  const picks = cycleUnits.map((u) => ({ u, n: 2 }))
  const room = Math.max(0, 12 - picks.length * 2)
  for (const u of seededShuffle(pastUnits, day).slice(0, Math.ceil(room / 2))) {
    picks.push({ u, n: 2 })
  }
  atoms.push({
    type: 'test-head',
    cycle: today.cycle,
    count: picks.reduce((s, p) => s + Math.min(p.n, (p.u.gate?.length ?? 0) + p.u.pool.length), 0),
    unitIds: picks.map((p) => p.u.id),
  })
  // 관문은 전용 풀 우선 — 배웠던 그 문제가 아니라 처음 보는 문장으로 잰다
  // blind — 시험에서는 어느 유닛의 문항인지 꼬리표를 달지 않는다. 안내문은
  // '미리 알려 주지 않는다'고 해 놓고 문항마다 유닛 이름이 붙어 있었다.
  for (const { u, n } of picks) {
    atoms.push(...unitQuizAtoms(u, day, n, 0, true).map((x) => ({ ...x, blind: true })))
  }
  // 시험도 입으로 닫는다 — 이번 사이클 문장 하나를 뜻만 보고 말한다
  const line = cycleLines(cycleUnits, day)[0]
  if (line) atoms.push({ type: 'recite', anchor: line, title: '시험 끝 — 한 문장 말하기' })
}

/**
 * 유닛에서 소리 내어 말할 문장 하나 — 너무 짧거나(서너 낱말 미만) 한숨에
 * 못 읽을 만큼 긴 것은 피한다.
 */
function speakLine(src, day) {
  const pool = [...(src?.present?.examples ?? []), ...(src?.anchors ?? []), ...(src?.generatedExamples ?? [])]
    .filter((x) => x?.en && x?.ko)
  if (pool.length === 0) return null
  const words = (x) => x.en.split(/\s+/).length
  const good = pool.filter((x) => words(x) >= 4 && words(x) <= 14)
  if (good.length > 0) return seededShuffle(good, day * 7 + 1)[0]
  return [...pool].sort((a, b) => Math.abs(words(a) - 8) - Math.abs(words(b) - 8))[0]
}

/** 사이클 유닛들에서 말할 만한 문장들 — 날마다 다른 순서로. */
function cycleLines(cycleUnits, day) {
  const first = seededShuffle(cycleUnits, day * 3 + 2)
    .map((u, i) => speakLine(u.src, day + i))
    .filter(Boolean)
  // 유닛당 하나로 모자랄 때를 위해, 나머지 예문도 뒤에 줄 세운다
  const rest = cycleUnits
    .flatMap((u) => [...(u.src?.present?.examples ?? []), ...(u.src?.anchors ?? [])])
    .filter((x) => x?.en && x?.ko && x.en.split(/\s+/).length >= 4 && x.en.split(/\s+/).length <= 14)
  return [...first, ...seededShuffle(rest, day * 5 + 4)]
}

/**
 * 다시 말할 문장 — 이번 사이클에 말해 보고 '버벅였다'·'못 했다'로 남은 것.
 * 같은 문장을 나중에 잘 해냈으면(가장 최근 기록이 초록) 빼 준다.
 * 오늘 기록은 보지 않는다 — 수업 도중에 목록이 바뀌면 이어하기가 어긋난다.
 */
export function pickRespeak(speakLog, day, max = 3) {
  const latest = new Map()
  for (const x of speakLog ?? []) {
    if (!x?.en || !(x.day < day) || x.day <= day - 10) continue
    const prev = latest.get(x.en)
    if (!prev || (x.at ?? 0) >= (prev.at ?? 0)) latest.set(x.en, x)
  }
  return [...latest.values()]
    .filter((x) => x.grade !== 'green')
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0) || (a.en < b.en ? -1 : 1))
    .slice(0, max)
    .map((x) => ({ en: x.en, ko: x.ko ?? '' }))
}

/** 유창성 — 새것 없음. 앵커를 3단 은폐 섀도잉으로 몸에 붙인다. */
function compileFluency(atoms, cycleData, day) {
  const anchors = []
  for (const u of cycleData?.cycleUnits ?? []) {
    if (u.kind === 'syntax') anchors.push(...(u.src?.anchors ?? []))
  }
  atoms.push({ type: 'fluency-head' })
  // 유창성은 귀부터 — 듣고 알아듣기 3개, 그다음 같은 결의 문장을 섀도잉.
  // 앵커가 짧은 사이클(1사이클의 'This fine here?')은 보기를 못 만들어서
  // 같은 사이클 문법 유닛의 예문까지 듣기 재료로 쓴다.
  const heard = [...anchors]
  for (const u of cycleData?.cycleUnits ?? []) {
    if (u.kind === 'grammar') heard.push(...(u.src?.present?.examples ?? []))
  }
  atoms.push(...listenAtoms(heard, day + 3, 3))
  for (const a of seededShuffle(anchors, day).slice(0, 3)) {
    atoms.push({ type: 'shadow', anchor: a })
  }
}

/** 산출 — 사이클의 문법 과제와 구문 앵커를 입으로. */
function compileProduce(atoms, cycleData, day) {
  atoms.push({ type: 'produce-head' })
  for (const u of cycleData?.cycleUnits ?? []) {
    if (u.kind === 'grammar') {
      // 2일차에 쓴 과제는 뒤로 — 같은 상황을 두 번 말하지 않게
      const tasks = u.src?.produce ?? []
      const order = [...seededShuffle(tasks.slice(PRODUCE_DAY2), day), ...tasks.slice(0, PRODUCE_DAY2)]
      for (const t of order.slice(0, 2)) {
        atoms.push({ type: 'produce', task: t })
      }
    } else {
      for (const a of seededShuffle(u.src?.anchors ?? [], day).slice(0, 2)) {
        atoms.push({ type: 'recite', anchor: a })
      }
    }
  }
}

/** 마일스톤 — 새싹으로 남은 유닛을 다진다. 문항은 SRS 판정에 실린다. */
function compileMilestone(atoms, today, cycleData, day, respeak = []) {
  const weak = cycleData?.weakUnits ?? []
  atoms.push({ type: 'milestone-head', cycle: today.cycle, weakIds: weak.map((u) => u.id), respeak: respeak.length })
  for (const u of weak) atoms.push(...unitQuizAtoms(u, day, 2, 3))
  // 입으로 다지기 — 이번 사이클에 막혔던 문장을 다시 꺼낸다. 막힌 것이
  // 없거나 적으면 사이클의 문장으로 채워, 마무리 날에도 두 번은 말한다.
  // (예전 마일스톤은 약한 유닛이 없으면 문항도 말하기도 없는 빈 날이었다.)
  const again = respeak.map((x) => ({ type: 'recite', anchor: x, title: '다시 말하기 — 지난번에 막힌 문장' }))
  const seen = new Set(respeak.map((x) => x.en))
  // 마지막 사이클처럼 유닛이 적은 때는 지난 사이클의 문장까지 빌린다
  const lines = [...cycleLines(cycleData?.cycleUnits ?? [], day), ...cycleLines(cycleData?.pastUnits ?? [], day)]
  for (const line of lines) {
    if (again.length >= 2) break
    if (seen.has(line.en)) continue
    seen.add(line.en)
    again.push({ type: 'recite', anchor: line, title: '사이클 마무리 — 한 문장 말하기' })
  }
  atoms.push(...again)
  // 부(部)가 끝나는 날은 can-do 자가 점검 — 성장을 수행의 언어로 묻는다
  const cd = CAN_DO.find((c) => c.day === today.day)
  if (cd) atoms.push({ type: 'cando', cando: cd })
}

/** 발견 문답 — 규칙을 읽기 전에 먼저 맞혀 본다. 예측이 앞서야 설명이 박힌다. */
function discoverAtom(u, d) {
  return {
    type: 'quiz-choice',
    source: 'discover',
    unit: u,
    q: {
      q: d.q ?? '어느 쪽일까?',
      sentence: d.prompt,
      choices: d.options,
      answer: d.options[d.answerIndex],
      why: d.why ?? null,
    },
  }
}

const GRAMMAR_DAY1 = 10
// 문법 2일차에 쓰는 말하기 과제 수. 산출 날은 나머지부터 쓴다.
const PRODUCE_DAY2 = 2

/**
 * 틀린 곳 찾기 — 어제 푼 빈칸 문항을 완성된 문장으로 보이고, 틀린
 * 단어가 있으면 그 단어를 누르게 한다(없으면 '틀린 곳 없음'). 맞다/
 * 아니다 둘 중 하나였을 때는 찍어도 반은 맞았고, 문항 위의 꼬리표
 * ('상태를 말하는 동사' 같은)가 답을 알려 줬다. 이제 꼬리표는 답한
 * 뒤에만 보이고, 어디가 틀렸는지까지 짚어야 맞는다. 틀리면 원래
 * 빈칸 문항이 오답 카드가 된다(orig).
 */
// 다른 보기를 끼워도 영어로 틀린 문장이 아닌 문항 — 덜 공손하거나
// 덜 자연스러울 뿐이다(Can you tell me…? / I'll wait in the station).
// 이런 문항을 '틀렸다'고 가르치면 거짓을 가르치게 되므로, 틀린 곳
// 찾기에서는 언제나 맞는 문장으로만 낸다. 키는 '유닛:연습 번호'.
export const SPOT_SOFT = new Set([
  'g-01:0', 'g-01:3', 'g-01:5', 'g-01:6', 'g-01:8',
  'g-02:2', 'g-02:9',
  'g-03:0', 'g-03:1', 'g-03:2', 'g-03:3', 'g-03:6', 'g-03:7', 'g-03:8',
  'g-04:0', 'g-04:3', 'g-04:6',
  'g-05:8', // It's a beautiful night, is it? — 놀람을 담은 같은 극성 꼬리도 있다
  'g-06:0', 'g-06:2', 'g-06:3', 'g-06:4', 'g-06:6', 'g-06:7', 'g-06:9',
  'g-10:5', 'g-11:3', 'g-12:2', 'g-12:3',
])

/** 빈칸에 보기를 끼운 문장과, 끼운 자리에 걸친 낱말 번호들. */
export function fillBlank(sentence, fill) {
  const [pre, post = ''] = sentence.split('___')
  // '-'는 아무것도 안 붙이는 보기, 'll·'ve 같은 줄임은 앞 낱말에 붙인다
  const word = fill === '-' ? '' : fill
  const head = !word || word.startsWith("'") ? pre.replace(/\s+$/, '') : pre
  const raw = head + word + post
  const lead = raw.length - raw.trimStart().length
  const trimmed = raw.trim()
  // 문장 첫머리를 비웠으면 다음 낱말이 첫 글자가 된다
  const text = trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
  const from = head.length - lead
  const to = from + word.length
  const tokens = []
  const re = /\S+/g
  let m
  while ((m = re.exec(text))) tokens.push({ t: m[0], a: m.index, b: m.index + m[0].length })
  const span = []
  tokens.forEach((k, i) => {
    // 낱말을 끼웠으면 그 자리에 걸친 낱말, 아무것도 안 붙였으면 빈 자리의 양옆
    const hit = word ? k.a < to && k.b > from : k.b === from || k.a === from || k.a === from + 1
    if (hit) span.push(i)
  })
  return { text, tokens: tokens.map((k) => k.t), span }
}

function spotAtoms(u, day, n) {
  const seen = new Set()
  const pool = u.practice
    .slice(0, GRAMMAR_DAY1)
    .map((q, i) => ({ q, key: `${u.id}:${i}` }))
    .filter(({ q }) => q.kind === 'choice' && q.sentence?.includes('___') && q.choices?.length >= 2)
    // 같은 문장이 두 번 실린 유닛이 있다(치환 문항) — 한 번만
    .filter(({ q }) => !seen.has(q.sentence) && seen.add(q.sentence))
  return seededShuffle(pool, day + 5)
    .slice(0, n)
    .map(({ q, key }, i) => {
      const wrongs = q.choices.filter((c) => c !== q.answer)
      // 다섯 중 셋쯤은 틀린 문장 — 다 맞는 문장이면 '틀린 곳 없음'만 누르게 된다
      const isRight = SPOT_SOFT.has(key) || wrongs.length === 0 || (day + i * 7) % 5 >= 3
      const fill = isRight ? q.answer : wrongs[(day + i) % wrongs.length]
      const shown = fillBlank(q.sentence, fill)
      const fixed = fillBlank(q.sentence, q.answer)
      return {
        type: 'quiz-spot',
        source: 'grammar',
        unit: u,
        orig: q,
        q: {
          text: shown.text,
          tokens: shown.tokens,
          span: isRight ? [] : shown.span,
          fixed: fixed.text,
          fixedSpan: fixed.span,
          isRight,
          label: q.q ?? null,
          why: q.why ?? '',
        },
      }
    })
}

/**
 * 듣고 고르기 — 소리만 듣고 어떤 문장이었는지 고른다. 보기는 같은 묶음의
 * 다른 문장 둘. 결정적 셔플이라 이어하기에도 같은 문항·같은 보기 순서다.
 * 오답 카드는 만들지 않는다(재도전으로만 돌아온다) — 틀린 것은 문장이
 * 아니라 귀라서, 카드로 외울 것이 아니다.
 */
function listenAtoms(pool, day, n) {
  const usable = pool.filter((x) => x?.en && x.en.split(/\s+/).length >= 4)
  if (usable.length < 3) return []
  return seededShuffle(usable, day * 17 + 5)
    .slice(0, n)
    .map((target, i) => {
      const others = seededShuffle(usable.filter((x) => x !== target), day + i * 11).slice(0, 2)
      return {
        type: 'quiz-listen',
        q: {
          en: target.en,
          ko: target.ko ?? '',
          choices: seededShuffle([target.en, ...others.map((o) => o.en)], day + i * 3 + 1),
          answer: target.en,
        },
      }
    })
}

/**
 * 어제 둘 중 하나로 고른 문장을 오늘은 조각으로 만든다. 방금 찾기에서 본
 * 문장(skip)은 답이 눈에 남아 있으니 뺀다.
 */
function fillAtoms(u, day, n, skip) {
  const seen = new Set(skip)
  const pool = u.practice
    .slice(0, GRAMMAR_DAY1)
    .filter((q) => fillBank(q) && !seen.has(q.sentence) && seen.add(q.sentence))
  return seededShuffle(pool, day + 9).slice(0, n).map((q) => practiceAtom(u, q, true))
}

/** 문법 유닛의 리듬. */
function compileGrammar(atoms, u, step, day) {
  if (step === 1) {
    // 배우기: 왜 → 발견 문답(먼저 맞혀 보기) → 규칙 → 갈라 보기 → 예문 → 연습 전량
    atoms.push({ type: 'rule', title: '왜 헷갈리는가', body: u.why })
    for (const d of u.discover ?? []) atoms.push(discoverAtom(u, d))
    atoms.push({ type: 'rule', title: '규칙', body: u.present.rule, accent: true })
    atoms.push({ type: 'points', points: u.present.points })
    for (const e of u.present.examples) atoms.push({ type: 'example', example: e })
    // 연습은 첫날 앞 10문항만. 16문항을 다 넣으면 배우는 날이 38단계(30분
    // 넘게)가 되어, 시험·유창성 날(15~20단계)의 두 배였다. 나머지는 다음 날.
    for (const q of u.practice.slice(0, GRAMMAR_DAY1)) atoms.push(practiceAtom(u, q))
  } else if (step === 2) {
    // 써먹기: 같은 유닛을 다른 머리로. 예전 2일차는 규칙을 다시 읽히고
    // 어제 문항 6개를 그대로 다시 풀게 해서, 문항만 바뀐 1일차였다.
    // 이제는 한 계단씩 올라간다 — 떠올리기(읽기 아님) → 귀 → 보기 없이
    // 판단 → 어제 고른 문장을 손수 만들기 → 새 문항(고르기 → 배열) → 입으로.
    atoms.push({ type: 'recall', title: u.title, goal: u.goal, rule: u.present.rule, points: u.present.points })
    atoms.push(...listenAtoms(u.present.examples, day, 2))
    const spots = spotAtoms(u, day, 4)
    atoms.push(...spots)
    atoms.push(...fillAtoms(u, day, 3, new Set(spots.map((a) => a.orig.sentence))))
    const fresh = u.practice.slice(GRAMMAR_DAY1)
    for (const q of seededShuffle(fresh.filter((q) => q.kind !== 'order'), day + 1)) atoms.push(practiceAtom(u, q))
    for (const q of fresh.filter((q) => q.kind === 'order')) atoms.push(practiceAtom(u, q))
    // 말하기는 예전엔 9일차 산출 날에야 처음 나왔다 — 배운 다음 날 입을 연다
    for (const t of (u.produce ?? []).slice(0, PRODUCE_DAY2)) atoms.push({ type: 'produce', task: t })
  } else if (step === 3) {
    // 내 것으로: 말하기 과제
    atoms.push({ type: 'rule', title: '규칙', body: u.present.rule, accent: true })
    for (const p of u.produce) atoms.push({ type: 'produce', task: p })
  }
  // step 4(정리)는 유닛 원자 없음 — 회수·단어·깊은 읽기로 하루를 채운다
}

/**
 * 구문 1일차의 문항 선정 — 규칙마다 그 규칙에 붙은 문항 3개까지, 남는
 * 자리는 나머지에서 12개까지. 2일차가 여집합을 계산할 수 있게 분리했다.
 */
function syntaxDay1Ids(u, items) {
  const used = new Set()
  let count = 0
  for (const r of u.rules ?? []) {
    for (const q of items.filter((x) => x.relatedRuleId === r.id && !used.has(x.quizId)).slice(0, 3)) {
      used.add(q.quizId)
      count += 1
    }
  }
  for (const q of items) {
    if (count >= 12) break
    if (used.has(q.quizId)) continue
    used.add(q.quizId)
    count += 1
  }
  return used
}

/** 구문 유닛의 리듬. */
function compileSyntax(atoms, u, quizzes, step, day) {
  const items = quizzes.filter((q) => q.unitId === u.unitId)
  if (step === 1) {
    // 배우기: 앵커 장면 → 규칙 하나 → 바로 그 규칙의 문항 → 다음 규칙…
    // 규칙을 다 읽고 문항을 몰아서 푸는 게 아니라, 배운 자리에서 바로 쓴다.
    for (const a of (u.anchors ?? []).slice(0, 3)) atoms.push({ type: 'anchor', anchor: a })
    const used = new Set()
    let count = 0
    for (const r of u.rules ?? []) {
      atoms.push({ type: 'rule', title: r.title, body: r.body, trap: r.isTrap })
      for (const q of items.filter((x) => x.relatedRuleId === r.id && !used.has(x.quizId)).slice(0, 3)) {
        used.add(q.quizId)
        count += 1
        atoms.push(syntaxAtom(u, q))
      }
    }
    for (const q of items) {
      if (count >= 12) break
      if (used.has(q.quizId)) continue
      used.add(q.quizId)
      count += 1
      atoms.push(syntaxAtom(u, q))
    }
  } else if (step === 2) {
    // 되짚기: 1일차에 안 본 문항 전부 + 1일차 것 몇 개 섞어서
    const day1 = syntaxDay1Ids(u, items)
    const pool = [
      ...items.filter((q) => !day1.has(q.quizId)),
      ...seededShuffle(items.filter((q) => day1.has(q.quizId)), day).slice(0, 4),
    ]
    // 앵커 대사를 귀로 먼저 — 어제 눈으로 본 문장을 소리로 알아듣는가
    atoms.push(...listenAtoms(u.anchors ?? [], day, 2))
    // 그리고 입으로 — 번역만 보고 어제의 대사를 떠올린다. 예전 2일차는
    // 문항만 열한 개라 1일차의 문항 부분만 떼어 온 날이었다.
    for (const a of (u.anchors ?? []).slice(0, 2)) atoms.push({ type: 'recite', anchor: a })
    // 알아보기(고르기·참거짓) → 만들기(배열·복원) 순으로 계단을 올린다
    const makes = (q) => q.type === 'arrange' || q.type === 'koToEn' || q.type === 'anchorRestore'
    for (const q of [...pool.filter((q) => !makes(q)), ...pool.filter(makes)]) atoms.push(syntaxAtom(u, q))
  } else if (step === 3) {
    // 내 것으로: 앵커 암송 — 번역을 보고 원문을 떠올린다
    for (const a of (u.anchors ?? []).slice(0, 4)) atoms.push({ type: 'recite', anchor: a })
    for (const q of seededShuffle(items, day + 7).slice(0, 6)) atoms.push(syntaxAtom(u, q))
  }
}

function practiceAtom(u, q, hard = false) {
  const atom = { type: q.kind === 'order' ? 'quiz-order' : 'quiz-choice', source: 'grammar', unit: u, q }
  const fill = hard ? fillBank(q) : null
  return fill ? { ...atom, fill } : atom
}

/**
 * 빈칸 직접 채우기 — 둘째 날과 복습·시험에서는 보기 둘 중 하나를 고르는 대신,
 * 낱말 조각으로 빈칸을 직접 채운다. 조각은 두 보기의 낱말(am, working,
 * work)에 가짜 조각(works, is)을 더한 것. 둘 중 하나는 찍어도 반은
 * 맞지만, 조각으로 채우려면 형태를 스스로 만들어야 한다.
 * 가짜 조각(tiles)이 적힌 문항에만 적용된다.
 */
export function fillBank(q) {
  if (q.kind !== 'choice' || !q.sentence?.includes('___') || !q.tiles?.length) return null
  const words = q.choices.flatMap((c) => c.split(/\s+/))
  const bank = [...new Set([...words, ...q.tiles])]
  return bank.length >= 4 ? { bank, answer: q.answer.split(/\s+/) } : null
}

/**
 * 구문 퀴즈 여섯 유형을 세션 원자로 번역한다. 전부 탭으로 풀린다.
 *   meaning·blank    보기 고르기
 *   truefalse        맞다/아니다 — 해설이 본체다
 *   arrange·koToEn   조각 배열
 *   anchorRestore    빈칸 여러 개 — 순서대로 조각을 올리는 배열로 푼다
 */
function syntaxAtom(u, q) {
  const base = { source: 'syntax', unit: u }
  if (q.type === 'truefalse') {
    return {
      type: 'quiz-choice',
      ...base,
      q: {
        sentence: q.prompt,
        choices: ['맞다', '아니다'],
        answer: q.isCorrect ? '맞다' : '아니다',
        why: q.explanation ?? null,
        quizId: q.quizId,
      },
    }
  }
  if (q.type === 'arrange' || q.type === 'koToEn') {
    const answer = q.answer.map((i) => q.chunks[i])
    return {
      type: 'quiz-order',
      ...base,
      q: { q: q.prompt, ko: '', pieces: [...q.chunks], answer, why: q.explanation ?? null, quizId: q.quizId },
    }
  }
  if (q.type === 'anchorRestore') {
    return {
      type: 'quiz-order',
      ...base,
      q: {
        q: q.prompt,
        ko: q.text, // 빈칸 뚫린 원문을 문제 지문으로 보여준다
        pieces: [...q.blanks],
        answer: [...q.blanks],
        why: q.explanation ?? null,
        quizId: q.quizId,
      },
    }
  }
  // meaning · blank
  return {
    type: 'quiz-choice',
    ...base,
    q: {
      sentence: q.prompt,
      choices: q.options,
      answer: q.options[q.answerIndex],
      why: q.explanation ?? null,
      quizId: q.quizId,
    },
  }
}

// ── 세션 상태 (저장본의 plan.session) ────────────────────────────────

export function startSession(state) {
  // 예전 저장본에는 유닛 SRS가 없다 — 이미 블록을 마친 유닛을 궤도에 올린다
  const plan = ensureUnitSrs(state.plan ?? { day: 1, checks: {}, history: {} }, PLAN_DAYS)
  return {
    ...state,
    plan: {
      ...plan,
      session: {
        day: plan.day, idx: 0, right: 0, total: 0, wrong: [], review: {}, speak: [],
        combo: 0, bestCombo: 0, retries: [], secs: 0,
      },
    },
  }
}

/** 원자 하나를 마치고 다음으로. 채점이 있었으면 결과를 싣는다. */
export function advanceSession(state, { correct = null, wrongRef = null, reviewUnit = null, speak = null, retryIdx = null, secs = 0 } = {}) {
  const s = state.plan?.session
  if (!s) return state
  // 복습 문항이면 유닛별 성적을 따로 모은다 — 승급·강등의 판정 재료다
  const review =
    reviewUnit && correct !== null
      ? {
          ...(s.review ?? {}),
          [reviewUnit]: {
            right: (s.review?.[reviewUnit]?.right ?? 0) + (correct ? 1 : 0),
            total: (s.review?.[reviewUnit]?.total ?? 0) + 1,
          },
        }
      : s.review ?? {}
  // 콤보 — 연속 정답. 틀리면 끊긴다. 채점 없는 원자는 이어 간다.
  const combo = correct === true ? (s.combo ?? 0) + 1 : correct === false ? 0 : s.combo ?? 0
  return {
    ...state,
    plan: {
      ...state.plan,
      session: {
        ...s,
        idx: s.idx + 1,
        // 실제로 걸린 시간 — 켜 두고 자리를 비운 것은 세지 않는다(한 화면 10분까지)
        secs: (s.secs ?? 0) + Math.min(600, Math.max(0, Math.round(secs))),
        right: s.right + (correct === true ? 1 : 0),
        total: s.total + (correct === null ? 0 : 1),
        combo,
        bestCombo: Math.max(s.bestCombo ?? 0, combo),
        // 오답 참조만 저장한다. 카드는 정리 화면에서 한 번에 만든다.
        wrong: wrongRef ? [...s.wrong, wrongRef] : s.wrong,
        review,
        // 말하기 자평(신호등)은 따로 싣는다 — 🔴는 정리에서 카드가 된다
        speak: speak ? [...(s.speak ?? []), speak] : s.speak ?? [],
        // 틀린 문항은 수업 끝(단어 전)에 다시 나온다 — 맞혀야 하루가 닫힌다
        retries:
          retryIdx != null && (s.retries?.length ?? 0) < 12
            ? [...(s.retries ?? []), retryIdx]
            : s.retries ?? [],
      },
    },
  }
}

/**
 * 한 칸 뒤로 — 채점이 없는 원자(규칙·예문·장면 같은 읽을거리)로만
 * 돌아간다. 채점이 실린 원자로 돌아가면 같은 문항이 두 번 실리므로
 * 화면 쪽에서 앞 원자가 읽을거리일 때만 버튼을 보인다.
 */
export function rewindSession(state) {
  const s = state.plan?.session
  if (!s || s.idx <= 0) return state
  return { ...state, plan: { ...state.plan, session: { ...s, idx: s.idx - 1 } } }
}

/** 채점 없이 읽고 넘기는 원자 — 되돌아가도 기록이 겹치지 않는다. */
export const REWINDABLE = new Set([
  'scene-open', 'rule', 'points', 'example', 'anchor', 'recall',
  'review-head', 'test-head', 'fluency-head', 'produce-head', 'milestone-head',
])

// 원자별 대략의 소요(초) — 남은 시간 어림에 쓴다. 지하철에서 '다음 역까지
// 끝낼 수 있나'를 가늠하는 용도라 정밀할 필요는 없다.
const ATOM_SECS = {
  'scene-open': 20, expr: 20, warmup: 25, 'quiz-spot': 35,
  'review-head': 10, 'test-head': 10, 'fluency-head': 10, 'produce-head': 10, 'milestone-head': 10,
  anchor: 30, rule: 30, points: 40, example: 25, recall: 40,
  'quiz-choice': 25, 'quiz-listen': 25, 'quiz-order': 35, 'quiz-dictation': 40,
  produce: 90, recite: 45, shadow: 70, cando: 40, recap: 20,
}

/**
 * Before Sunrise 장별 낱말 수. 장마다 59~1,288낱말로 스무 배 넘게 차이가
 * 나는데 읽기를 무조건 6분으로 셌다 — 30초짜리 장에도, 10분짜리 장에도
 * '6분'이라고 했다. 원문은 읽기 탭을 열 때 받으므로 숫자만 여기 둔다
 * (tests/home.test.js가 원문과 맞는지 본다).
 */
export const CHAPTER_WORDS = {
  1: 220, 2: 870, 2.5: 700, 3: 462, 4: 445, 5: 1098, 6: 235, 7: 263, 8: 838, 9: 636, 10: 117, 11: 444,
  12: 1085, 13: 1112, 14: 1288, 15: 763, 16: 141, 17: 481, 18: 204, 19: 661, 20: 179, 21: 223, 22: 365, 23: 59,
}
const READ_WPM = 130
const REREAD_WPM = 170

/** 읽기 한 번의 어림 시간(초) — 장 길이로. 마무리 날은 챕터 퀴즈까지. */
export function readSecs({ chapter, reread = false, deep = false }) {
  const words = CHAPTER_WORDS[chapter] ?? 500
  return 20 + (words / (reread ? REREAD_WPM : READ_WPM)) * 60 + (deep ? 120 : 0)
}

/** 원자 하나의 어림 시간(초). 단어는 남은 카드 수에 비례한다. */
function atomSecs(a, swipeCards) {
  if (a.type === 'swipe') return swipeCards * 7
  if (a.type === 'read') return readSecs(a)
  return a.quick ? 40 : ATOM_SECS[a.type] ?? 30
}

/** 남은 원자들의 어림 시간(초). */
export function remainingSecs(atoms, idx, { swipeCards = 0 } = {}) {
  return atoms.slice(idx).reduce((n, a) => n + atomSecs(a, swipeCards), 0)
}

const PART_OF = { warmup: 'review', 'review-head': 'review', expr: 'expr', 'quiz-dictation': 'expr', swipe: 'words', read: 'read', recap: 'read' }
const PART_ORDER = ['review', 'main', 'expr', 'words', 'read']

/**
 * 하루 수업을 다섯 마디로 — 복습 · 오늘 배울 것 · 표현 · 단어 · 읽기.
 * 홈의 마디 막대가 쓴다. 폭은 걸리는 시간, 채움은 어디까지 했는지.
 */
export function dayParts(atoms, idx = 0, { swipeCards = 0 } = {}) {
  const parts = new Map(PART_ORDER.map((id) => [id, { id, secs: 0, done: 0, total: 0 }]))
  atoms.forEach((a, i) => {
    const p = parts.get(a.reviewUnit && !a.blind ? 'review' : PART_OF[a.type] ?? 'main')
    p.secs += atomSecs(a, swipeCards)
    p.total += 1
    if (i < idx) p.done += 1
  })
  return [...parts.values()].filter((p) => p.secs > 0)
}

/** 잠시 멈춤 — 진행(idx)은 그대로 두고 개요 화면으로 돌아간다. */
export function pauseSession(state, paused = true) {
  const s = state.plan?.session
  if (!s) return state
  return { ...state, plan: { ...state.plan, session: { ...s, paused } } }
}

export function endSession(state) {
  if (!state.plan?.session) return state
  const { session, ...plan } = state.plan
  return { ...state, plan }
}
