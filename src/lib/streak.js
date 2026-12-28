// 연속 학습일 — 하루하루가 이어지고 있다는 것을 보여 준다.
//
// 공부한 날 = 그날 수업을 마쳤거나, 카드를 다섯 장 넘게 본 날. 앱을 열어
// 카드 한 장 넘긴 것까지 세면 숫자가 거짓이 되고, 수업을 마친 날만 세면
// 단어만 넘긴 바쁜 날이 억울하게 끊긴다.
import { addDays, dayKey } from './srs.js'

const MIN_CARDS = 5
const NAMES = ['일', '월', '화', '수', '목', '금', '토']

/** 공부한 날들의 자정 시각 모음. */
export function studyDays(state) {
  const days = new Set()
  for (const at of Object.values(state.plan?.history ?? {})) days.add(dayKey(at))
  const cards = new Map()
  for (const r of state.reviewLog ?? []) {
    const k = dayKey(r.at)
    if (!cards.has(k)) cards.set(k, new Set())
    cards.get(k).add(r.cardId)
  }
  for (const [k, ids] of cards) if (ids.size >= MIN_CARDS) days.add(k)
  return days
}

/**
 * @returns {{ streak: number, week: {name, done, today}[] }}
 *   streak — 오늘(또는 어제)까지 끊기지 않고 이어진 날 수. 오늘 아직 안 했어도
 *   어제까지의 기록은 살아 있다.
 */
export function weekStreak(state, now = new Date()) {
  const days = studyDays(state)
  const today = dayKey(now)
  let cursor = days.has(today) ? new Date(today) : addDays(now, -1)
  let streak = 0
  while (days.has(dayKey(cursor))) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  // 달력의 한 주가 아니라 최근 7일이다 — 월요일마다 빈 줄로 시작하면
  // 열흘을 이어 온 사람도 처음부터인 것처럼 보인다
  const week = [6, 5, 4, 3, 2, 1, 0].map((ago) => {
    const d = addDays(now, -ago)
    return { name: NAMES[new Date(d).getDay()], done: days.has(dayKey(d)), today: ago === 0 }
  })
  return { streak, week }
}
