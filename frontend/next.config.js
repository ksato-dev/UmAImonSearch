/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // 本番環境用: スタンドアロンビルドを有効化（Dockerイメージサイズ削減）
  output: 'standalone',
  images: {
    domains: ['imgfp.hotp.jp'],
    // 外部画像の最適化を無効化（メモリ節約）
    unoptimized: process.env.NODE_ENV === 'production',
  },
  // セキュリティヘッダー: Geolocation APIを許可
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Permissions-Policy',
            value: 'geolocation=(self)',
          },
        ],
      },
    ]
  },
}

module.exports = nextConfig

