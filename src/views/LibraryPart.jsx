import Icon from './Icon.jsx'

// 전체 — 앱에 있는 것을 한 장에 줄로 세운다.
//
// 매일의 공부는 홈의 수업이 끌고 간다. 여기는 찾아보고, 돌아보고, 고치는
// 곳이다. 수업이 쓰는 자료(구문·문법), 지금까지의 기록, 앱 설정.

export function Rows({ title, rows }) {
  return (
    <>
      {title && <h2 className="rows__title">{title}</h2>}
      <div className="rows">
        {rows.filter(Boolean).map((r) => (
          <button className="rows__row" key={r.name} onClick={r.onClick} disabled={!r.onClick}>
            <span className="rows__icon"><Icon name={r.icon} size={22} /></span>
            <span className="rows__name">
              {r.name}
              {r.sub && <span className="rows__sub">{r.sub}</span>}
            </span>
            {r.value && <span className="rows__value">{r.value}</span>}
            <Icon name="chevron" size={18} className="rows__chev" />
          </button>
        ))}
      </div>
    </>
  )
}

export default function LibraryPart({ day, mistakes, cloudLabel, onOpen }) {
  return (
    <div className="home">
      <Rows
        title="배운 것 찾아보기"
        rows={[
          { icon: 'text', name: '구문독해', sub: '영화 대사로 배우는 13유닛', onClick: () => onOpen('syntax') },
          { icon: 'pages', name: '문법', sub: '헷갈리는 것만 12유닛', onClick: () => onOpen('grammar') },
        ]}
      />
      <Rows
        title="내 기록"
        rows={[
          { icon: 'trend', name: '성장 기록', sub: '유닛 지도 · 시험 점수 · 말하기', onClick: () => onOpen('growth') },
          { icon: 'note', name: '오답 노트', value: mistakes > 0 ? `${mistakes}개` : null, onClick: () => onOpen('mistakes') },
          { icon: 'map', name: '100일 커리큘럼', value: `${Math.min(day, 100)} / 100`, onClick: () => onOpen('map') },
        ]}
      />
      <Rows
        title="앱"
        rows={[{ icon: 'gear', name: '설정', sub: '백업 · 듣기 속도 · 하루 카드 수', value: cloudLabel, onClick: () => onOpen('settings') }]}
      />
    </div>
  )
}
