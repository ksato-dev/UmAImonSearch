'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetch } from '../lib/config'

interface User {
  id: string
  name: string
  email?: string
  createdAt?: string
}

export default function LoginPage() {
  const router = useRouter()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [existingUsers, setExistingUsers] = useState<User[]>([])
  const [showUserList, setShowUserList] = useState(false)

  // 既存ユーザー一覧を取得
  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const res = await apiFetch('/api/auth/users')
        if (res.ok) {
          const data = await res.json()
          setExistingUsers(data.users || [])
        }
      } catch (err) {
        console.error('ユーザー一覧取得エラー:', err)
      }
    }
    fetchUsers()
  }, [])

  // 既にログイン済みの場合はリダイレクト
  useEffect(() => {
    const user = localStorage.getItem('umaimo_user')
    if (user) {
      router.replace('/gourmet')
    }
  }, [router])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setIsLoading(true)

    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login'
      const body = mode === 'register' 
        ? { name, email: email || undefined }
        : { name }

      const res = await apiFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'エラーが発生しました')
        return
      }

      // ログイン成功 - ユーザー情報をlocalStorageに保存
      localStorage.setItem('umaimo_user', JSON.stringify(data.user))
      
      // グルメ画面へリダイレクト
      router.replace('/gourmet')
    } catch (err) {
      setError('通信エラーが発生しました')
      console.error(err)
    } finally {
      setIsLoading(false)
    }
  }

  const handleSelectUser = (user: User) => {
    setName(user.name)
    setShowUserList(false)
    setMode('login')
  }

  return (
    <div className="login-page">
      <div className="login-container">
        <div className="login-header">
          <div className="login-logo">🍽️</div>
          <h1>うまいもんサーチ</h1>
          <p className="login-subtitle">あなたの食の好みを記録・分析</p>
        </div>

        <div className="login-tabs">
          <button 
            className={`login-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => setMode('login')}
          >
            ログイン
          </button>
          <button 
            className={`login-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => setMode('register')}
          >
            新規登録
          </button>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label htmlFor="name">ユーザー名</label>
            <div className="input-with-button">
              <input
                id="name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="お名前を入力"
                required
                autoComplete="username"
              />
              {existingUsers.length > 0 && (
                <button 
                  type="button" 
                  className="user-list-toggle"
                  onClick={() => setShowUserList(!showUserList)}
                  title="既存ユーザーから選択"
                >
                  👥
                </button>
              )}
            </div>
            {showUserList && existingUsers.length > 0 && (
              <div className="user-list-dropdown">
                <div className="user-list-header">既存ユーザーを選択</div>
                {existingUsers.map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    className="user-list-item"
                    onClick={() => handleSelectUser(user)}
                  >
                    <span className="user-avatar">👤</span>
                    <span className="user-name">{user.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {mode === 'register' && (
            <div className="form-group">
              <label htmlFor="email">メールアドレス（任意）</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@email.com"
                autoComplete="email"
              />
            </div>
          )}

          {error && <div className="login-error">{error}</div>}

          <button 
            type="submit" 
            className="login-submit"
            disabled={isLoading || !name.trim()}
          >
            {isLoading ? '処理中...' : mode === 'register' ? '登録してはじめる' : 'ログイン'}
          </button>
        </form>

        <div className="login-footer">
          <p className="login-hint">
            {mode === 'login' 
              ? '初めての方は「新規登録」タブから登録してください'
              : '同じ名前で登録するとログインになります'}
          </p>
        </div>
      </div>

      <style jsx>{`
        .login-page {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
          padding: 20px;
        }

        .login-container {
          width: 100%;
          max-width: 400px;
          background: rgba(255, 255, 255, 0.05);
          backdrop-filter: blur(20px);
          border-radius: 24px;
          padding: 40px 32px;
          border: 1px solid rgba(255, 255, 255, 0.1);
          box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
        }

        .login-header {
          text-align: center;
          margin-bottom: 32px;
        }

        .login-logo {
          font-size: 64px;
          margin-bottom: 16px;
          animation: bounce 2s infinite;
        }

        @keyframes bounce {
          0%, 20%, 50%, 80%, 100% { transform: translateY(0); }
          40% { transform: translateY(-10px); }
          60% { transform: translateY(-5px); }
        }

        .login-header h1 {
          font-size: 28px;
          color: #fff;
          margin: 0 0 8px 0;
          font-weight: 700;
          letter-spacing: 0.5px;
        }

        .login-subtitle {
          color: rgba(255, 255, 255, 0.6);
          font-size: 14px;
          margin: 0;
        }

        .login-tabs {
          display: flex;
          gap: 8px;
          margin-bottom: 24px;
          background: rgba(0, 0, 0, 0.2);
          border-radius: 12px;
          padding: 4px;
        }

        .login-tab {
          flex: 1;
          padding: 12px 16px;
          border: none;
          background: transparent;
          color: rgba(255, 255, 255, 0.6);
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          border-radius: 8px;
          transition: all 0.2s ease;
        }

        .login-tab:hover {
          color: rgba(255, 255, 255, 0.8);
        }

        .login-tab.active {
          background: linear-gradient(135deg, #ff6b6b, #ffa500);
          color: #fff;
        }

        .login-form {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .form-group {
          position: relative;
        }

        .form-group label {
          display: block;
          color: rgba(255, 255, 255, 0.8);
          font-size: 13px;
          font-weight: 500;
          margin-bottom: 8px;
        }

        .input-with-button {
          display: flex;
          gap: 8px;
        }

        .input-with-button input {
          flex: 1;
        }

        .form-group input {
          width: 100%;
          padding: 14px 16px;
          border: 2px solid rgba(255, 255, 255, 0.1);
          background: rgba(255, 255, 255, 0.05);
          border-radius: 12px;
          font-size: 15px;
          color: #fff;
          transition: all 0.2s ease;
        }

        .form-group input::placeholder {
          color: rgba(255, 255, 255, 0.4);
        }

        .form-group input:focus {
          outline: none;
          border-color: #ff6b6b;
          background: rgba(255, 255, 255, 0.08);
        }

        .user-list-toggle {
          padding: 14px 16px;
          border: 2px solid rgba(255, 255, 255, 0.1);
          background: rgba(255, 255, 255, 0.05);
          border-radius: 12px;
          font-size: 18px;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .user-list-toggle:hover {
          background: rgba(255, 255, 255, 0.1);
          border-color: rgba(255, 255, 255, 0.2);
        }

        .user-list-dropdown {
          position: absolute;
          top: 100%;
          left: 0;
          right: 0;
          background: #1a1a2e;
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 12px;
          margin-top: 8px;
          overflow: hidden;
          z-index: 10;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
        }

        .user-list-header {
          padding: 12px 16px;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.5);
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          font-weight: 600;
        }

        .user-list-item {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 16px;
          border: none;
          background: transparent;
          color: #fff;
          font-size: 14px;
          cursor: pointer;
          transition: all 0.2s ease;
          text-align: left;
        }

        .user-list-item:hover {
          background: rgba(255, 107, 107, 0.1);
        }

        .user-avatar {
          font-size: 20px;
        }

        .user-name {
          font-weight: 500;
        }

        .login-error {
          background: rgba(239, 68, 68, 0.1);
          border: 1px solid rgba(239, 68, 68, 0.3);
          color: #ef4444;
          padding: 12px 16px;
          border-radius: 8px;
          font-size: 13px;
        }

        .login-submit {
          padding: 16px;
          border: none;
          border-radius: 12px;
          background: linear-gradient(135deg, #ff6b6b, #ffa500);
          color: #fff;
          font-size: 16px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .login-submit:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 10px 20px rgba(255, 107, 107, 0.3);
        }

        .login-submit:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .login-footer {
          margin-top: 24px;
          text-align: center;
        }

        .login-hint {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.5);
          margin: 0;
        }
      `}</style>
    </div>
  )
}
