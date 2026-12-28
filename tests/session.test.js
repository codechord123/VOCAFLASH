import { describe, expect, it } from 'vitest'
import gate from '../src/data/gate-quiz.json'
import course from '../src/data/grammar-course.json'
import { shuffledChoices } from '../src/lib/choices.js'
import { compileDay } from '../src/lib/compileDay.js'
import { buildDictation, dictable, dictationTokens } from '../src/lib/dictation.js'
import { SPOT_SOFT, fillBank, fillBlank, pickRespeak } from '../src/lib/session.js'
import { SPEAK, walk100 } from './helpers.js'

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
    expect(spots.length).toBe(48) // 열두 유닛 × 넷
    expect(right).toBeGreaterThan(12)
    expect(right).toBeLessThan(36)
    for (const a of spots) expect(a.unit.practice.indexOf(a.orig)).toBeGreaterThanOrEqual(0)
  })
})

describe('듣고 조립하기', () => {
  const dict = days.map((d) => d.atoms.filter((a) => a.type === 'quiz-dictation'))

  it('매일 한 번은 귀로만 푸는 문항이 있다', () => {
    dict.forEach((list, i) => expect(list.length, `${i + 1}일차`).toBeGreaterThanOrEqual(1))
  })

  it('조각으로 문장을 세울 수 있고, 가짜 조각은 정답과 겹치지 않는다', () => {
    for (const { q } of dict.flat()) {
      expect(q.answer).toEqual(dictationTokens(q.text))
      expect(q.bank.slice(0, q.answer.length)).toEqual(q.answer)
      const fakes = q.bank.slice(q.answer.length).map((w) => w.toLowerCase())
      expect(fakes.length, q.text).toBe(3)
      for (const f of fakes) expect(q.answer.map((w) => w.toLowerCase()), q.text).not.toContain(f)
      expect(new Set(fakes).size).toBe(fakes.length)
    }
  })

  it('문장부호를 떼고 첫 글자를 내린다 — I는 그대로', () => {
    expect(dictationTokens("Relax, I'm just kidding! You should go.")).toEqual(
      ['relax', "I'm", 'just', 'kidding', 'you', 'should', 'go']
    )
    expect(dictationTokens('I work here.')).toEqual(['I', 'work', 'here'])
  })

  it('이름·숫자·너무 긴 문장은 쓰지 않는다', () => {
    expect(dictable('I am going to Vienna.')).toBe(false)
    expect(dictable('It costs 20 dollars a day.')).toBe(false)
    expect(dictable('Too short.')).toBe(false)
    expect(dictable('Nobody saw that plot twist coming.')).toBe(true)
  })

  it('헷갈리는 짝이 가짜 조각으로 들어간다', () => {
    const q = buildDictation({ en: 'She was in the car.' }, ['We walked home together.'], 1)
    const fakes = q.bank.slice(q.answer.length)
    expect(fakes.some((w) => ['he', 'is', 'on', 'at', 'a'].includes(w))).toBe(true)
  })
})

describe('매일 한 번은 입 열기', () => {
  it('100일 모두 말하기가 한 번 이상 있다', () => {
    const silent = days.filter((d) => !d.atoms.some((a) => SPEAK.has(a.type))).map((d) => d.day)
    expect(silent).toEqual([])
  })

  it('마무리 날은 두 번 이상 말한다', () => {
    for (const d of days.filter((x) => x.today.kind === 'milestone')) {
      expect(d.atoms.filter((a) => SPEAK.has(a.type)).length, `${d.day}일차`).toBeGreaterThanOrEqual(2)
    }
  })

  it('말할 문장에는 영어와 뜻이 다 있다', () => {
    for (const d of days) {
      for (const a of d.atoms) {
        if (a.type !== 'recite' && a.type !== 'shadow') continue
        expect(a.anchor.en, `${d.day}일차`).toBeTruthy()
        expect(a.anchor.ko, `${d.day}일차 ${a.anchor.en}`).toBeTruthy()
      }
    }
  })

  it('마무리 날은 막혔던 문장을 다시 꺼낸다 — 나중에 해낸 것은 빼고', () => {
    const log = [
      { en: 'A one.', ko: '하나', grade: 'red', day: 4, at: 1 },
      { en: 'B two.', ko: '둘', grade: 'yellow', day: 5, at: 2 },
      { en: 'A one.', ko: '하나', grade: 'green', day: 9, at: 3 }, // 나중에 해냄
      { en: 'C old.', ko: '옛것', grade: 'red', day: 0, at: 0 }, // 지난 사이클
      { en: 'D today.', ko: '오늘', grade: 'red', day: 10, at: 4 }, // 오늘 기록은 안 본다
    ]
    expect(pickRespeak(log, 10)).toEqual([{ en: 'B two.', ko: '둘' }])
    const { atoms } = compileDay({ day: 10, plan: { day: 10 }, speakLog: log })
    const said = atoms.filter((a) => a.type === 'recite')
    expect(said[0].anchor.en).toBe('B two.')
    expect(said.length).toBeGreaterThanOrEqual(2)
  })
})

