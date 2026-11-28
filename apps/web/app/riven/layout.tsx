import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: { absolute: '紫卡词缀解析 · VoidLens' },
  description: '粘贴紫卡拉丁名（如 crita-vexitis），按武器类别还原中文词条顺序，不猜测未识别部分。',
}

export default function RivenLayout({ children }: { children: React.ReactNode }) {
  return children
}
