import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: '关于',
  description: 'VoidLens 的免责声明、数据来源与隐私说明。',
}

const SECTIONS = [
  {
    title: '非官方免责声明',
    body: [
      'VoidLens（虚空透镜）是玩家自制的非官方 Warframe 工具，与 Digital Extremes 及 Warframe 官方没有任何隶属、授权或背书关系。Warframe 及相关名称、图标、数据归 Digital Extremes 所有。',
      '本站只做信息查询与计算：不修改游戏文件、不注入游戏进程、不模拟点击或自动操作，也不提供账号代练或交易代下单。第三方工具的使用风险由使用者自行承担。',
    ],
  },
  {
    title: '数据来源',
    body: [
      '价格与订单来自 warframe.market 公开 API（只读），按其规则限速并做短缓存；物品中英文名、紫卡词条与遗物数据来自 Warframe 官方公开导出（warframe-public-export-plus，MIT）及 WFCD/items。',
      '数据可能有延迟、缺失或挂单标注错误，交易前请以游戏内和 warframe.market 页面为准。VoidLens 与 warframe.market 无隶属关系。',
    ],
  },
  {
    title: '离线与安装',
    body: [
      '网页可以「装」到桌面或主屏（PWA）：Chrome / Edge 地址栏右侧会出安装按钮，装完是一个独立窗口，断网也能打开。首次访问时，站点会把最近一次价格快照（约 1,000 个常查物品）存进浏览器，之后断网查询会显示「缓存 · X 分钟前」，不会假装是实时价。',
      '时效规则：15 分钟内显示「实时」，6 小时内「近期」，24 小时内「当天」，更久灰色提示。快照由维护者每日构建（scripts/snapshot-prices.mjs），不是每个用户的私有数据。',
    ],
  },
  {
    title: '隐私',
    body: [
      'VoidLens 不设账号体系：不需要登录，不收集游戏账号、密码、邮箱或支付信息。页面不接入广告或用户画像脚本；对 warframe.market 的请求由我们的服务器代理，不会把你的 IP 直接交给对方。',
      '服务器仅保留排障所需的短期访问日志，最多保存 7 天，到期自动删除，不出售或共享给第三方。若以后加入账号绑定（如 warframe.market 只读），会先明确告知并单独征得同意。',
    ],
  },
]

export default function AboutPage() {
  return (
    <div>
      <div className="eyebrow">ABOUT · 关于</div>
      <h1>关于 VoidLens</h1>
      <p className="sub">虚空透镜：给中文 Warframe 玩家的查价、遗物规划与紫卡工具。只读数据，不改游戏。</p>

      {SECTIONS.map((section) => (
        <div className="panel" key={section.title} style={{ marginTop: 16 }}>
          <h2 style={{ marginTop: 0 }}>{section.title}</h2>
          {section.body.map((paragraph) => (
            <p key={paragraph} className="small" style={{ lineHeight: 1.8, color: 'var(--ink-dim)' }}>
              {paragraph}
            </p>
          ))}
        </div>
      ))}

      <p className="hint" style={{ marginTop: 20 }}>
        反馈与问题：<Link href="/">回首页</Link> 或者在 warframe.market 对应物品页核对原始挂单。
      </p>
    </div>
  )
}
