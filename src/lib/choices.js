// 보기 순서 섞기.
//
// 문법 연습 156문항 중 141개, 발견 문답 36개 전부가 정답을 첫 보기로
// 적어 둔 자료였고, 화면은 자료 순서 그대로 그렸다 — 왼쪽 버튼만 누르면
// 다 맞았다. 자료를 손으로 뒤섞는 대신 그릴 때 섞는다. 새 문항을 어떤
// 순서로 적어 넣어도 같은 문제가 다시 생기지 않는다.
//
// 섞는 순서는 열쇠(문항 글 + 날)로 정해진다. 수업을 멈췄다 이어도 같은
// 자리에 같은 보기가 있고, 다른 날에 같은 문항이 돌아오면 자리가 바뀐다 —
// '그 문항은 오른쪽'으로 외워지지 않는다.

function hashText(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function mulberry32(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// 맞다/아니다처럼 자리가 약속인 보기는 그대로 둔다
const FIXED = new Set(['맞다|아니다', '틀린 곳 없음'])

/** 보기를 열쇠에 따라 섞는다. 같은 열쇠면 늘 같은 순서. */
export function shuffledChoices(choices, key) {
  if (!Array.isArray(choices) || choices.length < 2) return choices ?? []
  if (FIXED.has(choices.join('|'))) return choices
  const rand = mulberry32(hashText(String(key)))
  const out = [...choices]
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
