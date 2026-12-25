const SECTIONS = {
  settings: [['', '计时'], ['appearance', '外观'], ['data', '数据'], ['account', '账号']],
  review: [['', '记录'], ['stats', '分析'], ['scenery', '风景']],
} as const;

type Page = keyof typeof SECTIONS;

export function validSection(page: Page, section = '') {
  return SECTIONS[page].find(([key]) => key === section)?.[0] ?? '';
}

/** Hash links let Back and reload keep the right section without remounting the page. */
export function SectionNav({ page, active }: { page: Page; active: string }) {
  return <nav className="section-nav" aria-label={page === 'settings' ? '设置分类' : '回顾分类'}>
    {SECTIONS[page].map(([key, label]) => <a key={key} href={`#/${page}${key ? '/' + key : ''}`}
      aria-current={active === key ? 'location' : undefined}
      onClick={() => window.scrollTo({ top: 0 })}>{label}</a>)}
  </nav>;
}
