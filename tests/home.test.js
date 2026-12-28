// 홈이 보여 주는 숫자 — 연속 학습일, 걸리는 시간, 수업의 마디.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { studyDays, weekStreak } from '../src/lib/streak.js'
import { CHAPTER_WORDS, dayParts, readSecs, remainingSecs } from '../src/lib/session.js'
import { compileDay } from '../src/lib/compileDay.js'
import { PLAN_DAYS } from '../src/lib/plan.js'

const DAY = 86400000
const now = new Date(2026, 4, 11, 9, 0) // 월요일 아침
const ago = (n, h = 0) => now.getTime() - n * DAY + h * 3600000
const cards = (n, at) => Array.from({ length: n }, (_, i) => ({ cardId: `c${i}`, at }))

describe('연속 학습일', () => {
  it('어제까지 이었으면 오늘 아직 안 했어도 살아 있다', () => {
    const { streak, week } = weekStreak({ plan: { history: { 1: ago(3), 2: ago(2), 3: ago(1) } } }, now)
    expect(streak).toBe(3)
    expect(week.at(-1)).toMatchObject({ name: '월', today: true, done: false })
    expect(week.filter((d) => d.done)).toHaveLength(3)
  })
  it('하루를 비우면 끊긴다', () => {
    expect(weekStreak({ plan: { history: { 1: ago(3), 2: ago(2) } } }, now).streak).toBe(0)
  })
  it('수업을 못 했어도 카드를 다섯 장 봤으면 공부한 날이다', () => {
    const state = (n) => ({ plan: { history: { 1: ago(2) } }, reviewLog: cards(n, ago(1)) })
    expect(weekStreak(state(5), now).streak).toBe(2)
    expect(weekStreak(state(4), now).streak).toBe(0)
    // 같은 카드를 다섯 번 넘긴 것은 다섯 장이 아니다
    expect(studyDays({ reviewLog: Array(5).fill({ cardId: 'c', at: ago(1) }) }).size).toBe(0)
  })
  it('하루에 수업을 둘 마쳐도 하루다', () => {
    expect(weekStreak({ plan: { history: { 1: ago(0, -2), 2: ago(0, -1) } } }, now).streak).toBe(1)
  })
  it('기록이 없어도 열린다', () => {
    expect(weekStreak({}, now)).toMatchObject({ streak: 0 })
  })
})

describe('읽는 시간', () => {
  it('장별 낱말 수가 원문과 맞는다', () => {
    const raw = JSON.parse(readFileSync(new URL('../src/data/before-sunrise.json', import.meta.url), 'utf8'))
    // 본인이 만든 학습용 복사본은 본문 아래에 따로 있다 — 두 번 세지 않는다
    for (const c of raw.chapters ?? raw) {
      const n = (c.lines ?? []).filter((l) => !l.studyCopy).reduce((k, l) => k + (l.text ?? '').split(/\s+/).filter(Boolean).length, 0)
      expect(CHAPTER_WORDS[c.number] ?? 0, `${c.number}장`).toBe(n)
    }
    // 계획이 읽히는 장은 전부 숫자가 있다
    for (const d of PLAN_DAYS) expect(CHAPTER_WORDS[d.chapter], `${d.day}일차 ${d.chapter}장`).toBeGreaterThan(0)
  })
  it('긴 장은 오래, 다시 읽기는 짧게', () => {
    expect(readSecs({ chapter: 14 })).toBeGreaterThan(readSecs({ chapter: 23 }) * 10)
    expect(readSecs({ chapter: 14, reread: true })).toBeLessThan(readSecs({ chapter: 14 }))
  })
})

describe('수업의 마디', () => {
  it('100일 모두 마디 시간의 합이 전체 시간과 같다', () => {
    for (const { day } of PLAN_DAYS) {
      const { atoms } = compileDay({ day, plan: { day, unitSrs: {} }, mistakeDue: [] })
      const parts = dayParts(atoms, 0, { swipeCards: 20 })
      const sum = parts.reduce((n, p) => n + p.secs, 0)
      expect(Math.round(sum)).toBe(Math.round(remainingSecs(atoms, 0, { swipeCards: 20 })))
      expect(parts.reduce((n, p) => n + p.total, 0), `${day}일차`).toBeLessThanOrEqual(atoms.length)
      expect(parts.length).toBeGreaterThanOrEqual(3)
    }
  })
  it('진행한 만큼 채워진다', () => {
    const { atoms } = compileDay({ day: 1, plan: { day: 1 }, mistakeDue: [] })
    expect(dayParts(atoms, atoms.length).every((p) => p.done === p.total)).toBe(true)
    expect(dayParts(atoms, 0).every((p) => p.done === 0)).toBe(true)
  })
})
