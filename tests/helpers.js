// 100일을 앱과 같은 길로 돌려 본다 — 수업을 전부 맞히며 통과한 학습자.
import { compileDay } from '../src/lib/compileDay.js'
import { PLAN_DAYS } from '../src/lib/plan.js'
import { applyUnitReview, ensureUnitSrs } from '../src/lib/unitSrs.js'

export const SPEAK = new Set(['produce', 'recite', 'shadow'])
export const LISTEN = new Set(['quiz-listen', 'quiz-dictation'])

export function walk100({ speakLog = [] } = {}) {
  let plan = { day: 1, checks: {}, history: {} }
  const days = []
  for (let day = 1; day <= PLAN_DAYS.length; day += 1) {
    plan = ensureUnitSrs({ ...plan, day }, PLAN_DAYS)
    const { today, atoms } = compileDay({ day, plan, speakLog })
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
  }
  return days
}
