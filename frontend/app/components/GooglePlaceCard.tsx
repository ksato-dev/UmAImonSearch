'use client'

import { useState, useEffect, useRef, useCallback } from 'react'

interface GooglePlace {
  id: string
  displayName: {
    text: string
    languageCode: string
  }
  formattedAddress: string
  location: {
    latitude: number
    longitude: number
  }
  rating?: number
  userRatingCount?: number
  priceLevel?: string
  primaryType?: string
  primaryTypeDisplayName?: {
    text: string
  }
  types?: string[]
  photos?: Array<{
    name: string
    widthPx?: number
    heightPx?: number
    url?: string  // バックエンドで生成された画像URL
  }>
  currentOpeningHours?: {
    openNow: boolean
    weekdayDescriptions?: string[]
  }
  internationalPhoneNumber?: string
  nationalPhoneNumber?: string
  websiteUri?: string
  googleMapsUri?: string
}

interface YouTubeVideo {
  videoId: string
  title: string
  description: string
  thumbnailUrl: string
  channelTitle: string
}

interface GooglePlaceCardProps {
  place: GooglePlace
  apiKey?: string
  centerLat?: number
  centerLng?: number
  videos?: YouTubeVideo[]
  onVideoClick?: (videos: YouTubeVideo[], placeName: string) => void
  onPhotoClick?: (photos: string[], placeName: string, initialIndex: number, placeId: string) => void
  onFocusMap?: (lat: number, lng: number) => void
  isSaved?: boolean
  onSave?: (place: GooglePlace, isSaved: boolean, selectedPhotoUrl?: string) => void
  selectedPhotoIndex?: number  // 親コンポーネントから選択された写真インデックス
}

