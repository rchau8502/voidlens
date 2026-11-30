import path from 'node:path'
import type { NextConfig } from 'next'

// Vercel 自己会做函数级依赖追踪，standalone 在那边是多余产物；
// 自托管（Docker / VPS）才需要，所以按 VERCEL 环境变量分流。
// Vercel 项目：root=apps/web，框架预设 Next.js
const onVercel = Boolean(process.env.VERCEL)

const nextConfig: NextConfig = {
  transpilePackages: ['@voidlens/core'],
  outputFileTracingIncludes: {
    '/api/**': ['./data/**'],
  },
  ...(onVercel
    ? {}
    : {
        output: 'standalone' as const,
        // monorepo 里 tracing 根必须指到仓库根，否则 standalone 只打进 apps/web
        outputFileTracingRoot: path.join(__dirname, '../../'),
      }),
}

export default nextConfig
