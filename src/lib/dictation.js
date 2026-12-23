// 듣고 조립하기 — 소리만 듣고 낱말 조각을 순서대로 눌러 문장을 만든다.
//
// '듣고 고르기'는 세 문장 중 하나를 고르는 일이라 한두 단어만 알아들어도
// 맞는다. 조립은 문장 전체를 낱말 단위로 알아들어야 하고, 섞여 있는 가짜
// 조각(a/the, is/was, can/can't …)은 대충 들은 귀를 정확히 겨눈다 —
// 받아쓰기를 타자 없이, 지하철에서 한 손으로 하는 방법이다.

/** 결정적 셔플 — 같은 날은 같은 문장, 같은 조각이어야 이어하기가 성립한다. */
function seededShuffle(items, seed) {
  const out = [...items]
  let s = seed
  for (let i = out.length - 1; i > 0; i -= 1) {
    s = (s * 9301 + 49297) % 233280
    const j = Math.floor((s / 233280) * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** 귀가 자주 헷갈리는 낱말 묶음 — 가짜 조각은 여기서 먼저 고른다. */
const CONFUSE = [
  ['a', 'the'], ['in', 'on', 'at'], ['is', 'was'], ['are', 'were'],
  ['can', "can't"], ['do', 'did', 'does'], ["don't", "didn't", "doesn't"],
  ['it', "it's"], ['you', 'your'], ['he', 'she'], ['this', 'that'], ['these', 'those'],
  ['will', 'would'], ['have', 'had', 'has'], ['him', 'them'], ['of', 'off'],
  ['then', 'than'], ['and', 'an'], ['I', "I'm"], ['we', "we're"], ['they', "they're"],
  ['go', 'going'], ['my', 'me'], ['for', 'from'], ['what', 'when'], ['just', 'must'],
  ["I'll", "I'd"], ["you're", "you've"], ['want', 'wanted'], ['need', 'needed'],
  ['know', 'knew'], ['think', 'thought'], ['got', 'get'], ['here', 'there'],
]

const MIN_WORDS = 4
const MAX_WORDS = 9
const PLAIN = /^[A-Za-z][A-Za-z'-]*$/

/**
 * 문장을 조각으로 나눈다. 문장부호는 떼고, 문장 첫 글자의 대문자는
 * 내린다 — 대문자 조각 하나가 '내가 첫 번째'라고 알려 주면 안 된다.
 */
export function dictationTokens(text) {
  const out = []
  let atStart = true
  for (const w of String(text).trim().split(/\s+/)) {
    const core = w.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, '')
    if (core) {
      const keep = /^I('|$)/.test(core) // I, I'm, I'll 은 어디서나 대문자다
      out.push(atStart && !keep ? core[0].toLowerCase() + core.slice(1) : core)
    }
    if (core || !atStart) atStart = /[.!?]["'”’)]*$/.test(w)
  }
  return out
}

/** 조립하기에 쓸 만한 문장인가 — 4~9낱말, 숫자·약어·이름 없는 것. */
export function dictable(text) {
  if (!text) return false
  const words = String(text).trim().split(/\s+/)
  if (words.length < MIN_WORDS || words.length > MAX_WORDS) return false
  // 문장 중간의 대문자 낱말(이름·지명)은 조각의 대문자를 내릴 수 없어 뺀다
  const midCaps = words.some(
    (w, i) => i > 0 && /^[A-Z]/.test(w) && !/^I('|\b)/.test(w) && !/[.!?]["'”’)]*$/.test(words[i - 1])
  )
  if (midCaps) return false
  if (/\b(Mr|Mrs|Ms|Dr|St)\./.test(text)) return false
  return dictationTokens(text).every((t) => PLAIN.test(t))
}

const low = (s) => s.toLowerCase()

/**
 * 듣고 조립하기 문항 하나를 만든다.
 *
 * @param target { en, ko, phrase?, meaning? }
 * @param others 가짜 조각을 빌려 올 다른 문장들(영어)
 * @param seed   결정적 선택의 씨앗 — 같은 날은 같은 조각이다
 */
export function buildDictation(target, others, seed) {
  const answer = dictationTokens(target.en)
  const used = new Set(answer.map(low))
  const fakes = []
  const add = (w) => {
    if (!w || used.has(low(w)) || !PLAIN.test(w)) return
    used.add(low(w))
    fakes.push(w)
  }
  // 1) 문장 속 낱말과 헷갈리는 짝 — 많아야 둘
  const pairs = []
  for (const t of answer) {
    const group = CONFUSE.find((g) => g.some((x) => low(x) === low(t)))
    if (group) pairs.push(...group.filter((x) => low(x) !== low(t)))
  }
  for (const w of seededShuffle([...new Set(pairs)], seed)) {
    if (fakes.length >= 2) break
    add(w)
  }
  // 2) 나머지는 다른 문장의 낱말로 채워 셋을 맞춘다
  const borrowed = others.flatMap((s) => dictationTokens(s)).filter((w) => w.length > 1 && /^[a-z]/.test(w))
  for (const w of seededShuffle([...new Set(borrowed)], seed + 3)) {
    if (fakes.length >= 3) break
    add(w)
  }
  return {
    text: target.en,
    ko: target.ko ?? '',
    phrase: target.phrase ?? null,
    meaning: target.meaning ?? null,
    answer,
    bank: [...answer, ...fakes],
  }
}

/** 묶음에서 n개의 문항 원자를 만든다. 쓸 만한 문장이 없으면 빈 배열. */
export function dictationAtoms(pool, day, n, from = null) {
  const usable = pool.filter((x) => dictable(x?.en))
  return seededShuffle(usable, day * 23 + 9)
    .slice(0, n)
    .map((target, i) => ({
      type: 'quiz-dictation',
      from,
      q: buildDictation(
        target,
        pool.filter((x) => x !== target && x?.en).map((x) => x.en),
        day * 31 + i
      ),
    }))
}
