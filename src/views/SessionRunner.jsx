import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import Swipe from './Swipe.jsx'
import { ProduceLadder, TrafficLight } from './Speak.jsx'
import ListenButton from './Listen.jsx'
import { Compare, RecordButton, useRecording } from './Record.jsx'
import Icon from './Icon.jsx'
import { Ask, Next, Picks, Plays, Result, Say, Screen } from './LessonKit.jsx'
import { canSpeak } from '../lib/tts.js'
import grammarCourse from '../data/grammar-course.json'
import unitQuizData from '../data/curriculum/unit-quiz.json'
import gateData from '../data/gate-quiz.json'

// 구문 관문 문항을 quizId로 바로 찾기 위한 평탄 목록
const GATE_SYNTAX_ALL = Object.values(gateData.syntax).flat()
import { applyGrade, withProgress } from '../lib/srs.js'
import { gradedToday } from '../lib/today.js'
import { cardsFromMidExpressions } from '../lib/deck.js'
import { addUnitCards } from '../lib/unitCards.js'
import { PLAN_DAYS, chapterLabel, completeDay, dayMood, dayTitle, itemDone, unitLabel } from '../lib/plan.js'
import { CHAPTER_WORDS, REWINDABLE, advanceSession, endSession, fillBlank, pauseSession, readSecs, remainingSecs, rewindSession } from '../lib/session.js'
import { weekStreak } from '../lib/streak.js'
import { compileDay } from '../lib/compileDay.js'
import { addMistakeCards, cardsFromGrammarWrong, cardsFromQuizWrong, cardsFromSpeakWrong } from '../lib/mistakes.js'
import { UNIT_INTERVALS, UNIT_STAGES, applyUnitReview } from '../lib/unitSrs.js'
import { exprFlip, firstLetters, koToEnClue } from '../lib/clue.js'
import { candoEvidence } from '../lib/cando.js'
import { shuffledChoices } from '../lib/choices.js'

// 수업 진행기. 컴파일된 원자 수열을 한 화면씩 통과시킨다.
//
// 학습자가 하는 일은 답하고 다음을 누르는 것뿐이다. 무엇을 볼지,
// 어떤 순서로 볼지는 세션이 정한다 — 길 안내가 아니라 수업이다.
//
// 진행 위치는 저장본에 있다(plan.session.idx). 지하철에서 닫아도
// 다시 열면 그 원자에서 이어진다.

