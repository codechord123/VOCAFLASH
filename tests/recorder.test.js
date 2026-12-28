// 녹음에서 말한 구간 찾기.
import { describe, expect, it } from 'vitest'
import { voicedRange } from '../src/lib/recorder.js'

const RATE = 8000
/** [길이(초), 크기] 토막을 이어 붙인 소리 */
const sound = (...parts) =>
  Float32Array.from(parts.flatMap(([secs, vol]) => Array.from({ length: Math.round(secs * RATE) }, (_, i) => vol * Math.sin(i * 0.7))))

describe('말한 구간', () => {
  it('앞뒤의 빈 시간을 자른다', () => {
    const r = voicedRange(sound([1, 0.001], [2, 0.3], [1.5, 0.001]), RATE)
    expect(r.start).toBeCloseTo(0.88, 1)
    expect(r.end).toBeCloseTo(3.2, 1)
  })
  it('말 사이의 쉼은 자르지 않는다', () => {
    const r = voicedRange(sound([0.5, 0], [0.5, 0.3], [1, 0], [0.5, 0.2], [0.5, 0]), RATE)
    expect(r.end - r.start).toBeGreaterThan(2)
  })
  it('화면을 누르는 짧은 소리는 말소리가 아니다', () => {
    const r = voicedRange(sound([0.02, 0.5], [1, 0], [1, 0.3], [0.5, 0]), RATE)
    expect(r.start).toBeGreaterThan(0.8)
  })
  it('아무 말도 안 했으면 null', () => {
    expect(voicedRange(sound([2, 0.001]), RATE)).toBe(null)
    expect(voicedRange(new Float32Array(0), RATE)).toBe(null)
  })
  it('끝까지 말하면 녹음 길이를 넘지 않는다', () => {
    expect(voicedRange(sound([1, 0.3]), RATE)).toEqual({ start: 0, end: 1 })
  })
})
