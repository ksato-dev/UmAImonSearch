'use client'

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
  centerLat?: number
  centerLng?: number
  videos?: YouTubeVideo[]
  onVideoClick?: (videos: YouTubeVideo[], placeName: string) => void
}

export default function GooglePlaceCard({ place, centerLat, centerLng, videos, onVideoClick }: GooglePlaceCardProps) {
  const getPriceLevelText = (level?: string) => {
    switch (level) {
      case 'PRICE_LEVEL_INEXPENSIVE':
        return '¥'
      case 'PRICE_LEVEL_MODERATE':
        return '¥¥'
      case 'PRICE_LEVEL_EXPENSIVE':
        return '¥¥¥'
      case 'PRICE_LEVEL_VERY_EXPENSIVE':
        return '¥¥¥¥'
      default:
        return '不明'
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

  const hasVideos = videos && videos.length > 0 && onVideoClick

  return (
    <div className={`google-place-card ${hasVideos ? 'has-video' : ''}`}>
      {/* 動画サムネイル（左側） */}
      {hasVideos && (
        <button
          type="button"
          onClick={() => onVideoClick(videos, place.displayName.text)}
          className="video-thumbnail-btn"
        >
          <img
            src={videos[0].thumbnailUrl}
            alt=""
            className="video-thumbnail-img"
          />
          {/* 再生アイコンオーバーレイ */}
          <div className="video-play-overlay">
            <div className="video-play-icon">
              <span>▶</span>
            </div>
          </div>
          {/* 動画数バッジ */}
          <div className="video-count-badge">
            🎬 {videos.length > 1 ? `${videos.length}本` : '動画'}
          </div>
        </button>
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
          
          {place.priceLevel && (
            <span style={{ fontSize: '1.1rem', color: '#4caf50' }}>
              {getPriceLevelText(place.priceLevel)}
            </span>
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
          {place.websiteUri && (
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

        .google-place-card.has-video {
          display: grid;
          grid-template-columns: 280px 1fr;
          gap: 24px;
        }

        .google-place-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
        }

        .video-thumbnail-btn {
          width: 100%;
          height: 220px;
          padding: 0;
          border: none;
          background: none;
          cursor: pointer;
          position: relative;
          border-radius: 10px;
          overflow: hidden;
        }

        .video-thumbnail-btn:hover .video-play-overlay {
          background: rgba(0,0,0,0.5);
        }

        .video-thumbnail-btn:hover .video-play-icon {
          transform: scale(1.1);
        }

        .video-thumbnail-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          border-radius: 10px;
        }

        .video-play-overlay {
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

        .video-play-icon {
          width: 60px;
          height: 60px;
          background: rgba(255,0,0,0.9);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 12px rgba(0,0,0,0.4);
          transition: transform 0.2s;
        }

        .video-play-icon span {
          color: white;
          font-size: 24px;
          margin-left: 4px;
        }

        .video-count-badge {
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

        @media (max-width: 768px) {
          .google-place-card.has-video {
            grid-template-columns: 1fr;
          }

          .video-thumbnail-btn {
            height: 200px;
          }
        }
      `}</style>
    </div>
  )
}

