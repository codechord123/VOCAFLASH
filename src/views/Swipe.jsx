import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GRADES, applyGrade, progressOf, withProgress } from '../lib/srs.js'
import { topicLabel } from '../lib/topics.js'
import { exprFlip, koToEnClue } from '../lib/clue.js'
import ListenButton from './Listen.jsx'
import Icon from './Icon.jsx'
import { Ask, Next, Screen } from './LessonKit.jsx'
import { useFocusScreen } from '../lib/focus.js'

const HANGUL = /[가-힣]/

// 스와이프 플래시카드.
//
// 요구는 명확했다: "아는 단어 모르는 단어 구분해서 모르는 것만 보고 싶다."
// 그래서 세션 안에서 두 번 돈다.
//
//   1회차 — 카드를 넘기며 아는 것(→)과 모르는 것(←)으로 가른다
//   2회차 — 모르는 것만 다시 돈다. 여기서도 모르면 계속 남는다
//
// 버튼을 누르는 것보다 스와이프가 나은 이유: 판단이 즉각적이고 손이
// 화면을 떠나지 않는다. 200장을 넘기는 일이라 그 차이가 크다.
//
// 입력은 세 가지를 모두 받는다 — 터치(스와이프), 마우스(드래그),
// 키보드(← → 스페이스). 하나만 지원하면 기기가 바뀔 때 못 쓴다.

const THRESHOLD = 90 // 이만큼 끌면 넘긴 것으로 본다
const ROTATE = 0.045 // 끌린 거리에 비례한 기울기
const CONTEXT_MAX = 140 // 이보다 긴 문맥은 카드에 싣지 않는다

// 자동 넘기기 속도(초). 앞면을 보여주는 시간과 뒷면을 보여주는 시간.
// 손을 못 쓰는 상황(지하철에서 서서, 걸으면서)을 위한 재생 모드다.
const SPEEDS = [
  { id: 'slow', label: '느리게', front: 4000, back: 4000 },
  { id: 'normal', label: '보통', front: 2500, back: 3000 },
  { id: 'fast', label: '빠르게', front: 1500, back: 2000 },
]

