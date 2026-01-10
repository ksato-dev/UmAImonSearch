'use client'

import { useEffect, useRef, useState } from 'react'

interface Live2DCharacterProps {
  modelPath: string
  width?: number
  height?: number
}

export default function Live2DCharacter({
  modelPath,
  width = 200,
  height = 200,
}: Live2DCharacterProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const appRef = useRef<any>(null)
  const modelRef = useRef<any>(null)
  const initializingRef = useRef(false)
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading')
  const [errorMsg, setErrorMsg] = useState<string>('')

  useEffect(() => {
    let isMounted = true

    // 初期化中フラグで二重初期化を防ぐ
    if (initializingRef.current) return
    initializingRef.current = true

    const loadCubismCore = (): Promise<void> => {
      return new Promise((resolve, reject) => {
        if ((window as any).Live2DCubismCore) {
          resolve()
          return
        }

        const script = document.createElement('script')
        script.src = 'https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js'
        script.onload = () => resolve()
        script.onerror = () => reject(new Error('Cubism Core load failed'))
        document.head.appendChild(script)
      })
    }

    const initLive2D = async () => {
      if (!containerRef.current) {
        initializingRef.current = false
        return
      }

      try {
        await loadCubismCore()

        if (!isMounted) {
          initializingRef.current = false
          return
        }

        const PIXI = await import('pixi.js')
        const { Live2DModel } = await import('pixi-live2d-display/cubism4')

        Live2DModel.registerTicker(PIXI.Ticker)

        // コンテナをクリア
        if (containerRef.current) {
          while (containerRef.current.firstChild) {
            containerRef.current.removeChild(containerRef.current.firstChild)
          }
        }

        if (!isMounted || !containerRef.current) {
          initializingRef.current = false
          return
        }

        const app = new PIXI.Application({
          width,
          height,
          backgroundAlpha: 0,
          antialias: true,
          resolution: window.devicePixelRatio || 1,
          autoDensity: true,
        })

        if (!isMounted || !containerRef.current) {
          app.destroy(true)
          initializingRef.current = false
          return
        }

        containerRef.current.appendChild(app.view as HTMLCanvasElement)
        appRef.current = app

        const model = await Live2DModel.from(modelPath, {
          autoInteract: false,
        })

        if (!isMounted || !appRef.current || !appRef.current.stage) {
          model.destroy()
          initializingRef.current = false
          return
        }

        modelRef.current = model

        const scale = Math.min(
          width / model.width,
          height / model.height
        ) * 0.9

        model.scale.set(scale)
        model.anchor.set(0.5, 0.5)
        model.x = width / 2
        model.y = height / 2

        // stage が存在するか再確認
        if (appRef.current && appRef.current.stage) {
          appRef.current.stage.addChild(model as any)
        }

        if (model.internalModel?.motionManager) {
          model.internalModel.motionManager.startMotion('Idle', 0)
        }

        if (isMounted) {
          setStatus('loaded')
        }
        initializingRef.current = false
      } catch (err) {
        console.error('Live2D load error:', err)
        if (isMounted) {
          setStatus('error')
          setErrorMsg(err instanceof Error ? err.message : String(err))
        }
        initializingRef.current = false
      }
    }

    initLive2D()

    return () => {
      isMounted = false
      try {
        if (modelRef.current) {
          modelRef.current.destroy()
          modelRef.current = null
        }
        if (appRef.current) {
          appRef.current.destroy(true, { children: true, texture: true, baseTexture: true })
          appRef.current = null
        }
      } catch (e) {
        console.warn('Cleanup error:', e)
      }
      initializingRef.current = false
    }
  }, [modelPath, width, height])

  return (
    <div style={{ width, height, position: 'relative' }}>
      {status === 'loading' && (
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#a5b4fc',
          fontSize: '0.8rem',
        }}>
          <div style={{
            width: 32,
            height: 32,
            border: '3px solid rgba(165, 180, 252, 0.3)',
            borderTopColor: '#a5b4fc',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite',
          }} />
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          <p style={{ marginTop: 8 }}>🐰 読み込み中...</p>
        </div>
      )}
      {status === 'error' && (
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#f87171',
          fontSize: '0.75rem',
          textAlign: 'center',
          padding: 8,
        }}>
          <p>⚠️ エラー</p>
          <p style={{ fontSize: '0.65rem', opacity: 0.8 }}>{errorMsg}</p>
        </div>
      )}
      <div
        ref={containerRef}
        style={{
          width: '100%',
          height: '100%',
          opacity: status === 'loaded' ? 1 : 0,
          transition: 'opacity 0.5s ease',
        }}
      />
    </div>
  )
}
