'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

function IconBase({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

const LINKS = [
  {
    href: '/',
    label: '查价',
    icon: (
      <IconBase>
        <circle cx="11" cy="11" r="6.2" />
        <path d="m20 20-4.2-4.2" />
      </IconBase>
    ),
  },
  {
    href: '/relics',
    label: '遗物',
    icon: (
      <IconBase>
        <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
        <path d="M4 7.5 12 12l8-4.5M12 12v9" />
      </IconBase>
    ),
  },
  {
    href: '/riven',
    label: '紫卡解析',
    icon: (
      <IconBase>
        <path d="M3.5 12.2V5.5a2 2 0 0 1 2-2h6.7a2 2 0 0 1 1.4.6l6.8 6.8a2 2 0 0 1 0 2.8l-6.7 6.7a2 2 0 0 1-2.8 0l-6.8-6.8a2 2 0 0 1-.6-1.4Z" />
        <circle cx="8.2" cy="8.2" r="1.4" />
      </IconBase>
    ),
  },
  {
    href: '/riven/price',
    label: '紫卡估价',
    icon: (
      <IconBase>
        <path d="M4 19V5" />
        <path d="M4 19h16" />
        <path d="m7 15 4-5 3.2 3.2L19 7" />
      </IconBase>
    ),
  },
  {
    href: '/about',
    label: '关于',
    icon: (
      <IconBase>
        <circle cx="12" cy="12" r="8.2" />
        <path d="M12 11v5.2M12 7.8v.2" />
      </IconBase>
    ),
  },
]

export default function NavLinks() {
  const pathname = usePathname()
  return (
    <>
      {LINKS.map((link) => {
        const active = link.href === '/' ? pathname === '/' : pathname === link.href
        return (
          <Link key={link.href} href={link.href} className={`rail-link${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
            {link.icon}
            <span>{link.label}</span>
          </Link>
        )
      })}
    </>
  )
}
