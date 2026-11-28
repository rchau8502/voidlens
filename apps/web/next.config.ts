import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  transpilePackages: ['@voidlens/core'],
  outputFileTracingIncludes: {
    '/api/**': ['./data/**'],
  },
}

export default nextConfig
