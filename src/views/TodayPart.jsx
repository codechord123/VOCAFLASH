import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import Icon from './Icon.jsx'
import { Rows } from './LibraryPart.jsx'
import { TOTAL_DAYS, dayMood, dayPlan, dayTitle } from '../lib/plan.js'
import { dayParts, pauseSession, remainingSecs, startSession } from '../lib/session.js'
import { weekStreak } from '../lib/streak.js'

// 수업 진행기는 유닛 원자료(구문 211KB + 문법 55KB)를 통째로 들고
// 있어서 첫 화면을 그린 뒤에 받는다.
const loadRunner = () => import('./SessionRunner.jsx')
const SessionRunner = lazy(loadRunner)

// 홈 — 오늘 할 일 하나.
//
// 수업 카드 하나가 주인공이고, 버튼 하나로 시작하면 수업이 순서대로 끌고
// 간다(SessionRunner). 무엇을 열지 고르는 일은 계획이 한다.
//
// 달력이 아니라 진도다. N일차를 끝내야 N+1일차가 열리고, 하루를 걸러도
// 계획은 그 자리에 있다.

export default function TodayPart({ state, cards, dueCards, settings, commit, mistakes, notice, onGuide, onOpen, onWords }) {
  const plan = state.plan ?? { day: 1, checks: {}, history: {} }
  const finished = plan.day > TOTAL_DAYS

  // 진행 중인 수업이 있으면 그 자리에서 이어간다
  if (!finished && plan.session?.day === plan.day && !plan.session.paused) {
    return (
      <Suspense fallback={<div className="empty"><span className="spin" /></div>}>
        <SessionRunner
          state={state}
          cards={cards ?? []}
          dueCards={dueCards}
          settings={settings}
          commit={commit}
          onGuide={onGuide}
        />
      </Suspense>
    )
  }

  const today = dayPlan(plan.day)

  return (
    <div className="home">
      <h2 className="home__hello">
        {finished ? (
          <>100일을 다 마쳤어요.<br />이제 복습과 읽기가 본편이에요</>
        ) : (
          <>{today.day}일차예요.<br />오늘은 {dayMood(today)}</>
        )}
      </h2>

      {!finished && <LessonCard plan={plan} today={today} dueCards={dueCards} commit={commit} />}

      <WeekCard state={state} />

      <Rows
        rows={[
          { icon: 'cards', name: '복습할 단어', value: dueCards.length > 0 ? `${dueCards.length}장` : '다 했어요', onClick: onWords },
          { icon: 'note', name: '오답 노트', value: mistakes > 0 ? `${mistakes}개` : null, onClick: () => onOpen('mistakes') },
          finished
            ? { icon: 'trend', name: '성장 기록', onClick: () => onOpen('growth') }
            : { icon: 'map', name: '100일 커리큘럼', value: `${plan.day} / ${TOTAL_DAYS}`, onClick: () => onOpen('map') },
        ]}
      />

      {notice}
    </div>
  )
}

/**
 * 오늘 수업의 마디와 시간. 수업 자료를 실제로 짜 봐야 알 수 있어서 자료를
 * 받은 뒤에 채운다. 미리 받아 두는 것이라 '시작하기'도 바로 열린다.
 */
function useLesson(plan, dueCards) {
  const [compile, setCompile] = useState(null)
  useEffect(() => {
    let live = true
    import('../lib/compileDay.js')
      .then((m) => live && setCompile(() => m.compileDay))
      .catch(() => {}) // 끊겼으면 시간 없이 보인다. 시작할 때 다시 받는다
    loadRunner().catch(() => {})
    return () => {
      live = false
    }
  }, [])
  const mistakeDue = useMemo(() => dueCards.filter((c) => c.deck === 'mistake'), [dueCards])
  return useMemo(() => {
    if (!compile) return null
    const { atoms } = compile({ day: plan.day, plan, mistakeDue })
    const idx = plan.session?.day === plan.day ? plan.session.idx : 0
    const swipeCards = dueCards.length
    return {
      parts: dayParts(atoms, idx, { swipeCards }),
      mins: Math.max(1, Math.round(remainingSecs(atoms, idx, { swipeCards }) / 60)),
    }
  }, [compile, plan, mistakeDue, dueCards])
}

function LessonCard({ plan, today, dueCards, commit }) {
  const lesson = useLesson(plan, dueCards)
  const resuming = plan.session?.day === plan.day
  const MAIN = {
    learn: today.unit?.kind === 'syntax' ? '구문' : '문법',
    test: '시험',
    fluency: '듣고 말하기',
    produce: '말하기',
    milestone: '다지기',
  }
  const LABEL = { review: '복습', main: MAIN[today.kind], expr: '표현', words: '단어', read: '읽기' }

  return (
    <section className="card">
      <div className="card__top">
        <span>{resuming ? '하던 수업' : '오늘 수업'}</span>
        <span>{lesson ? `약 ${lesson.mins}분${resuming ? ' 남음' : ''}` : ''}</span>
      </div>
      <h3 className="card__title">{dayTitle(today)}</h3>
      <div className="parts" aria-label="오늘 수업의 순서">
        {(lesson?.parts ?? [{ id: 'main', secs: 1, done: 0, total: 1 }]).map((p) => (
          <span className="parts__one" key={p.id} style={{ flexGrow: Math.sqrt(p.secs) }}>
            <span className="parts__bar"><i style={{ width: `${(p.done / p.total) * 100}%` }} /></span>
            <span className="parts__label">{LABEL[p.id]}</span>
          </span>
        ))}
      </div>
      <button
        className="btn btn--primary btn--block"
        onClick={() => {
          commit((s) =>
            s.plan?.session?.day === s.plan?.day
              ? pauseSession(s, false) // 멈춰 둔 수업 — 그 화면에서 이어간다
              : startSession(s)
          )
          window.scrollTo({ top: 0 })
        }}
      >
        {resuming ? '이어서 하기' : '수업 시작하기'}
      </button>
    </section>
  )
}

function WeekCard({ state }) {
  const { streak, week } = useMemo(() => weekStreak(state), [state])
  return (
    <section className="card">
      <div className="card__top">
        <span>최근 7일</span>
        <b>{streak > 0 ? `${streak}일 연속` : '오늘부터 1일'}</b>
      </div>
      <ol className="week">
        {week.map((d) => (
          <li key={d.name} className={`${d.done ? 'is-done' : ''}${d.today ? ' is-today' : ''}`}>
            <span className="week__dot">{d.done && <Icon name="check" size={18} title="공부한 날" />}</span>
            {d.today ? '오늘' : d.name}
          </li>
        ))}
      </ol>
    </section>
  )
}
