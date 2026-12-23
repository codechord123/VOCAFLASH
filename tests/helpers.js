// 100일을 앱과 같은 길로 돌려 본다 — 수업을 전부 맞히며 통과한 학습자.
import { compileDay } from '../src/lib/compileDay.js'
import { PLAN_DAYS } from '../src/lib/plan.js'
import { applyUnitReview, ensureUnitSrs, graduateUnit } from '../src/lib/unitSrs.js'

export const SPEAK = new Set(['produce', 'recite', 'shadow'])
export const LISTEN = new Set(['quiz-listen', 'quiz-dictation'])

export function walk100() {
  let plan = { day: 1, checks: {}, history: {} }
  const days = []
  for (let day = 1; day <= PLAN_DAYS.length; day += 1) {
    plan = ensureUnitSrs({ ...plan, day }, PLAN_DAYS)
    const { today, atoms } = compileDay({ day, plan })
    days.push({ day, today, atoms })
    // 복습 문항을 전부 맞혔다고 보고 유닛 간격을 넓힌다
    const review = {}
    for (const a of atoms) {
      if (!a.reviewUnit) continue
      review[a.reviewUnit] ??= { right: 0, total: 0 }
      review[a.reviewUnit].right += 1
      review[a.reviewUnit].total += 1
    }
    plan = { ...plan, unitSrs: applyUnitReview(plan.unitSrs, review, day) }
    // 유닛을 마친 날에는 앱처럼 복습 궤도에 올린다
    const row = PLAN_DAYS[day - 1]
    if (row.graduates && row.unit) plan = { ...plan, unitSrs: graduateUnit(plan.unitSrs, row.unit.id, day) }
  }
  return days
}
