import path from 'node:path'
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  transpilePackages: ['@voidlens/core'],
  // 自托管部署（Docker / VPS）用 standalone 产物；Vercel 会自动忽略这个选项。
  output: 'standalone',
  // monorepo 里 tracing 根必须指到仓库根，否则 standalone 只打进 apps/web
  outputFileTracingRoot: path.join(__dirname, '../../'),
  outputFileTracingIncludes: {
    '/api/**': ['./data/**'],
  },
}

export default nextConfig
