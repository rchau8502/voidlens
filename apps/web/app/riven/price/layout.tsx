import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: { absolute: '紫卡估价 · VoidLens' },
  description: '按武器与正面 / 负面词条查 warframe.market 紫卡拍卖在售价：一口价最低、P25、中位价与在线卖家数。',
}

export default function RivenPriceLayout({ children }: { children: React.ReactNode }) {
  return children
}
