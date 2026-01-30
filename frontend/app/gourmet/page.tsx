'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import GooglePlaceCard from '../components/GooglePlaceCard'
import '../globals.css'
import { getApiUrl, apiFetch } from '../lib/config'

// Live2D コンポーネント（SSR無効）
const Live2DCharacter = dynamic(
  () => import('../components/Live2DCharacter'),
  { ssr: false }
)

// Leaflet型宣言
declare global {
  interface Window {
    L: typeof L
    scrollToPlaceCard: (index: number) => void
    openGoogleMap: (url: string) => void
  }
}
declare const L: {
  map: (element: HTMLElement, options?: Record<string, unknown>) => L.Map
  tileLayer: (url: string, options?: Record<string, unknown>) => L.TileLayer
  marker: (latlng: [number, number], options?: Record<string, unknown>) => L.Marker
  divIcon: (options: Record<string, unknown>) => L.Icon
  latLngBounds: (corners: [number, number][]) => L.LatLngBounds
}
declare namespace L {
  interface Map {
    setView: (center: [number, number], zoom: number) => Map
    fitBounds: (bounds: LatLngBounds, options?: Record<string, unknown>) => Map
    remove: () => void
    on: (event: string, handler: () => void) => Map
    closePopup: () => Map
    invalidateSize: () => Map
    getCenter: () => LatLng
    getZoom: () => number
  }
  interface LatLng {
    lat: number
    lng: number
  }
  interface TileLayer {
    addTo: (map: Map) => TileLayer
  }
  interface Marker {
    addTo: (map: Map) => Marker
    bindPopup: (content: string, options?: Record<string, unknown>) => Marker
    openPopup: () => Marker
    closePopup: () => Marker
    on: (event: string, handler: () => void) => Marker
    setIcon: (icon: Icon) => Marker
  }
  interface Icon {}
  interface LatLngBounds {}
}

// Leaflet用のスタイル（CDN読み込み）
const leafletStyles = `
  .leaflet-container {
    width: 100%;
    height: 100%;
    border-radius: 12px;
  }
  .leaflet-control-attribution {
    font-size: 9px !important;
    background: rgba(255,255,255,0.6) !important;
    padding: 2px 5px !important;
  }
  .leaflet-control-attribution a {
    color: #666 !important;
  }
  .custom-marker {
    background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%);
    border: 3px solid white;
    border-radius: 50%;
    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
  }
  .popup-scroll-btn {
    display: block;
    width: 100%;
    padding: 6px 12px;
    background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
    color: white;
    border: none;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: transform 0.2s, box-shadow 0.2s;
  }
  .popup-scroll-btn:hover {
    transform: scale(1.02);
    box-shadow: 0 2px 8px rgba(245, 158, 11, 0.4);
  }
  .popup-google-map-btn {
    background: linear-gradient(135deg, #4285f4 0%, #3367d6 100%) !important;
  }
  .popup-google-map-btn:hover {
    box-shadow: 0 2px 8px rgba(66, 133, 244, 0.4) !important;
  }
  .marker-label {
    background: white;
    border-radius: 4px;
    padding: 2px 6px;
    font-size: 12px;
    font-weight: bold;
    box-shadow: 0 1px 4px rgba(0,0,0,0.2);
    white-space: nowrap;
  }
  @media (max-width: 768px) {
    .leaflet-control-attribution {
      font-size: 8px !important;
      max-width: 150px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
`

// スピナーアニメーション用のスタイル
const spinnerStyle = `
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
  @keyframes fadeIn {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.7; }
  }
  @keyframes panelAppear {
    0% { opacity: 0; transform: scale(0.5); }
    60% { opacity: 1; transform: scale(1.05); }
    100% { opacity: 1; transform: scale(1); }
  }
  
  /* PC版: パネルコンテナを画面に収める */
  @media (min-width: 769px) {
    .mood-panel-container {
      overflow: hidden !important;
    }
    .mood-panel-inner {
      width: 100% !important;
      height: 450px !important;
    }
  }
  
  /* スマホ版: スクロール可能 & レイアウト改善 */
  @media (max-width: 768px) {
    .mood-panel-container {
      overflow: auto !important;
      -webkit-overflow-scrolling: touch;
      min-height: 320px !important;
    }
    .mood-panel-inner {
      width: 600px !important;
      height: 400px !important;
      min-height: 350px !important;
    }
    .scroll-hint {
      display: block !important;
    }
    
    /* モーダル全体 */
    .mood-modal {
      padding: 8px !important;
    }
    .mood-modal-content {
      padding: 14px !important;
      border-radius: 14px !important;
      max-height: 92vh !important;
    }
    .mood-modal-title {
      font-size: 1.1rem !important;
    }
    .mood-modal-close {
      font-size: 24px !important;
    }
    
    /* フッターボタン */
    .mood-footer-btns {
      flex-direction: column !important;
      gap: 8px !important;
    }
    .mood-footer-btns > div {
      width: 100% !important;
      display: grid !important;
      grid-template-columns: 1fr 1fr !important;
      gap: 8px !important;
    }
    .mood-footer-btns .mood-search-btn {
      grid-column: 1 / -1 !important;
    }
    .mood-btn {
      padding: 12px 14px !important;
      font-size: 0.85rem !important;
    }
    .mood-search-btn {
      padding: 14px 20px !important;
      font-size: 1rem !important;
    }
    
    /* 選択状態エリア */
    .mood-selected-area {
      flex-direction: column !important;
      gap: 8px !important;
    }
    .mood-selected-area > div {
      min-width: 100% !important;
    }
  }
  
  /* 小さいスマホ用 */
  @media (max-width: 480px) {
    .mood-panel-inner {
      width: 500px !important;
      height: 350px !important;
    }
    .mood-modal-content {
      padding: 10px !important;
    }
    .mood-btn {
      padding: 10px 12px !important;
      font-size: 0.8rem !important;
    }
  }
`

// パネルの物理状態
interface PanelPhysics {
  x: number       // X位置 (px)
  y: number       // Y位置 (px)
  vx: number      // X速度
  vy: number      // Y速度
  width: number   // パネル幅
  height: number  // パネル高さ
  rotate: number  // 回転角度
  appeared: boolean // 出現アニメーション完了
}

// ワードツリーのノード型
interface MoodTreeNode {
  name: string
  children: MoodTreeNode[]
}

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
    url?: string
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

interface RecommendedPlace {
  place: GooglePlace
  reason: string
  confidence: number  // AI自信度（0-100）
  videos?: YouTubeVideo[]
}

// 動画モーダル用の型
interface VideoModalState {
  isOpen: boolean
  videos: YouTubeVideo[]
  currentIndex: number
  placeName: string
}

// 写真モーダル用の型
interface PhotoModalState {
  isOpen: boolean
  photos: string[]
  currentIndex: number
  placeName: string
  placeId: string  // どのカードの写真か追跡するため
}

