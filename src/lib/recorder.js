// 녹음 — 내가 말한 것을 바로 듣고 원어민 소리와 견준다.
//
// 녹음은 이 화면의 메모리에만 있다. 저장하지도, 어디로 보내지도 않는다.
// 화면을 떠나면 사라진다.
//
// 마이크는 말하는 동안만 연다. 아이폰은 마이크가 열려 있으면 소리가
// 수화기 쪽으로 작게 나오므로, 들려주기 전에 반드시 닫는다.

export const MAX_SECS = 20

export function canRecord() {
  return (
    typeof window !== 'undefined' &&
    typeof window.MediaRecorder === 'function' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  )
}

/** 아이폰에 지금 마이크를 쓰는지 알려 준다(모르는 브라우저는 그냥 지나간다). */
function audioSession(type) {
  try {
    if (navigator.audioSession) navigator.audioSession.type = type
  } catch {
    /* 없어도 녹음은 된다 */
  }
}

/**
 * 녹음을 시작한다. 마이크를 거절하면 던진다.
 * @returns {{ stop: () => Promise<Blob|null>, cancel: () => void }}
 */
export async function startRecording() {
  audioSession('play-and-record')
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
  } catch (err) {
    audioSession('auto')
    throw err
  }
  const chunks = []
  const close = () => {
    stream.getTracks().forEach((t) => t.stop())
    audioSession('auto')
  }
  let recorder
  try {
    recorder = new MediaRecorder(stream)
    recorder.ondataavailable = (e) => {
      if (e.data?.size) chunks.push(e.data)
    }
    recorder.start()
  } catch (err) {
    close()
    throw err
  }
  return {
    stop: () =>
      new Promise((resolve) => {
        const finish = () => {
          close()
          resolve(chunks.length ? new Blob(chunks, { type: recorder.mimeType || chunks[0].type }) : null)
        }
        if (recorder.state === 'inactive') finish()
        else {
          recorder.onstop = finish
          recorder.stop()
        }
      }),
    cancel: () => {
      recorder.ondataavailable = null
      if (recorder.state !== 'inactive') recorder.stop()
      close()
    },
  }
}

/**
 * 말소리가 있는 구간(초). 앞뒤의 빈 시간을 잘라야 견줘 들을 때 기다리지
 * 않고, 걸린 시간도 말한 만큼만 센다. 말소리가 없으면 null.
 *
 * 0.02초씩 크기를 재서 가장 큰 곳의 12%를 넘는 첫 자리와 끝 자리를 찾는다.
 */
export function voicedRange(samples, rate) {
  const size = Math.max(1, Math.round(rate * 0.02))
  const loud = []
  for (let i = 0; i < samples.length; i += size) {
    let sum = 0
    const end = Math.min(i + size, samples.length)
    for (let j = i; j < end; j += 1) sum += samples[j] * samples[j]
    loud.push(Math.sqrt(sum / (end - i)))
  }
  const peak = loud.reduce((a, b) => Math.max(a, b), 0)
  if (peak < 0.005) return null // 조용하다 — 아무 말도 안 들어왔다
  const on = loud.map((v) => v > peak * 0.12)
  // 0.06초 넘게 이어지는 것만 말소리로 친다. 화면을 누르는 '딱' 소리를 뺀다
  const real = on.map((v, i) => v && (on[i - 1] || on[i + 1]) && (on[i - 2] || on[i + 2] || (on[i - 1] && on[i + 1])))
  const first = real.indexOf(true)
  const last = real.lastIndexOf(true)
  if (first < 0) return null
  const total = samples.length / rate
  return {
    start: Math.max(0, (first * size) / rate - 0.12),
    end: Math.min(total, ((last + 1) * size) / rate + 0.2),
  }
}

/** 녹음에서 말한 구간을 찾는다. 소리를 풀지 못하는 브라우저면 undefined. */
export async function analyse(blob) {
  const Ctx = window.AudioContext ?? window.webkitAudioContext
  if (!Ctx) return undefined
  const ctx = new Ctx()
  try {
    const buffer = await ctx.decodeAudioData(await blob.arrayBuffer())
    return voicedRange(buffer.getChannelData(0), buffer.sampleRate)
  } catch {
    return undefined
  } finally {
    ctx.close?.()
  }
}
