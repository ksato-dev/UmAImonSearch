'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export default function Home() {
  const router = useRouter()

  useEffect(() => {
    router.replace('/gourmet')
  }, [router])

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100vh',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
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
