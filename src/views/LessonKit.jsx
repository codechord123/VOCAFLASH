import Icon from './Icon.jsx'
import ListenButton from './Listen.jsx'

// 수업 화면의 틀. 어떤 화면이든 생김새가 같다 — 읽을 것은 위, 누를 것은
// 엄지가 닿는 아래. 화면마다 버튼 자리를 찾지 않아도 된다.

/**
 * @param name  화면의 이름(테스트와 화면 읽기 프로그램이 쓴다)
 * @param foot  아래에 붙는 것 — 버튼, 고를 보기, 채점 결과
 */
export function Screen({ name, chip, retry = false, children, foot, result = false }) {
  return (
    <section className="scr" data-screen={name} aria-label={name}>
      <div className="scr__body">
        {(retry || chip) && (
          <span className={`chip${retry ? '' : ' chip--accent'}`}>{retry ? '아까 틀린 문제' : chip}</span>
        )}
        {children}
      </div>
      {foot && <div className={`scr__foot${result ? ' has-result' : ''}`}>{foot}</div>}
    </section>
  )
}

/** 같은 틀을 수업 밖(문법 자료)에서 쓸 때 — 화면이 아니라 상자 하나. */
export function Box({ chip, children, foot }) {
  return (
    <div className="panel stack scr--box">
      {chip && <div><span className="chip chip--accent">{chip}</span></div>}
      {children}
      {foot}
    </div>
  )
}

/** 질문 — 길면 글씨를 줄인다. 27px로 네 줄이 되면 보기가 화면 밖으로 밀린다. */
export function Ask({ children, text = typeof children === 'string' ? children : '' }) {
  const n = text.length
  return <h2 className={`ask${n > 90 ? ' ask--long' : n > 42 ? ' ask--mid' : ''}`}>{children}</h2>
}

/** 영어 문장. note에 인용된 낱말이 문장 안에 있으면 거기만 강조색으로. */
export function Say({ en, note = '', children, mid = false }) {
  const small = mid || (en?.length ?? 0) > 85
  return <p className={`say${small ? ' say--mid' : ''}`} lang="en">{children ?? <Marked en={en} note={note} />}</p>
}

// 설명이 짚은 낱말. 한 글자(I, a)와 세 낱말이 넘는 토막은 빼고, 문장의 절반을
// 넘게 칠하면 강조가 아니므로 그때는 칠하지 않는다.
export function markRanges(en, note) {
  const ranges = []
  for (const m of String(note ?? '').matchAll(/[A-Za-z][A-Za-z'’-]*(?: [A-Za-z'’-]+)*/g)) {
    const words = m[0].trim()
    if (words.length < 2 || words.split(' ').length > 3) continue
    const re = new RegExp(`(?<![A-Za-z])${words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z])`, 'gi')
    for (const hit of en.matchAll(re)) ranges.push([hit.index, hit.index + words.length])
  }
  ranges.sort((a, b) => a[0] - b[0])
  const merged = []
  for (const r of ranges) {
    const last = merged[merged.length - 1]
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1])
    else merged.push([...r])
  }
  const covered = merged.reduce((n, [a, b]) => n + b - a, 0)
  return covered > en.length / 2 ? [] : merged
}

function Marked({ en, note }) {
  const out = []
  let at = 0
  for (const [a, b] of markRanges(en, note)) {
    out.push(en.slice(at, a), <mark key={a}>{en.slice(a, b)}</mark>)
    at = b
  }
  out.push(en.slice(at))
  return <>{out}</>
}

export function Plays({ text, autoPlay = false, label = '듣기', slow = true }) {
  return (
    <div className="plays">
      <ListenButton text={text} autoPlay={autoPlay} label={label} />
      {slow && <ListenButton text={text} slow label="천천히" />}
    </div>
  )
}

export function Next({ onClick, children = '다음', disabled = false }) {
  return (
    <button className="btn btn--primary btn--block" disabled={disabled} onClick={onClick}>
      {children}
    </button>
  )
}

/** 고르는 보기. 답한 뒤에도 제자리에 있고, 맞은 것과 고른 것이 색과 표시로 갈린다. */
export function Picks({ choices, answer, picked, onPick, label = (c) => c, lang }) {
  const long = choices.some((c) => String(label(c)).length > 34)
  return (
    <div className="picks quiz__bank">
      {choices.map((c) => {
        const mark = picked === null ? '' : c === answer ? ' is-right' : c === picked ? ' is-wrong' : ''
        return (
          <button
            key={c}
            lang={lang}
            className={`quiz__piece${long ? ' quiz__piece--long' : ''}${mark}`}
            disabled={picked !== null}
            onClick={() => onPick(c)}
          >
            {label(c)}
            {mark && <Icon name={mark === ' is-right' ? 'check' : 'close'} size={22} title={mark === ' is-right' ? '정답' : '내가 고른 답'} />}
          </button>
        )
      })}
    </div>
  )
}

/** 채점 결과 — 아래에서 올라온다. 3연속부터 연속 정답을 보여 준다. */
export function Result({ correct, title, combo = 0, children, onNext }) {
  const streak = correct ? combo + 1 : 0
  return (
    <>
      <div className="result__scrim" aria-hidden="true" />
      <div className="result" role="status">
        <div className="result__in">
          <div className="result__head">
            <span className={`result__badge${correct ? '' : ' is-wrong'}`}>
              <Icon name={correct ? 'check' : 'close'} size={22} />
            </span>
            <h3 className={`quiz__verdict ${correct ? 'is-right' : 'is-wrong'}`}>
              {title ?? (correct ? '맞았어요' : '아쉬워요')}
            </h3>
            {streak >= 3 && (
              <span className="combo-pop"><Icon name="flame" size={17} /> {streak}연속</span>
            )}
          </div>
          {children}
          <Next onClick={onNext} />
        </div>
      </div>
    </>
  )
}
