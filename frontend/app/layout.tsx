import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'うまいもんサーチ',
  description: 'その時の気分に合わせておすすめの美味いものを探す',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="ja">
      <body>
        <nav className="main-nav">
          <div className="nav-container">
            <a href="/gourmet" className="nav-logo">
              🍽️ <span className="logo-text">うまいもんサーチ</span>
            </a>
            <div className="nav-links">
              <a href="/history" className="nav-link">
                <span className="nav-icon">📜</span>
                <span className="nav-text">履歴・分析</span>
              </a>
              <a href="/tree-editor" className="nav-link">
                <span className="nav-icon">🌳</span>
                <span className="nav-text">ツリー</span>
              </a>
            </div>
          </div>
        </nav>
        {children}
      </body>
    </html>
  )
}
