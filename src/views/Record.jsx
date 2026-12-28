import { useCallback, useEffect, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import { MAX_SECS, analyse, canRecord, startRecording } from '../lib/recorder.js'
import { canSpeak, speak, stopSpeaking } from '../lib/tts.js'

// 아이폰은 손가락으로 누른 그 순간에 한 번 울린 소리만 나중에 저절로 틀어
// 준다. 녹음 버튼을 누를 때 빈 소리를 한 번 틀어 두고, 같은 것을 계속 쓴다.
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA='
function openPlayer() {
  const el = new Audio(SILENCE)
  el.play().catch(() => {})
  return el
}

/**
 * 한 문장의 녹음. 화면이 여러 단계여도 녹음은 하나라서, 화면이 이것을
 * 들고 있고 버튼들이 나눠 쓴다.
 *
 * status: idle → asking(마이크 허락 기다림) → recording → working → done
 * playing: null | 'native' | 'mine'
 */
export function useRecording(text) {
  const [status, setStatus] = useState('idle')
  const [secs, setSecs] = useState(0)
  const [problem, setProblem] = useState(null) // 'denied' | 'silent' | 'failed'
  const [playing, setPlaying] = useState(null)
  const [times, setTimes] = useState(null) // { native, mine } 초
  const live = useRef(null) // 열린 마이크
  const take = useRef(null) // { url, range }
  const audio = useRef(null)
  const run = useRef(0) // 재생 차례 — 새로 누르면 앞의 것은 이어 가지 않는다
  const gone = useRef(false)

  const hush = useCallback(() => {
    run.current += 1
    stopSpeaking()
    audio.current?.pause()
    setPlaying(null)
  }, [])

  const drop = useCallback(() => {
    if (take.current) URL.revokeObjectURL(take.current.url)
    take.current = null
  }, [])

  useEffect(() => {
    gone.current = false
    // 다른 앱으로 넘어가면 마이크를 닫는다
    const onHide = () => {
      if (document.hidden && live.current) {
        live.current.cancel()
        live.current = null
        setStatus('idle')
      }
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      gone.current = true
      document.removeEventListener('visibilitychange', onHide)
      live.current?.cancel()
      live.current = null
      run.current += 1
      audio.current?.pause()
      drop()
    }
  }, [drop])

  const start = useCallback(async () => {
    if (!audio.current) audio.current = openPlayer()
    hush()
    drop()
    setProblem(null)
    setTimes(null)
    setSecs(0)
    setStatus('asking')
    try {
      const rec = await startRecording()
      if (gone.current) return rec.cancel() // 허락을 기다리는 사이 화면을 떠났다
      live.current = rec
      setStatus('recording')
    } catch (err) {
      setProblem(err?.name === 'NotAllowedError' || err?.name === 'SecurityError' ? 'denied' : 'failed')
      setStatus('idle')
    }
  }, [hush, drop])

  /** 녹음을 끝낸다. 들을 것이 있으면 true. */
  const stop = useCallback(async () => {
    const rec = live.current
    if (!rec) return false
    live.current = null
    setStatus('working')
    const blob = await rec.stop()
    const range = blob ? await analyse(blob) : null
    if (gone.current) return false
    if (!blob || range === null) {
      setProblem('silent')
      setStatus('idle')
      return false
    }
    take.current = { url: URL.createObjectURL(blob), range }
    setStatus('done')
    return true
  }, [])

  /** 내 소리 — 말한 구간만. 끝까지 나오면 걸린 초, 끊기면 null. */
  const playTake = useCallback(async (turn) => {
    const { url, range } = take.current ?? {}
    if (!url) return null
    const el = audio.current
    setPlaying('mine')
    el.src = url
    await new Promise((resolve) => {
      el.onloadedmetadata = resolve
      setTimeout(resolve, 600) // 길이를 못 읽는 브라우저 — 처음부터 튼다
    })
    if (run.current !== turn) return null
    if (range?.start) el.currentTime = range.start
    const length = range ? range.end - range.start : null
    const done = await new Promise((resolve) => {
      let timer = null
      const end = (v) => {
        clearTimeout(timer)
        el.onended = el.onerror = el.onpause = null
        el.pause()
        resolve(v)
      }
      el.onended = () => end(true)
      el.onerror = () => end(false)
      el.onpause = () => end(run.current === turn)
      el.play().then(
        () => {
          if (length) timer = setTimeout(() => end(true), length * 1000)
        },
        () => end(false)
      )
    })
    return done && run.current === turn ? length ?? el.currentTime : null
  }, [])

  const playMine = useCallback(async () => {
    hush()
    const turn = run.current
    await playTake(turn)
    if (run.current === turn) setPlaying(null)
  }, [hush, playTake])

  /** 원어민 → 나, 이어서 들려준다. */
  const compare = useCallback(async () => {
    hush()
    const turn = run.current
    let native = null
    if (canSpeak()) {
      setPlaying('native')
      const from = performance.now()
      const ok = await speak(text)
      if (run.current !== turn) return
      if (ok) native = (performance.now() - from) / 1000
    }
    const mine = await playTake(turn)
    if (run.current !== turn) return
    setPlaying(null)
    // 음성이 바로 끊긴 기기에서는 빠르기를 견줄 수 없다
    if (native > 0.4 && mine) setTimes({ native, mine })
  }, [hush, playTake, text])

  // 재깍재깍 — 너무 길어지면 알아서 끝낸다
  useEffect(() => {
    if (status !== 'recording') return undefined
    const t = setInterval(() => setSecs((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [status])

  return { status, secs, problem, playing, times, start, stop, playMine, compare, hush, ready: status === 'done', usable: canRecord() }
}

const PROBLEM = {
  denied: '마이크를 쓸 수 없어요. 휴대폰 설정에서 이 앱의 마이크를 허용하면 녹음할 수 있어요.',
  silent: '소리가 들어오지 않았어요. 조금 더 크게 말해 보세요.',
  failed: '녹음을 시작하지 못했어요. 녹음 없이 말해도 괜찮아요.',
}

const clock = (s) => `0:${String(s).padStart(2, '0')}`

/**
 * 아래에 붙는 큰 녹음 버튼. 한 번 누르면 시작, 다시 누르면 끝.
 * onDone — 녹음이 끝나고 들을 것이 생겼을 때.
 */
export function RecordButton({ rec, onDone, label = '녹음하며 말하기' }) {
  const on = rec.status === 'recording'
  const finish = async () => {
    if (await rec.stop()) onDone?.()
  }
  // 스무 초가 넘으면 누르지 않아도 끝난다
  useEffect(() => {
    if (on && rec.secs >= MAX_SECS) finish()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, rec.secs])

  if (!rec.usable) return null
  return (
    <>
      {rec.problem && <p className="ask__sub" role="status">{PROBLEM[rec.problem]}</p>}
      <button
        className={`btn btn--block ${on ? 'btn--rec' : 'btn--soft'}`}
        disabled={rec.status === 'asking' || rec.status === 'working'}
        onClick={on ? finish : rec.start}
      >
        <Icon name={on ? 'stop' : 'mic'} size={21} />
        {on ? `다 말했으면 누르세요 ${clock(rec.secs)}` : rec.status === 'working' ? '잠시만요' : label}
      </button>
    </>
  )
}

/**
 * 견줘 듣기 — 원어민과 내 소리를 번갈아. 녹음이 없으면 녹음하기를 권한다.
 * autoPlay면 들어서자마자 한 번 들려준다.
 */
export function Compare({ rec, autoPlay = false }) {
  const { ready, compare } = rec
  useEffect(() => {
    if (autoPlay && ready) compare()
    // 이 화면에 들어선 순간 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!rec.usable) return null
  if (!ready) {
    return <div className="wide compare"><RecordButton rec={rec} onDone={compare} label="녹음해서 비교하기" /></div>
  }
  const { native, mine } = rec.times ?? {}
  return (
    <div className="box wide compare">
      <div className="compare__pair" aria-live="polite">
        <span className={rec.playing === 'native' ? 'is-on' : ''}>원어민</span>
        <span className={rec.playing === 'mine' ? 'is-on' : ''}>나</span>
      </div>
      <div className="plays">
        <button className="listen-btn" onClick={rec.playing ? rec.hush : rec.compare}>
          <Icon name={rec.playing ? 'stop' : 'speaker'} size={20} />
          {rec.playing ? '멈추기' : '번갈아 듣기'}
        </button>
        <button className="listen-btn listen-btn--slow" onClick={rec.playMine}>내 소리만</button>
      </div>
      <p>
        {native && mine
          ? `원어민 ${native.toFixed(1)}초 · 나 ${mine.toFixed(1)}초${
              mine > native * 1.5 ? ' — 끊긴 곳을 붙여서 한 번 더 말해 보세요.' : mine <= native * 1.2 ? ' — 빠르기가 비슷해요.' : ''
            }`
          : '이 녹음은 저장되지 않아요. 화면을 넘기면 사라져요.'}
      </p>
      <button className="btn btn--ghost btn--sm" onClick={rec.start}>
        <Icon name="mic" size={18} /> 다시 녹음하기
      </button>
    </div>
  )
}
