import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: 'VoidLens · 中文 Warframe 助手',
    template: '%s · VoidLens',
  },
  description: '中文查价、遗物规划、紫卡解析与估价。数据来自 warframe.market 与官方导出，只读、不注入游戏。',
  applicationName: 'VoidLens 虚空透镜',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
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
          数据来自 warframe.market 与官方导出（只读）· 不注入游戏、不自动点击 · 玩家自制，非 Digital Extremes 官方产品
          <br />
          <Link href="/about">免责声明 / 数据来源 / 隐私</Link>
        </footer>
      </body>
    </html>
  )
}
