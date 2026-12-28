import { useLayoutEffect } from 'react'

// 집중 화면 — 수업과 카드 넘기기 중에는 아래 탭과 위 제목을 치우고
// 바탕을 흰색으로 둔다. 겹쳐 열릴 수 있어서(수업 안의 단어 카드) 센다.
let open = 0

export function useFocusScreen(on = true) {
  useLayoutEffect(() => {
    if (!on) return undefined
    open += 1
    document.documentElement.classList.add('is-focus')
    return () => {
      open -= 1
      if (open === 0) document.documentElement.classList.remove('is-focus')
    }
  }, [on])
}
