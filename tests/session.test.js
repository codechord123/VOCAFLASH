import { describe, expect, it } from 'vitest'
import course from '../src/data/grammar-course.json'
import { shuffledChoices } from '../src/lib/choices.js'
import { compileDay } from '../src/lib/compileDay.js'
import { fillBlank } from '../src/lib/session.js'
import { walk100 } from './helpers.js'

const days = walk100()

describe('100일 수업', () => {
  it('100일이 전부 컴파일되고, 하루는 단어 → 회독 → 정리로 끝난다', () => {
    expect(days).toHaveLength(100)
    for (const { day, atoms } of days) {
      expect(atoms.slice(-3).map((a) => a.type), `${day}일차`).toEqual(['swipe', 'read', 'recap'])
      expect(atoms[0].type, `${day}일차`).toBe('scene-open')
    }
  })

  it('같은 날은 언제 컴파일해도 같은 수업이다 — 이어하기의 전제', () => {
    for (const day of [1, 2, 7, 8, 9, 10, 42, 100]) {
      const plan = { day, checks: {}, history: {} }
      const a = JSON.stringify(compileDay({ day, plan }).atoms)
      const b = JSON.stringify(compileDay({ day, plan }).atoms)
      expect(a, `${day}일차`).toBe(b)
    }
  })

  it('하루 분량이 한쪽으로 쏠리지 않는다 (10~40단계)', () => {
    for (const { day, atoms } of days) {
      expect(atoms.length, `${day}일차`).toBeGreaterThanOrEqual(10)
      expect(atoms.length, `${day}일차`).toBeLessThanOrEqual(40)
    }
  })

  it('2일차(써먹기)는 1일차와 다른 일을 시킨다', () => {
    const d2 = days[1].atoms.map((a) => a.type)
    expect(d2).toContain('recall')
    expect(d2).toContain('quiz-spot')
    expect(d2).toContain('produce')
    expect(days[0].atoms.map((a) => a.type)).not.toContain('quiz-spot')
  })
})

describe('보기 순서', () => {
  const items = course.units.flatMap((u) => u.practice.filter((q) => q.kind === 'choice'))

  it('정답이 한 자리에 몰리지 않는다', () => {
    let first = 0
    let n = 0
    for (const day of [1, 2, 3, 4, 5]) {
      for (const q of items) {
        n += 1
        if (shuffledChoices(q.choices, `${day}||${q.sentence}`)[0] === q.answer) first += 1
      }
    }
    // 자료 그대로면 90%가 첫 자리다
    expect(first / n).toBeGreaterThan(0.35)
    expect(first / n).toBeLessThan(0.6)
  })

  it('같은 열쇠면 같은 순서, 보기는 빠지지 않는다', () => {
    for (const q of items) {
      const a = shuffledChoices(q.choices, `3||${q.sentence}`)
      expect(a).toEqual(shuffledChoices(q.choices, `3||${q.sentence}`))
      expect([...a].sort()).toEqual([...q.choices].sort())
    }
  })

  it('맞다/아니다는 자리를 지킨다', () => {
    expect(shuffledChoices(['맞다', '아니다'], 'x')).toEqual(['맞다', '아니다'])
  })
})

describe('틀린 곳 찾기', () => {
  it('빈칸에 어떤 보기를 끼워도 문장이 깨지지 않는다', () => {
    let n = 0
    for (const u of course.units) {
      for (const q of u.practice) {
        if (q.kind !== 'choice' || !q.sentence?.includes('___')) continue
        for (const c of q.choices) {
          n += 1
          const r = fillBlank(q.sentence, c)
          expect(r.span.length, r.text).toBeGreaterThan(0)
          expect(r.text).not.toMatch(/\s{2}|\s[.,?!]|^\s|\s$|___/)
          expect(r.tokens.join(' ')).toBe(r.text)
        }
      }
    }
    expect(n).toBeGreaterThan(200)
  })

  it('틀린 문장과 맞는 문장이 섞여 나온다', () => {
    const spots = days.flatMap((d) => d.atoms.filter((a) => a.type === 'quiz-spot'))
    const right = spots.filter((a) => a.q.isRight).length
    expect(spots.length).toBe(60)
    expect(right).toBeGreaterThan(15)
    expect(right).toBeLessThan(45)
    for (const a of spots) expect(a.unit.practice.indexOf(a.orig)).toBeGreaterThanOrEqual(0)
  })
})
