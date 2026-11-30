import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import NavLinks from './ui/nav-links'
import { OfflineBanner } from './ui/offline-banner'
import { ServiceWorkerRegister } from './ui/sw-register'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: 'VoidLens · 中文 Warframe 助手',
    template: '%s · VoidLens',
  },
  description: '中文查价、遗物规划、紫卡解析与估价——为中文玩家做的 Warframe 交易助手。数据来自 warframe.market 与官方导出，只读、不注入游戏。',
  applicationName: 'VoidLens 虚空透镜',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }, { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
  appleWebApp: { capable: true, title: 'VoidLens', statusBarStyle: 'black-translucent' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0a0c10',
}

const LENS = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="7.2" />
    <circle cx="12" cy="12" r="3.1" />
    <path d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3" />
  </svg>
)

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hans">
      <body>
        <OfflineBanner />
        <ServiceWorkerRegister />
        <div className="app-shell">
          <aside className="rail">
            <Link href="/" className="rail-brand" aria-label="VoidLens 首页">
              {LENS}
            </Link>
            <nav className="rail-nav" aria-label="主导航">
              <NavLinks />
            </nav>
            <div className="rail-foot" aria-hidden="true">
              VL-0.1
            </div>
          </aside>

          <div className="shell-main">
            <header className="topbar">
              <div className="topbar-brand">
                VoidLens<em>虚空透镜</em>
              </div>
              <div className="topbar-meta">
                <span className="live-dot" aria-hidden="true" />
                <span className="meta-text">warframe.market · 只读数据 · 每 6 小时同步</span>
              </div>
            </header>

            <main>{children}</main>

            <footer>
              玩家自制，非 Digital Extremes 官方产品 · 数据只读，不注入游戏、不自动点击 · 价格来自玩家挂单，仅供参考
              <br />
              <Link href="/about">免责声明 / 数据来源 / 隐私</Link>
            </footer>
          </div>
        </div>

        <nav className="tabbar" aria-label="移动端导航">
          <NavLinks />
        </nav>
      </body>
    </html>
  )
}
