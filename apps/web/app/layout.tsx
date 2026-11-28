import type { Metadata } from 'next'
import Link from 'next/link'
import './globals.css'

export const metadata: Metadata = {
  title: 'VoidLens · 中文 Warframe 助手',
  description: '中文查价、遗物规划、交易速查。基于 warframe.market 与官方导出数据。',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hans">
      <body>
        <header className="site-header">
          <Link href="/" className="brand">
            VoidLens<span>·</span>虚空透镜
          </Link>
          <nav>
            <Link href="/">查价</Link>
            <Link href="/relics">遗物规划</Link>
            <Link href="/riven">紫卡解析</Link>
            <Link href="/riven/price">紫卡估价</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer>
          数据来自 warframe.market（只读）· 不注入游戏、不自动点击 · 中文社区项目 · 非 Digital Extremes 官方产品
        </footer>
      </body>
    </html>
  )
}
