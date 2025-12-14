import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'うまいもんサーチ',
  description: 'その時の気分に合わせておすすめの美味いものを探す',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="ja">
      <body>
        <nav style={{
          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
          padding: '15px 0',
          boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
        }}>
          <div style={{
            maxWidth: '1200px',
            margin: '0 auto',
            padding: '0 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <a href="/gourmet" style={{
              color: 'white',
              textDecoration: 'none',
              fontWeight: 'bold',
              fontSize: '1.2rem',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              🍽️ うまいもんサーチ
            </a>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}>
              <a href="/history" style={{
                color: 'white',
                textDecoration: 'none',
                fontWeight: '600',
                padding: '8px 16px',
                borderRadius: '6px',
                background: 'rgba(255,255,255,0.15)',
                transition: 'background 0.3s',
                fontSize: '0.9rem'
              }}>
                📜 履歴・分析
              </a>
              <a href="/tree-editor" style={{
                color: 'white',
                textDecoration: 'none',
                fontWeight: '600',
                padding: '8px 16px',
                borderRadius: '6px',
                background: 'rgba(255,255,255,0.15)',
                transition: 'background 0.3s',
                fontSize: '0.9rem'
              }}>
                🌳 ツリーエディタ
              </a>
            </div>
          </div>
        </nav>
        {children}
      </body>
    </html>
  )
}