export default function GooglePlaceCard({ place, apiKey, centerLat, centerLng, videos, onVideoClick, onPhotoClick, onFocusMap, isSaved = false, onSave, selectedPhotoIndex }: GooglePlaceCardProps) {
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(selectedPhotoIndex ?? 0)
  const [localSaved, setLocalSaved] = useState(isSaved)
  const [isSaving, setIsSaving] = useState(false)

  // isSaved propが変更されたら同期
  useEffect(() => {
    setLocalSaved(isSaved)
  }, [isSaved])

  // selectedPhotoIndex propが変更されたら同期
  useEffect(() => {
    if (selectedPhotoIndex !== undefined) {
      setCurrentPhotoIndex(selectedPhotoIndex)
    }
  }, [selectedPhotoIndex])

  // 全ての写真URLを取得（バックエンドで生成されたURLを優先）
  const photoUrls = place.photos?.map(photo => {
    // バックエンドで生成されたURLがあればそれを使用
    if (photo.url) return photo.url
    // フォールバック: apiKeyがあれば自分で生成
    if (apiKey) return `https://places.googleapis.com/v1/${photo.name}/media?maxWidthPx=800&key=${apiKey}`
    return ''
  }).filter(url => url !== '') || []

  // 保存/解除ボタンのハンドラー
  const handleSaveClick = async () => {
    if (!onSave || isSaving) return
    
    setIsSaving(true)
    const newSavedState = !localSaved
    // 現在表示中の写真URLを取得
    const selectedPhotoUrl = photoUrls[currentPhotoIndex] || photoUrls[0] || undefined
    
    // 楽観的UI更新
    setLocalSaved(newSavedState)
    
    try {
      await onSave(place, newSavedState, selectedPhotoUrl)
    } catch (error) {
      // エラー時は状態を戻す
      setLocalSaved(!newSavedState)
      console.error('保存エラー:', error)
    } finally {
      setIsSaving(false)
    }
  }
  
  // スワイプ用の状態
  const touchStartX = useRef<number | null>(null)
  const touchEndX = useRef<number | null>(null)
  const minSwipeDistance = 50 // スワイプと判定する最小距離

  const getPriceLevelText = (level?: string): { symbol: string; label: string } => {
    switch (level) {
      case 'PRICE_LEVEL_INEXPENSIVE':
        return { symbol: '¥', label: 'リーズナブル' }
      case 'PRICE_LEVEL_MODERATE':
        return { symbol: '¥¥', label: '普通' }
      case 'PRICE_LEVEL_EXPENSIVE':
        return { symbol: '¥¥¥', label: '高め' }
      case 'PRICE_LEVEL_VERY_EXPENSIVE':
        return { symbol: '¥¥¥¥', label: '高級' }
      default:
        return { symbol: '', label: '' }
    }
  }

  // 距離を計算（Haversine formula）
  const calculateDistance = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
    const R = 6371000 // 地球の半径（メートル）
    const lat1Rad = lat1 * Math.PI / 180
    const lat2Rad = lat2 * Math.PI / 180
    const dLat = (lat2 - lat1) * Math.PI / 180
    const dLng = (lng2 - lng1) * Math.PI / 180
    
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1Rad) * Math.cos(lat2Rad) *
              Math.sin(dLng/2) * Math.sin(dLng/2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
    
    return R * c
  }

  // 距離を表示用にフォーマット
  const formatDistance = (meters: number): string => {
    if (meters < 1000) {
      return `${Math.round(meters)}m`
    } else {
      return `${(meters / 1000).toFixed(1)}km`
    }
  }

  // 現在地から店舗までの距離を計算
  const distance = centerLat && centerLng 
    ? calculateDistance(centerLat, centerLng, place.location.latitude, place.location.longitude)
    : null

  // ウェブサイトのドメインが店舗名と関連しているかをチェック
  const isWebsiteRelevant = (storeName: string, websiteUrl: string): boolean => {
    try {
      const url = new URL(websiteUrl)
      const domain = url.hostname.toLowerCase().replace('www.', '')
      const storeNameLower = storeName.toLowerCase()
      
      // 店舗名から主要なキーワードを抽出（カタカナ、ひらがな、漢字、英数字）
      // 支店名（〇〇店）を除去
      const cleanedName = storeNameLower.replace(/[\s　]*(店|本店|支店|.+店)$/g, '').trim()
      
      // 店舗名の各部分をチェック
      const nameParts = cleanedName.split(/[\s　・/]+/).filter(part => part.length >= 2)
      
      // いずれかのキーワードがドメインに含まれていればOK
      for (const part of nameParts) {
        // ひらがな・カタカナ・漢字はそのままチェック
        if (domain.includes(part)) {
          return true
        }
        // 簡易的なローマ字変換チェック（主要なパターンのみ）
        const romanized = part
          .replace(/ラーメン/g, 'ramen')
          .replace(/らーめん/g, 'ramen')
          .replace(/豚/g, 'ton')
          .replace(/山/g, 'yama')
          .replace(/家/g, 'ya')
          .replace(/屋/g, 'ya')
          .replace(/丸/g, 'maru')
          .replace(/亀/g, 'kame')
        if (romanized !== part && domain.includes(romanized)) {
          return true
        }
      }
      
      // 既知の問題のあるドメイン（異なるブランドのサイト）をブロック
      const blockedDomains = [
        'ganso-aburado.com',  // 元祖油堂（豚山とは別ブランド）
      ]
      if (blockedDomains.some(blocked => domain.includes(blocked))) {
        // ドメインがブロックリストにあり、店舗名に関連がない場合は非表示
        if (!domain.includes('butayama') && !domain.includes('豚山')) {
          return false
        }
      }
      
      // Google系のURL（maps.google.comなど）は表示しない
      if (domain.includes('google.com') || domain.includes('google.co.jp')) {
        return false
      }
      
      // デフォルトで表示（誤検知を避けるため）
      return true
    } catch {
      return true
    }
  }

  // ウェブサイトを表示するかどうか
  const showWebsite = place.websiteUri && isWebsiteRelevant(place.displayName.text, place.websiteUri)

  const hasVideos = videos && videos.length > 0 && onVideoClick
  const hasPhotos = photoUrls.length > 0  // バックエンドでURL生成済みなのでapiKeyチェック不要
  const hasMedia = hasVideos || hasPhotos

  // 動画が0件なら自動的に画像モード、それ以外はデフォルト動画モード
  const [mediaMode, setMediaMode] = useState<'video' | 'photo'>(hasVideos ? 'video' : 'photo')
  // ユーザーが手動で選択したかどうかを追跡
  const [userSelected, setUserSelected] = useState(false)

  // videos が変更されたときにモードを更新（ユーザーが手動選択していない場合のみ）
  useEffect(() => {
    if (userSelected) return  // ユーザーが手動で選択した場合は変更しない
    if (!hasVideos && hasPhotos) {
      setMediaMode('photo')
    } else if (hasVideos) {
      setMediaMode('video')
    }
  }, [hasVideos, hasPhotos, userSelected])

  // 写真の前後ナビゲーション
  const nextPhoto = useCallback(() => {
    setCurrentPhotoIndex((prev) => (prev + 1) % photoUrls.length)
  }, [photoUrls.length])
  
  const prevPhoto = useCallback(() => {
    setCurrentPhotoIndex((prev) => (prev - 1 + photoUrls.length) % photoUrls.length)
  }, [photoUrls.length])

  // スワイプハンドラー
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX
    touchEndX.current = null
  }, [])

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    touchEndX.current = e.touches[0].clientX
  }, [])

  const handleTouchEnd = useCallback(() => {
    if (touchStartX.current === null || touchEndX.current === null) return
    
    const distance = touchStartX.current - touchEndX.current
    const isLeftSwipe = distance > minSwipeDistance
    const isRightSwipe = distance < -minSwipeDistance
    
    if (isLeftSwipe && photoUrls.length > 1) {
      nextPhoto()
    } else if (isRightSwipe && photoUrls.length > 1) {
      prevPhoto()
    }
    
    touchStartX.current = null
    touchEndX.current = null
  }, [photoUrls.length, nextPhoto, prevPhoto])

  // 現在のメディアを表示すべきか
  const showVideo = mediaMode === 'video' && hasVideos
  const showPhoto = mediaMode === 'photo' && hasPhotos

  return (
    <div className={`google-place-card ${hasMedia ? 'has-media' : ''}`}>
      {/* メディアエリア（左側） */}
      {hasMedia && (
        <div className="media-area">
          {/* 動画サムネイル */}
          {showVideo && (
            <button
              type="button"
              onClick={() => onVideoClick(videos!, place.displayName.text)}
              className="media-thumbnail-btn"
            >
              <img
                src={videos![0].thumbnailUrl}
                alt=""
                className="media-thumbnail-img"
              />
              <div className="media-play-overlay">
                <div className="media-play-icon video">
                  <span>▶</span>
                </div>
              </div>
              <div className="media-count-badge">
                🎬 {videos!.length > 1 ? `${videos!.length}本` : '動画'}
              </div>
            </button>
          )}

          {/* 写真表示 */}
          {showPhoto && (
            <div 
              className="photo-gallery"
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            >
              <button
                type="button"
                onClick={() => onPhotoClick?.(photoUrls, place.displayName.text, currentPhotoIndex, place.id)}
                className="media-thumbnail-btn"
              >
                <img
                  src={photoUrls[currentPhotoIndex]}
                  alt=""
                  className="media-thumbnail-img"
                />
                <div className="media-count-badge">
                  📷 {currentPhotoIndex + 1} / {photoUrls.length}
                </div>
              </button>
              {/* 写真ナビゲーション（PC用、スマホでは非表示） */}
              {photoUrls.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); prevPhoto() }}
                    className="photo-nav-btn prev"
                    aria-label="前の写真"
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); nextPhoto() }}
                    className="photo-nav-btn next"
                    aria-label="次の写真"
                  >
                    ▶
                  </button>
                  {/* スワイプインジケーター（スマホ用） */}
                  <div className="swipe-indicator">
                    {photoUrls.map((_, idx) => (
                      <span 
                        key={idx} 
                        className={`swipe-dot ${idx === currentPhotoIndex ? 'active' : ''}`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {/* トグルボタン（メディアの下に配置） */}
          {hasVideos && hasPhotos && (
            <div className="media-toggle">
              <button
                type="button"
                className={`toggle-btn ${mediaMode === 'video' ? 'active' : ''}`}
                onClick={() => { setUserSelected(true); setMediaMode('video') }}
              >
                🎬 動画
              </button>
              <button
                type="button"
                className={`toggle-btn ${mediaMode === 'photo' ? 'active' : ''}`}
                onClick={() => { setUserSelected(true); setMediaMode('photo') }}
              >
                📷 写真
              </button>
            </div>
          )}
        </div>
      )}
      
      <div className="shop-info">
        <div className="shop-header">
          <h3 className="shop-title">{place.displayName.text}</h3>
          <span className="google-badge">
            Google
          </span>
        </div>

        <div className="shop-meta">
          {place.rating && (
            <div className="rating-badge">
              <span className="rating-value">
                ⭐ {place.rating.toFixed(1)}
              </span>
              <span className="rating-count">
                ({place.userRatingCount?.toLocaleString()}件)
              </span>
            </div>
          )}
          
          {distance !== null && (
            <div className="distance-badge">
              <span>📍</span>
              <span>{formatDistance(distance)}</span>
            </div>
          )}
          
          {place.priceLevel && getPriceLevelText(place.priceLevel).symbol && (
            <div className="price-badge">
              <span>{getPriceLevelText(place.priceLevel).symbol}</span>
              <span className="price-label">{getPriceLevelText(place.priceLevel).label}</span>
            </div>
          )}
        </div>

        <div className="shop-detail">
          <div className="shop-detail-item">
            <span className="shop-detail-label">📍 住所:</span>
            <span className="shop-detail-value">{place.formattedAddress}</span>
          </div>

          {place.nationalPhoneNumber && (
            <div className="shop-detail-item">
              <span className="shop-detail-label">📞 電話:</span>
              <span className="shop-detail-value">{place.nationalPhoneNumber}</span>
            </div>
          )}

          {place.currentOpeningHours && (
            <div className="shop-detail-item">
              <span className="shop-detail-label">🕐 営業状況:</span>
              <span className={`status-badge ${place.currentOpeningHours.openNow ? 'open' : 'closed'}`}>
                {place.currentOpeningHours.openNow ? '営業中' : '営業時間外'}
              </span>
            </div>
          )}
        </div>

        {place.currentOpeningHours?.weekdayDescriptions && (
          <details className="hours-details">
            <summary>営業時間</summary>
            <div className="hours-list">
              {place.currentOpeningHours.weekdayDescriptions.map((desc, idx) => (
                <div key={idx}>{desc}</div>
              ))}
            </div>
          </details>
        )}

        <div className="shop-actions">
          {onSave && (
            <button
              type="button"
              onClick={handleSaveClick}
              disabled={isSaving}
              className={`shop-link save-btn ${localSaved ? 'saved' : ''}`}
            >
              {isSaving ? '...' : localSaved ? '💖 保存済み' : '🤍 保存する'}
            </button>
          )}
          {onFocusMap && (
            <button
              type="button"
              onClick={() => onFocusMap(place.location.latitude, place.location.longitude)}
              className="shop-link map-btn"
            >
              🗺️ 地図を見る
            </button>
          )}
          {place.googleMapsUri && (
            <a
              href={place.googleMapsUri}
              target="_blank"
              rel="noopener noreferrer"
              className="shop-link google-btn"
            >
              Google マップ →
            </a>
          )}
          {showWebsite && (
            <a
              href={place.websiteUri}
              target="_blank"
              rel="noopener noreferrer"
              className="shop-link website-btn"
            >
              ウェブサイト →
            </a>
          )}
        </div>
      </div>

      <style jsx>{`
        .google-place-card {
          background: white;
          border-radius: 12px;
          padding: 20px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
          transition: all 0.3s;
          border-left: 4px solid #4285f4;
        }

        .google-place-card.has-media {
          display: grid;
          grid-template-columns: 300px 1fr;
          gap: 24px;
        }

        .google-place-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
        }

        .media-area {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .media-toggle {
          display: flex;
          gap: 4px;
          background: #f0f0f0;
          padding: 4px;
          border-radius: 8px;
        }

        .toggle-btn {
          flex: 1;
          padding: 8px 12px;
          border: none;
          background: transparent;
          border-radius: 6px;
          cursor: pointer;
          font-size: 0.85rem;
          font-weight: 600;
          color: #666;
          transition: all 0.2s;
          -webkit-tap-highlight-color: transparent;
        }

        .toggle-btn:hover {
          background: rgba(255,255,255,0.5);
        }

        .toggle-btn.active {
          background: white;
          color: #333;
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }

        .media-thumbnail-btn {
          width: 100%;
          height: 200px;
          padding: 0;
          border: none;
          background: none;
          cursor: pointer;
          position: relative;
          border-radius: 10px;
          overflow: hidden;
          -webkit-tap-highlight-color: transparent;
        }

        .media-thumbnail-btn:hover .media-play-overlay {
          background: rgba(0,0,0,0.5);
        }

        .media-thumbnail-btn:hover .media-play-icon {
          transform: scale(1.1);
        }

        .media-thumbnail-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          border-radius: 10px;
        }

        .media-play-overlay {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(0,0,0,0.3);
          border-radius: 10px;
          transition: background 0.2s;
        }

        .media-play-icon {
          width: 56px;
          height: 56px;
          background: rgba(255,0,0,0.9);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 12px rgba(0,0,0,0.4);
          transition: transform 0.2s;
        }

        .media-play-icon.video span {
          color: white;
          font-size: 22px;
          margin-left: 4px;
        }

        .media-count-badge {
          position: absolute;
          bottom: 10px;
          left: 10px;
          background: rgba(0,0,0,0.85);
          color: white;
          font-size: 13px;
          font-weight: bold;
          padding: 6px 12px;
          border-radius: 6px;
        }

        .photo-gallery {
          position: relative;
          width: 100%;
        }

        .photo-nav-btn {
          position: absolute;
          top: 50%;
          transform: translateY(-50%);
          width: 36px;
          height: 36px;
          border: none;
          background: rgba(255,255,255,0.9);
          color: #333;
          border-radius: 50%;
          cursor: pointer;
          font-size: 14px;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 2px 8px rgba(0,0,0,0.2);
          transition: all 0.2s;
          z-index: 10;
          -webkit-tap-highlight-color: transparent;
        }

        .photo-nav-btn:hover {
          background: white;
          transform: translateY(-50%) scale(1.1);
        }

        .photo-nav-btn.prev {
          left: 8px;
        }

        .photo-nav-btn.next {
          right: 8px;
        }

        /* スワイプインジケーター */
        .swipe-indicator {
          display: none;
          position: absolute;
          bottom: 10px;
          right: 10px;
          gap: 4px;
          z-index: 10;
        }

        .swipe-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: rgba(255,255,255,0.5);
          transition: all 0.2s;
        }

        .swipe-dot.active {
          width: 16px;
          border-radius: 3px;
          background: white;
        }

        /* タブレット用 */
        @media (max-width: 1024px) {
          .google-place-card.has-media {
            grid-template-columns: 250px 1fr;
            gap: 16px;
          }
        }

        /* スマホ用 */
        @media (max-width: 768px) {
          .google-place-card {
            padding: 14px;
            border-radius: 10px;
          }

          .google-place-card.has-media {
            grid-template-columns: 1fr;
            gap: 12px;
          }

          .media-thumbnail-btn {
            height: 200px;
          }

          .media-play-icon {
            width: 48px;
            height: 48px;
          }

          .media-play-icon.video span {
            font-size: 18px;
          }

          .media-count-badge {
            font-size: 11px;
            padding: 5px 10px;
          }

          .toggle-btn {
            padding: 8px 10px;
            font-size: 0.8rem;
          }

          /* スマホではナビボタン非表示、スワイプインジケーター表示 */
          .photo-nav-btn {
            display: none;
          }

          .swipe-indicator {
            display: flex;
          }

          .photo-gallery {
            touch-action: pan-y pinch-zoom;
          }
        }

        /* 小さいスマホ用 */
        @media (max-width: 480px) {
          .google-place-card {
            padding: 12px;
          }

          .media-thumbnail-btn {
            height: 180px;
          }

          .media-play-icon {
            width: 42px;
            height: 42px;
          }

          .media-play-icon.video span {
            font-size: 16px;
          }

          .toggle-btn {
            padding: 6px 8px;
            font-size: 0.75rem;
          }
        }

        /* shop-info 内のスタイル */
        .shop-header {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 8px;
          flex-wrap: wrap;
        }

        .shop-title {
          margin: 0;
          font-size: 1.3rem;
          color: #333;
        }

        .google-badge {
          background: #4285f4;
          color: white;
          padding: 2px 8px;
          border-radius: 4px;
          font-size: 0.75rem;
          flex-shrink: 0;
        }

        .shop-meta {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 12px;
          flex-wrap: wrap;
        }

        .rating-badge {
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .rating-value {
          font-size: 1.1rem;
          font-weight: bold;
          color: #ffa000;
        }

        .rating-count {
          font-size: 0.85rem;
          color: #666;
        }

        .distance-badge {
          display: flex;
          align-items: center;
          gap: 4px;
          padding: 4px 10px;
          background: #e0f2fe;
          border-radius: 12px;
          font-size: 0.85rem;
          font-weight: 600;
          color: #0369a1;
        }

        .price-badge {
          display: flex;
          align-items: center;
          gap: 4px;
          padding: 4px 10px;
          background: #dcfce7;
          border-radius: 12px;
          font-size: 0.85rem;
          font-weight: 600;
          color: #16a34a;
        }

        .price-label {
          font-size: 0.75rem;
          color: #22c55e;
        }

        .shop-detail-value {
          word-break: break-word;
        }

        .status-badge {
          font-weight: bold;
        }

        .status-badge.open {
          color: #4caf50;
        }

        .status-badge.closed {
          color: #f44336;
        }

        .hours-details {
          margin-top: 12px;
          font-size: 0.9rem;
        }

        .hours-details summary {
          cursor: pointer;
          font-weight: 600;
          color: #555;
        }

        .hours-list {
          margin-top: 8px;
          padding-left: 12px;
          color: #666;
        }

        .hours-list > div {
          margin-bottom: 4px;
        }

        .shop-actions {
          display: flex;
          gap: 8px;
          margin-top: 12px;
          flex-wrap: wrap;
        }

        .shop-link {
          display: inline-block;
          padding: 10px 16px;
          color: white;
          text-decoration: none;
          border-radius: 6px;
          font-weight: 600;
          font-size: 0.9rem;
          transition: all 0.3s;
          -webkit-tap-highlight-color: transparent;
          text-align: center;
        }

        .map-btn {
          background: #f59e0b;
          border: none;
          cursor: pointer;
        }

        .google-btn {
          background: #4285f4;
        }

        .website-btn {
          background: #34a853;
        }

        .save-btn {
          background: #f3f4f6;
          color: #374151;
          border: 2px solid #e5e7eb;
          transition: all 0.2s;
        }

        .save-btn:hover:not(:disabled) {
          background: #fef2f2;
          border-color: #fca5a5;
          color: #dc2626;
        }

        .save-btn.saved {
          background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);
          border-color: #f87171;
          color: #dc2626;
        }

        .save-btn.saved:hover:not(:disabled) {
          background: #fef2f2;
          border-color: #fca5a5;
        }

        .save-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        /* タッチデバイス用 */
        @media (hover: none) {
          .google-place-card:hover {
            transform: none;
          }

          .media-thumbnail-btn:hover .media-play-overlay {
            background: rgba(0,0,0,0.3);
          }

          .media-thumbnail-btn:hover .media-play-icon {
            transform: none;
          }

          .toggle-btn:hover {
            background: transparent;
          }

          .photo-nav-btn:hover {
            transform: translateY(-50%);
          }
        }

        /* スマホ用追加スタイル */
        @media (max-width: 768px) {
          .shop-title {
            font-size: 1.1rem;
          }

          .shop-meta {
            gap: 8px;
          }

          .rating-value {
            font-size: 1rem;
          }

          .rating-count {
            font-size: 0.8rem;
          }

          .distance-badge,
          .price-badge {
            padding: 3px 8px;
            font-size: 0.8rem;
          }

          .hours-details {
            font-size: 0.85rem;
          }

          .shop-actions {
            flex-direction: column;
            gap: 8px;
          }

          .shop-link {
            width: 100%;
            padding: 12px 16px;
            font-size: 0.85rem;
          }
        }

        /* 小さいスマホ用 */
        @media (max-width: 480px) {
          .shop-title {
            font-size: 1rem;
          }

          .shop-meta {
            gap: 6px;
          }

          .rating-value {
            font-size: 0.95rem;
          }

          .distance-badge,
          .price-badge {
            padding: 2px 6px;
            font-size: 0.75rem;
          }

          .shop-link {
            padding: 10px 14px;
            font-size: 0.8rem;
          }
        }
      `}</style>
    </div>
  )
}
