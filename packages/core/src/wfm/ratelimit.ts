export interface TokenBucketOptions {
  /** 桶容量（突发请求数），默认 3。 */
  capacity?: number
  /** 每秒补充的令牌数，warframe.market 公开限速 3 req/s，取 2.5 留余量。 */
  refillPerSecond?: number
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}

/**
 * 令牌桶限速器：取令牌才放行请求，并发调用会排队。
 * 用可注入的 now/sleep 便于测试。
 */
export class TokenBucket {
  private readonly capacity: number
  private readonly refillPerSecond: number
  private readonly now: () => number
  private readonly sleep: (ms: number) => Promise<void>
  private tokens: number
  private lastRefill: number
  private queue: Promise<void> = Promise.resolve()

  constructor(options: TokenBucketOptions = {}) {
    this.capacity = options.capacity ?? 3
    this.refillPerSecond = options.refillPerSecond ?? 2.5
    this.now = options.now ?? (() => Date.now())
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
    this.tokens = this.capacity
    this.lastRefill = this.now()
  }

  private refill(): void {
    const now = this.now()
    const elapsed = Math.max(0, now - this.lastRefill)
    this.tokens = Math.min(this.capacity, this.tokens + (elapsed / 1000) * this.refillPerSecond)
    this.lastRefill = now
  }

  async take(): Promise<void> {
    const run = this.queue.then(async () => {
      for (;;) {
        this.refill()
        if (this.tokens >= 1) {
          this.tokens -= 1
          return
        }
        const waitMs = Math.ceil(((1 - this.tokens) / this.refillPerSecond) * 1000)
        await this.sleep(Math.max(waitMs, 5))
      }
    })
    this.queue = run.then(
      () => undefined,
      () => undefined,
    )
    await run
  }
}
