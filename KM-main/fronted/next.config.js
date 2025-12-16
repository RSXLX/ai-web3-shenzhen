const nextConfig = {
  // 生产构建时忽略 TypeScript 和 ESLint 错误
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  webpack: (config) => {
    config.resolve = config.resolve || {}
    config.resolve.alias = config.resolve.alias || {}
    config.resolve.alias['@react-native-async-storage/async-storage'] = require.resolve('./stubs/async-storage.ts')
    return config
  },
  async rewrites() {
    const base = process.env.NEXT_PUBLIC_API_BASE_URL || ''
    const origin = base ? base.replace(/\/?api\/v1\/?$/, '') : ''
    const dest = origin ? `${origin}/api/v1/:path*` : 'http://localhost:8080/api/v1/:path*'
    return [
      { source: '/api/v1/:path*', destination: dest },
      // Fallback for default AI SDK path
      { source: '/api/chat', destination: 'http://localhost:8080/api/v1/agent/chat' }
    ]
  },
}

module.exports = nextConfig