'use client'

import { useState, useEffect } from 'react'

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
  types?: string[]
  photos?: Array<{
    name: string
    widthPx: number
    heightPx: number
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
  onPhotoClick?: (photos: string[], placeName: string, initialIndex: number) => void
  onFocusMap?: (lat: number, lng: number) => void
}

export default function GooglePlaceCard({ place, apiKey, centerLat, centerLng, videos, onVideoClick, onPhotoClick, onFocusMap }: GooglePlaceCardProps) {
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0)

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

  // 全ての写真URLを取得（バックエンドで生成されたURLを優先）
  const photoUrls = place.photos?.map(photo => {
    // バックエンドで生成されたURLがあればそれを使用
    if (photo.url) return photo.url
    // フォールバック: apiKeyがあれば自分で生成
    if (apiKey) return `https://places.googleapis.com/v1/${photo.name}/media?maxWidthPx=800&key=${apiKey}`
    return ''
  }).filter(url => url !== '') || []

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
  const nextPhoto = () => {
    setCurrentPhotoIndex((prev) => (prev + 1) % photoUrls.length)
  }
  const prevPhoto = () => {
    setCurrentPhotoIndex((prev) => (prev - 1 + photoUrls.length) % photoUrls.length)
  }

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
            <div className="photo-gallery">
              <button
                type="button"
                onClick={() => onPhotoClick?.(photoUrls, place.displayName.text, currentPhotoIndex)}
                className="media-thumbnail-btn"
              >
                <img
                  src={photoUrls[currentPhotoIndex]}
                  alt=""
                  className="media-thumbnail-img"
                />
                <div className="media-play-overlay photo">
                  <div className="media-play-icon photo">
                    <span>🔍</span>
                  </div>
                </div>
                <div className="media-count-badge">
                  📷 {currentPhotoIndex + 1} / {photoUrls.length}
                </div>
              </button>
              {/* 写真ナビゲーション */}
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
          <h3 style={{ margin: 0 }}>{place.displayName.text}</h3>
          <span style={{ background: '#4285f4', color: 'white', padding: '2px 8px', borderRadius: '4px', fontSize: '0.75rem' }}>
            Google
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px', flexWrap: 'wrap' }}>
          {place.rating && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ fontSize: '1.2rem', fontWeight: 'bold', color: '#ffa000' }}>
                ⭐ {place.rating.toFixed(1)}
              </span>
              <span style={{ fontSize: '0.9rem', color: '#666' }}>
                ({place.userRatingCount?.toLocaleString()}件)
              </span>
            </div>
          )}
          
          {distance !== null && (
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '4px',
              padding: '4px 10px',
              background: '#e0f2fe',
              borderRadius: '12px',
              fontSize: '0.9rem',
              fontWeight: '600',
              color: '#0369a1'
            }}>
              <span>📍</span>
              <span>{formatDistance(distance)}</span>
            </div>
          )}
          
          {place.priceLevel && getPriceLevelText(place.priceLevel).symbol && (
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '4px',
              padding: '4px 10px',
              background: '#dcfce7',
              borderRadius: '12px',
              fontSize: '0.9rem',
              fontWeight: '600',
              color: '#16a34a'
            }}>
              <span>{getPriceLevelText(place.priceLevel).symbol}</span>
              <span style={{ fontSize: '0.8rem', color: '#22c55e' }}>{getPriceLevelText(place.priceLevel).label}</span>
            </div>
          )}
        </div>

        <div className="shop-detail">
          <div className="shop-detail-item">
            <span className="shop-detail-label">📍 住所:</span>
            <span>{place.formattedAddress}</span>
          </div>

          {place.nationalPhoneNumber && (
            <div className="shop-detail-item">
              <span className="shop-detail-label">📞 電話:</span>
              <span>{place.nationalPhoneNumber}</span>
            </div>
          )}

          {place.currentOpeningHours && (
            <div className="shop-detail-item">
              <span className="shop-detail-label">🕐 営業状況:</span>
              <span style={{ color: place.currentOpeningHours.openNow ? '#4caf50' : '#f44336', fontWeight: 'bold' }}>
                {place.currentOpeningHours.openNow ? '営業中' : '営業時間外'}
              </span>
            </div>
          )}
        </div>

        {place.currentOpeningHours?.weekdayDescriptions && (
          <details style={{ marginTop: '12px', fontSize: '0.9rem' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600, color: '#555' }}>営業時間</summary>
            <div style={{ marginTop: '8px', paddingLeft: '12px' }}>
              {place.currentOpeningHours.weekdayDescriptions.map((desc, idx) => (
                <div key={idx} style={{ marginBottom: '4px', color: '#666' }}>{desc}</div>
              ))}
            </div>
          </details>
        )}

        <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
          {onFocusMap && (
            <button
              type="button"
              onClick={() => onFocusMap(place.location.latitude, place.location.longitude)}
              className="shop-link"
              style={{ background: '#f59e0b', border: 'none', cursor: 'pointer' }}
            >
              🗺️ 周辺の地図を見る
            </button>
          )}
          {place.googleMapsUri && (
            <a
              href={place.googleMapsUri}
              target="_blank"
              rel="noopener noreferrer"
              className="shop-link"
              style={{ background: '#4285f4' }}
            >
              Google マップで見る →
            </a>
          )}
          {showWebsite && (
            <a
              href={place.websiteUri}
              target="_blank"
              rel="noopener noreferrer"
              className="shop-link"
              style={{ background: '#34a853' }}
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

        .media-play-overlay.photo {
          background: rgba(0,0,0,0.2);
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

        .media-play-icon.photo {
          background: rgba(255,255,255,0.9);
          width: 50px;
          height: 50px;
        }

        .media-play-icon.photo span {
          font-size: 24px;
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

        @media (max-width: 768px) {
          .google-place-card.has-media {
            grid-template-columns: 1fr;
          }

          .media-thumbnail-btn {
            height: 180px;
          }
        }
      `}</style>
    </div>
  )
}
