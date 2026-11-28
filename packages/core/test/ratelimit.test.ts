import { describe, expect, it } from 'vitest'
import { TokenBucket } from '../src/wfm/ratelimit'

describe('TokenBucket', () => {
  it('allows a burst up to capacity, then waits for refill', async () => {
    let now = 0
    const sleeps: number[] = []
    const bucket = new TokenBucket({
      capacity: 2,
      refillPerSecond: 1,
      now: () => now,
      sleep: async (ms) => {
        sleeps.push(ms)
        now += ms
      },
    })
    await bucket.take()
    await bucket.take()
    await bucket.take()
    expect(sleeps).toEqual([1000])
  })

  it('serializes concurrent takers without overshooting the rate', async () => {
    let now = 0
    const bucket = new TokenBucket({
      capacity: 1,
      refillPerSecond: 2,
      now: () => now,
      sleep: async (ms) => {
        now += ms
      },
    })
    await Promise.all([bucket.take(), bucket.take(), bucket.take()])
    // 1 burst + 2 refills = 1000ms at 2 tokens/s
    expect(now).toBe(1000)
  })
})
