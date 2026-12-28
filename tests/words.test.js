// 100일 동안 단어가 어떻게 흘러가는지 앱의 규칙 그대로 돌려 본다.
import { beforeAll, describe, expect, it } from 'vitest'
import b2 from '../src/data/b2-words.json'
import expressions from '../src/data/expressions.json'
import midexp from '../src/data/midexp.json'
import vocabNotes from '../src/data/vocab-notes.json'
import wordCards from '../src/data/word-cards.json'
import { cardsFromB2Words, cardsFromExpressions, cardsFromMidExpressions, cardsFromVocabNotes, cardsFromWordCards } from '../src/lib/deck.js'
import { filterByLevel } from '../src/lib/level.js'
import { exprsForDay } from '../src/lib/midexpPlan.js'
import { mergeStates } from '../src/lib/merge.js'
import { BOX_INTERVALS, GRADES, KNOWN_BOX, addDays, applyGrade, createCard, dayKey, progressOf, withProgress } from '../src/lib/srs.js'
import { DAILY_LIMIT, NEW_PER_DAY, gradedToday, newQuota, selectToday, upgradeVocabRule } from '../src/lib/today.js'

const own = [
  ...cardsFromExpressions(expressions.expressions, {}),
  ...cardsFromWordCards(wordCards.words),
  ...cardsFromVocabNotes(vocabNotes.notes),
]
const WORDS = filterByLevel(
  [...new Map([...own, ...cardsFromB2Words(b2)].map((c) => [c.id, c])).values()],
  { hideBasic: true, wordsOnly: true }
)
const EXPRS = cardsFromMidExpressions(midexp.expressions)
const EXPR_BY = new Map(EXPRS.map((c) => [c.front, c]))

function walk({ known, recall = 0.87 }) {
  const progress = {}
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const days = []
  for (let d = 0; d < 100; d += 1) {
    const now = addDays(new Date('2026-01-01T08:00:00'), d)
    now.setHours(8)
    const live = (c) => (progress[c.id] ? withProgress(c, progress[c.id]) : { ...c, dueAt: dayKey(now) })
    const grade = (c) => {
      const p = progress[c.id] ? (rnd() < recall) : (rnd() < known)
      progress[c.id] = progressOf(applyGrade(live(c), p ? GRADES.GOOD : GRADES.AGAIN, now))
    }
    for (const e of exprsForDay(midexp.expressions, d + 1)) grade(EXPR_BY.get(e.phrase))
    const pool = [...WORDS, ...EXPRS.filter((c) => progress[c.id])].map(live)
    const t = selectToday(pool, { now })
    days.push({
      total: t.cards.length,
      fresh: t.fresh.length,
      waiting: t.waiting,
      late: t.reviews.map((c) => ({ box: c.box, days: (dayKey(now) - c.dueAt) / 86400000 })),
    })
    for (const c of t.cards) grade(c)
  }
  return days
}
const mean = (l) => l.reduce((a, b) => a + b, 0) / (l.length || 1)
const lateOf = (days, box) => mean(days.flatMap((d) => d.late.filter((x) => x.box === box).map((x) => x.days)))

describe('100일의 단어', () => {
  let half
  let hard
  beforeAll(() => {
    half = walk({ known: 0.5 })
    hard = walk({ known: 0.3 })
  })

  it('새 낱말이 하루도 끊기지 않는다', () => {
    for (const run of [half, hard]) expect(run.filter((d) => d.fresh === 0)).toHaveLength(0)
    expect(half.reduce((n, d) => n + d.fresh, 0)).toBeGreaterThan(250)
  })
  it('하루 상한을 넘기지 않는다', () => {
    for (const run of [half, hard]) expect(Math.max(...run.map((d) => d.total))).toBeLessThanOrEqual(DAILY_LIMIT)
  })
  it('어느 상자도 제 간격의 절반 넘게 늦지 않는다', () => {
    for (const run of [half, hard]) {
      BOX_INTERVALS.forEach((gap, i) => expect(lateOf(run, i + 1), `상자 ${i + 1}`).toBeLessThan(gap / 2))
    }
  })
  it('밀린 카드가 수백 장으로 불어나지 않는다', () => {
    expect(half.at(-1).waiting).toBeLessThan(DAILY_LIMIT * 4)
  })
})

