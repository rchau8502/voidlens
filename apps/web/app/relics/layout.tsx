import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: '遗物规划',
  description: '按遗物查每组奖励的中文名、warframe.market 中位价与开核桃期望白金（完整 / 光辉）。',
}

export default function RelicsLayout({ children }: { children: React.ReactNode }) {
  return children
}
