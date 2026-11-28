import { describe, expect, it } from 'vitest'
import { describeRivenName } from '../src/riven'

describe('describeRivenName', () => {
  it('3 正面词条：前缀-前缀+后缀', () => {
    const result = describeRivenName('sati-critaata', { weaponClass: 'rifle' })
    expect(result.labels).toEqual(['多重射击', '暴击几率', '伤害'])
    expect(result.ok).toBe(true)
    expect(result.unresolved).toEqual([])
  })

  it('3 正面词条：电击 + 暴击伤害', () => {
    const result = describeRivenName('crita-vexitis', { weaponClass: 'shotgun' })
    expect(result.labels).toEqual(['暴击几率', '电击伤害', '暴击伤害'])
    expect(result.ok).toBe(true)
  })

  it('2 正面词条：一段连写', () => {
    const result = describeRivenName('critatis', { weaponClass: 'pistol' })
    expect(result.labels).toEqual(['暴击几率', '暴击伤害'])
    expect(result.ok).toBe(true)
  })

  it('近战类别把 crita 解析成重击暴击率', () => {
    const result = describeRivenName('critatis', { weaponClass: 'melee' })
    expect(result.labels).toEqual(['暴击几率（重击时 x2）', '暴击伤害'])
    expect(result.ok).toBe(true)
  })

  it('不给类别时标记歧义，但仍给出主解释', () => {
    const result = describeRivenName('critatis')
    expect(result.ambiguous).toBe(true)
    expect(result.labels[0]).toBe('暴击几率')
  })

  it('不认识的片段保留拉丁原文，不猜', () => {
    const result = describeRivenName('crita-zzzz', { weaponClass: 'rifle' })
    expect(result.labels).toEqual(['暴击几率'])
    expect(result.unresolved).toEqual(['zzzz'])
    expect(result.ok).toBe(false)
  })

  it('大写和空格也能处理', () => {
    expect(describeRivenName(' SATI-CRITAATA ').labels).toEqual(['多重射击', '暴击几率', '伤害'])
  })
})
