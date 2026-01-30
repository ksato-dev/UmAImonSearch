'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { isLoggedIn } from './lib/config'

export default function Home() {
  const router = useRouter()

  useEffect(() => {
    // ログイン済みの場合はグルメ画面へ、未ログインの場合はログイン画面へ
    if (isLoggedIn()) {
      router.replace('/gourmet')
    } else {
      router.replace('/login')
    }
  }, [router])

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100vh',
      background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)'
    }}>
      <div style={{
        color: 'white',
        fontSize: '1.2rem',
        textAlign: 'center'
      }}>
        <div style={{ marginBottom: '16px', fontSize: '2rem' }}>🍽️</div>
        リダイレクト中...
      </div>
    </div>
  )
}
