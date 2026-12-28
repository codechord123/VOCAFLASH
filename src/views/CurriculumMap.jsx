import { useState } from 'react'
import { DAY_KIND_LABELS, PLAN_DAYS, TOTAL_DAYS, chapterLabel } from '../lib/plan.js'
import { UNIT_STAGES } from '../lib/unitSrs.js'
import Icon from './Icon.jsx'

// 전체 커리큘럼 — 100일을 한 장에.
//
// 오늘 화면은 오늘 치만 보여준다. 그래서 '지금 어디쯤이고, 앞에 무엇이
// 남았는지'가 안 보였다. 여기서는 열흘씩 열 묶음으로 나누고, 묶음마다
// 하루를 한 줄씩 보여준다. 지금 묶음은 펼쳐 둔 채로 연다.

const STEP_NAMES = ['배우기', '써먹기', '내 것으로']

function rowTitle(r) {
  if (r.kind === 'learn' && r.unit) {
    const k = r.unit.kind === 'syntax' ? '구문' : '문법'
    return `${k} ${r.unit.no} · ${r.unit.title}`
  }
  return DAY_KIND_LABELS[r.kind] ?? r.kind
}

function rowSub(r) {
  if (r.kind === 'learn') return STEP_NAMES[(r.step ?? 1) - 1]
  if (r.kind === 'test') return '지금까지 배운 것 전부'
  if (r.kind === 'fluency') return '따라 말하기 · 다시 읽기'
  if (r.kind === 'produce') return '열흘 동안 배운 것'
  return '틀린 것 다시 · 장 끝 퀴즈'
}

export default function CurriculumMap({ plan }) {
  const day = plan.day
  const currentCycle = Math.min(Math.ceil(day / 10), 10)
  const [open, setOpen] = useState(() => new Set([currentCycle]))
  const history = plan.history ?? {}

  function toggle(c) {
    const next = new Set(open)
    if (next.has(c)) next.delete(c)
    else next.add(c)
    setOpen(next)
  }

  // 부(部) 구간 — 표에서 바로 읽는다
  const phases = []
  for (const r of PLAN_DAYS) {
    const last = phases[phases.length - 1]
    if (last && last.name === r.phase) last.to = r.day
    else phases.push({ name: r.phase, from: r.day, to: r.day })
  }

  return (
    <div className="stack stack--loose">
      <div className="panel stack stack--tight">
        <p style={{ margin: 0 }}>
          열흘마다 같은 흐름이에요. <b>6일</b> 동안 새로 배우고, <b>7일</b>째 시험,
          <b>8일</b>째 빠르게 읽고 말하기, <b>9일</b>째 배운 것 말하기, <b>10일</b>째
          마무리. 배운 유닛은 3일, 7일, 21일 뒤에 수업에 다시 나와요.
        </p>
        <div className="row" style={{ gap: 'var(--s2)', flexWrap: 'wrap' }}>
          {phases.map((p) => {
            const here = day >= p.from && day <= p.to
            return (
              <span key={p.name} className={`chip${here ? ' chip--accent' : ''}`}>
                {p.name} · {p.from}–{p.to}일
              </span>
            )
          })}
        </div>
      </div>

      <section className="stack stack--tight">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((cycle) => {
          const rows = PLAN_DAYS.filter((r) => r.cycle === cycle)
          const done = rows.filter((r) => history[r.day]).length
          const isOpen = open.has(cycle)
          const isCurrent = cycle === currentCycle && day <= TOTAL_DAYS
          // 이 사이클에서 새로 배우는 유닛들
          const units = []
          for (const r of rows) {
            if (r.kind === 'learn' && r.unit && !units.some((u) => u.id === r.unit.id)) units.push(r.unit)
          }
          return (
            <div
              key={cycle}
              className="panel stack stack--tight cmap__cycle"
            >
              <button className="cmap__head" onClick={() => toggle(cycle)} aria-expanded={isOpen}>
                <span className="list__main" style={{ flex: 1, textAlign: 'left' }}>
                  <span className="list__title">
                    {rows[0].day}–{rows[rows.length - 1].day}일
                    {isCurrent && <span className="chip chip--accent" style={{ marginLeft: 8 }}>지금</span>}
                  </span>
                  <span className="list__meta">
                    {units.map((u) => `${u.kind === 'syntax' ? '구문' : '문법'} ${u.no}`).join(' · ')}
                  </span>
                </span>
                <span className="hint" style={{ minWidth: 40, textAlign: 'right' }}>
                  {done}/10 <Icon name="chevron" size={16} className={`cmap__fold${isOpen ? ' is-open' : ''}`} />
                </span>
              </button>

              {isOpen && (
                <ol className="cmap__days">
                  {rows.map((r) => {
                    const isDone = Boolean(history[r.day])
                    const isToday = r.day === day
                    const srs = r.graduates && r.unit ? plan.unitSrs?.[r.unit.id] : null
                    return (
                      <li
                        key={r.day}
                        className={`cmap__day${isDone ? ' is-done' : ''}${isToday ? ' is-today' : ''}${!isDone && !isToday ? ' is-ahead' : ''}`}
                      >
                        <span className="cmap__num">{isDone ? <Icon name="check" size={18} title="마침" /> : r.day}</span>
                        <span className="list__main" style={{ flex: 1 }}>
                          <span className="cmap__title">
                            {rowTitle(r)}
                          </span>
                          <span className="list__meta">
                            {rowSub(r)} · {chapterLabel(r.chapter)}장
                            {r.kind === 'fluency' ? ' 다시 읽기' : ' 읽기'}
                          </span>
                        </span>
                        {isToday && <span className="chip chip--accent">오늘</span>}
                        {srs && <span className="chip">{UNIT_STAGES[srs.srs]}</span>}
                      </li>
                    )
                  })}
                </ol>
              )}
            </div>
          )
        })}
      </section>
    </div>
  )
}
