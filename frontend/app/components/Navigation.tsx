'use client'

import { useState, useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { getCurrentUser, logout, User } from '../lib/config'

export default function Navigation() {
  const router = useRouter()
  const pathname = usePathname()
  const [user, setUser] = useState<User | null>(null)
  const [showDropdown, setShowDropdown] = useState(false)

  useEffect(() => {
    setUser(getCurrentUser())
  }, [pathname])

  const handleLogout = () => {
    logout()
    setUser(null)
    setShowDropdown(false)
    router.push('/login')
  }

  // ログインページではナビゲーションを非表示
  if (pathname === '/login') {
    return null
  }

  return (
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
          
          {user ? (
            <div className="user-menu">
              <button 
                className="user-button"
                onClick={() => setShowDropdown(!showDropdown)}
              >
                <span className="user-avatar">👤</span>
                <span className="user-name">{user.name}</span>
                <span className="dropdown-arrow">▼</span>
              </button>
              {showDropdown && (
                <div className="user-dropdown">
                  <div className="dropdown-header">
                    <span className="dropdown-name">{user.name}</span>
                    <span className="dropdown-email">{user.email || 'メール未設定'}</span>
                  </div>
                  <button className="dropdown-item logout" onClick={handleLogout}>
                    🚪 ログアウト
                  </button>
                </div>
              )}
            </div>
          ) : (
            <a href="/login" className="nav-link login-link">
              <span className="nav-icon">🔐</span>
              <span className="nav-text">ログイン</span>
            </a>
          )}
        </div>
      </div>

      <style jsx>{`
        .main-nav {
          background: linear-gradient(135deg, #1a1a2e, #16213e);
          padding: 12px 20px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          position: sticky;
          top: 0;
          z-index: 100;
        }

        .nav-container {
          max-width: 1200px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .nav-logo {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 20px;
          font-weight: 700;
          color: #fff;
          text-decoration: none;
          transition: opacity 0.2s;
        }

        .nav-logo:hover {
          opacity: 0.8;
        }

        .logo-text {
          background: linear-gradient(135deg, #ff6b6b, #ffa500);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }

        .nav-links {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .nav-link {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 8px 14px;
          border-radius: 8px;
          color: rgba(255, 255, 255, 0.8);
          text-decoration: none;
          font-size: 14px;
          transition: all 0.2s;
        }

        .nav-link:hover {
          background: rgba(255, 255, 255, 0.1);
          color: #fff;
        }

        .nav-icon {
          font-size: 16px;
        }

        .login-link {
          background: linear-gradient(135deg, #ff6b6b, #ffa500);
          color: #fff;
        }

        .login-link:hover {
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(255, 107, 107, 0.3);
        }

        .user-menu {
          position: relative;
        }

        .user-button {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 12px;
          background: rgba(255, 255, 255, 0.1);
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 20px;
          color: #fff;
          cursor: pointer;
          font-size: 14px;
          transition: all 0.2s;
        }

        .user-button:hover {
          background: rgba(255, 255, 255, 0.15);
        }

        .user-avatar {
          font-size: 16px;
        }

        .user-name {
          max-width: 100px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .dropdown-arrow {
          font-size: 8px;
          opacity: 0.7;
          transition: transform 0.2s;
        }

        .user-dropdown {
          position: absolute;
          top: calc(100% + 8px);
          right: 0;
          min-width: 200px;
          background: #1a1a2e;
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 12px;
          overflow: hidden;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
          animation: slideDown 0.2s ease;
        }

        @keyframes slideDown {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .dropdown-header {
          padding: 14px 16px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }

        .dropdown-name {
          display: block;
          font-weight: 600;
          color: #fff;
          font-size: 14px;
          margin-bottom: 4px;
        }

        .dropdown-email {
          display: block;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.5);
        }

        .dropdown-item {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px 16px;
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.8);
          font-size: 14px;
          cursor: pointer;
          text-align: left;
          transition: all 0.2s;
        }

        .dropdown-item:hover {
          background: rgba(255, 255, 255, 0.1);
        }

        .dropdown-item.logout {
          color: #ff6b6b;
        }

        .dropdown-item.logout:hover {
          background: rgba(255, 107, 107, 0.1);
        }

        @media (max-width: 600px) {
          .nav-text {
            display: none;
          }
          
          .logo-text {
            display: none;
          }
          
          .user-name {
            display: none;
          }
        }
      `}</style>
    </nav>
  )
}
