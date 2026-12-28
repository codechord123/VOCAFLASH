// 아이콘 한 벌. 이모지(🔴🔥🚶)와 기호(▦ ✎ ↗ ❡ ✦)와 글자 화살표가 한
// 화면에 섞여 있던 것을 한 가지 선 아이콘으로 모은다. 24 격자, 선 굵기
// 1.75, 끝 둥글게 — 글자 옆에 놓아도 글자보다 튀지 않게.

const PATHS = {
  speaker: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M15.5 9a4 4 0 0 1 0 6" />
      <path d="M18 6.5a7.5 7.5 0 0 1 0 11" />
    </>
  ),
  map: (
    <>
      <path d="M9 4L3.5 6v14L9 18l6 2 5.5-2V4L15 6z" />
      <path d="M9 4v14M15 6v14" />
    </>
  ),
  note: (
    <>
      <path d="M5 19.5h4l10-10-4-4-10 10z" />
      <path d="M13 7.5l4 4" />
    </>
  ),
  trend: (
    <>
      <path d="M4 17l5-5 4 3 7-8" />
      <path d="M15 7h5v5" />
    </>
  ),
  rotate: (
    <>
      <path d="M5 12a7 7 0 1 0 2-5" />
      <path d="M5 4v4h4" />
    </>
  ),
  diamond: <path d="M12 3.5l7.5 8.5-7.5 8.5L4.5 12z" />,
  sparkle: <path d="M12 3.5l2 6.5 6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2z" />,
  cards: (
    <>
      <rect x="4" y="6.5" width="12" height="13" rx="2" />
      <path d="M8 4h10a2 2 0 0 1 2 2v11" />
    </>
  ),
  book: (
    <>
      <path d="M4 5.5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4z" />
      <path d="M20 5.5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z" />
    </>
  ),
  flame: <path d="M12 21c-3.5 0-6-2.4-6-5.6 0-3.3 2.6-5.1 3.6-8.4.4 1.8 1.4 2.9 2.5 3.6.2-2.6 1.4-5 3.4-7.1-.2 3.4 2.5 5.6 2.5 9.4 0 4.6-2.6 8.1-6 8.1z" />,
  back: <path d="M14.5 5.5L8 12l6.5 6.5" />,
  chevron: <path d="M9.5 5.5L16 12l-6.5 6.5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  undo: (
    <>
      <path d="M9 14.5L4.5 10 9 5.5" />
      <path d="M4.5 10h10a5 5 0 0 1 0 10H11" />
    </>
  ),
  home: <path d="M4 10.5L12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />,
  grid: (
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.8" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-2.8 1.17V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-2.9-1.08l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0-1.17-2.8H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.08-2.9l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 2.8-1.17V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 2.8 1.17l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0 1.17 2.8H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </>
  ),
  pages: (
    <>
      <path d="M6.5 4h8L18.5 8v12h-12z" />
      <path d="M9.5 12h6M9.5 15.5h4" />
    </>
  ),
  text: <path d="M5 7V5h14v2M12 5v14M9 19h6" />,
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="2.5" />,
  mic: (
    <>
      <rect x="9" y="3.5" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" />
    </>
  ),
  star: <path d="M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
}

export default function Icon({ name, size = 18, filled = false, className = '', title }) {
  const body = PATHS[name]
  if (!body) return null
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : 'true'}
      role={title ? 'img' : undefined}
    >
      {title && <title>{title}</title>}
      {body}
    </svg>
  )
}

/** 신호등 점 — 자평의 세 단계. 이모지 대신 같은 모양의 색 점. */
export function Dot({ tone }) {
  return <span className={`dot dot--${tone}`} aria-hidden="true" />
}