export default function SessionRunner({ state, cards = [], dueCards, settings, commit, onGuide }) {
  const session = state.plan?.session
  const day = session?.day ?? state.plan?.day ?? 1

  // 오답 워밍업 카드는 수업을 시작한 순간의 due에서 뽑고, 그 id를 세션에
  // 저장한다. 이 화면은 잠시 멈춤·설정·읽기 왕복·새로고침마다 새로 열리는데,
  // 그때마다 due에서 다시 뽑으면 이미 채점한 카드가 빠져 목록이 짧아지고,
  // 저장된 위치(idx)가 문항 몇 개를 소리 없이 건너뛰었다. 자정을 넘기면
  // 반대로 목록이 길어져 푼 문항을 또 풀었다.
  const savedWarmups = session?.warmupIds ?? null
  const warmupKey = savedWarmups ? savedWarmups.join('|') : ''

  const compiled = useMemo(
    () =>
      compileDay({
        day,
        plan: state.plan,
        speakLog: state.speakLog ?? [],
        mistakeDue: savedWarmups
          ? savedWarmups.map((id) => state.cards.find((c) => c.id === id)).filter(Boolean)
          : dueCards.filter((c) => c.deck === 'mistake'),
      }),
    // 날과 워밍업 목록이 같으면 다시 컴파일하지 않는다 — 이어하기의 전제다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [day, warmupKey]
  )

  // 처음 연 수업이면 워밍업 목록을 세션에 고정한다
  useEffect(() => {
    if (!session || session.warmupIds) return
    const ids = compiled.atoms.filter((a) => a.type === 'warmup').map((a) => a.card.id)
    commit((s) =>
      s.plan?.session && !s.plan.session.warmupIds
        ? { ...s, plan: { ...s.plan, session: { ...s.plan.session, warmupIds: ids } } }
        : s
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.warmupIds, compiled])

  const { today } = compiled
  // 틀린 문항은 단어(스와이프) 직전에 다시 나온다 — 재도전 목록은 세션에
  // 저장되므로 중간에 닫아도 같은 자리로 복원된다.
  const base = compiled.atoms
  const swipeIdx = base.findIndex((a) => a.type === 'swipe')
  const atoms = [
    ...base.slice(0, swipeIdx),
    ...(session?.retries ?? []).map((i) => ({ ...base[i], retry: true, baseIdx: i })),
    ...base.slice(swipeIdx),
  ]
  const idx = Math.min(session?.idx ?? 0, atoms.length - 1)
  const atom = atoms[idx]
  const progress = ((idx + 1) / atoms.length) * 100
  // 앞 원자가 읽을거리일 때만 뒤로 갈 수 있다 — 문항으로 돌아가면 채점이 겹친다
  const canRewind = idx > 0 && REWINDABLE.has(atoms[idx - 1]?.type) && !atoms[idx - 1]?.retry
  // 남은 시간 어림 — dueCards는 오늘 이미 넘긴 장수를 뺀 나머지다
  const minsLeft = Math.max(1, Math.round(remainingSecs(atoms, idx, { swipeCards: dueCards.length }) / 60))

  // 이 화면에 머문 시간 — 수업 끝에 '걸린 시간'으로 모은다
  const openedAt = useRef(Date.now())
  useEffect(() => {
    openedAt.current = Date.now()
  }, [idx])

  function next({ extraSecs = 0, ...opts } = {}) {
    opts.secs = (Date.now() - openedAt.current) / 1000 + extraSecs
    // 문항을 틀리면 그 문항이 뒤에 다시 줄을 선다. 재도전에서 또 틀려도
    // 다시 줄을 선다 — 맞혀야 하루가 닫힌다.
    const isQuiz =
      atom.type === 'quiz-choice' || atom.type === 'quiz-order' || atom.type === 'quiz-listen' || atom.type === 'quiz-spot' ||
      atom.type === 'quiz-dictation'
    if (opts.correct === false && isQuiz) {
      const baseIdx = atom.retry ? atom.baseIdx : idx < swipeIdx ? idx : null
      if (baseIdx != null) opts = { ...opts, retryIdx: baseIdx }
    }
    // 재도전 회차는 정답률·콤보·오답 카드·유닛 판정에 다시 싣지 않는다 —
    // 첫 시도의 판정이 이미 실렸다. 틀린 뒤 맞힌 것까지 세면 정답률이
    // 실제보다 낮게 나온다.
    if (atom.retry) opts = { ...opts, correct: null, wrongRef: null, reviewUnit: null }
    commit((s) => advanceSession(s, opts))
    window.scrollTo({ top: 0 })
  }

  /** 워밍업 카드 채점 — 스와이프와 같은 규칙으로 진짜 SRS에 반영한다. */
  function gradeWarmup(card, grade, via = 'session-warmup') {
    commit((s) => ({
      ...s,
      progress: {
        ...s.progress,
        [card.id]: (({ box, dueAt, reviewCount, lapseCount, lastReviewedAt }) => ({
          box, dueAt, reviewCount, lapseCount, lastReviewedAt,
        }))(applyGrade(withProgress(card, s.progress?.[card.id]), grade)),
      },
      reviewLog: [
        ...s.reviewLog,
        { at: Date.now(), cardId: card.id, grade, round: 1, via },
      ],
    }))
  }

  /** 정리 — 오답을 카드로 회수하고, 복습 유닛의 승급·강등을 반영하고, 하루를 닫는다. */
  function finishDay() {
    commit((s) => {
      const sess = s.plan?.session
      const wrong = sess?.wrong ?? []
      const gWrong = wrong
        .filter((w) => w.source === 'grammar')
        .map((w) => {
          const u = grammarCourse.units.find((x) => x.id === w.unitId)
          if (!u) return null
          // 관문 문항은 연습 목록에 없다 — 전용 풀에서 id로 찾는다
          const q =
            w.qIndex >= 0
              ? u.practice[w.qIndex]
              : gateData.grammar[w.unitId]?.find((x) => x.id === w.gateId)
          return q ? { u, q } : null
        })
        .filter(Boolean)
      // 구문 오답은 유닛별로 묶는다 — 복습 문항은 오늘 유닛이 아닐 수 있다
      const sWrongByUnit = new Map()
      for (const w of wrong.filter((x) => x.source === 'syntax')) {
        const q =
          unitQuizData.quizzes.find((x) => x.quizId === w.quizId) ??
          GATE_SYNTAX_ALL.find((x) => x.quizId === w.quizId)
        if (!q) continue
        // 유형마다 카드가 되는 모양이 다르다 — 틀린 그 일을 그대로
        // 다시 시키는 형태로 앞뒷면을 고른다.
        let item
        if (q.type === 'truefalse') {
          item = { kind: 'blank', en: q.prompt, answer: q.isCorrect ? '맞다' : '아니다', ko: q.explanation ?? '' }
        } else if (q.type === 'arrange' || q.type === 'koToEn') {
          item = { kind: 'order', en: q.answer.map((i) => q.chunks[i]).join(' '), ko: q.prompt }
        } else if (q.type === 'anchorRestore') {
          item = { kind: 'order', en: q.blanks.join(' · '), ko: q.text }
        } else {
          item = { kind: 'blank', en: q.prompt, answer: q.options[q.answerIndex], ko: q.explanation ?? '' }
        }
        if (!sWrongByUnit.has(q.unitId)) sWrongByUnit.set(q.unitId, [])
        sWrongByUnit.get(q.unitId).push(item)
      }

      let next = s
      for (const { u, q } of gWrong) next = addMistakeCards(next, cardsFromGrammarWrong(u, [q]))
      for (const [unitId, items] of sWrongByUnit) {
        next = addMistakeCards(next, cardsFromQuizWrong(items, { work: unitLabel(unitId) }))
      }
      // 말하기 자평 — 🔴는 카드가 되어 돌아오고, 전부 기록으로 남는다
      const speak = sess?.speak ?? []
      if (speak.length) {
        next = addMistakeCards(
          next,
          cardsFromSpeakWrong(speak.filter((x) => x.grade === 'red'))
        )
        const stamped = speak.map((x) => ({ ...x, day, at: Date.now() }))
        next = { ...next, speakLog: [...(next.speakLog ?? []), ...stamped].slice(-300) }
      }
      // 오늘의 콜드 오픈 대사를 수집첩에 넣는다 — 100일이면 100줄의 필름
      const sceneAtom = compiled.atoms.find((a) => a.type === 'scene-open')
      if (sceneAtom) {
        const q = { day, en: sceneAtom.scene.en, ko: sceneAtom.scene.ko, speaker: sceneAtom.scene.speaker ?? null }
        next = {
          ...next,
          plan: {
            ...next.plan,
            quotes: [...(next.plan?.quotes ?? []).filter((x) => x.day !== day), q].slice(-100),
          },
        }
      }
      // 관문 시험 날은 성적을 관문 기록에 남긴다 — 성장 그래프의 재료다
      if (today.kind === 'test') {
        const rv = Object.values(sess?.review ?? {})
        const right = rv.reduce((n, r) => n + r.right, 0)
        const total = rv.reduce((n, r) => n + r.total, 0)
        next = {
          ...next,
          plan: {
            ...next.plan,
            gates: {
              ...(next.plan?.gates ?? {}),
              [String(day)]: { day, cycle: today.cycle, right, total, at: Date.now() },
            },
          },
        }
      }
      // 복습 유닛 판정 — 전부 맞으면 간격이 넓어지고, 틀리면 내일 다시
      next = {
        ...next,
        plan: {
          ...next.plan,
          unitSrs: applyUnitReview(next.plan?.unitSrs, sess?.review, day),
        },
      }
      // 구문 유닛을 졸업하는 날이면 그 유닛의 복습 카드(어휘·패턴·함정)를
      // 넣는다. 예전에는 구문 탭 퀴즈에서만 들어와서, 수업만 따라가면
      // 유닛을 끝내도 카드가 한 장도 생기지 않았다.
      const row = PLAN_DAYS[day - 1]
      if (row?.graduates && row.unit?.kind === 'syntax') {
        const fronts = new Set(cards.map((c) => (c.front ?? '').trim().toLowerCase()))
        next = addUnitCards(next, row.unit.id, fronts)
      }
      return completeDay(endSession(next))
    })
    window.scrollTo({ top: 0 })
  }

  return (
    <div className="lesson">
      <header className="lesson__top">
        <button
          className="iconbtn iconbtn--start"
          onClick={() => commit((s) => pauseSession(s))}
          aria-label="나가기 — 하던 자리는 저장돼요"
        >
          <Icon name="close" size={25} />
        </button>
        <div className="progress" role="progressbar" aria-label="수업 진행" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress__bar" style={{ width: `${progress}%` }} />
        </div>
        <span className="lesson__left" aria-label={`약 ${minsLeft}분 남음`}>{minsLeft}분</span>
        {canRewind && (
          <button
            className="iconbtn iconbtn--end"
            onClick={() => {
              commit((s) => rewindSession(s))
              window.scrollTo({ top: 0 })
            }}
            aria-label="이전 화면"
          >
            <Icon name="undo" size={22} />
          </button>
        )}
      </header>

      <Atom
        key={idx}
        atom={atom}
        today={today}
        state={state}
        dueCards={dueCards}
        settings={settings}
        commit={commit}
        onGuide={onGuide}
        onNext={next}
        onGrade={gradeWarmup}
        onFinish={finishDay}
        session={session}
      />
    </div>
  )
}

function Atom({ atom, today, state, dueCards, settings, commit, onGuide, onNext, onGrade, onFinish, session }) {
  const combo = session?.combo ?? 0
  switch (atom.type) {
    case 'scene-open':
      return <SceneOpen atom={atom} onNext={onNext} />
    case 'expr':
      return <ExprAtom atom={atom} progress={state.progress} onGrade={onGrade} onNext={onNext} />
    case 'warmup':
      return <Warmup card={atom.card} onGrade={onGrade} onNext={onNext} />
    case 'review-head':
      return <ReviewHead review={atom.review} unitSrs={state.plan?.unitSrs} onNext={onNext} />
    case 'test-head':
      return (
        <Head name="관문 시험" title={`${atom.count}문제를 풀어 볼게요`} button="시험 시작하기" onNext={onNext}>
          지금까지 배운 것이 섞여 나와요. 어느 문법을 써야 하는지 고르는 것까지가 시험이라, 힌트는 없어요.
          틀린 것은 오답 노트에 담아 둘게요.
        </Head>
      )
    case 'fluency-head':
      return (
        <Head name="빠르게 쓰는 날" title="오늘은 새로 배우는 게 없어요" onNext={onNext}>
          아는 것을 빠르고 매끄럽게 만드는 날이에요. 듣고 따라 말한 다음, 이미 읽은{' '}
          {chapterLabel(today.chapter)}장을 사전 없이 다시 읽어요.
        </Head>
      )
    case 'produce-head':
      return (
        <Head name="말하기" title="오늘은 입으로 꺼내는 날이에요" onNext={onNext}>
          열흘 동안 배운 것을 말로 해 볼게요. 답을 보기 전에 꼭 소리 내어 말해 보세요. 보고 나서 말하면
          연습이 안 돼요.
        </Head>
      )
    case 'milestone-head':
      return (
        <Head name="열흘 마무리" title="지난 열흘을 정리할게요" onNext={onNext}>
          틀렸던 것을 다시 풀고, 아직 덜 익은 것을 다져요.
          {atom.weakIds.length > 0 && <> 오늘 다질 것은 {atom.weakIds.map(shortUnit).join(', ')}이에요.</>}
          {atom.respeak > 0 && <> 말하다 막힌 문장 {atom.respeak}개도 다시 꺼내요.</>}
        </Head>
      )
    case 'anchor':
      return <Anchor anchor={atom.anchor} onNext={onNext} />
    case 'rule':
      return <Rule atom={atom} onNext={onNext} />
    case 'recall':
      return <Recall atom={atom} onNext={onNext} />
    case 'points':
      return <Points points={atom.points} onNext={onNext} />
    case 'example':
      return <Example example={atom.example} onNext={onNext} />
    case 'quiz-choice':
      if (atom.fill) return <QuizFill atom={atom} day={today.day} combo={combo} onNext={onNext} />
      return <QuizChoice atom={atom} day={today.day} combo={combo} onNext={onNext} />
    case 'quiz-spot':
      return <SpotQuiz atom={atom} combo={combo} onNext={onNext} />
    case 'quiz-listen':
      return <ListenQuiz atom={atom} combo={combo} onNext={onNext} />
    case 'quiz-dictation':
      return <Dictation atom={atom} day={today.day} combo={combo} onNext={onNext} />
    case 'quiz-order':
      return <QuizOrder atom={atom} combo={combo} onNext={onNext} />
    case 'produce':
      return (
        <ProduceLadder
          task={atom.task}
          Frame={Screen}
          onGraded={(grade) =>
            onNext({ speak: { kind: 'produce', en: atom.task.model, ko: atom.task.ko ?? atom.task.situation, grade } })
          }
        />
      )
    case 'recite':
      return <Recite anchor={atom.anchor} title={atom.title} onNext={onNext} />
    case 'shadow':
      return <Shadow anchor={atom.anchor} quick={Boolean(atom.quick)} onNext={onNext} />
    case 'swipe':
      return <SwipeAtom dueCards={dueCards} settings={settings} commit={commit} state={state} onNext={onNext} />
    case 'read':
      return <ReadAtom atom={atom} today={today} state={state} onGuide={onGuide} onNext={onNext} />
    case 'cando':
      return <CandoCheck atom={atom} state={state} commit={commit} onNext={onNext} />
    case 'recap':
      return <Recap today={today} state={state} session={session} onFinish={onFinish} />
    default:
      return null
  }
}

/** '문법 5 · 제목'에서 앞부분만 — 꼬리표는 짧아야 한다. */
const shortUnit = (id) => unitLabel(id).split(' · ')[0]

const sourceLine = (x) =>
  ['Before Sunrise', x.chapter && `${chapterLabel(x.chapter)}장`, x.speaker].filter(Boolean).join(' · ')

/** 안내 화면 — 이제 무엇을 왜 하는지. */
function Head({ name, title, button = '시작하기', children, onNext }) {
  return (
    <Screen name={name} chip={name} foot={<Next onClick={() => onNext()}>{button}</Next>}>
      <Ask>{title}</Ask>
      <p className="say__ko">{children}</p>
    </Screen>
  )
}

/** 첫 화면 — 오늘 읽을 장의 대사 한 줄. 수업은 영화에서 시작한다. */
function SceneOpen({ atom, onNext }) {
  const { scene } = atom
  return (
    <Screen name="오늘의 장면" chip="오늘의 장면" foot={<Next onClick={() => onNext()}>시작하기</Next>}>
      <p className="ask__src">{sourceLine({ chapter: atom.chapter, speaker: scene.speaker })}</p>
      <Say en={scene.en} />
      <p className="say__ko">{scene.ko}</p>
      <Plays text={scene.en} />
    </Screen>
  )
}

/**
 * 오늘의 영화 표현 — 하루 5개를 새로 들인다.
 * 상황을 보고 뜻을 먼저 떠올린 뒤 펼친다(인출 먼저). 고른 것이 그대로
 * 첫 복습 판정이 되어 단어 복습에 돌아온다. 처음 보는 것을 몰랐다고
 * 틀린 것은 아니라 정답률·연속 정답에는 넣지 않는다.
 */
function ExprAtom({ atom, progress, onGrade, onNext }) {
  const { expr, n, of } = atom
  const [open, setOpen] = useState(false)
  const card = useMemo(() => {
    const c = cardsFromMidExpressions([expr])[0]
    return withProgress(c, progress?.[c.id])
    // 이 원자에 들어선 순간의 진행으로 고정한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expr])
  // 익숙해진 표현(상자 3 이상)은 뜻을 먼저 보이고 영어를 꺼내게 한다
  const flip = exprFlip(card)
  const grade = (g) => {
    onGrade(card, g, 'session-expr')
    onNext()
  }
  return (
    <Screen
      name={flip ? '영화 표현 — 뜻 보고 말하기' : '영화 표현'}
      chip={`영화 표현 ${n}/${of}`}
      foot={
        open ? (
          <div className="two">
            <button className="btn btn--block" onClick={() => grade('AGAIN')}>몰랐어요</button>
            <button className="btn btn--primary btn--block" onClick={() => grade('GOOD')}>알았어요</button>
          </div>
        ) : (
          <Next onClick={() => setOpen(true)}>{flip ? '말해 봤어요 — 표현 보기' : '뜻 보기'}</Next>
        )
      }
    >
      {flip && !open ? (
        <>
          <Ask>{expr.meaning}</Ask>
          <p className="clue">{flip.clue}</p>
        </>
      ) : (
        <Say en={expr.phrase} />
      )}
      {open && <p className="ask ask--mid">{expr.meaning}</p>}
      {expr.situation && <p className="ask__sub">{expr.situation}</p>}
      {(!flip || open) && <Plays text={expr.phrase} autoPlay={Boolean(flip && open)} slow={false} />}
      {open && expr.example && (
        <div className="box wide" style={{ display: 'flex', gap: 'var(--s2)', alignItems: 'flex-start' }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b lang="en" style={{ fontWeight: 600 }}>{expr.example}</b>
            {expr.translation && <span style={{ display: 'block', marginTop: 4 }}>{expr.translation}</span>}
          </span>
          <ListenButton text={expr.example} compact />
        </div>
      )}
    </Screen>
  )
}

/** 오답 되잡기 — 어제 틀린 것을 오늘의 첫머리에서 다시 만난다. */
function Warmup({ card, onGrade, onNext }) {
  const [open, setOpen] = useState(false)
  const clue = koToEnClue(card)
  const grade = (g) => {
    onGrade(card, g)
    onNext()
  }
  return (
    <Screen
      name="틀렸던 것 다시"
      chip="틀렸던 것 다시"
      foot={
        open ? (
          <div className="two">
            <button className="btn btn--block" onClick={() => grade('AGAIN')}>아직 헷갈려요</button>
            <button className="btn btn--primary btn--block" onClick={() => grade('GOOD')}>이제 알아요</button>
          </div>
        ) : (
          <Next onClick={() => setOpen(true)}>답 보기</Next>
        )
      }
    >
      <Ask>{card.front}</Ask>
      {/* 한→영 문장 카드는 뼈대 힌트로 단서 회상을 시킨다 */}
      {!open && clue && <p className="clue">{clue}</p>}
      {!open && <p className="ask__sub">답을 먼저 떠올려 보세요</p>}
      {open && (
        <>
          <p className="say say--mid"><mark>{card.back?.meaningKo}</mark></p>
          {card.back?.nuance && <div className="box wide">{card.back.nuance}</div>}
        </>
      )}
    </Screen>
  )
}

/** 누적 복습 안내 — 어떤 유닛이 왜 돌아왔는지. */
function ReviewHead({ review, unitSrs, onNext }) {
  return (
    <Screen name="돌아온 유닛" chip="복습" foot={<Next onClick={() => onNext()}>시작하기</Next>}>
      <Ask>전에 배운 것이 돌아왔어요</Ask>
      <p className="say__ko">다 맞히면 다음에는 더 나중에 만나고, 틀리면 내일 다시 나와요.</p>
      <div className="boxes wide">
        {review.map((r) => (
          <div className="line-box" key={r.unitId}>
            <span>{unitLabel(r.unitId)}</span>
            <span style={{ whiteSpace: 'nowrap' }}>{r.items.length}문제 · {UNIT_STAGES[unitSrs?.[r.unitId]?.srs ?? 2]}</span>
          </div>
        ))}
      </div>
    </Screen>
  )
}

function Anchor({ anchor, onNext }) {
  return (
    <Screen name="오늘의 대사" foot={<Next onClick={() => onNext()} />}>
      <p className="ask__src">{sourceLine(anchor)}</p>
      <Say en={anchor.en} />
      <p className="say__ko">{anchor.ko}</p>
      <Plays text={anchor.en} />
      {anchor.sceneNote && (
        <div className="box wide"><span className="box__title">어떤 장면이냐면</span>{anchor.sceneNote}</div>
      )}
    </Screen>
  )
}

function Rule({ atom, onNext }) {
  const chip = atom.trap ? '주의할 점' : atom.accent ? '핵심 규칙' : '새로 배우기'
  return (
    <Screen name={atom.trap ? '주의할 점' : atom.title} chip={chip} foot={<Next onClick={() => onNext()} />}>
      {atom.accent ? (
        <Ask>{atom.body}</Ask>
      ) : (
        <>
          <Ask>{atom.title}</Ask>
          <p className="say__ko">{atom.body}</p>
        </>
      )}
    </Screen>
  )
}

/**
 * 규칙 떠올리기 — 2일차의 첫 화면. 어제 규칙을 다시 읽혀 주지 않고
 * 먼저 스스로 꺼내게 한다. 꺼내 본 뒤에 펼쳐서 맞춰 본다.
 */
function Recall({ atom, onNext }) {
  const [open, setOpen] = useState(false)
  return (
    <Screen
      name="어제 규칙 떠올리기"
      chip="어제 배운 것"
      foot={open ? <Next onClick={() => onNext()}>이제 써먹기</Next> : <Next onClick={() => setOpen(true)}>떠올려 봤어요</Next>}
    >
      <Ask>{atom.title}</Ask>
      {!open && (
        <p className="say__ko">
          {atom.goal}. 둘을 어떻게 갈라 쓰는지 한 문장으로 소리 내어 말해 보세요. 예문까지 떠올리면 더 좋아요.
        </p>
      )}
      {open && (
        <div className="boxes wide">
          <div className="box box--accent"><span className="box__title">규칙</span>{atom.rule}</div>
          {(atom.points ?? []).map((p, i) => <PointBox key={i} text={p} />)}
        </div>
      )}
    </Screen>
  )
}

/** 'I work here. — 늘 하는 일' 꼴이면 문장과 설명을 나눠 보인다. */
function PointBox({ text }) {
  const at = text.indexOf(' — ')
  if (at < 0) return <div className="box">{text}</div>
  return (
    <div className="box">
      <span className="box__title" style={{ fontSize: 17, fontWeight: 600 }}>{text.slice(0, at)}</span>
      {text.slice(at + 3)}
    </div>
  )
}

function Points({ points, onNext }) {
  return (
    <Screen name="나란히 보기" chip="나란히 보기" foot={<Next onClick={() => onNext()} />}>
      <Ask>이렇게 갈라 써요</Ask>
      <div className="boxes wide">{points.map((p, i) => <PointBox key={i} text={p} />)}</div>
    </Screen>
  )
}

function Example({ example, onNext }) {
  return (
    <Screen name="예문" foot={<Next onClick={() => onNext()} />}>
      <p className="ask__src">{example.from ?? '예문'}</p>
      <Say en={example.en} note={example.note} />
      <p className="say__ko">{example.ko}</p>
      <Plays text={example.en} />
      {example.note && <div className="box wide"><span className="box__title">왜 이렇게 말할까요?</span>{example.note}</div>}
    </Screen>
  )
}

/** 문법·구문 문항의 오답 참조 — 정리에서 카드로 만든다. */
function wrongRefOf(atom, q) {
  if (atom.source === 'grammar') {
    return {
      source: 'grammar',
      unitId: atom.unit.id,
      // 틀린 곳 찾기는 원래 빈칸 문항을 카드로 만든다
      qIndex: atom.unit.practice.indexOf(atom.orig ?? q),
      gateId: q.id ?? null, // 관문 문항은 연습 목록 밖에 있다
    }
  }
  return atom.source === 'syntax' ? { source: 'syntax', quizId: q.quizId } : null // 먼저 맞혀 보기는 카드가 되지 않는다
}

// 꼬리표 앞의 '치환 — '은 문제를 만드는 사람의 말이라 뺀다
const tagOf = (label) => label.replace(/^치환 — /, '')
// 시험에서는 어느 유닛의 문항인지 꼬리표를 달지 않는다
const reviewChip = (atom) => (atom.reviewUnit && !atom.blind ? `복습 · ${shortUnit(atom.reviewUnit)}` : null)

/**
 * 틀린 곳 찾기 — 문장 속 틀린 낱말을 누르거나, 없으면 '틀린 곳 없어요'.
 * 어디가 틀렸는지까지 짚어야 맞는다. 답한 뒤에 고친 문장과 이 문항의
 * 꼬리표(상황·규칙 이름)를 보여 준다 — 먼저 보이면 답을 알려 주는 셈이다.
 */
function SpotQuiz({ atom, combo = 0, onNext }) {
  const { q } = atom
  const [picked, setPicked] = useState(null) // 낱말 번호 | 'none'
  const done = picked !== null
  const correct = done && (q.isRight ? picked === 'none' : picked !== 'none' && q.span.includes(picked))
  const fixedWords = q.fixed.split(' ')
  return (
    <Screen
      name="틀린 곳 찾기"
      chip="틀린 곳 찾기"
      retry={atom.retry}
      result={done}
      foot={
        !done ? (
          <button className="btn btn--block" onClick={() => setPicked('none')}>틀린 곳 없어요</button>
        ) : (
          <Result
            correct={correct}
            combo={combo}
            title={correct ? undefined : q.isRight ? '맞는 문장이었어요' : '틀린 곳은 여기예요'}
            onNext={() => onNext({ correct, wrongRef: correct ? null : { source: 'grammar', unitId: atom.unit.id, qIndex: atom.unit.practice.indexOf(atom.orig), gateId: null } })}
          >
            {!q.isRight && (
              <p className="say say--mid" lang="en">
                {fixedWords.map((w, i) => (
                  <span key={i}>{i > 0 && ' '}{q.fixedSpan.includes(i) ? <mark className="spot__fix">{w}</mark> : w}</span>
                ))}
              </p>
            )}
            <p>{q.label && <b>{tagOf(q.label)} · </b>}{q.why}</p>
          </Result>
        )
      }
    >
      <p className="ask__sub">틀린 낱말이 있으면 눌러 보세요</p>
      <p className="read spot__line" lang="en">
        {q.tokens.map((t, i) => {
          const cls = !done ? '' : q.span.includes(i) ? ' is-wrong-word' : picked === i ? ' is-picked-miss' : ''
          return (
            <button key={i} className={`spot__word${cls}`} disabled={done} onClick={() => setPicked(i)}>{t}</button>
          )
        })}
      </p>
    </Screen>
  )
}

/**
 * 듣고 고르기 — 화면에 문장은 없고 소리만. 들어간 순간 한 번 읽어 주고,
 * 몇 번이든 다시 들을 수 있다. 고르고 나면 무슨 뜻이었는지 보여 준다.
 */
function ListenQuiz({ atom, combo = 0, onNext }) {
  const { q } = atom
  const [picked, setPicked] = useState(null)
  const correct = picked !== null && picked === q.answer
  return (
    <Screen
      name="듣고 고르기"
      chip="듣고 고르기"
      retry={atom.retry}
      result={picked !== null}
      foot={
        <>
          <Picks choices={q.choices} answer={q.answer} picked={picked} onPick={setPicked} lang="en" />
          {picked !== null && (
            <Result correct={correct} combo={combo} onNext={() => onNext({ correct })}>
              {q.ko && <p>{q.ko}</p>}
            </Result>
          )}
        </>
      }
    >
      <Ask>어떤 문장이 들리나요?</Ask>
      <Plays text={q.en} autoPlay label="다시 듣기" />
    </Screen>
  )
}

/** 눌러서 채우는 자리 — 누른 순서대로 쌓이고, 다시 누르면 빠진다. */
function Slot({ words, onRemove, checked, empty }) {
  const cls = checked ? (checked.correct ? 'is-right' : 'is-wrong') : 'is-picked'
  return (
    <div className="quiz__slot">
      {words.length === 0 ? (
        <span className="hint">{empty}</span>
      ) : (
        words.map((w, i) => (
          <button key={`${w}-${i}`} className={`quiz__piece ${cls}`} disabled={Boolean(checked)} onClick={() => onRemove(i)}>{pieceName(w)}</button>
        ))
      )}
    </div>
  )
}

/** 조각 은행 — 고른 것은 빠진다. 같은 낱말이 둘일 수 있어 자리 번호로 센다. */
function Bank({ bank, picked, onPick }) {
  return (
    <div className="quiz__bank">
      {bank.map((w, i) =>
        picked.includes(i) ? null : (
          <button key={i} className="quiz__piece" onClick={() => onPick([...picked, i])}>{pieceName(w)}</button>
        )
      )}
    </div>
  )
}

/**
 * 듣고 조립하기 — 소리만 듣고 낱말 조각을 순서대로 눌러 문장을 세운다.
 * 가짜 조각이 섞여 있어 대충 들으면 틀린다. 문장과 뜻은 답한 뒤에 보인다.
 * 소리를 낼 수 없는 기기에서는 뜻을 보고 조립한다.
 */
function Dictation({ atom, day = 0, combo = 0, onNext }) {
  const { q } = atom
  const [picked, setPicked] = useState([]) // 조각 은행의 자리 번호들
  const [checked, setChecked] = useState(null)
  const bank = useMemo(
    () => shuffledChoices(q.bank, `${day}|${atom.retry ? 'r' : ''}|${q.text}`),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, day]
  )
  const sound = canSpeak()
  const same = (a, b) => a.toLowerCase() === b.toLowerCase()
  const check = () =>
    setChecked({
      correct: picked.length === q.answer.length && picked.every((i, k) => same(bank[i], q.answer[k])),
    })

  return (
    <Screen
      name="듣고 조립하기"
      chip="듣고 조립하기"
      retry={atom.retry}
      result={Boolean(checked)}
      foot={
        checked ? (
          <Result correct={checked.correct} combo={combo} title={checked.correct ? '정확히 들었어요' : '이 문장이었어요'} onNext={() => onNext({ correct: checked.correct })}>
            <p className="say say--mid" lang="en">{q.text}</p>
            {q.ko && <p>{q.ko}</p>}
            {q.phrase && <p><b>{q.phrase}</b> · {q.meaning}</p>}
            {!checked.correct && <Plays text={q.text} label="다시 듣기" />}
          </Result>
        ) : (
          <>
            <Bank bank={bank} picked={picked} onPick={setPicked} />
            <Next disabled={picked.length !== q.answer.length} onClick={check}>확인</Next>
          </>
        )
      }
    >
      <Ask>{sound ? '들은 대로 문장을 만들어 보세요' : '뜻을 보고 문장을 만들어 보세요'}</Ask>
      {sound && atom.from === 'expr' && <p className="ask__sub">어제 만난 표현이 들어 있어요</p>}
      {!sound && <p className="say__ko">{q.ko}</p>}
      {!checked && <Plays text={q.text} autoPlay label="다시 듣기" />}
      <Slot
        words={picked.map((i) => bank[i])}
        checked={checked}
        onRemove={(k) => setPicked(picked.filter((_, j) => j !== k))}
        empty={`낱말 ${q.answer.length}개 · 남는 조각이 있어요`}
      />
    </Screen>
  )
}

/** '-'는 관사 자리를 비우는 보기다. */
const pieceName = (w) => (w === '-' ? '아무것도 안 붙여요' : w)

/** 빈칸이 있는 문장. 'll·'ve 같은 줄임은 앞 낱말에 붙인다. */
function Blank({ sentence, fill }) {
  const [head, post] = sentence.split('___')
  const pre = fill?.startsWith("'") ? head.trimEnd() : head
  return (
    <p className={`say${sentence.length > 85 ? ' say--mid' : ''}`} lang="en">
      {pre}<span className="quiz__blank">{fill || '      '}</span>{post}
    </p>
  )
}

/** 빈칸에 정답을 넣은 문장. 넣은 자리를 칠한다. */
function FilledIn({ sentence, answer }) {
  const { tokens, span } = fillBlank(sentence, answer)
  return (
    <p className="say say--mid" lang="en">
      {tokens.map((w, i) => (
        <Fragment key={i}>{i > 0 && ' '}{span.includes(i) ? <mark>{w}</mark> : w}</Fragment>
      ))}
    </p>
  )
}

/** 고르기 — 즉시 채점, 왜 그런지, 결과는 세션에 실린다. */
function QuizChoice({ atom, day = 0, combo = 0, onNext }) {
  const { q } = atom
  const [picked, setPicked] = useState(null)
  // 자료는 정답을 첫 보기로 적어 둔 것이 많다 — 그릴 때 섞는다(choices.js)
  const choices = useMemo(
    () => shuffledChoices(q.choices, `${day}|${atom.retry ? 'r' : ''}|${q.sentence}`),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, day]
  )
  const done = picked !== null
  const correct = done && picked === q.answer
  const first = atom.source === 'discover'
  const blank = q.sentence.includes('___')

  return (
    <Screen
      name={first ? '먼저 맞혀 보기' : '고르기'}
      chip={first ? '먼저 맞혀 보기' : reviewChip(atom)}
      retry={atom.retry}
      result={done}
      foot={
        <>
          <Picks choices={choices} answer={q.answer} picked={picked} onPick={setPicked} label={pieceName} />
          {done && (
            <Result
              correct={correct}
              combo={combo}
              onNext={() => onNext({ correct, wrongRef: correct ? null : wrongRefOf(atom, q), reviewUnit: atom.reviewUnit ?? null })}
            >
              {q.why && <p>{q.why}</p>}
            </Result>
          )}
        </>
      }
    >
      {first ? (
        <>
          <Ask>{(q.q ?? '').replace(/^먼저 감으로 — /, '')}</Ask>
          <p className="ask__sub">{q.sentence}</p>
        </>
      ) : (
        <>
          {q.q && <p className="ask__src">{tagOf(q.q)}</p>}
          {blank ? <Blank sentence={q.sentence} fill={done ? (picked === '-' ? ' ' : picked) : ''} /> : <Ask>{q.sentence}</Ask>}
        </>
      )}
    </Screen>
  )
}

/**
 * 빈칸 직접 채우기 — 보기를 고르는 대신 낱말 조각으로 빈칸을 만든다.
 * 무엇을 묻는 문항인지 알려 주는 꼬리표는 답한 뒤에만 보인다.
 */
function QuizFill({ atom, day = 0, combo = 0, onNext }) {
  const { q, fill } = atom
  const [picked, setPicked] = useState([]) // 조각 은행의 자리 번호들
  const [checked, setChecked] = useState(null)
  const bank = useMemo(
    () => shuffledChoices(fill.bank, `${day}|${atom.retry ? 'r' : ''}|fill|${q.sentence}`),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, day]
  )
  const words = picked.map((i) => bank[i])
  const said = words.join(' ')

  return (
    <Screen
      name="빈칸 채우기"
      chip={reviewChip(atom) ?? '빈칸 채우기'}
      retry={atom.retry}
      result={Boolean(checked)}
      foot={
        checked ? (
          <Result
            correct={checked.correct}
            combo={combo}
            onNext={() => onNext({ correct: checked.correct, wrongRef: checked.correct ? null : wrongRefOf(atom, q), reviewUnit: atom.reviewUnit ?? null })}
          >
            {!checked.correct && <FilledIn sentence={q.sentence} answer={q.answer} />}
            <p>{q.q && <b className="quiz__tag">{tagOf(q.q)} · </b>}{q.why}</p>
          </Result>
        ) : (
          <>
            <Bank bank={bank} picked={picked} onPick={setPicked} />
            <Next disabled={picked.length === 0} onClick={() => setChecked({ correct: said === fill.answer.join(' ') })}>확인</Next>
          </>
        )
      }
    >
      <p className="ask__sub">조각을 눌러 빈칸을 채워 보세요</p>
      {q.cue && <p className="say__ko">{q.cue}</p>}
      <Blank sentence={q.sentence} fill={said === '-' ? ' ' : said} />
      <Slot
        words={words}
        checked={checked}
        onRemove={(k) => setPicked(picked.filter((_, j) => j !== k))}
        empty="남는 조각이 있어요"
      />
    </Screen>
  )
}

function QuizOrder({ atom, combo = 0, onNext }) {
  const { q } = atom
  const [picked, setPicked] = useState([]) // 조각의 자리 번호들
  const [checked, setChecked] = useState(null)
  const bank = useMemo(() => {
    const out = [...q.pieces]
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }, [q])
  const words = picked.map((i) => bank[i])

  return (
    <Screen
      name="순서 맞추기"
      chip={reviewChip(atom) ?? '순서 맞추기'}
      retry={atom.retry}
      result={Boolean(checked)}
      foot={
        checked ? (
          <Result
            correct={checked.correct}
            combo={combo}
            onNext={() => onNext({ correct: checked.correct, wrongRef: checked.correct ? null : wrongRefOf(atom, q), reviewUnit: atom.reviewUnit ?? null })}
          >
            {!checked.correct && <p className="say say--mid" lang="en">{q.answer.join(' ')}</p>}
            {q.why && <p>{q.why}</p>}
          </Result>
        ) : (
          <>
            <Bank bank={bank} picked={picked} onPick={setPicked} />
            <Next disabled={picked.length !== q.answer.length} onClick={() => setChecked({ correct: words.every((p, i) => p === q.answer[i]) })}>확인</Next>
          </>
        )
      }
    >
      <Ask>{q.q}</Ask>
      {q.ko && <p className="say__ko">{q.ko}</p>}
      <Slot
        words={words}
        checked={checked}
        onRemove={(k) => setPicked(picked.filter((_, j) => j !== k))}
        empty="아래에서 순서대로 눌러 보세요"
      />
    </Screen>
  )
}

/** 떠올려 말하기 — 뜻을 보고 원문을 입으로 되살린 뒤 대조한다. */
function Recite({ anchor, title = '떠올려 말하기', onNext }) {
  const [open, setOpen] = useState(false)
  const rec = useRecording(anchor.en)
  const chip = title.split(' — ')[0]
  return (
    <Screen
      name={title}
      chip={chip}
      foot={
        open ? (
          <TrafficLight onPick={(grade) => onNext({ speak: { kind: 'recite', en: anchor.en, ko: anchor.ko, grade } })} />
        ) : (
          <>
            <RecordButton rec={rec} onDone={() => setOpen(true)} />
            <Next disabled={rec.status === 'recording'} onClick={() => setOpen(true)}>말해 봤어요</Next>
          </>
        )
      }
    >
      {open ? (
        <>
          <Say en={anchor.en} />
          <p className="say__ko">{anchor.ko}</p>
          <Plays text={anchor.en} autoPlay={!rec.ready} label="다시 듣기" />
          <Compare rec={rec} autoPlay />
        </>
      ) : (
        <>
          <Ask>{anchor.ko}</Ask>
          <p className="ask__sub">영어로 소리 내어 말해 보세요</p>
        </>
      )}
    </Screen>
  )
}

/**
 * 따라 말하기 3단 — 같은 문장을 ①보면서 따라 → ②첫 글자만 보고
 * → ③뜻만 보고 말한다. 가릴수록 스스로 꺼내는 몫이 커진다.
 */
function Shadow({ anchor, quick = false, onNext }) {
  const [stage, setStage] = useState(0)
  const rec = useRecording(anchor.en)
  const chip = quick ? '오늘의 한 문장' : `따라 말하기 ${Math.min(stage, 2) + 1}/3`
  const step = ['듣고 따라 말하기', '첫 글자만 보고 말하기', '뜻만 보고 말하기', '맞춰 보기'][stage]
  return (
    <Screen
      name={`${quick ? '오늘의 한 문장' : '따라 말하기'} — ${step}`}
      chip={chip}
      foot={
        stage === 3 ? (
          <TrafficLight onPick={(grade) => onNext({ speak: { kind: 'shadow', en: anchor.en, ko: anchor.ko, grade } })} />
        ) : (
          <>
            {stage === 2 && <RecordButton rec={rec} onDone={() => setStage(3)} />}
            <Next disabled={rec.status === 'recording'} onClick={() => { rec.hush(); setStage(stage === 0 && quick ? 2 : stage + 1) }}>
              {stage === 0 ? '따라 말했어요' : '말해 봤어요'}
            </Next>
          </>
        )
      }
    >
      {(stage === 0 || stage === 3) && <Say en={anchor.en} />}
      {stage === 1 && <p className="say clue" lang="en">{firstLetters(anchor.en)}</p>}
      {stage === 2 ? <Ask>{anchor.ko}</Ask> : <p className="say__ko">{anchor.ko}</p>}
      {/* 따라 말하기는 소리를 그림자처럼 따라가는 것 — 듣는 소리가 먼저다 */}
      {stage === 0 && <Plays text={anchor.en} autoPlay label="다시 듣기" />}
      {stage === 3 && <Plays text={anchor.en} autoPlay={!rec.ready} label="다시 듣기" />}
      {/* 보면서 따라 할 때는 발음을, 안 보고 말한 뒤에는 막힌 곳을 견준다 */}
      {stage === 0 && <Compare rec={rec} />}
      {stage === 3 && <Compare rec={rec} autoPlay />}
      {stage < 3 && <p className="ask__sub">{['들리는 대로 소리 내어 따라 하세요', '첫 글자를 단서로 끝까지 말해 보세요', '이번엔 안 보고 영어로 말해 보세요'][stage]}</p>}
    </Screen>
  )
}

/** 단어 — 카드 넘기기를 수업 안에 그대로 얹는다. */
function SwipeAtom({ dueCards, settings, commit, state, onNext }) {
  // 이 원자에 들어선 순간의 묶음으로 고정한다. dueCards는 오늘 이미 넘긴
  // 만큼을 뺀 남은 몫이다(lib/today.js).
  const [cards] = useState(() => dueCards)
  const done = gradedToday(state.reviewLog)

  if (cards.length === 0) {
    return (
      <Screen name="단어" chip="단어" foot={<Next onClick={() => onNext()} />}>
        <Ask>오늘 단어는 다 봤어요</Ask>
        {done > 0 && <p className="say__ko">오늘 {done}장을 넘겼어요.</p>}
      </Screen>
    )
  }
  return <Swipe cards={cards} settings={settings} commit={commit} onExit={() => onNext()} inLesson />
}

/** 읽기 — 수업에서 유일하게 밖으로 나가는 화면. 리더가 읽기의 집이다. */
function ReadAtom({ atom, today, state, onGuide, onNext }) {
  const readDone = itemDone({ auto: 'read-today', chapter: atom.chapter }, state.plan, { reads: state.reads })
  const quizDone =
    !atom.deep ||
    itemDone({ auto: 'chapter-quiz' }, state.plan, { quizLog: state.quizLog, chapter: atom.chapter })
  const done = readDone && quizDone
  const last = state.reads?.[`before-sunrise-c${atom.chapter}`]?.lastSecs
  const words = CHAPTER_WORDS[atom.chapter]
  const mins = Math.max(1, Math.round(readSecs({ ...atom, deep: false }) / 60))
  const ch = chapterLabel(atom.chapter)
  return (
    <Screen
      name="읽기"
      chip={atom.reread ? '다시 읽기' : '원문 읽기'}
      foot={
        done ? (
          <Next onClick={() => onNext({ extraSecs: last ?? 0 })} />
        ) : (
          <>
            {/* 신호가 약해 자료를 못 받을 수 있다. 그때 하루가 여기서 멈추면
                안 된다 — 오늘은 넘기고, 읽은 횟수는 올리지 않는다. */}
            <button className="btn btn--ghost" onClick={() => onNext()}>오늘은 건너뛰기</button>
            <Next onClick={() => onGuide({ id: 'read', tab: 'read', chapter: atom.chapter }, today)}>{ch}장 읽으러 가기</Next>
          </>
        )
      }
    >
      <Ask>{done ? `${ch}장까지 다 읽었어요` : atom.reread ? `${ch}장을 더 빠르게 읽어 볼까요?` : `이제 ${ch}장을 원문으로 읽어요`}</Ask>
      {!done && (
        <p className="say__ko">
          {atom.reread
            ? '이미 읽은 장이에요. 사전 없이, 지난번보다 빠르게 읽어 보세요.'
            : '방금 배운 것이 원문에서 어떻게 쓰이는지 만나 봐요.'}{' '}
          다 읽고 맨 아래의 읽음을 누르면 돼요.
        </p>
      )}
      <div className="boxes wide">
        <div className="line-box"><span>길이</span><span>{words ? `${words.toLocaleString('ko')}낱말 · ` : ''}약 {mins}분</span></div>
        {atom.reread && last && <div className="line-box"><span>지난 기록</span><span>{last >= 60 ? `${Math.floor(last / 60)}분 ` : ''}{Math.round(last % 60)}초</span></div>}
        {atom.deep && <div className="line-box"><span>장 끝 퀴즈</span><span>{quizDone ? '풀었어요' : '오늘은 이것까지'}</span></div>}
      </div>
    </Screen>
  )
}

/**
 * 스스로 점검 — 한 단계가 끝나는 날, 성장을 '할 수 있는 일'로 묻는다.
 * 정직하게 고르는 것이 목적이라 전부 체크할 필요가 없다. '아직'도 기록이다.
 */
function CandoCheck({ atom, state, commit, onNext }) {
  const { cando } = atom
  const saved = state.plan?.cando?.[cando.day]?.checks
  const [checks, setChecks] = useState(() => saved ?? cando.items.map(() => null))
  const answered = checks.every((c) => c !== null)
  const ev = candoEvidence(
    { plan: state.plan, speakLog: state.speakLog ?? [], sessionSpeak: state.plan?.session?.speak ?? [] },
    cando.day
  )
  // 기록이 약한데 전부 '할 수 있다'면 한 번 더 생각해 보라고만 말한다
  const weak = (ev.gate && ev.gate.pct < 70) || (ev.speak && ev.speak.pct < 40)

  function save() {
    commit((s) => ({
      ...s,
      plan: { ...s.plan, cando: { ...(s.plan?.cando ?? {}), [cando.day]: { checks, at: Date.now() } } },
    }))
    onNext()
  }

  return (
    <Screen name="스스로 점검" chip={cando.phase} foot={<Next disabled={!answered} onClick={save} />}>
      <Ask>이제 이런 걸 할 수 있나요?</Ask>
      <p className="say__ko">솔직하게 골라 주세요. ‘아직’도 좋은 기록이에요.</p>
      {(ev.gate || ev.speak) && (
        <div className="boxes wide">
          {ev.gate && <div className="line-box"><span>시험 정답률</span><span>{ev.gate.pct}% · {ev.gate.count}번</span></div>}
          {ev.speak && <div className="line-box"><span>술술 말한 비율</span><span>{ev.speak.pct}% · {ev.speak.count}문장</span></div>}
        </div>
      )}
      <div className="boxes wide">
        {cando.items.map((it, i) => (
          <div className="box" key={i}>
            <b style={{ fontWeight: 600 }}>{it}</b>
            <div className="two" style={{ marginTop: 12 }}>
              {[[true, '할 수 있어요'], [false, '아직이에요']].map(([v, label]) => (
                <button
                  key={label}
                  className={`btn btn--sm${checks[i] === v ? ' btn--primary' : ''}`}
                  aria-pressed={checks[i] === v}
                  onClick={() => setChecks(checks.map((c, j) => (j === i ? v : c)))}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {weak && checks.every((c) => c === true) && (
        <p className="ask__sub">기록은 아직 조금 흔들려요. 그래도 할 수 있다고 느끼면 그대로 두세요.</p>
      )}
    </Screen>
  )
}

/** 수업 끝 — 오늘 결과 한 장과 내일 할 것. */
function Recap({ today, state, session, onFinish }) {
  const acc = session?.total ? Math.round((session.right / session.total) * 100) : null
  const spoken = session?.speak?.length ?? 0
  const mins = Math.max(1, Math.round((session?.secs ?? 0) / 60))
  const wrong = session?.wrong?.length ?? 0
  const reviewed = Object.entries(session?.review ?? {})
  // 오늘 수업은 '홈으로'를 누를 때 기록된다 — 여기서는 오늘을 이미 센다
  const { streak } = useMemo(
    () => weekStreak({ ...state, plan: { ...state.plan, history: { ...state.plan?.history, [today.day]: Date.now() } } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )
  const tomorrow = PLAN_DAYS[today.day] // day는 1부터라 그대로 다음 날이다
  return (
    <Screen name="수업 끝" foot={<Next onClick={onFinish}>홈으로</Next>}>
      <div className="done">
        <span className="done__badge"><Icon name="check" size={40} /></span>
        <h2>{today.day}일차 끝!{streak > 1 && <><br />{streak}일 연속이에요</>}</h2>
        <p>{tomorrow ? '내일도 만나요' : '100일을 끝까지 해냈어요'}</p>
      </div>
      <div className="trio">
        <div className="trio__one"><b>{acc === null ? '—' : `${acc}%`}</b><span>정답률</span></div>
        <div className="trio__one"><b>{spoken}문장</b><span>소리 내어 말함</span></div>
        <div className="trio__one"><b>{mins}분</b><span>걸린 시간</span></div>
      </div>
      {wrong > 0 && <div className="line-box"><span>오답 노트에 담음</span><span>{wrong}개 · 내일 다시 나와요</span></div>}
      {reviewed.map(([id, r]) => {
        const next = Math.min((state.plan?.unitSrs?.[id]?.srs ?? 2) + 1, 5)
        return (
          <div className="line-box" key={id}>
            <span>{shortUnit(id)} 복습 {r.right}/{r.total}</span>
            <span>{r.right === r.total ? `${UNIT_INTERVALS[next]}일 뒤에 다시` : '내일 다시'}</span>
          </div>
        )
      })}
      {tomorrow && <div className="line-box"><span>내일</span><span>{dayTitle(tomorrow).split(' · ')[0]} · {dayMood(tomorrow)}</span></div>}
    </Screen>
  )
}