export default function Swipe({ cards, settings, commit, onExit, via = 'swipe', inLesson = false }) {
  useFocusScreen()
  const [queue, setQueue] = useState(() => cards.map((c) => c.id))
  const [round, setRound] = useState(1)
  const [unknown, setUnknown] = useState(() => [])
  const [knownCount, setKnownCount] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [drag, setDrag] = useState(0)
  const [leaving, setLeaving] = useState(null) // 'known' | 'unknown'
  // 자동 넘기기. 켜면 앞면 → 뒷면 → 다음 카드로 저절로 흘러간다.
  const [auto, setAuto] = useState(false)
  const [speed, setSpeed] = useState('normal')
  const [autoSeen, setAutoSeen] = useState(0)

  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards])
  const card = queue.length > 0 ? byId.get(queue[0]) : null
  // 익숙해진 영화 표현은 뜻 → 표현 방향으로 묻는다
  const flip = exprFlip(card)

  const startX = useRef(null)
  const startY = useRef(null)
  const dragging = useRef(false)
  // 제스처의 방향을 한 번 정하면 끝까지 유지한다.
  // null=미정, 'x'=넘기기, 'y'=스크롤(카드는 반응하지 않음)
  const axis = useRef(null)

  /**
   * 카드 하나를 처리한다.
   *
   * SRS와 연결한다 — 스와이프는 별도 놀이가 아니라 복습의 입력 방식이다.
   * 모름은 박스 1로 되돌리고, 앎은 다음 박스로 올린다. 2회차에서 맞힌
   * 것은 '한 번 틀린 뒤 맞힌 것'이라 HARD로 기록한다. 한 번에 맞힌 것과
   * 같이 취급하면 간격이 너무 빨리 벌어진다.
   */
  // 날아가는 중인 카드는 다시 판정하지 않는다. 180ms 안에 두 번 누르면
  // 같은 카드가 두 번 채점되고, 두 번째 타이머가 다음 카드를 채점 없이
  // 큐에서 빼 버렸다. 상태(leaving)는 다음 렌더까지 안 바뀌므로 ref로 막는다.
  const busy = useRef(false)

  const settle = useCallback(
    (known) => {
      if (!card || busy.current) return
      busy.current = true
      setAuto(false) // 손으로 판정하는 순간 자동은 멈춘다
      const grade = known
        ? round === 1
          ? GRADES.GOOD
          : GRADES.HARD
        : GRADES.AGAIN

      // 진행만 저장한다. 카드 내용은 앱이 갖고 있으므로 다시 쓸 이유가 없고,
      // 내용까지 통째로 저장하면 자료를 손볼 때 진행이 함께 흔들린다.
      // 채점은 저장본의 최신 진행에 대고 한다. 화면의 카드 목록은 이
      // 화면을 연 순간의 사본이라, 2회차에서 그 사본으로 채점하면 1회차의
      // '모름'(박스 1)이 지워지고 박스 4·2주 뒤로 되돌아갔다.
      commit((s) => ({
        ...s,
        progress: {
          ...s.progress,
          [card.id]: progressOf(applyGrade(withProgress(card, s.progress?.[card.id]), grade)),
        },
        reviewLog: [
          ...s.reviewLog,
          {
            at: Date.now(),
            cardId: card.id,
            grade,
            round,
            via,
          },
        ],
      }))

      if (known) setKnownCount((n) => n + 1)
      else setUnknown((u) => [...u, card.id])

      setLeaving(known ? 'known' : 'unknown')
      // 카드가 날아가는 것을 보여준 뒤 큐에서 뺀다. 즉시 바꾸면
      // 무엇을 판정했는지 확인할 틈이 없다.
      window.setTimeout(() => {
        setQueue((q) => q.slice(1))
        setFlipped(false)
        setDrag(0)
        setLeaving(null)
        busy.current = false
      }, 180)
    },
    [card, round, commit, via]
  )

  /**
   * 자동 넘기기.
   *
   * 판정(앎/모름)은 하지 않는다. 손을 못 쓰는 동안 눈으로 훑는 모드라,
   * 자동으로 넘어간 것을 '알았다'로 기록하면 복습 일정이 거짓이 된다.
   * 판정하고 싶으면 언제든 끌어서 넘기면 되고, 그러면 자동은 멈춘다.
   */
  useEffect(() => {
    if (!auto || !card || leaving) return
    const s = SPEEDS.find((x) => x.id === speed) ?? SPEEDS[1]

    if (!flipped) {
      const t = window.setTimeout(() => setFlipped(true), s.front)
      return () => window.clearTimeout(t)
    }
    const t = window.setTimeout(() => {
      setAutoSeen((n) => n + 1)
      setQueue((q) => q.slice(1))
      setFlipped(false)
    }, s.back)
    return () => window.clearTimeout(t)
  }, [auto, card, flipped, leaving, speed])

  // 키보드: ← 모름, → 앎, 스페이스 뒤집기
  useEffect(() => {
    function onKey(e) {
      if (leaving) return
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        settle(false)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        settle(true)
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        setFlipped((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [settle, leaving])

  // ── 포인터 처리 (터치·마우스 공통) ──────────────────────────────
  function onPointerDown(e) {
    if (leaving) return
    dragging.current = true
    axis.current = null
    startX.current = e.clientX
    startY.current = e.clientY
    // 포인터를 잡아두면 세로 스크롤이 막힌다. 방향이 정해진 뒤에만 잡는다.
  }

  function onPointerMove(e) {
    if (!dragging.current || startX.current == null) return
    const dx = e.clientX - startX.current
    const dy = e.clientY - startY.current

    // 방향 결정: 먼저 10px을 넘긴 축이 이긴다. 세로면 카드는 가만히
    // 있고 브라우저가 스크롤한다 — 스크롤하려다 카드가 뒤집히던 문제.
    if (axis.current === null) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return
      axis.current = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (axis.current === 'x') e.currentTarget.setPointerCapture?.(e.pointerId)
    }
    if (axis.current !== 'x') return

    setDrag(dx)
  }

  function onPointerUp(e) {
    if (!dragging.current) return
    dragging.current = false
    const dx = drag
    const movedY = Math.abs((e?.clientY ?? startY.current) - startY.current)
    const wasScroll = axis.current === 'y'
    startX.current = null
    startY.current = null
    axis.current = null

    if (wasScroll) {
      setDrag(0)
      return
    }
    if (Math.abs(dx) >= THRESHOLD) {
      settle(dx > 0)
      return
    }
    // 제자리 탭만 뒤집기로 본다. 세로로 조금이라도 끌었으면 스크롤 의도다.
    if (Math.abs(dx) < 6 && movedY < 6) setFlipped((v) => !v)
    setDrag(0)
  }

  // ── 회차 전환 ───────────────────────────────────────────────────
  const roundDone = queue.length === 0

  function startNextRound() {
    setQueue(unknown)
    setUnknown([])
    setKnownCount(0)
    setRound((r) => r + 1)
    setFlipped(false)
  }

  // 수업 밖에서는 이 화면이 제 머리줄을 갖는다. 수업 안에서는 수업의 것을 쓴다.
  const top = (pct, count) =>
    !inLesson && (
      <header className="lesson__top">
        <button className="iconbtn iconbtn--start" onClick={onExit} aria-label="나가기">
          <Icon name="close" size={25} />
        </button>
        <div className="progress"><div className="progress__bar" style={{ width: `${pct}%` }} /></div>
        <span className="lesson__left">{count}</span>
      </header>
    )

  if (cards.length === 0) {
    return (
      <div className="lesson">
        {top(0, '')}
        <Screen name="카드 없음" foot={<Next onClick={onExit}>돌아가기</Next>}>
          <Ask>넘길 카드가 없어요</Ask>
        </Screen>
      </div>
    )
  }

  if (roundDone) {
    const left = unknown.length
    // 자동으로만 흘려보낸 회차는 판정이 없다. '아는 것 0개'라고 쓰면
    // 아무것도 못 한 것처럼 보이므로 훑은 장수를 대신 보여준다.
    const onlyAuto = knownCount === 0 && left === 0 && autoSeen > 0
    const body = (
      <Screen
        name="카드 결과"
        foot={
          left > 0 ? (
            <>
              <button className="btn btn--ghost" onClick={onExit}>{inLesson ? '이대로 넘어가기' : '그만하기'}</button>
              <Next onClick={startNextRound}>모르는 것 {left}장 다시 보기</Next>
            </>
          ) : (
            <Next onClick={onExit}>{inLesson ? '다음' : '끝내기'}</Next>
          )
        }
      >
        <div className="done">
          <span className="done__badge"><Icon name={left > 0 ? 'rotate' : 'check'} size={38} /></span>
          <h2>{onlyAuto ? `${autoSeen}장을 훑어봤어요` : left > 0 ? `${left}장만 더 보면 돼요` : '다 알게 됐어요'}</h2>
          <p>
            {onlyAuto
              ? '자동으로 넘긴 카드는 복습 기록에 남지 않아요'
              : left > 0
                ? `${knownCount}장은 알고 있었어요`
                : `${cards.length}장을 모두 넘겼어요`}
          </p>
        </div>
      </Screen>
    )
    return inLesson ? body : <div className="lesson">{top(100, '')}{body}</div>
  }

  const total = round === 1 ? cards.length : queue.length + knownCount
  const at = total - queue.length + 1
  const intent = leaving ?? (Math.abs(drag) >= THRESHOLD ? (drag > 0 ? 'known' : 'unknown') : null)
  const englishFront = !HANGUL.test(card.front ?? '')
  const spoken = flip
    ? flipped ? flip.answer : null
    : englishFront ? card.front : flipped && card.back?.meaningKo && !HANGUL.test(card.back.meaningKo) ? card.back.meaningKo : null
  const clue = flip ? flip.clue : koToEnClue(card)
  const front = flip ? flip.front : card.front

  return (
    <div className="deck" data-screen="단어 카드">
      {top(((at - 1) / total) * 100, `${at} / ${total}`)}

      {/* 자동 넘기기 — 앞면 → 뒷면 → 다음 카드로 저절로 흘러간다.
          손을 못 쓰는 상황을 위한 것이라 켜고 끄기가 한 번에 되어야 한다. */}
      <div className="deck__bar">
        <span className="ask__src">
          {inLesson ? `${at} / ${total}` : ''}{round > 1 ? `${inLesson ? ' · ' : ''}다시 보는 중` : ''}
        </span>
        <span className="deck__auto">
          {auto &&
            SPEEDS.map((sp) => (
              <button
                key={sp.id}
                className={`chip chip--tap${speed === sp.id ? ' chip--accent' : ''}`}
                aria-pressed={speed === sp.id}
                onClick={() => setSpeed(sp.id)}
              >
                {sp.label}
              </button>
            ))}
          <button className="chip chip--tap" onClick={() => setAuto((v) => !v)} aria-pressed={auto}>
            {auto ? '자동 멈추기' : '자동 넘기기'}
          </button>
        </span>
      </div>

      <div className="swipe">
        {/* 판정 방향 표시. 끌기 시작하면 어느 쪽으로 가는지 보여야 한다 */}
        <div className={`swipe__hint swipe__hint--left${intent === 'unknown' ? ' is-on' : ''}`}><span>모르겠어요</span></div>
        <div className={`swipe__hint swipe__hint--right${intent === 'known' ? ' is-on' : ''}`}><span>알아요</span></div>

        <article
          className="flashcard swipe__card"
          style={{
            transform: leaving
              ? `translateX(${leaving === 'known' ? 520 : -520}px) rotate(${leaving === 'known' ? 18 : -18}deg)`
              : `translateX(${drag}px) rotate(${drag * ROTATE}deg)`,
            opacity: leaving ? 0 : 1,
            transition: leaving || drag === 0 ? 'transform 180ms var(--ease), opacity 180ms' : 'none',
            touchAction: 'pan-y',
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className="flashcard__in">
            <span className={`chip${card.reviewCount ? '' : ' chip--accent'}`}>{card.reviewCount ? topicLabel(card) : '새 낱말'}</span>
            <div className={`flashcard__front${(front?.length ?? 0) > 60 ? ' is-long' : (front?.length ?? 0) > 18 ? ' is-mid' : ''}`}>{front}</div>
            {card.phonetics && !flip && <div className="hint">{card.phonetics}</div>}
            {/* 뜻 → 영어 카드는 백지 번역이 아니라 뼈대 채우기로 — 첫 글자
                단서가 있어야 몇 초 안에 입이 움직인다 */}
            {!flipped && clue && <p className="clue" style={{ margin: 0 }}>{clue}</p>}
            {flipped && <div className="flashcard__meaning flashcard__back">{flip ? flip.answer : card.back?.meaningKo}</div>}
            {spoken && <ListenButton text={spoken} compact />}

            {flipped ? (
              <div className="flashcard__more flashcard__back">
                {card.back?.definitionEn && <p className="hint" lang="en">{card.back.definitionEn}</p>}
                {(card.synonyms?.length > 0 || card.antonyms?.length > 0) && (
                  <p className="hint">
                    {card.synonyms?.length > 0 && <>비슷한 말 {card.synonyms.join(', ')}</>}
                    {card.synonyms?.length > 0 && card.antonyms?.length > 0 && ' · '}
                    {card.antonyms?.length > 0 && <>반대말 {card.antonyms.join(', ')}</>}
                  </p>
                )}
                {/* 문맥은 짧을 때만 보여준다. 하이라이트의 context는 대사 한
                    줄이 아니라 독백 전체인 경우가 있어서, 그대로 띄우면
                    카드가 원문 뭉치가 된다. */}
                {((card.context && card.context.length <= CONTEXT_MAX) || card.exampleKo || card.back?.nuance) && (
                  <div className="flashcard__context">
                    {card.context && card.context.length <= CONTEXT_MAX && <b lang="en">{card.context}</b>}
                    {card.exampleKo && <span>{card.exampleKo}</span>}
                    {card.back?.nuance && <span>{card.back.nuance}</span>}
                  </div>
                )}
              </div>
            ) : (
              <span className="hint">{flip ? '영어로 말해 보고, 눌러서 확인하세요' : '눌러서 뜻 보기'}</span>
            )}
          </div>
        </article>
      </div>

      {/* 판정 버튼은 화면 아래에 붙어 있는다. 뒷면이 길어도 넘기려고
          스크롤부터 하는 일이 없게. 카드를 좌우로 끌어도 같다. */}
      <div className="two swipe__actions">
        <button className="btn btn--block" onClick={() => settle(false)}>모르겠어요</button>
        <button className="btn btn--primary btn--block" onClick={() => settle(true)}>알아요</button>
      </div>
    </div>
  )
}
