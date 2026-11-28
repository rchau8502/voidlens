import Link from 'next/link'

export default function NotFound() {
  return (
    <div>
      <h1>页面不存在</h1>
      <p className="sub">这个地址没有对应的页面。可能是链接拼错了，或者功能还没上线。</p>
      <p>
        <Link className="chip" href="/">
          回首页 · 中文查价
        </Link>{' '}
        <Link className="chip" href="/relics">
          遗物规划
        </Link>{' '}
        <Link className="chip" href="/riven/price">
          紫卡估价
        </Link>
      </p>
    </div>
  )
}
