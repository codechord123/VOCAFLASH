// 오늘 넘길 카드 고르기.
//
// 예전에는 '덜 외운 상자부터 20장'이었다. 100일을 돌려 보니 두 가지가
// 무너졌다. 영화 표현이 하루 5개씩 들어오면서 1~3번 상자만으로 20장이
// 차서, 2주 뒤에 다시 봐야 할 4번 상자는 평균 45일 늦게 나왔다. 그리고
// 새 낱말은 일주일 만에 끊겼다 — 100일 중 93일은 새 낱말이 없었다.
//
// 그래서 둘을 나눈다.
//   복습    — 간격에 견주어 많이 늦은 것부터. 하루 간격 카드의 하루 지각과
//             2주 간격 카드의 2주 지각을 같은 무게로 본다. 어느 상자도
//             영영 뒤로 밀리지 않는다.
//   새 낱말 — 하루 몫을 따로 떼어 둔다. 복습이 밀려도 끊기지 않고,
//             복습이 한가해도 쏟아지지 않는다. 다만 많이 밀린 날은 몫을
//             줄인다. 새것을 계속 부으면 밀린 것이 영영 안 빠진다.
import { dayKey, isDue, lateness } from './srs.js'

/** 하루에 새로 만나는 낱말 수의 기본값. 설정에서 바꾼다. */
export const NEW_PER_DAY = 6
/** 하루에 넘기는 카드의 기본 상한(새 낱말 포함). */
export const DAILY_LIMIT = 30

/** 오늘 처음 볼 카드인가. 오답 카드는 한 번 틀린 것이라 '새것'이 아니다. */
export function isNewCard(card) {
  return (card.reviewCount ?? 0) === 0 && card.deck !== 'mistake'
}

// 수업 안에서 따로 채점한 것(표현 소개·오답 되잡기)과 담은 문장은 단어 몫을
// 갉지 않는다
const LESSON = new Set(['session-expr', 'session-warmup', 'line'])

/** 오늘 단어 몫으로 넘긴 카드 수. 같은 카드를 두 번 돌아도 한 장이다. */
export function gradedToday(reviewLog, now = new Date()) {
  const from = dayKey(now)
  const ids = new Set()
  for (const r of reviewLog ?? []) if (r.at >= from && !LESSON.has(r.via)) ids.add(r.cardId)
  return ids.size
}

/** 오늘 처음 만난 낱말 수. 수업이 소개한 영화 표현은 세지 않는다. */
export function introducedToday(cards, now = new Date()) {
  const from = dayKey(now)
  return cards.filter(
    (c) => c.reviewCount === 1 && (c.lastReviewedAt ?? 0) >= from && c.deck !== 'midexp' && c.deck !== 'mistake'
  ).length
}

/**
 * 오늘 남은 몫.
 * @returns {{ cards, fresh, reviews, waiting }}
 *   cards   넘길 순서대로 — 복습 먼저, 새 낱말은 뒤에
 *   waiting 오늘 상한에 걸려 남는 복습 수
 */
export function selectToday(cards, { limit = DAILY_LIMIT, newPerDay = NEW_PER_DAY, graded = 0, now = new Date() } = {}) {
  const left = Math.max(0, limit - graded)
  const due = cards
    .filter((c) => !isNewCard(c) && isDue(c, now))
    // 오답 카드는 한 걸음 앞에 — 어제 틀린 것을 오늘 만나야 한다
    .map((c) => ({ c, w: lateness(c, now) + (c.deck === 'mistake' ? 1 : 0) }))
    .sort((a, b) => b.w - a.w || (b.c.lapseCount ?? 0) - (a.c.lapseCount ?? 0))
    .map((x) => x.c)

  const quota = newQuota({ due: due.length, left, limit, newPerDay })
  const fresh = cards
    .filter(isNewCard)
    .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0) || (a.rank ?? 0) - (b.rank ?? 0))
    .slice(0, Math.min(left, Math.max(0, quota - introducedToday(cards, now))))
  const reviews = due.slice(0, left - fresh.length)

  return { cards: [...reviews, ...fresh], fresh, reviews, waiting: due.length - reviews.length }
}

/** 오늘의 새 낱말 몫. 밀린 만큼 줄이되 0으로 만들지는 않는다. */
export function newQuota({ due, left, limit, newPerDay }) {
  const over = due - (left - newPerDay)
  if (over > limit / 2) return Math.min(newPerDay, 2)
  if (over > 0) return Math.min(newPerDay, 3)
  return newPerDay
}

/**
 * 단어 고르는 규칙이 바뀌면서예전 기본값을 한 번만 올린다.
 * 직접 바꿔 둔 상한은 건드리지 않는다. 단어장은 켠다 — 꺼 둔 이유가
 * '한꺼번에 밀려서'였고, 이제 하루 몫만 나온다. 끄고 싶으면 설정에서 끈다.
 */
export function upgradeVocabRule(settings) {
  if (!settings) return {}
  if (settings.vocabRule === 2) return settings
  return {
    ...settings,
    vocabRule: 2,
    dailyLimit: !settings.dailyLimit || settings.dailyLimit === 20 ? DAILY_LIMIT : settings.dailyLimit,
    activeDecks: { ...settings.activeDecks, b2: true },
  }
}