describe('오늘 고르기', () => {
  const now = new Date('2026-03-01T09:00:00')
  const card = (id, extra = {}) => ({ ...createCard({ id, type: 'expression', front: id, back: {} }), deck: 'b2', dueAt: dayKey(now), ...extra })
  const seen = (id, box, lateDays, extra) => card(id, { box, reviewCount: 3, dueAt: dayKey(addDays(now, -lateDays)), lastReviewedAt: 1, ...extra })

  it('간격에 견주어 많이 늦은 것이 먼저, 오답은 그보다 앞', () => {
    const t = selectToday([seen('제날에 온 4번', 4, 0), seen('많이 늦은 4번', 4, 30), seen('제날에 온 1번', 1, 0), seen('어제 틀린 것', 1, 0, { deck: 'mistake' })], { now })
    expect(t.cards.map((c) => c.id)).toEqual(['어제 틀린 것', '많이 늦은 4번', '제날에 온 1번', '제날에 온 4번'])
  })
  it('밀리면 새 낱말을 줄이되 0으로 만들지 않는다', () => {
    expect(newQuota({ due: 0, left: 30, limit: 30, newPerDay: 6 })).toBe(6)
    expect(newQuota({ due: 30, left: 30, limit: 30, newPerDay: 6 })).toBe(3)
    expect(newQuota({ due: 300, left: 30, limit: 30, newPerDay: 6 })).toBe(2)
  })
  it('넘긴 만큼 줄고, 다 넘기면 0이 된다', () => {
    const pool = Array.from({ length: 60 }, (_, i) => seen(`r${i}`, 1, 1))
    expect(selectToday(pool, { now, graded: 25 }).cards).toHaveLength(5)
    expect(selectToday(pool, { now, graded: 30 }).cards).toHaveLength(0)
  })
  it('오늘 이미 만난 새 낱말은 몫에서 뺀다', () => {
    const met = Array.from({ length: 4 }, (_, i) => card(`m${i}`, { reviewCount: 1, box: 1, dueAt: dayKey(addDays(now, 1)), lastReviewedAt: now.getTime() }))
    const rest = Array.from({ length: 20 }, (_, i) => card(`n${i}`))
    expect(selectToday([...met, ...rest], { now, graded: 4 }).fresh).toHaveLength(NEW_PER_DAY - 4)
  })
  it('두 번 돈 카드도 한 장, 수업에서 채점한 것은 빼고 센다', () => {
    const at = now.getTime()
    const log = [{ at, cardId: 'a', via: 'swipe' }, { at, cardId: 'a', via: 'swipe' }, { at, cardId: 'b', via: 'session-expr' }, { at: at - 3 * 86400000, cardId: 'c', via: 'swipe' }]
    expect(gradedToday(log, now)).toBe(1)
  })
  it('처음 보자마자 안 것은 멀리, 틀려서 생긴 카드는 가까이', () => {
    expect(applyGrade(card('x'), GRADES.GOOD, now).box).toBe(KNOWN_BOX)
    expect(applyGrade(card('y', { deck: 'mistake' }), GRADES.GOOD, now).box).toBe(2)
    expect(applyGrade(seen('z', 2, 0), GRADES.GOOD, now).box).toBe(3)
  })
})

describe('예전 저장본', () => {
  it('기본값만 올리고 직접 고른 상한은 둔다', () => {
    const up = upgradeVocabRule({ dailyLimit: 20, activeDecks: { b2: false, note: false } })
    expect(up).toMatchObject({ dailyLimit: DAILY_LIMIT, activeDecks: { b2: true, note: false } })
    expect(upgradeVocabRule({ dailyLimit: 45 }).dailyLimit).toBe(45)
  })
  it('올린 뒤에 다시 끈 단어장은 켜지 않는다', () => {
    expect(upgradeVocabRule({ vocabRule: 2, dailyLimit: 20, activeDecks: { b2: false } })).toMatchObject({ dailyLimit: 20, activeDecks: { b2: false } })
  })
  it('다른 기기의 옛 설정과 합쳐도 되돌아가지 않는다', () => {
    const base = { version: 2, cards: [], progress: {}, reviewLog: [], plan: { day: 1, checks: {}, history: {} } }
    const mine = { ...base, updatedAt: 1, settings: { vocabRule: 2, dailyLimit: DAILY_LIMIT, activeDecks: { b2: true } } }
    const old = { ...base, updatedAt: 9, settings: { dailyLimit: 20, activeDecks: { b2: false } } }
    expect(mergeStates(mine, old).settings).toMatchObject({ dailyLimit: DAILY_LIMIT, activeDecks: { b2: true } })
  })
})