describe('빈칸 직접 채우기', () => {
  const fills = days.flatMap((d) => d.atoms.filter((a) => a.fill).map((a) => ({ day: d.day, ...a })))

  it('첫날 배우는 문항은 그대로 둘 중 하나 고르기다', () => {
    expect(days[0].atoms.some((a) => a.fill)).toBe(false)
  })

  it('조각으로 정답을 만들 수 있다', () => {
    expect(fills.length).toBeGreaterThan(0)
    for (const a of fills) {
      for (const w of a.fill.answer) expect(a.fill.bank).toContain(w)
      expect(a.fill.bank.length).toBeGreaterThanOrEqual(4)
      expect(new Set(a.fill.bank).size).toBe(a.fill.bank.length)
    }
  })

  it('배운 다음 날에는 어제 고른 문장을 만든다 — 같은 날 찾기에 나온 문장은 빼고', () => {
    const units = new Set()
    for (const { day, atoms } of days) {
      const own = atoms.filter((a) => a.fill && !a.reviewUnit)
      if (!own.length) continue
      units.add(own[0].unit.id)
      expect(own.length, `${day}일차`).toBeGreaterThanOrEqual(2)
      const spotted = atoms.filter((a) => a.type === 'quiz-spot').map((a) => a.orig.sentence)
      for (const a of own) expect(spotted, `${day}일차`).not.toContain(a.q.sentence)
    }
    expect(units.size).toBe(course.units.length)
  })

  const all = [...course.units.flatMap((u) => u.practice), ...Object.values(gate.grammar).flat()]

  it('열두 유닛 모두 조각으로 채우는 문항이 있다', () => {
    for (const u of course.units) {
      expect(u.practice.filter(fillBank).length, u.id).toBeGreaterThanOrEqual(6)
      expect(gate.grammar[u.id].filter(fillBank).length, u.id).toBeGreaterThanOrEqual(1)
    }
  })

  it('상황에 따라 답이 갈리는 문항에는 상황이 한 줄 적혀 있다', () => {
    for (const u of course.units) {
      u.practice.forEach((q, i) => {
        if (SPOT_SOFT.has(`${u.id}:${i}`) && fillBank(q)) expect(q.cue, `${u.id}:${i} ${q.sentence}`).toBeTruthy()
      })
    }
    // 상황은 우리말로만 — 답의 모양을 흘리지 않는다
    for (const q of all) if (q.cue) expect(q.cue).not.toMatch(/[a-z]/i)
  })

  it('또 다른 정답이 될 수 있는 말은 조각에 없다', () => {
    const traps = [
      [/fired last month|invited to the wedding|promoted twice/, ['was']], // was fired도 맞다
      [/^You've been here before/, ['have']],
      [/what time the café|how much a ticket/, ['is']],
      [/^If I ___ rich|^If I ___ you/, ['was']],
      [/just finished the book/, ['had']],
      [/more|than the other/, ['much']],
      [/cold as yesterday/, ['so']],
      [/coffee ___ this street/, ['in']],
      [/you mind turning/, ['Do']],
      [/^The train ___ at 9:30/, ['is', 'left', 'be']],
      [/^The (film|guy) ___/, ['whom']],
    ]
    for (const q of all) {
      const fill = fillBank(q)
      if (!fill) continue
      for (const [re, words] of traps) {
        if (re.test(q.sentence)) for (const w of words) expect(fill.bank, q.sentence).not.toContain(w)
      }
    }
  })

  it('가짜 조각으로는 또 다른 정답이 만들어지지 않는다', () => {
    for (const q of all) {
      if (!fillBank(q)) continue
      // 가짜 조각은 두 보기의 낱말과 겹치지 않아야 한다
      const words = q.choices.flatMap((c) => c.split(' '))
      for (const t of q.tiles) expect(words, q.sentence).not.toContain(t)
    }
  })
})
