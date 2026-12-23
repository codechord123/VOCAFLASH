// 하루 수업의 재료를 모아 컴파일한다.
//
// 예전에는 이 일이 수업 화면(SessionRunner) 안에 있어서, 100일 치 수업이
// 실제로 어떻게 짜이는지 화면을 띄우지 않고는 확인할 수 없었다. 여기로
// 옮겨 두면 테스트가 앱과 똑같은 길로 100일을 돌려 볼 수 있다.

import grammarCourse from '../data/grammar-course.json'
import unitData from '../data/curriculum/units.json'
import unitQuizData from '../data/curriculum/unit-quiz.json'
import gateData from '../data/gate-quiz.json'
import midexpData from '../data/midexp.json'
import sceneLines from '../data/scene-lines.json'
import { exprsForDay } from './midexpPlan.js'
import { PLAN_DAYS } from './plan.js'
import { compileSession, pickRespeak } from './session.js'
import { buildReview } from './unitSrs.js'

function toCycleUnit(ref) {
  const src =
    ref.kind === 'grammar'
      ? grammarCourse.units.find((x) => x.id === ref.id)
      : unitData.units.find((x) => x.unitId === ref.id)
  const pool =
    ref.kind === 'grammar'
      ? src?.practice ?? []
      : unitQuizData.quizzes.filter((q) => q.unitId === ref.id)
  // 관문 전용 풀 — 학습 흐름에 한 번도 나오지 않는, 처음 보는 문항
  const gate =
    (ref.kind === 'grammar' ? gateData.grammar[ref.id] : gateData.syntax[ref.id]) ?? []
  return { id: ref.id, kind: ref.kind, src, pool, gate }
}

/** 사이클 날(시험·유창성·산출·마일스톤)의 재료 — 표에서 유닛을 모은다. */
function buildCycleData(today, day, unitSrs, review) {
  if (today.kind === 'learn') return null
  const firstSeen = {}
  for (const r of PLAN_DAYS) {
    if (r.kind === 'learn' && r.unit && !(r.unit.id in firstSeen)) {
      firstSeen[r.unit.id] = { day: r.day, cycle: r.cycle, ref: r.unit }
    }
  }
  const cycleRefs = []
  const pastRefs = []
  for (const info of Object.values(firstSeen)) {
    if (info.day > day) continue // 아직 안 배운 유닛은 시험 범위 밖
    if (info.cycle === today.cycle) cycleRefs.push(info.ref)
    else pastRefs.push(info.ref)
  }
  // 마일스톤의 약점 몫 — 아직 새싹(srs 2)인 유닛. 오늘 복습 슬롯과 겹치지 않게.
  const reviewIds = new Set(review.map((r) => r.unitId))
  const weakRefs =
    today.kind === 'milestone'
      ? Object.entries(unitSrs ?? {})
          .filter(([id, s]) => s.srs === 2 && !reviewIds.has(id) && firstSeen[id])
          .slice(0, 3)
          .map(([id]) => firstSeen[id].ref)
      : []
  const hasPool = (x) => x.src && x.pool.length > 0
  return {
    cycleUnits: cycleRefs.map(toCycleUnit).filter((x) => x.src),
    pastUnits: pastRefs.map(toCycleUnit).filter(hasPool),
    weakUnits: weakRefs.map(toCycleUnit).filter(hasPool),
  }
}

/**
 * 하루를 컴파일한다.
 *
 * @param day        일차
 * @param plan       저장본의 plan (unitSrs를 읽는다)
 * @param mistakeDue 오답 되잡기에 쓸 카드 — 수업을 연 순간에 고정된 목록
 * @param speakLog   말하기 기록 — 마일스톤 날 '다시 말하기'의 재료
 */
export function compileDay({ day, plan, mistakeDue = [], speakLog = [] }) {
  const today = compileSession(day, { unitData: null, mistakeDue: [] }).today
  const u = today.unit
  const source = u
    ? u.kind === 'grammar'
      ? grammarCourse.units.find((x) => x.id === u.id)
      : unitData.units.find((x) => x.unitId === u.id)
    : null
  // 누적 복습 — 끝낸 유닛 중 오늘 due인 것에서 문항을 뽑는다.
  // 세션 중에는 unitSrs가 변하지 않으므로(반영은 정리에서 한 번)
  // day 고정 메모 안에서 읽어도 이어하기가 안전하다.
  const review =
    today.kind === 'test'
      ? [] // 시험 날은 시험이 복습이다
      : buildReview({
          unitSrs: plan?.unitSrs,
          day,
          excludeUnitId: u?.id ?? null,
          grammarUnits: grammarCourse.units,
          quizzes: unitQuizData.quizzes,
        })
  // 콜드 오픈 — 오늘 챕터의 앵커 대사 하나. 수업의 첫 화면은 영화다.
  const chapterAnchors = unitData.units
    .flatMap((x) => x.anchors ?? [])
    .filter((a) => a.chapter === Math.floor(today.chapter))
  // 그 챕터에 앵커 대사가 없으면 해설 자료에서 뽑아 둔 후보로, 그것도
  // 없으면 오늘 유닛(없으면 전체)의 대사로 — 첫 화면이 비는 날이 없게.
  // 예전에는 100일 중 40일이 장면 없이 시작했다.
  const fallback = sceneLines[String(Math.floor(today.chapter))] ?? []
  const unitAnchors =
    u?.kind === 'syntax' ? unitData.units.find((x) => x.unitId === u.id)?.anchors ?? [] : []
  const pool = chapterAnchors.length
    ? chapterAnchors
    : fallback.length
      ? fallback
      : unitAnchors.length
        ? unitAnchors
        : unitData.units.flatMap((x) => x.anchors ?? [])
  const scene = pool.length ? pool[(day * 13 + 7) % pool.length] : null
  return compileSession(day, {
    unitData: source,
    quizzes: unitQuizData.quizzes,
    mistakeDue,
    review,
    cycleData: buildCycleData(today, day, plan?.unitSrs, review),
    exprs: exprsForDay(midexpData.expressions, day),
    prevExprs: exprsForDay(midexpData.expressions, day - 1),
    respeak: today.kind === 'milestone' ? pickRespeak(speakLog, day) : [],
    scene,
  })
}
