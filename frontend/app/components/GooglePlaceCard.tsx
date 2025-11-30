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

interface GooglePlaceCardProps {
  place: GooglePlace
  apiKey?: string
  centerLat?: number
  centerLng?: number
}

export default function GooglePlaceCard({ place, apiKey, centerLat, centerLng }: GooglePlaceCardProps) {
  const getPhotoUrl = (photoName: string, maxWidth = 400) => {
    if (!apiKey) return '/placeholder.jpg'
    return `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=${maxWidth}&key=${apiKey}`
  }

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

  return (
    <div className="google-place-card">
      <div className="place-image-container">
        {place.photos && place.photos.length > 0 ? (
          <img
            src={getPhotoUrl(place.photos[0].name)}
            alt={place.displayName.text}
            className="shop-image"
          />
        ) : (
          <div className="shop-image" style={{ background: '#f0f0f0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span>📷 No Image</span>
          </div>
        )}
      </div>
      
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
          padding: 24px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
          transition: all 0.3s;
          display: grid;
          grid-template-columns: 200px 1fr;
          gap: 20px;
          border-left: 4px solid #4285f4;
        }

        .google-place-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
        }

        .place-image-container {
          width: 200px;
        }

        @media (max-width: 768px) {
          .google-place-card {
            grid-template-columns: 1fr;
          }
          
          .place-image-container {
            width: 100%;
          }
        }
      `}</style>
    </div>
  )
}

