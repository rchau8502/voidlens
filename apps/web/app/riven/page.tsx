'use client'

import { useMemo, useState } from 'react'
import { RIVEN_DATA, describeRivenName } from '@voidlens/core'

const CLASS_ORDER = ['rifle', 'shotgun', 'pistol', 'melee', 'kitgun', 'zaw', 'archgun', 'railjack'] as const

const EXAMPLES = ['sati-critaata', 'crita-vexitis', 'critatis']

export default function RivenPage() {
  const [name, setName] = useState('')
  const [weaponClass, setWeaponClass] = useState<string>('rifle')

  const parsed = useMemo(
    () => describeRivenName(name, weaponClass ? { weaponClass } : {}),
    [name, weaponClass],
  )

  return (
    <>
      <div className="eyebrow">RIVEN DECODE · 紫卡解析</div>
      <h1>紫卡词缀解析</h1>
      <p className="sub">
        粘贴紫卡拉丁名，还原中文词条顺序。词缀的含义随武器类别变化（近战的 crita 是「重击时 x2」），所以先选类别。
      </p>
      <p className="sub" style={{ marginTop: -6 }}>
        想看市场价？<a href="/riven/price">紫卡估价</a> · <a href="/riven/finder">紫卡找货</a>
      </p>

      <div className="chips">
        {CLASS_ORDER.map((key) => (
          <button
            key={key}
            className={`chip${weaponClass === key ? ' active' : ''}`}
            onClick={() => setWeaponClass(key)}
          >
            {RIVEN_DATA.weaponClasses[key] ?? key}
          </button>
        ))}
      </div>

      <div className="search-box">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="例如：crita-vexitis / sati-critaata / critatis"
          autoFocus
        />
      </div>
      <p className="hint">
        试试：{EXAMPLES.map((example) => (
          <button key={example} className="chip" style={{ marginRight: 6 }} onClick={() => setName(example)}>
            {example}
          </button>
        ))}
      </p>

      {!parsed.input && (
        <div className="empty">
          <strong>输入一个紫卡名</strong>
          例如 sati-critaata 或 crita-vexitis；先选武器类别，近战和枪械的同名词缀含义不同。
        </div>
      )}

      {parsed.input && (
        <div className="panel">
          <h2>{parsed.labels.length > 0 ? parsed.labels.join(' · ') : '未识别'}</h2>
          <div className="en-name">{parsed.input}</div>

          {parsed.ambiguous && (
            <div className="notice" style={{ marginTop: 12 }}>
              这个词缀在不同武器类别下含义不同，当前按「{RIVEN_DATA.weaponClasses[weaponClass] ?? weaponClass}」解释。
            </div>
          )}

          {parsed.affixes.length > 0 && (
            <table className="orders">
              <thead>
                <tr>
                  <th>顺序</th>
                  <th>词缀</th>
                  <th>位置</th>
                  <th>中文词条</th>
                </tr>
              </thead>
              <tbody>
                {parsed.affixes.map((hit, index) => (
                  <tr key={`${hit.affix}-${index}`}>
                    <td>{index + 1}</td>
                    <td>{hit.affix}</td>
                    <td>{hit.part === 'prefix' ? '前缀' : '后缀'}</td>
                    <td>{hit.stat.label}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {parsed.unresolved.length > 0 && (
            <div className="notice" style={{ marginTop: 12 }}>
              未识别：{parsed.unresolved.join('、')}（保留拉丁原文，不猜测）
            </div>
          )}

          <p className="hint" style={{ marginTop: 16 }}>
            负面词条不在名字里，只能从卡面读；数值也以卡面为准。
          </p>
        </div>
      )}
    </>
  )
}
