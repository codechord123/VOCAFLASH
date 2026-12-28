import { useMemo, useState } from 'react'
import { Ask, Box, Next, Plays, Say } from './LessonKit.jsx'
import { Compare, RecordButton, useRecording } from './Record.jsx'

// 말하기 부품 — 수업(세션)과 문법 자료가 같은 것을 쓴다.
// 두 곳이 따로 놀면 한쪽만 좋아지고 다른 쪽은 '봤어요' 버튼으로 남는다.

/**
 * 스스로 매기기 — 마이크 없이 발화를 책임화하는 최소 장치.
 * 모범과 대조한 뒤 세 단계로 고른다. '못 했어요'는 카드가 되어 돌아온다.
 */
export function TrafficLight({ onPick }) {
  return (
    <>
      <p className="ask__sub" style={{ textAlign: 'center' }}>방금 말한 건 어땠나요?</p>
      <div className="grade-row">
        <button className="btn grade grade--again" onClick={() => onPick('red')}>못 했어요</button>
        <button className="btn grade grade--hard" onClick={() => onPick('yellow')}>버벅였어요</button>
        <button className="btn grade grade--good" onClick={() => onPick('green')}>술술 했어요</button>
      </div>
    </>
  )
}

/**
 * 말하기 — 3단 사다리. ①뜻만 보고 입으로 시도 → ②모범을 토막으로 조립
 * → ③모범 대조 후 가리고 한 번 더, 스스로 매기기.
 * 규칙 읽기에서 자유 발화로 바로 점프하던 자리에 계단을 놓는다.
 *
 * Frame — 수업에서는 화면 틀(Screen), 문법 자료에서는 상자(Box).
 */
export function ProduceLadder({ task, onGraded, label = '말하기', Frame = Box }) {
  const [stage, setStage] = useState(0)
  const rec = useRecording(task.model)
  // 고른 것은 섞인 목록의 자리(index)로 기억한다. 글자로 기억하면 같은
  // 조각이 두 개인 과제에서 하나를 고를 때 둘 다 빠져 조립이 끝나지 않는다.
  const [pickedIdx, setPickedIdx] = useState([])
  const shuffled = useMemo(() => {
    const out = [...task.chunks]
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }, [task])
  const picked = pickedIdx.map((i) => shuffled[i])
  const remaining = shuffled.map((c, i) => ({ c, i })).filter(({ i }) => !pickedIdx.includes(i))
  const assembled = picked.length === task.chunks.length
  const right = assembled && picked.every((c, i) => c === task.chunks[i])

  const foot =
    stage === 0 ? (
      <>
        <RecordButton rec={rec} onDone={() => setStage(1)} />
        <Next disabled={rec.status === 'recording'} onClick={() => setStage(1)}>말해 봤어요</Next>
      </>
    ) : stage === 1 ? (
      <>
        {remaining.length > 0 && (
          <div className="quiz__bank">
            {remaining.map(({ c, i }) => (
              <button key={i} className="quiz__piece" onClick={() => setPickedIdx([...pickedIdx, i])}>{c}</button>
            ))}
          </div>
        )}
        {assembled && <Next onClick={() => setStage(2)}>모범 문장 보기</Next>}
      </>
    ) : (
      <TrafficLight onPick={onGraded} />
    )

  return (
    <Frame name={label} chip={`${label} ${stage + 1}/3`} foot={foot}>
      {stage === 0 && <Ask>{task.situation}</Ask>}
      {stage > 0 && <p className="ask__sub">{task.situation}</p>}
      {task.ko && stage < 2 && <p className="say__ko">{task.ko}</p>}
      {stage === 0 && <p className="ask__sub">뜻만 보고 소리 내어 말해 보세요. 막혀도 괜찮아요.</p>}
      {stage === 1 && (
        <>
          <div className="quiz__slot">
            {picked.length === 0 ? (
              <span className="hint">문장의 뼈대를 순서대로 눌러 보세요</span>
            ) : (
              picked.map((c, i) => (
                <button key={pickedIdx[i]} className={`quiz__piece ${assembled ? (right ? 'is-right' : 'is-wrong') : 'is-picked'}`}
                  onClick={() => setPickedIdx(pickedIdx.filter((_, j) => j !== i))}>{c}</button>
              ))
            )}
          </div>
          {assembled && (
            <div className={`quiz__verdict ${right ? 'is-right' : 'is-wrong'}`}>
              {right ? '뼈대가 맞았어요' : `이 순서예요 — ${task.chunks.join(' / ')}`}
            </div>
          )}
        </>
      )}
      {stage === 2 && (
        <>
          <Say en={task.model} />
          {task.ko && <p className="say__ko">{task.ko}</p>}
          <Plays text={task.model} />
          <Compare rec={rec} autoPlay />
          <p className="ask__sub">듣고 나서, 화면을 보지 말고 한 번 더 말해 보세요.</p>
        </>
      )}
    </Frame>
  )
}