export default function GourmetSearch() {
  const router = useRouter()
  const [isAuthChecking, setIsAuthChecking] = useState(true)
  
  // 認証チェック - 未ログインの場合はログインページへリダイレクト
  useEffect(() => {
    const user = localStorage.getItem('umaimo_user')
    if (!user) {
      router.replace('/login')
    } else {
      setIsAuthChecking(false)
    }
  }, [router])
  
  // 検索モード: 'current' = 現在地付近, 'address' = 住所入力
  const [searchMode, setSearchMode] = useState<'current' | 'address'>('current')
  const [address, setAddress] = useState('')
  const [lat, setLat] = useState('')
  const [lng, setLng] = useState('')
  
  // ワードツリー関連
  const [moodTree, setMoodTree] = useState<MoodTreeNode[]>([])
  const [moodTreeLoading, setMoodTreeLoading] = useState(false)
  const [moodTreeError, setMoodTreeError] = useState<string | null>(null)
  const [showMoodSearch, setShowMoodSearch] = useState(false)
  const [showFreewordInput, setShowFreewordInput] = useState(false)
  const [freewordQuery, setFreewordQuery] = useState('')
  const [addedFreewords, setAddedFreewords] = useState<string[]>([])
  
  // 選択パス: [{node, children}] の形式で階層を管理
  const [selectedPath, setSelectedPath] = useState<string[]>([])
  const [currentNodes, setCurrentNodes] = useState<MoodTreeNode[]>([])
  const [nodeHistory, setNodeHistory] = useState<MoodTreeNode[][]>([])
  
  // パネル物理シミュレーション
  const [panelPhysics, setPanelPhysics] = useState<PanelPhysics[]>([])
  const animationRef = useRef<number | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  
  // 検索結果
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loadingProgress, setLoadingProgress] = useState(0)
  const [loadingStep, setLoadingStep] = useState('')
  const [loadingStepIndex, setLoadingStepIndex] = useState(0)
  const [recommendedPlaces, setRecommendedPlaces] = useState<RecommendedPlace[]>([])
  const [recommendationAnalysis, setRecommendationAnalysis] = useState<string>('')
  const [aiSearchQuery, setAiSearchQuery] = useState<string>('') // AIが生成した検索クエリ
  const [lastMoodPath, setLastMoodPath] = useState<string[]>([])  // 前回の検索気分
  const [lastFreewords, setLastFreewords] = useState<string[]>([])  // 前回のフリーワード
  const [showMap, setShowMap] = useState(true)
  const [selectedPlaceIndex, setSelectedPlaceIndex] = useState<number | null>(null)
  const [showBackToMapButton, setShowBackToMapButton] = useState(false)
  const [isMapExpanded, setIsMapExpanded] = useState(false)
  const [showThumbnailMarkers, setShowThumbnailMarkers] = useState(false)
  const [thumbnailSize, setThumbnailSize] = useState<'small' | 'medium' | 'large'>('medium')
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapSectionRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const mapBoundsRef = useRef<L.LatLngBounds | null>(null)
  const mapMarkersRef = useRef<{ marker: L.Marker; photoUrl: string; index: number }[]>([])
  
  // 詳細設定
  interface SearchSettings {
    enableVideoSearch: boolean
    searchCount: number        // おすすめ件数（3-20件）
    confidenceThreshold: number // AI自信度の閾値（0-100）
  }
  const [searchSettings, setSearchSettings] = useState<SearchSettings>({
    enableVideoSearch: true,
    searchCount: 10,
    confidenceThreshold: 70
  })
  const [showSettingsModal, setShowSettingsModal] = useState(false)

  // 嗜好分析関連
  interface UserPreference {
    preferenceSummary?: string
    favoriteCuisines?: string[]
    tasteScores?: {
      spicy: number
      sweet: number
      salty: number
      rich: number
      light: number
    }
    insights?: string[]
    recommendations?: string[]
    analysisCount: number
  }
  const [userPreference, setUserPreference] = useState<UserPreference | null>(null)
  const [preferenceLoading, setPreferenceLoading] = useState(false)

  // 保存済み店舗ID
  const [savedPlaceIds, setSavedPlaceIds] = useState<Set<string>>(new Set())

  // 動画モーダル
  const [videoModal, setVideoModal] = useState<VideoModalState>({
    isOpen: false,
    videos: [],
    currentIndex: 0,
    placeName: ''
  })

  // 動画モーダルを開く
  const openVideoModal = (videos: YouTubeVideo[], placeName: string) => {
    setVideoModal({
      isOpen: true,
      videos,
      currentIndex: 0,
      placeName
    })
  }

  // 動画モーダルを閉じる
  const closeVideoModal = () => {
    setVideoModal(prev => ({ ...prev, isOpen: false }))
  }

  // 前の動画へ
  const prevVideo = () => {
    setVideoModal(prev => ({
      ...prev,
      currentIndex: prev.currentIndex > 0 ? prev.currentIndex - 1 : prev.videos.length - 1
    }))
  }

  // 次の動画へ
  const nextVideo = () => {
    setVideoModal(prev => ({
      ...prev,
      currentIndex: prev.currentIndex < prev.videos.length - 1 ? prev.currentIndex + 1 : 0
    }))
  }

  // 写真モーダル
  const [photoModal, setPhotoModal] = useState<PhotoModalState>({
    isOpen: false,
    photos: [],
    currentIndex: 0,
    placeName: '',
    placeId: ''
  })

  // 各カードの選択された写真インデックスを保持
  const [selectedPhotoIndices, setSelectedPhotoIndices] = useState<Map<string, number>>(new Map())

  // 写真モーダルを開く
  const openPhotoModal = (photos: string[], placeName: string, initialIndex: number = 0, placeId: string = '') => {
    setPhotoModal({
      isOpen: true,
      photos,
      currentIndex: initialIndex,
      placeName,
      placeId
    })
  }

  // 写真モーダルを閉じる（選択されたインデックスを保存）
  const closePhotoModal = () => {
    if (photoModal.placeId) {
      setSelectedPhotoIndices(prev => {
        const newMap = new Map(prev)
        newMap.set(photoModal.placeId, photoModal.currentIndex)
        return newMap
      })
    }
    setPhotoModal(prev => ({ ...prev, isOpen: false }))
  }

  // 前の写真へ
  const prevPhoto = useCallback(() => {
    setPhotoModal(prev => ({
      ...prev,
      currentIndex: prev.currentIndex > 0 ? prev.currentIndex - 1 : prev.photos.length - 1
    }))
  }, [])

  // 次の写真へ
  const nextPhoto = useCallback(() => {
    setPhotoModal(prev => ({
      ...prev,
      currentIndex: prev.currentIndex < prev.photos.length - 1 ? prev.currentIndex + 1 : 0
    }))
  }, [])

  // 写真モーダルのスワイプ用
  const photoModalTouchStartX = useRef<number | null>(null)
  const photoModalTouchEndX = useRef<number | null>(null)
  const minSwipeDistance = 50

  const handlePhotoModalTouchStart = useCallback((e: React.TouchEvent) => {
    photoModalTouchStartX.current = e.touches[0].clientX
    photoModalTouchEndX.current = null
  }, [])

  const handlePhotoModalTouchMove = useCallback((e: React.TouchEvent) => {
    photoModalTouchEndX.current = e.touches[0].clientX
  }, [])

  const handlePhotoModalTouchEnd = useCallback(() => {
    if (photoModalTouchStartX.current === null || photoModalTouchEndX.current === null) return
    
    const distance = photoModalTouchStartX.current - photoModalTouchEndX.current
    const isLeftSwipe = distance > minSwipeDistance
    const isRightSwipe = distance < -minSwipeDistance
    
    if (isLeftSwipe) {
      nextPhoto()
    } else if (isRightSwipe) {
      prevPhoto()
    }
    
    photoModalTouchStartX.current = null
    photoModalTouchEndX.current = null
  }, [nextPhoto, prevPhoto])

  // 保存済み店舗IDを取得
  const fetchSavedPlaceIds = useCallback(async () => {
    try {
      const response = await apiFetch('/api/saved-places/ids')
      const data = await response.json()
      if (data.placeIds) {
        setSavedPlaceIds(new Set(data.placeIds))
      }
    } catch (error) {
      console.error('保存済み店舗の取得エラー:', error)
    }
  }, [])

  // 店舗を保存/解除
  const handleSavePlace = useCallback(async (place: GooglePlace, shouldSave: boolean, selectedPhotoUrl?: string) => {
    if (shouldSave) {
      // 保存（選択された写真があればそれを、なければ最初の写真を使用）
      const photoUrl = selectedPhotoUrl || place.photos?.[0]?.url || ''
      const response = await apiFetch('/api/saved-places/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          placeId: place.id,
          placeName: place.displayName.text,
          placeAddress: place.formattedAddress,
          placeRating: place.rating,
          placeReviewCount: place.userRatingCount,
          placeType: place.types?.[0],
          placeLat: place.location.latitude,
          placeLng: place.location.longitude,
          placePhone: place.internationalPhoneNumber,
          placeWebsite: place.websiteUri,
          placeGoogleMapsUri: place.googleMapsUri,
          photoUrl
        })
      })
      
      if (!response.ok) {
        throw new Error('保存に失敗しました')
      }
      
      setSavedPlaceIds(prev => new Set([...prev, place.id]))
    } else {
      // 解除
      const response = await apiFetch(`/api/saved-places/delete?placeId=${encodeURIComponent(place.id)}`, {
        method: 'DELETE',
      })
      
      if (!response.ok) {
        throw new Error('削除に失敗しました')
      }
      
      setSavedPlaceIds(prev => {
        const next = new Set(prev)
        next.delete(place.id)
        return next
      })
    }
  }, [])

  // 擬似乱数生成器
  const seededRandom = useCallback((seed: number) => {
    const x = Math.sin(seed * 9999) * 10000
    return x - Math.floor(x)
  }, [])

  // 重なりチェック
  const checkOverlap = useCallback((
    x1: number, y1: number, w1: number, h1: number,
    x2: number, y2: number, w2: number, h2: number,
    padding: number = 10
  ): boolean => {
    return !(x1 + w1 + padding < x2 || x2 + w2 + padding < x1 ||
             y1 + h1 + padding < y2 || y2 + h2 + padding < y1)
  }, [])

  // 重ならない初期位置を生成
  const generateInitialPositions = useCallback((count: number, containerWidth: number, containerHeight: number): PanelPhysics[] => {
    const panelWidth = 130
    const panelHeight = 80
    const padding = 15
    const maxAttempts = 100
    
    const panels: PanelPhysics[] = []
    
    for (let i = 0; i < count; i++) {
      let placed = false
      let attempts = 0
      let x = 0, y = 0
      
      while (!placed && attempts < maxAttempts) {
        // グリッドベース＋ランダムオフセットで配置
        const cols = Math.ceil(Math.sqrt(count * (containerWidth / containerHeight)))
        const rows = Math.ceil(count / cols)
        const cellWidth = (containerWidth - panelWidth - padding * 2) / cols
        const cellHeight = (containerHeight - panelHeight - padding * 2) / rows
        
        const col = i % cols
        const row = Math.floor(i / cols)
        
        // セル内でランダムな位置
        const offsetX = seededRandom(i * 17 + attempts * 31) * cellWidth * 0.6
        const offsetY = seededRandom(i * 23 + attempts * 37) * cellHeight * 0.6
        
        x = padding + col * cellWidth + offsetX
        y = padding + row * cellHeight + offsetY
        
        // 境界内に収める
        x = Math.max(padding, Math.min(containerWidth - panelWidth - padding, x))
        y = Math.max(padding, Math.min(containerHeight - panelHeight - padding, y))
        
        // 他のパネルと重なりをチェック
        let overlaps = false
        for (const panel of panels) {
          if (checkOverlap(x, y, panelWidth, panelHeight, panel.x, panel.y, panel.width, panel.height, padding)) {
            overlaps = true
            break
          }
        }
        
        if (!overlaps) {
          placed = true
        }
        attempts++
      }
      
      // 初速度を設定（ゆっくりランダム方向）
      const angle = seededRandom(i * 41) * Math.PI * 2
      const speed = 0.3 + seededRandom(i * 53) * 0.4
      
      panels.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        width: panelWidth,
        height: panelHeight,
        rotate: (seededRandom(i * 67) - 0.5) * 8,
        appeared: false
      })
    }
    
    return panels
  }, [seededRandom, checkOverlap])

  // 物理シミュレーション更新
  const updatePhysics = useCallback(() => {
    setPanelPhysics(prev => {
      if (prev.length === 0) return prev
      
      const containerWidth = containerRef.current?.clientWidth || 600
      const containerHeight = containerRef.current?.clientHeight || 450
      const padding = 10
      const friction = 0.995  // 摩擦
      const repulsion = 0.8   // 反発力
      const minSpeed = 0.05   // 最小速度
      
      const newPanels = prev.map((panel, i) => {
        let { x, y, vx, vy, width, height, rotate, appeared } = { ...panel }
        
        // 出現アニメーション
        if (!appeared) {
          appeared = true
        }
        
        // 位置更新
        x += vx
        y += vy
        
        // 壁との衝突
        if (x < padding) {
          x = padding
          vx = Math.abs(vx) * repulsion
        }
        if (x > containerWidth - width - padding) {
          x = containerWidth - width - padding
          vx = -Math.abs(vx) * repulsion
        }
        if (y < padding) {
          y = padding
          vy = Math.abs(vy) * repulsion
        }
        if (y > containerHeight - height - padding) {
          y = containerHeight - height - padding
          vy = -Math.abs(vy) * repulsion
        }
        
        // 他のパネルとの衝突検出と反発
        for (let j = 0; j < prev.length; j++) {
          if (i === j) continue
          
          const other = prev[j]
          
          // 衝突判定（AABB）
          if (checkOverlap(x, y, width, height, other.x, other.y, other.width, other.height, 5)) {
            // 中心点
            const cx1 = x + width / 2
            const cy1 = y + height / 2
            const cx2 = other.x + other.width / 2
            const cy2 = other.y + other.height / 2
            
            // 反発方向
            const dx = cx1 - cx2
            const dy = cy1 - cy2
            const dist = Math.sqrt(dx * dx + dy * dy) || 1
            
            // 反発力を適用
            const force = repulsion * 1.5
            vx += (dx / dist) * force
            vy += (dy / dist) * force
            
            // 位置を少し離す
            x += (dx / dist) * 2
            y += (dy / dist) * 2
          }
        }
        
        // 摩擦
        vx *= friction
        vy *= friction
        
        // 速度が小さくなったらランダムな微小速度を加える（ふわふわ感）
        const speed = Math.sqrt(vx * vx + vy * vy)
        if (speed < minSpeed) {
          const angle = Math.random() * Math.PI * 2
          const nudge = 0.1 + Math.random() * 0.1
          vx += Math.cos(angle) * nudge
          vy += Math.sin(angle) * nudge
        }
        
        return { x, y, vx, vy, width, height, rotate, appeared }
      })
      
      return newPanels
    })
    
    animationRef.current = requestAnimationFrame(updatePhysics)
  }, [checkOverlap])

  // 嗜好データを取得
  const fetchPreference = useCallback(async () => {
    try {
      setPreferenceLoading(true)
      const response = await apiFetch(`${getApiUrl()}/api/preference`)
      if (!response.ok) return
      const data = await response.json()
      console.log('🧠 嗜好データAPIレスポンス:', data)
      if (data.analyzed && data.preference) {
        console.log('🧠 設定するuserPreference:', data.preference)
        setUserPreference(data.preference)
      }
    } catch (err) {
      console.error('嗜好データ取得エラー:', err)
    } finally {
      setPreferenceLoading(false)
    }
  }, [])

  // 嗜好データを初期ロード
  useEffect(() => {
    fetchPreference()
  }, [fetchPreference])

  // 保存済み店舗IDを初期ロード
  useEffect(() => {
    fetchSavedPlaceIds()
  }, [fetchSavedPlaceIds])

  // 検索履歴を保存する
  const saveSearchHistory = async (params: {
    moodPath: string[]
    freewords: string[]
    aiSearchQuery: string
    searchAddress: string
    searchLat?: number
    searchLng?: number
    resultCount: number
  }) => {
    try {
      await apiFetch('/api/search-history/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params)
      })
      console.log('📝 検索履歴を保存しました')
    } catch (err) {
      console.error('検索履歴保存エラー:', err)
    }
  }

  // 自分の好みから検索を実行（直接検索）
  const handlePreferenceSearch = async () => {
    console.log('🧠 handlePreferenceSearch開始')
    console.log('userPreference:', userPreference)
    
    if (!userPreference) {
      console.log('userPreferenceがnull')
      return
    }
    
    // 場所のチェック
    console.log('searchMode:', searchMode, 'lat:', lat, 'lng:', lng, 'address:', address)
    if (searchMode === 'current' && (!lat || !lng)) {
      setError('現在地を取得してください')
      return
    }
    if (searchMode === 'address' && !address) {
      setError('住所を入力してください')
      return
    }
    
    // 好みの料理ジャンルを検索条件に設定（AIがinsights/recommendationsを使ってクエリ生成）
    const moodPath: string[] = []
    
    // 好みの料理ジャンルがあれば使用（AIへのヒントとして）
    if (userPreference.favoriteCuisines && userPreference.favoriteCuisines.length > 0) {
      moodPath.push(...userPreference.favoriteCuisines.slice(0, 3))
    }
    
    // moodPathが空でもOK - AIがinsightsとrecommendationsからクエリを生成する
    console.log('🧠 好みから検索:')
    console.log('  - moodPath:', moodPath)
    console.log('  - insights:', userPreference.insights)
    console.log('  - recommendations:', userPreference.recommendations)
    console.log('  → バックエンドのAIがこれらを総合してクエリを生成します')
    
    // 検索条件を設定
    setSelectedPath(moodPath)
    setAddedFreewords([])
    setError(null)
    
    // 直接検索を実行
    setLoading(true)
    setShowMoodSearch(false)
    setRecommendedPlaces([])
    setRecommendationAnalysis('')
    setAiSearchQuery('')
    setLoadingProgress(0)
    setLoadingStep('好みのプロファイルで検索中')
    setLoadingStepIndex(1)

    const progressSteps = [
      { progress: 10, step: '好みの条件を設定' },
      { progress: 25, step: '周辺の店舗を検索' },
      { progress: 45, step: 'AIが店舗を分析' },
      { progress: 65, step: 'おすすめ店舗を選定' },
      { progress: 85, step: '動画・画像を取得' },
    ]
    let stepIndex = 0
    const progressInterval = setInterval(() => {
      if (stepIndex < progressSteps.length) {
        setLoadingProgress(progressSteps[stepIndex].progress)
        setLoadingStep(progressSteps[stepIndex].step)
        setLoadingStepIndex(stepIndex + 1)
        stepIndex++
      }
    }, 1200)

    try {
      const requestBody = {
        moodPath,
        lat: lat ? parseFloat(lat) : 0,
        lng: lng ? parseFloat(lng) : 0,
        address: address || '',
        count: searchSettings.searchCount,
        confidenceThreshold: searchSettings.confidenceThreshold,
        enableVideoSearch: searchSettings.enableVideoSearch,
        insights: userPreference.insights || [],
        recommendations: userPreference.recommendations || []
      }

      console.log('🧠 好みから検索API呼び出し:', requestBody)

      const response = await apiFetch(`${getApiUrl()}/api/gourmet/search-by-mood-path`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      })

      clearInterval(progressInterval)
      setLoadingProgress(95)
      setLoadingStep('結果を整理中...')

      const data = await response.json()
      console.log('🧠 好みから検索APIレスポンス:', data)

      if (!response.ok) {
        throw new Error(data.error || '検索に失敗しました')
      }

      setLoadingProgress(100)
      setLoadingStep('完了！')

      // バックエンドは recommendedPlaces を返す
      if (data.recommendedPlaces && data.recommendedPlaces.length > 0) {
        console.log('🧠 検索結果:', data.recommendedPlaces.length, '件')
        console.log('🧠 AIが生成したクエリ:', data.searchQuery)
        setRecommendedPlaces(data.recommendedPlaces)
        if (data.analysis) {
          setRecommendationAnalysis(data.analysis)
        }
        if (data.searchQuery) {
          setAiSearchQuery(data.searchQuery)
        }
        setShowMap(true)
        
        // 検索履歴を保存
        saveSearchHistory({
          moodPath: userPreference?.favoriteCuisines || [],
          freewords: [],
          aiSearchQuery: data.searchQuery || '',
          searchAddress: address || '',
          searchLat: lat ? parseFloat(lat) : undefined,
          searchLng: lng ? parseFloat(lng) : undefined,
          resultCount: data.recommendedPlaces.length
        })
      } else {
        console.log('🧠 検索結果が空です:', data)
        setError(data.analysis || '条件に合う店舗が見つかりませんでした')
      }
    } catch (err) {
      clearInterval(progressInterval)
      console.error('検索エラー:', err)
      setError(err instanceof Error ? err.message : '検索に失敗しました')
    } finally {
      setLoading(false)
    }
  }

  // パネル物理状態の初期化
  useEffect(() => {
    if (currentNodes.length === 0) {
      setPanelPhysics([])
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
        animationRef.current = null
      }
      return
    }
    
    // コンテナサイズを取得（デフォルト値を使用）
    const containerWidth = containerRef.current?.clientWidth || 600
    const containerHeight = containerRef.current?.clientHeight || 450
    
    // 初期位置を生成
    const initialPanels = generateInitialPositions(currentNodes.length, containerWidth, containerHeight)
    setPanelPhysics(initialPanels)
    
    // アニメーション開始
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current)
    }
    animationRef.current = requestAnimationFrame(updatePhysics)
    
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
        animationRef.current = null
      }
    }
  }, [currentNodes, generateInitialPositions, updatePhysics])

  // Leaflet読み込みと地図初期化
  useEffect(() => {
    if (recommendedPlaces.length === 0 || !showMap) {
      // 地図をクリーンアップ
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
      }
      return
    }

    // Leaflet CDNを読み込み
    const loadLeaflet = async () => {
      // CSSが読み込まれていなければ追加
      if (!document.querySelector('link[href*="leaflet.css"]')) {
        const link = document.createElement('link')
        link.rel = 'stylesheet'
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
        document.head.appendChild(link)
      }

      // JSが読み込まれていなければ追加
      if (!window.L) {
        await new Promise<void>((resolve) => {
          const script = document.createElement('script')
          script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
          script.onload = () => resolve()
          document.head.appendChild(script)
        })
      }

      // 少し待ってから地図を初期化（DOMが準備されるのを待つ）
      setTimeout(() => {
        if (!mapContainerRef.current || !window.L) return

        // 既存の地図を削除
        if (mapInstanceRef.current) {
          mapInstanceRef.current.remove()
          mapInstanceRef.current = null
        }
        mapMarkersRef.current = []

        const L = window.L

        // グローバル関数: ポップアップからカードへスクロール
        window.scrollToPlaceCard = (index: number) => {
          setSelectedPlaceIndex(index)
          const cardElement = document.getElementById(`place-card-${index}`)
          if (cardElement) {
            cardElement.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }
        }

        // グローバル関数: Google マップを開く
        window.openGoogleMap = (url: string) => {
          window.open(url, '_blank', 'noopener,noreferrer')
        }

        // 地図を作成
        const map = L.map(mapContainerRef.current, {
          scrollWheelZoom: true,
          dragging: true
        })

        // OpenStreetMapタイルを追加
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap contributors'
        }).addTo(map)

        // マーカーを追加
        const bounds: [number, number][] = []
        
        // 現在地マーカー（青）
        if (lat && lng) {
          const currentLatLng: [number, number] = [parseFloat(lat), parseFloat(lng)]
          bounds.push(currentLatLng)
          
          const currentIcon = L.divIcon({
            className: 'custom-marker',
            html: '<div style="width: 16px; height: 16px; background: #3b82f6; border: 3px solid white; border-radius: 50%; box-shadow: 0 2px 8px rgba(0,0,0,0.3);"></div>',
            iconSize: [22, 22],
            iconAnchor: [11, 11]
          })
          
          L.marker(currentLatLng, { icon: currentIcon })
            .addTo(map)
            .bindPopup('<b>📍 現在地</b>', { autoPan: false })
        }

        // 店舗マーカー
        recommendedPlaces.forEach((item, index) => {
          const place = item.place
          if (place.location) {
            const latlng: [number, number] = [place.location.latitude, place.location.longitude]
            bounds.push(latlng)

            // サムネイル画像URLを取得
            const photoUrl = place.photos?.[0]?.url || ''

            // サムネイルサイズの設定
            const thumbSizeConfig = {
              small: { size: 36, badge: 14, fontSize: 8, iconSize: 42 },
              medium: { size: 48, badge: 18, fontSize: 10, iconSize: 54 },
              large: { size: 64, badge: 22, fontSize: 12, iconSize: 70 }
            }
            const sizeConfig = thumbSizeConfig[thumbnailSize]

            // サムネイル表示モードか番号表示モードかでマーカーアイコンを変更
            const markerIcon = showThumbnailMarkers && photoUrl
              ? L.divIcon({
                  className: 'custom-marker thumbnail-marker',
                  html: `<div style="
                    width: ${sizeConfig.size}px; 
                    height: ${sizeConfig.size}px; 
                    border: 3px solid white; 
                    border-radius: 8px; 
                    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
                    overflow: hidden;
                    position: relative;
                    background: #f3f4f6;
                  ">
                    <img src="${photoUrl}" style="
                      width: 100%; 
                      height: 100%; 
                      object-fit: cover;
                    " onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
                    <div style="
                      display: none;
                      width: 100%;
                      height: 100%;
                      position: absolute;
                      top: 0;
                      left: 0;
                      background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
                      align-items: center;
                      justify-content: center;
                      color: white;
                      font-weight: bold;
                      font-size: 14px;
                    ">${index + 1}</div>
                    <div style="
                      position: absolute;
                      bottom: -2px;
                      right: -2px;
                      width: ${sizeConfig.badge}px;
                      height: ${sizeConfig.badge}px;
                      background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
                      border: 2px solid white;
                      border-radius: 50%;
                      display: flex;
                      align-items: center;
                      justify-content: center;
                      color: white;
                      font-weight: bold;
                      font-size: ${sizeConfig.fontSize}px;
                    ">${index + 1}</div>
                  </div>`,
                  iconSize: [sizeConfig.iconSize, sizeConfig.iconSize],
                  iconAnchor: [sizeConfig.iconSize / 2, sizeConfig.iconSize / 2]
                })
              : L.divIcon({
                  className: 'custom-marker',
                  html: `<div style="
                    width: 28px; 
                    height: 28px; 
                    background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); 
                    border: 3px solid white; 
                    border-radius: 50%; 
                    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    font-weight: bold;
                    font-size: 12px;
                  ">${index + 1}</div>`,
                  iconSize: [34, 34],
                  iconAnchor: [17, 17]
                })
            
            // タッチデバイス判定
            const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0
            
            let closeTimeout: ReturnType<typeof setTimeout> | null = null
            let isMouseOverMarker = false
            let isMouseOverBtnArea = false
            
            const scheduleClose = (delay: number) => {
              if (isTouchDevice) return // タッチデバイスでは自動で閉じない
              if (closeTimeout) {
                clearTimeout(closeTimeout)
              }
              closeTimeout = setTimeout(() => {
                if (!isMouseOverMarker && !isMouseOverBtnArea) {
                  marker.closePopup()
                }
              }, delay)
            }
            
            const cancelClose = () => {
              if (closeTimeout) {
                clearTimeout(closeTimeout)
                closeTimeout = null
              }
            }
            
            const marker = L.marker(latlng, { icon: markerIcon })
              .addTo(map)
              .bindPopup(`
                <div class="marker-popup" data-index="${index}" style="min-width: 200px;">
                  ${photoUrl ? `
                    <div style="margin: -10px -10px 10px -10px; border-radius: 8px 8px 0 0; overflow: hidden;">
                      <img src="${photoUrl}" alt="${place.displayName.text}" 
                           style="width: 100%; height: 100px; object-fit: cover; display: block;"
                           onerror="this.parentElement.style.display='none'" />
                    </div>
                  ` : ''}
                  <b style="font-size: 14px; color: #1f2937;">${index + 1}. ${place.displayName.text}</b><br/>
                  <span style="font-size: 11px; color: #6b7280; line-height: 1.4; display: block; margin: 4px 0;">${place.formattedAddress}</span>
                  ${place.rating ? `<span style="font-size: 12px;">⭐ ${place.rating}</span>` : ''}
                  <div class="popup-btn-area" data-btn-index="${index}" style="padding: 8px 4px; display: flex; flex-direction: column; gap: 6px;">
                    <button class="popup-scroll-btn" onclick="window.scrollToPlaceCard(${index})">
                      📋 詳細を見る
                    </button>
                    ${place.googleMapsUri ? `<button class="popup-scroll-btn popup-google-map-btn" onclick="window.openGoogleMap('${place.googleMapsUri}')">
                      🗺️ Google マップで見る
                    </button>` : ''}
                  </div>
                </div>
              `, { closeButton: true, autoClose: !isTouchDevice, closeOnClick: false, autoPan: false })
            
            // PCのみ: マウスオーバーで吹き出し表示
            if (!isTouchDevice) {
              marker.on('mouseover', () => {
                isMouseOverMarker = true
                cancelClose()
                marker.openPopup()
              })
              
              marker.on('mouseout', () => {
                isMouseOverMarker = false
                scheduleClose(250)
              })
              
              marker.on('popupopen', () => {
                setTimeout(() => {
                  const btnArea = document.querySelector(`.popup-btn-area[data-btn-index="${index}"]`) as HTMLElement | null
                  
                  if (btnArea && !btnArea.dataset.hoverAttached) {
                    btnArea.dataset.hoverAttached = 'true'
                    
                    btnArea.addEventListener('mouseenter', () => {
                      isMouseOverBtnArea = true
                      cancelClose()
                    })
                    
                    btnArea.addEventListener('mouseleave', () => {
                      isMouseOverBtnArea = false
                      scheduleClose(100)
                    })
                  }
                }, 10)
              })
              
              marker.on('popupclose', () => {
                isMouseOverBtnArea = false
                cancelClose()
              })
            }
            // スマホ: クリック（タップ）でトグル（Leafletのデフォルト動作）
            
            // マーカーをrefに保存（後でアイコン更新用）
            mapMarkersRef.current.push({ marker, photoUrl, index })
          }
        })

        // スマホ: マップの空白部分をタップしたらポップアップを閉じる
        if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
          map.on('click', () => {
            map.closePopup()
          })
        }

        // 全マーカーが見えるように調整
        if (bounds.length > 0) {
          const latLngBounds = L.latLngBounds(bounds)
          map.fitBounds(latLngBounds, { padding: [50, 50], maxZoom: 15 })
          mapBoundsRef.current = latLngBounds // 初期boundsを保存
        }

        mapInstanceRef.current = map
      }, 100)
    }

    loadLeaflet()

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
      }
    }
  }, [recommendedPlaces, showMap, lat, lng])

  // サムネイル表示モードまたはサイズ変更時にマーカーアイコンを更新（地図は再初期化しない）
  useEffect(() => {
    if (!window.L || mapMarkersRef.current.length === 0) return

    const L = window.L
    const thumbSizeConfig = {
      small: { size: 36, badge: 14, fontSize: 8, iconSize: 42 },
      medium: { size: 48, badge: 18, fontSize: 10, iconSize: 54 },
      large: { size: 64, badge: 22, fontSize: 12, iconSize: 70 }
    }
    const sizeConfig = thumbSizeConfig[thumbnailSize]

    mapMarkersRef.current.forEach(({ marker, photoUrl, index }) => {
      const newIcon = showThumbnailMarkers && photoUrl
        ? L.divIcon({
            className: 'custom-marker thumbnail-marker',
            html: `<div style="
              width: ${sizeConfig.size}px; 
              height: ${sizeConfig.size}px; 
              border: 3px solid white; 
              border-radius: 8px; 
              box-shadow: 0 2px 8px rgba(0,0,0,0.3);
              overflow: hidden;
              position: relative;
              background: #f3f4f6;
            ">
              <img src="${photoUrl}" style="
                width: 100%; 
                height: 100%; 
                object-fit: cover;
              " onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
              <div style="
                display: none;
                width: 100%;
                height: 100%;
                position: absolute;
                top: 0;
                left: 0;
                background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
                align-items: center;
                justify-content: center;
                color: white;
                font-weight: bold;
                font-size: 14px;
              ">${index + 1}</div>
              <div style="
                position: absolute;
                bottom: -2px;
                right: -2px;
                width: ${sizeConfig.badge}px;
                height: ${sizeConfig.badge}px;
                background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
                border: 2px solid white;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                color: white;
                font-weight: bold;
                font-size: ${sizeConfig.fontSize}px;
              ">${index + 1}</div>
            </div>`,
            iconSize: [sizeConfig.iconSize, sizeConfig.iconSize],
            iconAnchor: [sizeConfig.iconSize / 2, sizeConfig.iconSize / 2]
          })
        : L.divIcon({
            className: 'custom-marker',
            html: `<div style="
              width: 28px; 
              height: 28px; 
              background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); 
              border: 3px solid white; 
              border-radius: 50%; 
              box-shadow: 0 2px 8px rgba(0,0,0,0.3);
              display: flex;
              align-items: center;
              justify-content: center;
              color: white;
              font-weight: bold;
              font-size: 12px;
            ">${index + 1}</div>`,
            iconSize: [34, 34],
            iconAnchor: [17, 17]
          })

      marker.setIcon(newIcon)
    })
  }, [showThumbnailMarkers, thumbnailSize])

  // 地図を初期表示にリセット
  const resetMapView = useCallback(() => {
    if (mapInstanceRef.current && mapBoundsRef.current) {
      mapInstanceRef.current.fitBounds(mapBoundsRef.current, { padding: [50, 50], maxZoom: 15 })
      setSelectedPlaceIndex(null)
    }
  }, [])

  // 現在地にフォーカス
  const focusCurrentLocation = useCallback(() => {
    if (mapInstanceRef.current && lat && lng) {
      mapInstanceRef.current.setView([parseFloat(lat), parseFloat(lng)], 15)
      setSelectedPlaceIndex(null)
    }
  }, [lat, lng])

  // 地図セクションへスクロール
  const scrollToMap = useCallback(() => {
    if (mapSectionRef.current) {
      mapSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  // 地図を特定の座標にフォーカスする関数
  const focusMapOnPlace = useCallback((lat: number, lng: number) => {
    // まず地図セクションにスクロール
    if (mapSectionRef.current) {
      mapSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    // 地図をフォーカス
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView([lat, lng], 17)
    }
  }, [])

  // スクロール検知で「地図へ」ボタンの表示制御
  useEffect(() => {
    if (recommendedPlaces.length === 0 || !showMap) {
      setShowBackToMapButton(false)
      return
    }

    const handleScroll = () => {
      if (mapSectionRef.current) {
        const rect = mapSectionRef.current.getBoundingClientRect()
        // 地図セクションが画面外に出たらボタンを表示
        setShowBackToMapButton(rect.bottom < 100)
      }
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    handleScroll() // 初期状態をチェック

    return () => {
      window.removeEventListener('scroll', handleScroll)
    }
  }, [recommendedPlaces.length, showMap])

  // 住所を整形する関数
  const formatAddress = (fullAddress: string): string => {
    let formatted = fullAddress
    formatted = formatted.replace(/^日本、?\s*/g, '').replace(/^Japan,?\s*/g, '')
    formatted = formatted.replace(/〒?[０-９0-9]{3}[-−ー]?[０-９0-9]{4}\s*/g, '')
    formatted = formatted.replace(/([０-９0-9]+丁目)[０-９0-9]+[-−ー–—\s]*[０-９0-9]*\s*$/g, '$1')
    formatted = formatted.replace(/[０-９0-9]+[-−ー–—][０-９0-9]+[-−ー–—]?[０-９0-9]*\s*$/g, '')
    formatted = formatted.replace(/[,、\s]+$/g, '').trim()
    return formatted
  }

  // 現在地を取得
  const getCurrentLocation = async () => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const latValue = position.coords.latitude.toString()
          const lngValue = position.coords.longitude.toString()
          
          setLat(latValue)
          setLng(lngValue)
          
          // 逆ジオコーディングで住所を取得
          try {
            const url = `${getApiUrl()}/api/google/reverse-geocode?lat=${latValue}&lng=${lngValue}`
            const response = await apiFetch(url)
            if (response.ok) {
              const data = await response.json()
              const formattedAddress = formatAddress(data.address)
              setAddress(formattedAddress)
            }
          } catch (err) {
            console.error('住所取得エラー:', err)
          }
        },
        (error) => {
          setError('現在地の取得に失敗しました: ' + error.message)
        }
      )
    } else {
      setError('お使いのブラウザは位置情報に対応していません')
    }
  }

  // ワードツリーを取得
  const fetchMoodTree = async (resetSelection = false) => {
    setMoodTreeLoading(true)
    setMoodTreeError(null)
    
    try {
      const apiUrl = getApiUrl()
      const fullUrl = `${apiUrl}/api/gourmet/mood-tree`
      console.log('🌳 ワードツリー取得開始:', { apiUrl, fullUrl })
      const response = await apiFetch(fullUrl)
      if (!response.ok) {
        throw new Error('ワードツリーの取得に失敗しました')
      }
      const data = await response.json()
      // 「フリーワード検索履歴」カテゴリはパネルに表示しない
      const filteredData = data.filter((node: MoodTreeNode) => node.name !== 'フリーワード検索履歴')
      setMoodTree(filteredData)
      setCurrentNodes(filteredData)
      setNodeHistory([])
      // resetSelectionがtrueの場合のみ選択をクリア
      if (resetSelection) {
        setSelectedPath([])
        setAddedFreewords([])
      }
    } catch (err) {
      console.error('ワードツリー取得エラー:', err)
      setMoodTreeError(err instanceof Error ? err.message : 'ワードツリーの取得に失敗しました')
    } finally {
      setMoodTreeLoading(false)
    }
  }

  // 気分から探すを開始
  const handleMoodSearchStart = () => {
    if (searchMode === 'current' && (!lat || !lng)) {
      setError('現在地を取得してください')
      return
    }
    if (searchMode === 'address' && !address) {
      setError('住所を入力してください')
      return
    }

    setShowMoodSearch(true)
    setError(null)
    // 検索結果は「検索する」ボタンを押すまでクリアしない
    fetchMoodTree()
  }

  // パネルをクリックして選択
  const handleSelectNode = (node: MoodTreeNode) => {
    // 「フリーワード検索履歴」カテゴリは選択パスに追加しない
    const isExcludedCategory = node.name === 'フリーワード検索履歴'
    
    // 子要素がある場合は次の階層を表示
    if (node.children && node.children.length > 0) {
      if (!isExcludedCategory) {
        setSelectedPath(prev => {
          // すでに末端ノードが選択されている場合は置き換え
          if (prev.length > nodeHistory.length) {
            return [...prev.slice(0, nodeHistory.length), node.name]
          }
          return [...prev, node.name]
        })
      }
      setNodeHistory(prev => [...prev, currentNodes])
      setCurrentNodes(node.children)
    } else {
      // 末端ノード: 既に末端ノードが選択されている場合は置き換え、そうでなければ追加
      setSelectedPath(prev => {
        // nodeHistory.length は今の階層に至るまでに選んだ親ノードの数
        // 選択パスが親ノードの数より多い場合、すでに末端ノードが選択されているので置き換え
        if (prev.length > nodeHistory.length) {
          return [...prev.slice(0, nodeHistory.length), node.name]
        }
        // まだ末端ノードが選ばれていない場合は追加
        return [...prev, node.name]
      })
    }
  }

  // 前の階層に戻る
  const handleGoBack = () => {
    if (nodeHistory.length > 0) {
      const prevNodes = nodeHistory[nodeHistory.length - 1]
      setNodeHistory(prev => prev.slice(0, -1))
      setCurrentNodes(prevNodes)
      setSelectedPath(prev => prev.slice(0, -1))
    }
  }

  // 最初からやり直す
  const handleReset = () => {
    // リセットする内容があるか確認
    const hasContent = selectedPath.length > 0 || addedFreewords.length > 0
    
    if (hasContent) {
      const confirmMessage = '選択した内容をリセットしますか？'
      if (!window.confirm(confirmMessage)) {
        return // キャンセルされた場合は何もしない
      }
    }
    
    setCurrentNodes(moodTree)
    setNodeHistory([])
    setSelectedPath([])
    setAddedFreewords([])
  }

  // ツリーを再読み込み（選択状態は維持）
  const refreshMoodTree = async () => {
    try {
      const response = await apiFetch(`${getApiUrl()}/api/gourmet/mood-tree`)
      if (!response.ok) {
        throw new Error('ワードツリーの取得に失敗しました')
      }
      const data = await response.json()
      // 「フリーワード検索履歴」カテゴリはパネルに表示しない
      const filteredData = data.filter((node: MoodTreeNode) => node.name !== 'フリーワード検索履歴')
      setMoodTree(filteredData)
      // currentNodesとnodeHistoryは維持（選択状態を保持）
    } catch (err) {
      console.error('ワードツリー再読み込みエラー:', err)
    }
  }

  // ワードパスで検索実行
  const handleSearch = async () => {
    if (selectedPath.length === 0 && addedFreewords.length === 0) {
      setError('気分を選択するか、フリーワードを追加してください')
      return
    }

    setLoading(true)
    setError(null)
    setShowMoodSearch(false)
    setRecommendedPlaces([])
    setRecommendationAnalysis('')
    setAiSearchQuery('')
    setLoadingProgress(0)
    setLoadingStep('検索条件を送信')
    setLoadingStepIndex(1)

    // プログレス更新用のインターバル（並列処理対応）
    const progressSteps = [
      { progress: 10, step: '検索条件を送信' },
      { progress: 25, step: '周辺の店舗を検索' },
      { progress: 45, step: 'AIが店舗を分析' },
      { progress: 65, step: 'おすすめ店舗を選定' },
      { progress: 85, step: '動画・画像を取得' },
    ]
    let stepIndex = 0
    const progressInterval = setInterval(() => {
      if (stepIndex < progressSteps.length) {
        setLoadingProgress(progressSteps[stepIndex].progress)
        setLoadingStep(progressSteps[stepIndex].step)
        setLoadingStepIndex(stepIndex + 1)
        stepIndex++
      }
    }, 1200)

    try {
      // selectedPathとaddedFreewordsを結合
      const combinedMoodPath = [...selectedPath, ...addedFreewords]
      
      // 前回の検索気分を保存
      setLastMoodPath([...selectedPath])
      setLastFreewords([...addedFreewords])
      
      // 現在地モードでも住所があれば送信（より精度の高い検索のため）
      const requestBody = {
        moodPath: combinedMoodPath,
        lat: lat ? parseFloat(lat) : 0,
        lng: lng ? parseFloat(lng) : 0,
        address: address || '',  // 両モードで住所があれば送信
        count: searchSettings.searchCount,  // おすすめ件数
        confidenceThreshold: searchSettings.confidenceThreshold,  // AI自信度閾値
        enableVideoSearch: searchSettings.enableVideoSearch  // 動画検索フラグ
      }

      console.log('🔍 ワードパス検索API呼び出し:', requestBody)

      const response = await apiFetch(`${getApiUrl()}/api/gourmet/search-by-mood-path`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      })

      clearInterval(progressInterval)
      setLoadingProgress(95)
      setLoadingStep('結果を整理中...')

      const data = await response.json()
      console.log('✅ 検索結果:', data)

      if (!response.ok) {
        // バックエンドからのエラーメッセージを表示
        throw new Error(data.error || '検索に失敗しました')
      }

      setLoadingProgress(100)
      setLoadingStep('完了!')

      if (data.recommendedPlaces && data.recommendedPlaces.length > 0) {
        setRecommendedPlaces(data.recommendedPlaces)
        if (data.analysis) {
          setRecommendationAnalysis(data.analysis)
        }
        if (data.searchQuery) {
          setAiSearchQuery(data.searchQuery)
        }
        
        // 検索履歴を保存
        saveSearchHistory({
          moodPath: selectedPath,
          freewords: addedFreewords,
          aiSearchQuery: data.searchQuery || '',
          searchAddress: address || '',
          searchLat: lat ? parseFloat(lat) : undefined,
          searchLng: lng ? parseFloat(lng) : undefined,
          resultCount: data.recommendedPlaces.length
        })
      } else {
        // AIがおすすめを選定できなかった場合
        setError(data.analysis || '条件に合うおすすめ店舗が見つかりませんでした')
      }
    } catch (err) {
      clearInterval(progressInterval)
      console.error('❌ 検索エラー:', err)
      setError(err instanceof Error ? err.message : '検索に失敗しました')
    } finally {
      setLoading(false)
      setLoadingProgress(0)
      setLoadingStep('')
    }
  }

  // フリーワードをツリーに追加
  const handleAddFreeword = async () => {
    if (!freewordQuery.trim()) {
      setError('フリーワードを入力してください')
      return
    }

    const trimmedFreeword = freewordQuery.trim()
    
    // 重複チェック
    if (addedFreewords.includes(trimmedFreeword)) {
      setError('同じフリーワードが既に追加されています')
      return
    }

    setError(null)

    try {
      // フリーワードをワードツリーに追加
      const addFreewordResponse = await apiFetch(`${getApiUrl()}/api/tree/add-freeword`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ freeword: trimmedFreeword })
      })
      
      if (addFreewordResponse.ok) {
        const addResult = await addFreewordResponse.json()
        console.log('✅ フリーワードをツリーに追加:', addResult)
        
        // フリーワードリストに追加
        setAddedFreewords(prev => [...prev, trimmedFreeword])
        
        // ツリーを再読み込み（選択状態は維持）
        await refreshMoodTree()
        
        // モーダルを閉じてフリーワードをクリア
        setShowFreewordInput(false)
        setFreewordQuery('')
      } else {
        throw new Error('フリーワードの追加に失敗しました')
      }
    } catch (err) {
      console.error('❌ フリーワード追加エラー:', err)
      setError(err instanceof Error ? err.message : 'フリーワードの追加に失敗しました')
    }
  }

  // フリーワードを削除
  const removeFreeword = (freeword: string) => {
    setAddedFreewords(prev => prev.filter(f => f !== freeword))
  }

  // 選択パスの表示用テキスト
  const getPathDisplayText = () => {
    if (selectedPath.length === 0) return ''
    return selectedPath.join(' → ')
  }

  // パネルのスタイルを取得（階層やインデックスに応じて色を変える）
  const getPanelStyle = (index: number, total: number) => {
    // グラデーションカラーパレット
    const colors = [
      { bg: '#fef3c7', border: '#fbbf24', text: '#92400e' }, // amber
      { bg: '#fed7aa', border: '#fb923c', text: '#9a3412' }, // orange
      { bg: '#fecaca', border: '#f87171', text: '#991b1b' }, // red
      { bg: '#fbcfe8', border: '#f472b6', text: '#9d174d' }, // pink
      { bg: '#ddd6fe', border: '#a78bfa', text: '#5b21b6' }, // violet
      { bg: '#bfdbfe', border: '#60a5fa', text: '#1e40af' }, // blue
      { bg: '#a7f3d0', border: '#34d399', text: '#065f46' }, // emerald
      { bg: '#d9f99d', border: '#a3e635', text: '#3f6212' }, // lime
    ]
    
    const colorIndex = index % colors.length
    return colors[colorIndex]
  }

  // 認証チェック中はローディング表示
  if (isAuthChecking) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)'
      }}>
        <div style={{ textAlign: 'center', color: 'white' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>🍽️</div>
          <div>読み込み中...</div>
        </div>
      </div>
    )
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: spinnerStyle }} />
      <div className="container">
        <header className="header">
          <h1>🍽️ うまいもんサーチ</h1>
          <p>あなたの気分に合ったお店を見つけよう</p>
        </header>

        {/* 検索中は検索条件を非表示 */}
        {!loading && (
        <div className="search-section">
          <h2 style={{ marginBottom: '20px', color: '#8b5cf6' }}>検索条件</h2>
          
          {/* トグル: 現在地付近 / 住所入力 */}
          <div style={{ marginBottom: '24px', display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setSearchMode('current')
                setAddress('')
              }}
              style={{
                padding: '12px 24px',
                borderRadius: '8px',
                border: searchMode === 'current' ? '2px solid #8b5cf6' : '1px solid #d1d5db',
                background: searchMode === 'current' ? '#ede9fe' : 'white',
                color: searchMode === 'current' ? '#6d28d9' : '#374151',
                fontWeight: searchMode === 'current' ? 'bold' : 'normal',
                cursor: 'pointer',
                fontSize: '1rem',
                transition: 'all 0.2s'
              }}
            >
              📍 現在地付近を探す
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchMode('address')
                setLat('')
                setLng('')
              }}
              style={{
                padding: '12px 24px',
                borderRadius: '8px',
                border: searchMode === 'address' ? '2px solid #8b5cf6' : '1px solid #d1d5db',
                background: searchMode === 'address' ? '#ede9fe' : 'white',
                color: searchMode === 'address' ? '#6d28d9' : '#374151',
                fontWeight: searchMode === 'address' ? 'bold' : 'normal',
                cursor: 'pointer',
                fontSize: '1rem',
                transition: 'all 0.2s'
              }}
            >
              📝 住所を入力する
            </button>
          </div>

          {/* 現在地付近モード */}
          {searchMode === 'current' && (
            <div style={{ marginBottom: '24px', padding: '16px', background: '#f0f9ff', borderRadius: '8px', border: '1px solid #bae6fd' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: '200px' }}>
                  {lat && lng ? (
                    <div style={{ fontSize: '0.9rem', color: '#0369a1' }}>
                      ✅ 現在地が設定されています
                      <br />
                      緯度: {lat}, 経度: {lng}
                      {address && <><br />住所: {address}</>}
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.9rem', color: '#64748b' }}>
                      「現在地を取得」ボタンをクリックして位置情報を設定してください
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={getCurrentLocation}
                  className="btn btn-secondary"
                  style={{ whiteSpace: 'nowrap' }}
                >
                  📍 現在地を取得
                </button>
              </div>
            </div>
          )}

          {/* 住所入力モード */}
          {searchMode === 'address' && (
            <div style={{ marginBottom: '24px' }}>
              <div className="form-group">
                <label htmlFor="address">📍 住所</label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    type="text"
                    id="address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="例: さいたま市中央区本町西"
                    style={{ width: '100%', padding: '8px', paddingRight: '36px', borderRadius: '4px', border: '1px solid #d1d5db' }}
                  />
                  {address && (
                    <button
                      type="button"
                      onClick={() => setAddress('')}
                      style={{
                        position: 'absolute',
                        right: '8px',
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        border: 'none',
                        background: '#9ca3af',
                        color: 'white',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '14px',
                        fontWeight: 'bold',
                        lineHeight: 1,
                        padding: 0
                      }}
                      title="クリア"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 今の気分から探すボタン */}
          <div style={{ marginBottom: '24px', textAlign: 'center', display: 'flex', justifyContent: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleMoodSearchStart}
              disabled={(searchMode === 'current' && (!lat || !lng)) || (searchMode === 'address' && !address)}
              style={{
                padding: '16px 32px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                color: 'white',
                fontWeight: 'bold',
                fontSize: '1.1rem',
                cursor: (searchMode === 'current' && (!lat || !lng)) || (searchMode === 'address' && !address) ? 'not-allowed' : 'pointer',
                transition: 'all 0.3s',
                boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
                opacity: (searchMode === 'current' && (!lat || !lng)) || (searchMode === 'address' && !address) ? 0.6 : 1
              }}
            >
              ✨ 今の気分から探す
            </button>
            {/* 前回の気分で探すボタン */}
            {lastMoodPath.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedPath([...lastMoodPath])
                  setAddedFreewords([...lastFreewords])
                  handleMoodSearchStart()
                }}
                disabled={(searchMode === 'current' && (!lat || !lng)) || (searchMode === 'address' && !address)}
                style={{
                  padding: '16px 32px',
                  borderRadius: '12px',
                  border: '2px solid #10b981',
                  background: 'linear-gradient(135deg, #d1fae5 0%, #a7f3d0 100%)',
                  color: '#065f46',
                  fontWeight: 'bold',
                  fontSize: '1.1rem',
                  cursor: (searchMode === 'current' && (!lat || !lng)) || (searchMode === 'address' && !address) ? 'not-allowed' : 'pointer',
                  transition: 'all 0.3s',
                  boxShadow: '0 4px 6px rgba(16, 185, 129, 0.2)',
                  opacity: (searchMode === 'current' && (!lat || !lng)) || (searchMode === 'address' && !address) ? 0.6 : 1
                }}
              >
                🔄 前回の気分で探す
              </button>
            )}
            {/* 自分の好みから探すボタン */}
            {userPreference && userPreference.analysisCount >= 3 && (
              <button
                type="button"
                onClick={handlePreferenceSearch}
                disabled={(searchMode === 'current' && (!lat || !lng)) || (searchMode === 'address' && !address)}
                style={{
                  padding: '16px 32px',
                  borderRadius: '12px',
                  border: '2px solid #8b5cf6',
                  background: 'linear-gradient(135deg, #ede9fe 0%, #ddd6fe 100%)',
                  color: '#5b21b6',
                  fontWeight: 'bold',
                  fontSize: '1.1rem',
                  cursor: (searchMode === 'current' && (!lat || !lng)) || (searchMode === 'address' && !address) ? 'not-allowed' : 'pointer',
                  transition: 'all 0.3s',
                  boxShadow: '0 4px 6px rgba(139, 92, 246, 0.2)',
                  opacity: (searchMode === 'current' && (!lat || !lng)) || (searchMode === 'address' && !address) ? 0.6 : 1
                }}
              >
                😋 自分の好みから探す
              </button>
            )}
          </div>
          {/* 嗜好データがある場合の説明 */}
          {userPreference && userPreference.analysisCount >= 3 && (
            <p style={{
              textAlign: 'center',
              color: '#6b7280',
              fontSize: '0.85rem',
              marginTop: '8px'
            }}>
              💡 {userPreference.analysisCount}件の履歴を元に分析された、あなたの好みで検索できます
            </p>
          )}
          
          {/* 詳細設定表示エリア */}
          <div style={{ 
            marginTop: '16px', 
            display: 'flex', 
            justifyContent: 'center', 
            alignItems: 'center',
            gap: '16px',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <span style={{ color: '#6b7280', fontSize: '0.85rem' }}>
                🎯 {searchSettings.searchCount}件
              </span>
              <span style={{ color: '#6b7280', fontSize: '0.85rem' }}>
                📊 自信度{searchSettings.confidenceThreshold}%以上
              </span>
              <span style={{ color: '#6b7280', fontSize: '0.85rem' }}>
                🎬 {searchSettings.enableVideoSearch ? 'ON' : 'OFF'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                border: '1px solid #d1d5db',
                background: 'white',
                color: '#6b7280',
                fontSize: '0.85rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              ⚙️ 詳細設定
            </button>
          </div>
        </div>
        )}

        {/* ワードツリーパネルモーダル */}
        {showMoodSearch && (
          <div 
            className="mood-modal"
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(0, 0, 0, 0.6)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1000,
              padding: '12px'
            }}
          >
            <div 
              className="mood-modal-content"
              style={{
                background: 'white',
                borderRadius: '16px',
                padding: '20px',
                maxWidth: '900px',
                width: '100%',
                maxHeight: '95vh',
                overflowY: 'auto',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                WebkitOverflowScrolling: 'touch'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h2 className="mood-modal-title" style={{ margin: 0, color: '#8b5cf6', fontSize: '1.3rem' }}>✨ 今の気分は？</h2>
                <button
                  type="button"
                  className="mood-modal-close"
                  onClick={() => {
                    setShowMoodSearch(false)
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '28px',
                    cursor: 'pointer',
                    color: '#6b7280',
                    lineHeight: 1,
                    padding: '4px',
                    WebkitTapHighlightColor: 'transparent'
                  }}
                >
                  ×
                </button>
              </div>

              {/* 選択状態エリア（選択パス + フリーワード） */}
              {(selectedPath.length > 0 || addedFreewords.length > 0) && (
                <div 
                  className="mood-selected-area"
                  style={{
                    display: 'flex',
                    gap: '12px',
                    marginBottom: '12px',
                    flexWrap: 'wrap'
                  }}
                >
                  {/* 選択パスの表示 */}
                  {selectedPath.length > 0 && (
                    <div style={{
                      flex: '1 1 auto',
                      minWidth: '200px',
                      padding: '10px 14px',
                      background: 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%)',
                      borderRadius: '10px',
                      border: '1px solid #7dd3fc'
                    }}>
                      <div style={{ fontSize: '0.75rem', color: '#0369a1', marginBottom: '4px', fontWeight: '600' }}>
                        🎯 選択中の気分
                      </div>
                      <div style={{
                        fontSize: '0.9rem',
                        color: '#0c4a6e',
                        fontWeight: '500',
                        lineHeight: '1.4'
                      }}>
                        {getPathDisplayText()}
                      </div>
                    </div>
                  )}

                  {/* 追加フリーワードの表示 */}
                  {addedFreewords.length > 0 && (
                    <div style={{
                      flex: '1 1 auto',
                      minWidth: '150px',
                      padding: '10px 14px',
                      background: 'linear-gradient(135deg, #fefce8 0%, #fef9c3 100%)',
                      borderRadius: '10px',
                      border: '1px solid #fde047'
                    }}>
                      <div style={{ fontSize: '0.75rem', color: '#a16207', marginBottom: '6px', fontWeight: '600' }}>
                        ✏️ 追加フリーワード
                      </div>
                      <div style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '6px'
                      }}>
                        {addedFreewords.map((freeword, index) => (
                          <div
                            key={index}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '4px 8px',
                              background: 'white',
                              borderRadius: '16px',
                              border: '1px solid #fbbf24',
                              fontSize: '0.8rem',
                              color: '#92400e',
                              fontWeight: '500'
                            }}
                          >
                            <span>{freeword}</span>
                            <button
                              type="button"
                              onClick={() => removeFreeword(freeword)}
                              style={{
                                background: '#fef3c7',
                                border: 'none',
                                borderRadius: '50%',
                                width: '16px',
                                height: '16px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                color: '#b45309',
                                fontSize: '11px',
                                fontWeight: 'bold',
                                lineHeight: 1,
                                padding: 0
                              }}
                              title="削除"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ローディング */}
              {moodTreeLoading && (
                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '60px 20px'
                }}>
                  <div style={{
                    width: '48px',
                    height: '48px',
                    border: '4px solid #e5e7eb',
                    borderTop: '4px solid #8b5cf6',
                    borderRadius: '50%',
                    animation: 'spin 1s linear infinite'
                  }}></div>
                  <p style={{ color: '#6b7280', fontSize: '0.9rem', marginTop: '16px' }}>
                    気分リストを読み込み中...
                  </p>
                </div>
              )}

              {/* エラー */}
              {moodTreeError && (
                <div style={{
                  padding: '16px',
                  background: '#fef2f2',
                  borderRadius: '8px',
                  border: '1px solid #fecaca',
                  color: '#991b1b',
                  marginBottom: '20px'
                }}>
                  ❌ {moodTreeError}
                </div>
              )}

              {/* パネル表示 */}
              {!moodTreeLoading && !moodTreeError && currentNodes.length > 0 && (
                <>
                  {/* PC版: 画面内に収まるレイアウト / スマホ版: スクロール可能 */}
                  <div 
                    className="mood-panel-container"
                    style={{
                      position: 'relative',
                      width: '100%',
                      minHeight: '280px',
                      marginBottom: '12px',
                      overflow: 'auto',
                      borderRadius: '12px',
                      background: 'linear-gradient(135deg, #faf5ff 0%, #f0f9ff 50%, #f0fdf4 100%)',
                      border: '1px solid #e5e7eb'
                    }}
                  >
                    {/* 物理シミュレーション用コンテナ */}
                    <div 
                      ref={containerRef}
                      className="mood-panel-inner"
                      style={{
                        position: 'relative',
                        width: '100%',
                        height: '320px'
                      }}
                    >
                      {currentNodes.map((node, index) => {
                        const colorStyle = getPanelStyle(index, currentNodes.length)
                        const hasChildren = node.children && node.children.length > 0
                        const physics = panelPhysics[index]
                        
                        if (!physics) return null
                        
                        return (
                          <button
                            key={node.name}
                            type="button"
                            onClick={() => handleSelectNode(node)}
                            style={{
                              position: 'absolute',
                              left: `${physics.x}px`,
                              top: `${physics.y}px`,
                              width: `${physics.width}px`,
                              minHeight: `${physics.height}px`,
                              padding: '10px 8px',
                              borderRadius: '16px',
                              border: `2px solid ${colorStyle.border}`,
                              background: colorStyle.bg,
                              color: colorStyle.text,
                              fontWeight: '600',
                              fontSize: node.name.length > 8 ? '0.75rem' : '0.85rem',
                              cursor: 'pointer',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              textAlign: 'center',
                              boxShadow: '0 4px 12px rgba(0,0,0,0.1), 0 2px 4px rgba(0,0,0,0.06)',
                              transform: `rotate(${physics.rotate}deg)`,
                              animation: physics.appeared ? 'panelAppear 0.4s ease forwards' : 'none',
                              zIndex: 10 + index,
                              transition: 'box-shadow 0.15s ease',
                              willChange: 'left, top',
                              boxSizing: 'border-box'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.boxShadow = '0 8px 24px rgba(0,0,0,0.18), 0 4px 8px rgba(0,0,0,0.1)'
                              e.currentTarget.style.zIndex = '100'
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.1), 0 2px 4px rgba(0,0,0,0.06)'
                              e.currentTarget.style.zIndex = String(10 + index)
                            }}
                          >
                            <span style={{ 
                              lineHeight: 1.3, 
                              wordBreak: 'keep-all',
                              overflowWrap: 'break-word',
                              display: '-webkit-box',
                              WebkitLineClamp: 3,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                              maxWidth: '100%'
                            }}>{node.name}</span>
                            {hasChildren && (
                              <span style={{ fontSize: '0.55rem', marginTop: '3px', opacity: 0.6 }}>
                                ▼
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  
                  {/* スクロールヒント（スマホ用） */}
                  <div style={{
                    display: 'none',
                    textAlign: 'center',
                    fontSize: '0.75rem',
                    color: '#9ca3af',
                    marginBottom: '16px'
                  }}
                  className="scroll-hint"
                  >
                    ↔️ スワイプでもっと見る
                  </div>
                </>
              )}

              {/* 末端ノードに到達した場合のメッセージ */}
              {!moodTreeLoading && !moodTreeError && currentNodes.length === 0 && selectedPath.length > 0 && (
                <div style={{
                  padding: '24px',
                  background: '#f0fdf4',
                  borderRadius: '12px',
                  border: '1px solid #86efac',
                  textAlign: 'center',
                  marginBottom: '24px'
                }}>
                  <div style={{ fontSize: '2rem', marginBottom: '12px' }}>🎉</div>
                  <div style={{ color: '#166534', fontWeight: '600', fontSize: '1.1rem' }}>
                    気分の選択が完了しました！
                  </div>
                  <div style={{ color: '#15803d', fontSize: '0.9rem', marginTop: '8px' }}>
                    「検索する」ボタンを押してお店を探しましょう
                  </div>
                </div>
              )}

              {/* ナビゲーションボタン */}
              <div className="mood-footer-btns" style={{ display: 'flex', gap: '12px', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {nodeHistory.length > 0 && (
                    <button
                      type="button"
                      className="mood-btn"
                      onClick={handleGoBack}
                      style={{
                        padding: '10px 16px',
                        borderRadius: '8px',
                        border: '1px solid #d1d5db',
                        background: 'white',
                        color: '#374151',
                        cursor: 'pointer',
                        fontSize: '0.9rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        WebkitTapHighlightColor: 'transparent'
                      }}
                    >
                      ← 戻る
                    </button>
                  )}
                  {selectedPath.length > 0 && (
                    <button
                      type="button"
                      className="mood-btn"
                      onClick={handleReset}
                      style={{
                        padding: '10px 16px',
                        borderRadius: '8px',
                        border: '1px solid #fca5a5',
                        background: '#fef2f2',
                        color: '#dc2626',
                        cursor: 'pointer',
                        fontSize: '0.9rem',
                        WebkitTapHighlightColor: 'transparent'
                      }}
                    >
                      リセット
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="mood-btn"
                    onClick={() => setShowFreewordInput(true)}
                    style={{
                      padding: '10px 16px',
                      borderRadius: '8px',
                      border: '2px solid #f59e0b',
                      background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
                      color: '#92400e',
                      fontWeight: 'bold',
                      cursor: 'pointer',
                      fontSize: '0.9rem',
                      boxShadow: '0 4px 6px rgba(245, 158, 11, 0.2)',
                      WebkitTapHighlightColor: 'transparent'
                    }}
                  >
                    ✏️ フリーワード
                  </button>
                  <button
                    type="button"
                    className="mood-btn mood-search-btn"
                    onClick={handleSearch}
                    disabled={selectedPath.length === 0 && addedFreewords.length === 0}
                    style={{
                      padding: '12px 20px',
                      borderRadius: '8px',
                      border: 'none',
                      background: (selectedPath.length === 0 && addedFreewords.length === 0) ? '#d1d5db' : 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
                      color: 'white',
                      fontWeight: 'bold',
                      cursor: (selectedPath.length === 0 && addedFreewords.length === 0) ? 'not-allowed' : 'pointer',
                      fontSize: '1rem',
                      opacity: (selectedPath.length === 0 && addedFreewords.length === 0) ? 0.6 : 1,
                      boxShadow: (selectedPath.length > 0 || addedFreewords.length > 0) ? '0 4px 6px rgba(139, 92, 246, 0.3)' : 'none',
                      WebkitTapHighlightColor: 'transparent'
                    }}
                  >
                    🔍 検索する
                  </button>
                </div>
                {/* 詳細設定ボタン */}
                <div style={{ 
                  marginTop: '16px', 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  alignItems: 'center',
                  padding: '12px 16px',
                  background: '#f9fafb',
                  borderRadius: '10px',
                  border: '1px solid #e5e7eb'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <span style={{ color: '#6b7280', fontSize: '0.85rem' }}>
                      🎯 {searchSettings.searchCount}件
                    </span>
                    <span style={{ color: '#6b7280', fontSize: '0.85rem' }}>
                      📊 自信度{searchSettings.confidenceThreshold}%以上
                    </span>
                    <span style={{ color: '#6b7280', fontSize: '0.85rem' }}>
                      🎬 {searchSettings.enableVideoSearch ? 'ON' : 'OFF'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSettingsModal(true)}
                    style={{
                      padding: '8px 16px',
                      borderRadius: '8px',
                      border: '1px solid #d1d5db',
                      background: 'white',
                      color: '#6b7280',
                      cursor: 'pointer',
                      fontSize: '0.85rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      transition: 'all 0.2s'
                    }}
                  >
                    ⚙️ 詳細設定
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* フリーワード入力モーダル */}
        {showFreewordInput && (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2000,
            padding: '20px'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowFreewordInput(false)
          }}
          >
            <div style={{
              background: 'white',
              borderRadius: '16px',
              padding: '32px',
              maxWidth: '500px',
              width: '100%',
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
            }}>
              <h3 style={{ margin: '0 0 8px 0', color: '#1f2937', fontSize: '1.25rem' }}>
                ✏️ フリーワードを追加
              </h3>
              <p style={{ margin: '0 0 20px 0', color: '#6b7280', fontSize: '0.9rem' }}>
                検索キーワードをワードツリーに追加します。追加後「検索する」ボタンで検索できます。
              </p>
              
              <input
                type="text"
                value={freewordQuery}
                onChange={(e) => setFreewordQuery(e.target.value)}
                placeholder="例: 個室のある静かな居酒屋、子連れOKのイタリアン"
                style={{
                  width: '100%',
                  padding: '14px 16px',
                  borderRadius: '10px',
                  border: '2px solid #e5e7eb',
                  fontSize: '1rem',
                  marginBottom: '16px',
                  outline: 'none',
                  transition: 'border-color 0.2s',
                  boxSizing: 'border-box'
                }}
                onFocus={(e) => e.target.style.borderColor = '#f59e0b'}
                onBlur={(e) => e.target.style.borderColor = '#e5e7eb'}
                autoFocus
              />

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '20px' }}>
                <span style={{ fontSize: '0.8rem', color: '#9ca3af' }}>例:</span>
                {['がっつり肉料理', '女子会向けおしゃれカフェ', 'ひとり飲みできる店', 'ヘルシーランチ'].map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => setFreewordQuery(example)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '16px',
                      border: '1px solid #e5e7eb',
                      background: '#f9fafb',
                      color: '#4b5563',
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      transition: 'all 0.2s'
                    }}
                  >
                    {example}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => {
                    setShowFreewordInput(false)
                    setFreewordQuery('')
                  }}
                  style={{
                    padding: '12px 24px',
                    borderRadius: '8px',
                    border: '1px solid #d1d5db',
                    background: 'white',
                    color: '#374151',
                    cursor: 'pointer',
                    fontSize: '0.95rem'
                  }}
                >
                  キャンセル
                </button>
                <button
                  type="button"
                  onClick={handleAddFreeword}
                  disabled={!freewordQuery.trim()}
                  style={{
                    padding: '12px 24px',
                    borderRadius: '8px',
                    border: 'none',
                    background: !freewordQuery.trim() ? '#d1d5db' : 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                    color: 'white',
                    fontWeight: 'bold',
                    cursor: !freewordQuery.trim() ? 'not-allowed' : 'pointer',
                    fontSize: '0.95rem',
                    opacity: !freewordQuery.trim() ? 0.6 : 1,
                    boxShadow: freewordQuery.trim() ? '0 4px 6px rgba(245, 158, 11, 0.3)' : 'none'
                  }}
                >
                  ➕ 追加する
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 詳細設定モーダル */}
        {showSettingsModal && (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2000,
            padding: '20px'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowSettingsModal(false)
          }}
          >
            <div style={{
              background: 'white',
              borderRadius: '16px',
              padding: '24px',
              maxWidth: '480px',
              width: '100%',
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ margin: 0, color: '#1f2937', fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  ⚙️ 詳細設定
                </h3>
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '24px',
                    cursor: 'pointer',
                    color: '#6b7280',
                    lineHeight: 1
                  }}
                >
                  ×
                </button>
              </div>

              {/* 設定項目リスト */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* おすすめ件数 */}
                <div style={{
                  padding: '16px',
                  background: '#f9fafb',
                  borderRadius: '12px',
                  border: '1px solid #e5e7eb'
                }}>
                  <div style={{ fontWeight: '600', color: '#1f2937', fontSize: '0.95rem', marginBottom: '4px' }}>
                    🎯 おすすめ件数
                  </div>
                  <div style={{ color: '#6b7280', fontSize: '0.8rem', marginBottom: '12px' }}>
                    AIがおすすめする店舗の最大件数
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <input
                      type="range"
                      min="3"
                      max="20"
                      value={searchSettings.searchCount}
                      onChange={(e) => setSearchSettings(prev => ({
                        ...prev,
                        searchCount: parseInt(e.target.value)
                      }))}
                      style={{
                        flex: 1,
                        height: '8px',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        accentColor: '#8b5cf6'
                      }}
                    />
                    <span style={{
                      color: '#1f2937',
                      fontWeight: 'bold',
                      fontSize: '1rem',
                      minWidth: '50px',
                      textAlign: 'center',
                      background: 'white',
                      padding: '4px 12px',
                      borderRadius: '8px',
                      border: '1px solid #e5e7eb'
                    }}>
                      {searchSettings.searchCount}件
                    </span>
                  </div>
                </div>

                {/* AI自信度閾値 */}
                <div style={{
                  padding: '16px',
                  background: '#f9fafb',
                  borderRadius: '12px',
                  border: '1px solid #e5e7eb'
                }}>
                  <div style={{ fontWeight: '600', color: '#1f2937', fontSize: '0.95rem', marginBottom: '4px' }}>
                    📊 AI自信度フィルター
                  </div>
                  <div style={{ color: '#6b7280', fontSize: '0.8rem', marginBottom: '12px' }}>
                    この値以上の自信度を持つ店舗のみ表示
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={searchSettings.confidenceThreshold}
                      onChange={(e) => setSearchSettings(prev => ({
                        ...prev,
                        confidenceThreshold: parseInt(e.target.value)
                      }))}
                      style={{
                        flex: 1,
                        height: '8px',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        accentColor: '#8b5cf6'
                      }}
                    />
                    <span style={{
                      color: '#1f2937',
                      fontWeight: 'bold',
                      fontSize: '1rem',
                      minWidth: '50px',
                      textAlign: 'center',
                      background: 'white',
                      padding: '4px 12px',
                      borderRadius: '8px',
                      border: '1px solid #e5e7eb'
                    }}>
                      {searchSettings.confidenceThreshold}%
                    </span>
                  </div>
                  <div style={{
                    marginTop: '8px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.7rem',
                    color: '#9ca3af'
                  }}>
                    <span>緩い（多く表示）</span>
                    <span>厳しい（厳選表示）</span>
                  </div>
                </div>

                {/* 動画検索設定 */}
                <div style={{
                  padding: '16px',
                  background: '#f9fafb',
                  borderRadius: '12px',
                  border: '1px solid #e5e7eb'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: '600', color: '#1f2937', fontSize: '0.95rem', marginBottom: '4px' }}>
                        🎬 動画検索
                      </div>
                      <div style={{ color: '#6b7280', fontSize: '0.8rem' }}>
                        YouTube動画を検索して表示します
                      </div>
                    </div>
                    <label style={{
                      position: 'relative',
                      display: 'inline-block',
                      width: '52px',
                      height: '28px',
                      cursor: 'pointer'
                    }}>
                      <input
                        type="checkbox"
                        checked={searchSettings.enableVideoSearch}
                        onChange={(e) => setSearchSettings(prev => ({
                          ...prev,
                          enableVideoSearch: e.target.checked
                        }))}
                        style={{ opacity: 0, width: 0, height: 0 }}
                      />
                      <span style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        background: searchSettings.enableVideoSearch ? '#8b5cf6' : '#d1d5db',
                        borderRadius: '14px',
                        transition: 'background 0.3s'
                      }}>
                        <span style={{
                          position: 'absolute',
                          content: '""',
                          height: '22px',
                          width: '22px',
                          left: searchSettings.enableVideoSearch ? '27px' : '3px',
                          bottom: '3px',
                          background: 'white',
                          borderRadius: '50%',
                          transition: 'left 0.3s',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                        }} />
                      </span>
                    </label>
                  </div>
                  {!searchSettings.enableVideoSearch && (
                    <div style={{
                      marginTop: '12px',
                      padding: '8px 12px',
                      background: '#fef3c7',
                      borderRadius: '8px',
                      color: '#92400e',
                      fontSize: '0.8rem'
                    }}>
                      💡 動画検索をオフにすると検索が高速化されます
                    </div>
                  )}
                </div>

                {/* 今後追加される設定項目のプレースホルダー */}
                {/* 
                <div style={{
                  padding: '16px',
                  background: '#f9fafb',
                  borderRadius: '12px',
                  border: '1px solid #e5e7eb'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: '600', color: '#1f2937', fontSize: '0.95rem', marginBottom: '4px' }}>
                        🔧 新しい設定項目
                      </div>
                      <div style={{ color: '#6b7280', fontSize: '0.8rem' }}>
                        説明文
                      </div>
                    </div>
                    // トグルスイッチなど
                  </div>
                </div>
                */}
              </div>

              {/* 閉じるボタン */}
              <div style={{ marginTop: '24px', textAlign: 'right' }}>
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  style={{
                    padding: '10px 24px',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
                    color: 'white',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                    fontSize: '0.95rem'
                  }}
                >
                  完了
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ローディング表示（サークルプログレス） */}
        {loading && (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '40px 20px',
            marginBottom: '24px',
            background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)',
            borderRadius: '16px',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)'
          }}>
            <style>{`
              @keyframes float {
                0%, 100% { transform: translateY(0px); }
                50% { transform: translateY(-10px); }
              }
              @keyframes glow {
                0%, 100% { filter: drop-shadow(0 0 10px rgba(139, 92, 246, 0.5)); }
                50% { filter: drop-shadow(0 0 20px rgba(139, 92, 246, 0.8)); }
              }
            `}</style>
            
            {/* サークルプログレス + うさぎキャラクター */}
            <div style={{
              position: 'relative',
              width: '280px',
              height: '280px',
              marginBottom: '24px',
              animation: 'float 3s ease-in-out infinite',
            }}>
              {/* サークルプログレスSVG */}
              <svg
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  transform: 'rotate(-90deg)',
                  animation: 'glow 2s ease-in-out infinite',
                }}
                width="280"
                height="280"
              >
                {/* 背景円 */}
                <circle
                  cx="140"
                  cy="140"
                  r="130"
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.1)"
                  strokeWidth="10"
                />
                {/* プログレス円 */}
                <circle
                  cx="140"
                  cy="140"
                  r="130"
                  fill="none"
                  stroke="url(#progressGradient)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 130}`}
                  strokeDashoffset={`${2 * Math.PI * 130 * (1 - loadingProgress / 100)}`}
                  style={{ transition: 'stroke-dashoffset 0.5s ease-out' }}
                />
                <defs>
                  <linearGradient id="progressGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#8b5cf6" />
                    <stop offset="50%" stopColor="#a78bfa" />
                    <stop offset="100%" stopColor="#c4b5fd" />
                  </linearGradient>
                </defs>
              </svg>
              
              {/* うさぎキャラクター（中央） */}
              <div style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
              }}>
                <Live2DCharacter
                  modelPath="/model/食べ物アプリ.model3.json"
                  width={200}
                  height={200}
                />
              </div>
            </div>

            {/* タイトル */}
            <h3 style={{ 
              color: '#e0e7ff', 
              fontSize: '1.4rem', 
              margin: '0 0 16px 0',
              fontWeight: '700',
              textAlign: 'center',
              textShadow: '0 2px 10px rgba(139, 92, 246, 0.3)',
            }}>
              AIがおすすめ店舗を選定中...
            </h3>
            
            {/* 検索条件 */}
            {selectedPath.length > 0 && (
              <p style={{ 
                color: '#a5b4fc', 
                fontSize: '0.9rem', 
                margin: '0 0 8px 0',
                background: 'rgba(139, 92, 246, 0.2)',
                padding: '6px 16px',
                borderRadius: '8px',
              }}>
                🎯 {getPathDisplayText()}
              </p>
            )}
            {addedFreewords.length > 0 && (
              <p style={{ color: '#c4b5fd', fontSize: '0.8rem', margin: '0 0 16px 0' }}>
                ✏️ {addedFreewords.join('、')}
              </p>
            )}

            {/* 現在の処理ステップ [n/5] 形式 */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 20px',
              background: 'rgba(139, 92, 246, 0.15)',
              borderRadius: '12px',
              border: '1px solid rgba(139, 92, 246, 0.3)',
            }}>
              <div style={{
                width: '18px',
                height: '18px',
                border: '2px solid transparent',
                borderTop: '2px solid #a78bfa',
                borderRadius: '50%',
                animation: 'spin 1s linear infinite'
              }}></div>
              <span style={{ 
                color: '#e0e7ff', 
                fontSize: '0.95rem',
                fontWeight: '500',
              }}>
                [{loadingStepIndex}/5] {loadingStep}
              </span>
            </div>
          </div>
        )}

        {/* エラー表示 */}
        {error && !loading && (
          <div style={{
            padding: '16px 24px',
            background: '#fef2f2',
            borderRadius: '12px',
            border: '1px solid #fecaca',
            color: '#991b1b',
            marginBottom: '24px',
            textAlign: 'center'
          }}>
            ❌ {error}
          </div>
        )}

        {/* おすすめ店舗の表示 */}
        {recommendedPlaces.length > 0 && !loading && (
          <>
            <div className="results-header">
              <h2>✨ AIおすすめ店舗</h2>
              <div style={{ fontSize: '0.9rem', color: '#6b7280', marginTop: '0.5rem' }}>
                {recommendedPlaces.length}件のおすすめ店舗が見つかりました
              </div>
              {selectedPath.length > 0 && (
                <div style={{
                  marginTop: '12px',
                  padding: '12px 16px',
                  background: '#f0f9ff',
                  borderRadius: '8px',
                  border: '1px solid #bae6fd',
                  fontSize: '0.9rem',
                  color: '#0369a1'
                }}>
                  🎯 検索した気分: {getPathDisplayText()}
                </div>
              )}
              {addedFreewords.length > 0 && (
                <div style={{
                  marginTop: '8px',
                  padding: '12px 16px',
                  background: '#fefce8',
                  borderRadius: '8px',
                  border: '1px solid #fde047',
                  fontSize: '0.9rem',
                  color: '#a16207'
                }}>
                  ✏️ 追加フリーワード: {addedFreewords.join('、')}
                </div>
              )}
              {recommendationAnalysis && (
                <div style={{
                  marginTop: '16px',
                  padding: '16px',
                  background: 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%)',
                  borderRadius: '12px',
                  border: '1px solid #7dd3fc'
                }}>
                  <h3 style={{ marginTop: 0, marginBottom: '8px', color: '#0369a1', fontSize: '1rem' }}>
                    💡 AIからの分析
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: '#0c4a6e', lineHeight: '1.6' }}>
                    {recommendationAnalysis}
                  </p>
                </div>
              )}
            </div>

            {/* 地図表示 */}
            <div 
              ref={mapSectionRef}
              style={{
                marginBottom: '24px',
                background: 'white',
                borderRadius: '16px',
                padding: '16px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                scrollMarginTop: '20px'
              }}
            >
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '12px',
                flexWrap: 'wrap',
                gap: '8px'
              }}>
                <h3 style={{ margin: 0, color: '#374151', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  🗺️ 地図で見る
                </h3>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {showMap && (
                    <>
                      <button
                        type="button"
                        onClick={focusCurrentLocation}
                        className="map-ctrl-btn"
                        style={{
                          padding: '6px 10px',
                          borderRadius: '6px',
                          border: '1px solid #10b981',
                          background: '#ecfdf5',
                          color: '#059669',
                          cursor: 'pointer',
                          fontSize: '0.75rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        📍 <span className="btn-text">現在地</span>
                      </button>
                      <button
                        type="button"
                        onClick={resetMapView}
                        className="map-ctrl-btn"
                        style={{
                          padding: '6px 10px',
                          borderRadius: '6px',
                          border: '1px solid #3b82f6',
                          background: '#eff6ff',
                          color: '#1d4ed8',
                          cursor: 'pointer',
                          fontSize: '0.75rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        🔄 <span className="btn-text">リセット</span>
                      </button>
                      {/* PC版のみエクスパンドボタン表示 */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsMapExpanded(!isMapExpanded)
                          // 地図サイズ変更後にLeafletに再描画を通知
                          setTimeout(() => {
                            if (mapInstanceRef.current) {
                              mapInstanceRef.current.invalidateSize()
                            }
                          }, 100)
                        }}
                        className="map-expand-btn map-ctrl-btn"
                        style={{
                          padding: '6px 10px',
                          borderRadius: '6px',
                          border: '1px solid #8b5cf6',
                          background: isMapExpanded ? '#8b5cf6' : '#f5f3ff',
                          color: isMapExpanded ? 'white' : '#7c3aed',
                          cursor: 'pointer',
                          fontSize: '0.75rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {isMapExpanded ? '🔽' : '🔼'} <span className="btn-text">{isMapExpanded ? '縮小' : '拡大'}</span>
                      </button>
                      {/* サムネイル表示切替ボタン */}
                      <button
                        type="button"
                        onClick={() => setShowThumbnailMarkers(!showThumbnailMarkers)}
                        className="map-ctrl-btn"
                        style={{
                          padding: '6px 10px',
                          borderRadius: '6px',
                          border: '1px solid #ec4899',
                          background: showThumbnailMarkers ? '#ec4899' : '#fdf2f8',
                          color: showThumbnailMarkers ? 'white' : '#db2777',
                          cursor: 'pointer',
                          fontSize: '0.75rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        🖼️ <span className="btn-text">{showThumbnailMarkers ? '番号' : '写真'}</span>
                      </button>
                      {/* サムネイルサイズ切替ボタン（写真表示中のみ） */}
                      {showThumbnailMarkers && (
                        <div style={{
                          display: 'flex',
                          border: '1px solid #d1d5db',
                          borderRadius: '6px',
                          overflow: 'hidden',
                          flexShrink: 0
                        }}>
                          {(['small', 'medium', 'large'] as const).map((size) => (
                            <button
                              key={size}
                              type="button"
                              onClick={() => setThumbnailSize(size)}
                              style={{
                                padding: '6px 8px',
                                border: 'none',
                                background: thumbnailSize === size ? '#6b7280' : 'white',
                                color: thumbnailSize === size ? 'white' : '#374151',
                                cursor: 'pointer',
                                fontSize: '0.7rem',
                                borderRight: size !== 'large' ? '1px solid #d1d5db' : 'none'
                              }}
                            >
                              {size === 'small' ? '小' : size === 'medium' ? '中' : '大'}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowMap(!showMap)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '6px',
                      border: '1px solid #d1d5db',
                      background: showMap ? '#f3f4f6' : 'white',
                      color: '#374151',
                      cursor: 'pointer',
                      fontSize: '0.8rem'
                    }}
                  >
                    {showMap ? '地図を隠す' : '地図を表示'}
                  </button>
                </div>
              </div>
              
              {showMap && (
                <>
                  <style dangerouslySetInnerHTML={{ __html: leafletStyles }} />
                  <div 
                    ref={mapContainerRef}
                    style={{
                      width: '100%',
                      height: isMapExpanded ? '600px' : '350px',
                      borderRadius: '12px',
                      overflow: 'hidden',
                      border: '1px solid #e5e7eb',
                      transition: 'height 0.3s ease'
                    }}
                  />
                  <div style={{
                    marginTop: '12px',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '8px',
                    fontSize: '0.75rem',
                    color: '#6b7280'
                  }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span style={{
                        width: '12px',
                        height: '12px',
                        background: '#3b82f6',
                        borderRadius: '50%',
                        border: '2px solid white',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
                      }}></span>
                      現在地
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span style={{
                        width: '16px',
                        height: '16px',
                        background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                        borderRadius: '50%',
                        border: '2px solid white',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'white',
                        fontSize: '8px',
                        fontWeight: 'bold'
                      }}>1</span>
                      店舗（番号クリックで詳細へ）
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="shop-list">
              {recommendedPlaces.map((item, index) => {
                // 自信度に基づくスタイルを決定
                const isHighConfidence = item.confidence >= 90
                const cardStyle = isHighConfidence ? {
                  background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 50%, #fcd34d 100%)',
                  border: '2px solid #f59e0b',
                  boxShadow: '0 4px 16px rgba(245, 158, 11, 0.3)'
                } : {
                  background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
                  border: '1px solid #fbbf24',
                  boxShadow: 'none'
                }
                
                return (
                <div 
                  key={item.place.id} 
                  id={`place-card-${index}`}
                  style={{ 
                    marginBottom: '24px',
                    scrollMarginTop: '20px',
                    transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                    transform: selectedPlaceIndex === index ? 'scale(1.01)' : 'scale(1)',
                    boxShadow: selectedPlaceIndex === index ? '0 0 0 3px #f59e0b' : 'none',
                    borderRadius: '12px'
                  }}
                >
                  <div style={{
                    marginBottom: '12px',
                    padding: '12px 16px',
                    borderRadius: '10px',
                    position: 'relative',
                    ...cardStyle
                  }}>
                    {/* 高自信度バッジ */}
                    {isHighConfidence && (
                      <div style={{
                        position: 'absolute',
                        top: '-8px',
                        right: '12px',
                        background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                        color: 'white',
                        padding: '4px 12px',
                        borderRadius: '12px',
                        fontSize: '0.75rem',
                        fontWeight: 'bold',
                        boxShadow: '0 2px 8px rgba(245, 158, 11, 0.4)'
                      }}>
                        🔥 高マッチ {item.confidence}%
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <span style={{
                        width: '24px',
                        height: '24px',
                        background: isHighConfidence 
                          ? 'linear-gradient(135deg, #ea580c 0%, #c2410c 100%)' 
                          : 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'white',
                        fontSize: '12px',
                        fontWeight: 'bold'
                      }}>{index + 1}</span>
                      <span style={{ fontWeight: '600', color: '#92400e', fontSize: '0.9rem' }}>
                        おすすめ理由
                      </span>
                      {/* 通常自信度のバッジ */}
                      {!isHighConfidence && (
                        <span style={{
                          marginLeft: 'auto',
                          background: 'rgba(146, 64, 14, 0.1)',
                          color: '#92400e',
                          padding: '2px 8px',
                          borderRadius: '8px',
                          fontSize: '0.7rem',
                          fontWeight: '600'
                        }}>
                          マッチ度 {item.confidence}%
                        </span>
                      )}
                    </div>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#78350f', lineHeight: '1.5' }}>
                      {item.reason}
                    </p>
                  </div>
                  
                  <GooglePlaceCard
                    place={item.place}
                    apiKey={process.env.NEXT_PUBLIC_GOOGLE_PLACES_API_KEY}
                    centerLat={lat ? parseFloat(lat) : undefined}
                    centerLng={lng ? parseFloat(lng) : undefined}
                    videos={item.videos}
                    onVideoClick={openVideoModal}
                    onPhotoClick={openPhotoModal}
                    onFocusMap={focusMapOnPlace}
                    isSaved={savedPlaceIds.has(item.place.id)}
                    onSave={handleSavePlace}
                    selectedPhotoIndex={selectedPhotoIndices.get(item.place.id)}
                  />
                </div>
              )})}
            </div>
          </>
        )}

        {/* 地図へフローティングボタン */}
        {showBackToMapButton && (
          <button
            type="button"
            onClick={scrollToMap}
            style={{
              position: 'fixed',
              right: '20px',
              bottom: '80px',
              padding: '12px 20px',
              borderRadius: '28px',
              border: 'none',
              background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
              color: 'white',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(245, 158, 11, 0.4), 0 2px 4px rgba(0,0,0,0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              zIndex: 1000,
              transition: 'transform 0.2s ease, box-shadow 0.2s ease',
              fontSize: '0.9rem',
              fontWeight: '600'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'scale(1.05)'
              e.currentTarget.style.boxShadow = '0 6px 16px rgba(245, 158, 11, 0.5), 0 4px 8px rgba(0,0,0,0.15)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'scale(1)'
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(245, 158, 11, 0.4), 0 2px 4px rgba(0,0,0,0.1)'
            }}
          >
            <span style={{ fontSize: '1.1rem' }}>🗺️</span>
            <span>地図へ</span>
          </button>
        )}
      </div>

      {/* 動画モーダル */}
      {videoModal.isOpen && videoModal.videos.length > 0 && (
        <div 
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.9)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2000,
            padding: '20px'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeVideoModal()
          }}
        >
          {/* 閉じるボタン */}
          <button
            type="button"
            onClick={closeVideoModal}
            style={{
              position: 'absolute',
              top: '20px',
              right: '20px',
              background: 'rgba(255,255,255,0.1)',
              border: 'none',
              color: 'white',
              fontSize: '32px',
              cursor: 'pointer',
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background 0.2s'
            }}
          >
            ×
          </button>

          {/* 店舗名 */}
          <div style={{
            color: 'white',
            fontSize: '1.1rem',
            fontWeight: 'bold',
            marginBottom: '12px',
            textAlign: 'center'
          }}>
            🎬 {videoModal.placeName}
          </div>

          {/* 動画プレーヤー */}
          <div style={{
            width: '100%',
            maxWidth: '900px',
            position: 'relative'
          }}>
            <div style={{
              position: 'relative',
              paddingBottom: '56.25%',
              height: 0,
              background: '#000',
              borderRadius: '12px',
              overflow: 'hidden'
            }}>
              <iframe
                key={videoModal.videos[videoModal.currentIndex].videoId}
                src={`https://www.youtube.com/embed/${videoModal.videos[videoModal.currentIndex].videoId}?autoplay=1&rel=0&modestbranding=1`}
                title={videoModal.videos[videoModal.currentIndex].title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: '100%',
                  border: 'none'
                }}
              />
            </div>

            {/* ナビゲーションボタン（複数動画の場合） */}
            {videoModal.videos.length > 1 && (
              <>
                {/* 前へボタン */}
                <button
                  type="button"
                  onClick={prevVideo}
                  style={{
                    position: 'absolute',
                    left: '-60px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'rgba(255,255,255,0.15)',
                    border: 'none',
                    color: 'white',
                    fontSize: '24px',
                    cursor: 'pointer',
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'background 0.2s'
                  }}
                >
                  ◀
                </button>
                
                {/* 次へボタン */}
                <button
                  type="button"
                  onClick={nextVideo}
                  style={{
                    position: 'absolute',
                    right: '-60px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'rgba(255,255,255,0.15)',
                    border: 'none',
                    color: 'white',
                    fontSize: '24px',
                    cursor: 'pointer',
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'background 0.2s'
                  }}
                >
                  ▶
                </button>
              </>
            )}
          </div>

          {/* 動画情報 */}
          <div style={{
            maxWidth: '900px',
            width: '100%',
            marginTop: '16px',
            padding: '0 20px'
          }}>
            <p style={{
              color: 'white',
              fontSize: '1rem',
              margin: '0 0 8px 0',
              lineHeight: '1.4'
            }}>
              {videoModal.videos[videoModal.currentIndex].title}
            </p>
            <p style={{
              color: '#9ca3af',
              fontSize: '0.85rem',
              margin: 0
            }}>
              {videoModal.videos[videoModal.currentIndex].channelTitle}
            </p>
            
            {/* ページインジケーター */}
            {videoModal.videos.length > 1 && (
              <div style={{
                display: 'flex',
                justifyContent: 'center',
                gap: '8px',
                marginTop: '16px'
              }}>
                {videoModal.videos.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setVideoModal(prev => ({ ...prev, currentIndex: idx }))}
                    style={{
                      width: idx === videoModal.currentIndex ? '24px' : '8px',
                      height: '8px',
                      borderRadius: '4px',
                      background: idx === videoModal.currentIndex ? '#f59e0b' : 'rgba(255,255,255,0.3)',
                      border: 'none',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      padding: 0
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 写真モーダル */}
      {photoModal.isOpen && photoModal.photos.length > 0 && (
        <div 
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.95)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2000,
            padding: '20px'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) closePhotoModal()
          }}
        >
          {/* 閉じるボタン */}
          <button
            type="button"
            onClick={closePhotoModal}
            style={{
              position: 'absolute',
              top: '20px',
              right: '20px',
              background: 'rgba(255,255,255,0.1)',
              border: 'none',
              color: 'white',
              fontSize: '32px',
              cursor: 'pointer',
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background 0.2s'
            }}
          >
            ×
          </button>

          {/* 店舗名 */}
          <div style={{
            color: 'white',
            fontSize: '1.1rem',
            fontWeight: 'bold',
            marginBottom: '12px',
            textAlign: 'center'
          }}>
            📷 {photoModal.placeName}
          </div>

          {/* 写真表示エリア（スワイプ対応） */}
          <div 
            style={{
              width: '100%',
              maxWidth: '1000px',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              touchAction: 'pan-y pinch-zoom'
            }}
            onTouchStart={handlePhotoModalTouchStart}
            onTouchMove={handlePhotoModalTouchMove}
            onTouchEnd={handlePhotoModalTouchEnd}
          >
            <img
              src={photoModal.photos[photoModal.currentIndex]}
              alt={`${photoModal.placeName} - 写真 ${photoModal.currentIndex + 1}`}
              style={{
                maxWidth: '100%',
                maxHeight: '70vh',
                objectFit: 'contain',
                borderRadius: '12px',
                userSelect: 'none',
                WebkitUserDrag: 'none'
              } as React.CSSProperties}
              draggable={false}
            />

            {/* ナビゲーションボタン（複数写真の場合、PC用） */}
            {photoModal.photos.length > 1 && (
              <>
                {/* 前へボタン */}
                <button
                  type="button"
                  onClick={prevPhoto}
                  className="photo-modal-nav-btn photo-modal-nav-prev"
                  style={{
                    position: 'absolute',
                    left: '-60px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'rgba(255,255,255,0.15)',
                    border: 'none',
                    color: 'white',
                    fontSize: '24px',
                    cursor: 'pointer',
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'background 0.2s'
                  }}
                >
                  ◀
                </button>
                
                {/* 次へボタン */}
                <button
                  type="button"
                  onClick={nextPhoto}
                  className="photo-modal-nav-btn photo-modal-nav-next"
                  style={{
                    position: 'absolute',
                    right: '-60px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'rgba(255,255,255,0.15)',
                    border: 'none',
                    color: 'white',
                    fontSize: '24px',
                    cursor: 'pointer',
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'background 0.2s'
                  }}
                >
                  ▶
                </button>
              </>
            )}
            
            {/* スワイプヒント（スマホ用） */}
            {photoModal.photos.length > 1 && (
              <div className="photo-modal-swipe-hint" style={{
                position: 'absolute',
                bottom: '-30px',
                left: '50%',
                transform: 'translateX(-50%)',
                color: 'rgba(255,255,255,0.6)',
                fontSize: '0.75rem',
                display: 'none'
              }}>
                ← スワイプで切替 →
              </div>
            )}
          </div>

          {/* ページインジケーター */}
          {photoModal.photos.length > 1 && (
            <div style={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: '8px',
              marginTop: '20px'
            }}>
              <span style={{ color: '#9ca3af', fontSize: '0.9rem' }}>
                {photoModal.currentIndex + 1} / {photoModal.photos.length}
              </span>
            </div>
          )}

          {/* サムネイルリスト */}
          {photoModal.photos.length > 1 && (
            <div style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '8px',
              marginTop: '16px',
              maxWidth: '100%',
              overflowX: 'auto',
              padding: '8px'
            }}>
              {photoModal.photos.map((photo, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPhotoModal(prev => ({ ...prev, currentIndex: idx }))}
                  style={{
                    width: '60px',
                    height: '45px',
                    padding: 0,
                    border: idx === photoModal.currentIndex ? '2px solid #f59e0b' : '2px solid transparent',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    overflow: 'hidden',
                    opacity: idx === photoModal.currentIndex ? 1 : 0.6,
                    transition: 'all 0.2s',
                    flexShrink: 0
                  }}
                >
                  <img
                    src={photo}
                    alt=""
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover'
                    }}
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* モバイル対応スタイル */}
      <style jsx global>{`
        /* gourmet ページ用のモバイル対応 */
        
        /* 写真モーダルのスマホ対応 */
        @media (max-width: 768px) {
          .photo-modal-nav-btn {
            display: none !important;
          }
          
          .photo-modal-swipe-hint {
            display: block !important;
          }
        }
        
        /* タブレット用 */
        @media (max-width: 1024px) {
          .gourmet-container {
            padding: 16px !important;
          }
          
          .gourmet-search-section {
            padding: 20px !important;
          }
          
          .gourmet-map-container {
            height: 300px !important;
          }
          
          .photo-modal-nav-btn {
            left: 10px !important;
            right: auto !important;
          }
          
          .photo-modal-nav-next {
            left: auto !important;
            right: 10px !important;
          }
        }
        
        /* スマホ用 */
        @media (max-width: 768px) {
          /* 検索セクション */
          .gourmet-search-section {
            padding: 14px !important;
            border-radius: 12px !important;
          }
          
          /* ムードパネル */
          .mood-panel-container {
            margin: 0 -8px !important;
          }
          
          /* 結果セクション */
          .gourmet-results {
            padding: 0 8px !important;
          }
          
          /* 地図コントロールボタン - スマホ版ではテキスト非表示 */
          .map-ctrl-btn .btn-text {
            display: none !important;
          }
          
          /* 地図 */
          .gourmet-map-container {
            height: 250px !important;
            border-radius: 10px !important;
          }
          
          /* モーダル */
          .gourmet-modal {
            padding: 12px !important;
          }
          
          .gourmet-modal-content {
            border-radius: 12px !important;
          }
          
          /* ナビボタン */
          .gourmet-nav-btn {
            width: 36px !important;
            height: 36px !important;
            font-size: 16px !important;
          }
          
          /* 閉じるボタン */
          .gourmet-close-btn {
            width: 40px !important;
            height: 40px !important;
            font-size: 24px !important;
          }
          
          /* フリーワード入力 */
          .gourmet-freeword-input {
            font-size: 16px !important;
          }
          
          /* フッター */
          .gourmet-footer {
            padding: 12px !important;
          }
          
          .gourmet-footer-btn {
            padding: 10px 14px !important;
            font-size: 0.8rem !important;
          }
        }
        
        /* 小さいスマホ用 */
        @media (max-width: 480px) {
          .gourmet-search-section {
            padding: 10px !important;
          }
          
          .gourmet-map-container {
            height: 200px !important;
          }
          
          .gourmet-footer-btn {
            padding: 8px 10px !important;
            font-size: 0.75rem !important;
          }
        }
        
        /* タッチデバイス用 */
        @media (hover: none) {
          .gourmet-card:hover {
            transform: none !important;
          }
          
          .gourmet-btn:hover {
            transform: none !important;
          }
        }
      `}</style>
    </>
  )
}
