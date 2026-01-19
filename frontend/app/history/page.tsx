'use client'

import { useState, useEffect, useRef } from 'react'
import '../globals.css'
import { getApiUrl, apiFetch } from '../lib/config'

// マップデータの型
interface MapData {
  markers: MapMarker[]
  centerLat: number
  centerLng: number
  totalPlaces: number
  genreBreakdown: GenreMapCount[]
}

interface MapMarker {
  placeId: string
  placeName: string
  placeAddress: string
  lat: number
  lng: number
  genre: string
  genreRaw: string
  rating?: number
  photoUrl?: string
  googleMapsUri?: string
  savedAt: string
}

interface GenreMapCount {
  genre: string
  count: number
  color: string
}

// 保存店舗の型
interface SavedPlace {
  id: string
  placeId: string
  placeName: string
  placeAddress?: string
  placeRating?: number
  placeReviewCount?: number
  placeType?: string
  placeLat?: number
  placeLng?: number
  placePhone?: string
  placeWebsite?: string
  placeGoogleMapsUri?: string
  photoUrl?: string
  note?: string
  createdAt: string
}

// 嗜好分析の型
interface UserPreference {
  id: string
  analysisCount: number
  preferenceSummary?: string
  favoriteCuisines?: string[]
  tasteScores?: TasteScores
  insights?: string[]
  recommendations?: string[]
  lastAnalyzedAt?: string
}

interface TasteScores {
  spicy: number
  sweet: number
  salty: number
  sour: number
  healthy: number
  volume: number
}

// Leaflet型宣言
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
  }
  interface TileLayer {
    addTo: (map: Map) => TileLayer
  }
  interface Marker {
    addTo: (map: Map) => Marker
    bindPopup: (content: string, options?: Record<string, unknown>) => Marker
    openPopup: () => Marker
    on: (event: string, handler: () => void) => Marker
  }
  interface Icon {}
  interface LatLngBounds {}
}

export default function HistoryPage() {
  const [activeTab, setActiveTab] = useState<'report' | 'history' | 'analysis'>('report')
  
  // マップデータ
  const [mapData, setMapData] = useState<MapData | null>(null)
  const [mapLoading, setMapLoading] = useState(false)
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const mapBoundsRef = useRef<L.LatLngBounds | null>(null)
  const [selectedGenreFilter, setSelectedGenreFilter] = useState<string | null>(null)
  const markersRef = useRef<L.Marker[]>([])
  
  // 保存店舗
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>([])
  const [placesLoading, setPlacesLoading] = useState(false)
  const [totalPlaces, setTotalPlaces] = useState(0)
  
  // AI分析
  const [preference, setPreference] = useState<UserPreference | null>(null)
  const [preferenceLoading, setPreferenceLoading] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [savedCount, setSavedCount] = useState(0)

  // 手動入力モーダル
  const [showAddModal, setShowAddModal] = useState(false)
  const [addingPlace, setAddingPlace] = useState(false)
  const [manualForm, setManualForm] = useState({
    placeName: '',
    prefecture: '',
    city: '',
    town: '',
    lat: null as number | null,
    lng: null as number | null,
    placeType: 'restaurant',
    placeRating: '',
    note: ''
  })

  // 編集モーダル
  const [showEditModal, setShowEditModal] = useState(false)
  const [editingPlace, setEditingPlace] = useState<SavedPlace | null>(null)
  const [editForm, setEditForm] = useState({
    placeName: '',
    placeAddress: '',
    placeType: '',
    placeRating: '',
    note: ''
  })
  const [savingEdit, setSavingEdit] = useState(false)

  // 店舗検索機能
  const [searchKeyword, setSearchKeyword] = useState('')
  const [searchResults, setSearchResults] = useState<Array<{
    id: string
    name: string
    address: string
    lat: number
    lng: number
    rating?: number
    types?: string[]
    photos?: string[]
  }>>([])
  const [searching, setSearching] = useState(false)
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState<string>('')
  const [availablePhotos, setAvailablePhotos] = useState<string[]>([])

  // 住所選択用データ（HeartRails Geo APIから取得）
  const [prefectures, setPrefectures] = useState<string[]>([])
  const [cities, setCities] = useState<string[]>([])
  const [towns, setTowns] = useState<{ name: string; lat: number; lng: number }[]>([])
  const [loadingGeo, setLoadingGeo] = useState(false)

  // 都道府県一覧を取得
  const fetchPrefectures = async () => {
    try {
      const res = await fetch('https://geoapi.heartrails.com/api/json?method=getPrefectures')
      const data = await res.json()
      if (data.response?.prefecture) {
        setPrefectures(data.response.prefecture)
      }
    } catch (err) {
      console.error('都道府県取得エラー:', err)
    }
  }

  // 市区町村一覧を取得
  interface CityData {
    city: string
    lat: number
    lng: number
  }
  const [citiesData, setCitiesData] = useState<CityData[]>([])
  
  const fetchCities = async (prefecture: string) => {
    if (!prefecture) {
      setCities([])
      setCitiesData([])
      return
    }
    setLoadingGeo(true)
    try {
      const res = await fetch(`https://geoapi.heartrails.com/api/json?method=getCities&prefecture=${encodeURIComponent(prefecture)}`)
      const data = await res.json()
      if (data.response?.location) {
        // 緯度経度付きで保存（数値に変換）
        const cityDataList = data.response.location.map((loc: { city: string; x: string | number; y: string | number }) => ({
          city: loc.city,
          lat: Number(loc.y),
          lng: Number(loc.x)
        }))
        setCitiesData(cityDataList)
        
        // 重複を除去した市区町村名リスト
        const cityNames = data.response.location.map((loc: { city: string }) => loc.city)
        setCities([...new Set(cityNames)] as string[])
      }
    } catch (err) {
      console.error('市区町村取得エラー:', err)
    } finally {
      setLoadingGeo(false)
    }
  }

  // 町域一覧を取得（緯度経度付き）
  const fetchTowns = async (prefecture: string, city: string) => {
    if (!prefecture || !city) {
      setTowns([])
      return
    }
    setLoadingGeo(true)
    try {
      const res = await fetch(`https://geoapi.heartrails.com/api/json?method=getTowns&prefecture=${encodeURIComponent(prefecture)}&city=${encodeURIComponent(city)}`)
      const data = await res.json()
      if (data.response?.location) {
        const townData = data.response.location.map((loc: { town: string; x: string | number; y: string | number }) => ({
          name: loc.town,
          lat: Number(loc.y),  // y = 緯度
          lng: Number(loc.x)   // x = 経度
        }))
        setTowns(townData)
      }
    } catch (err) {
      console.error('町域取得エラー:', err)
    } finally {
      setLoadingGeo(false)
    }
  }

  // モーダルを開いたときに都道府県を取得
  useEffect(() => {
    if (showAddModal && prefectures.length === 0) {
      fetchPrefectures()
    }
  }, [showAddModal, prefectures.length])

  // 地図を初期表示にリセット
  const resetMapView = () => {
    if (mapInstanceRef.current && mapBoundsRef.current) {
      mapInstanceRef.current.fitBounds(mapBoundsRef.current, { padding: [50, 50], maxZoom: 15 })
    }
  }

  // ズームイン
  const zoomIn = () => {
    if (mapInstanceRef.current) {
      const currentZoom = (mapInstanceRef.current as unknown as { getZoom: () => number }).getZoom()
      ;(mapInstanceRef.current as unknown as { setZoom: (z: number) => void }).setZoom(currentZoom + 1)
    }
  }

  // ズームアウト
  const zoomOut = () => {
    if (mapInstanceRef.current) {
      const currentZoom = (mapInstanceRef.current as unknown as { getZoom: () => number }).getZoom()
      ;(mapInstanceRef.current as unknown as { setZoom: (z: number) => void }).setZoom(currentZoom - 1)
    }
  }

  // マップデータを取得
  const fetchMapData = async () => {
    setMapLoading(true)
    try {
      const response = await apiFetch('/api/history/map')
      const data = await response.json()
      setMapData(data)
    } catch (error) {
      console.error('マップデータ取得エラー:', error)
    } finally {
      setMapLoading(false)
    }
  }

  // 保存店舗を取得
  const fetchSavedPlaces = async () => {
    setPlacesLoading(true)
    try {
      const response = await apiFetch('/api/saved-places?limit=100')
      const data = await response.json()
      setSavedPlaces(data.places || [])
      setTotalPlaces(data.totalCount || 0)
    } catch (error) {
      console.error('保存店舗取得エラー:', error)
    } finally {
      setPlacesLoading(false)
    }
  }

  // 嗜好分析を取得
  const fetchPreference = async () => {
    setPreferenceLoading(true)
    try {
      const response = await apiFetch('/api/preference')
      const data = await response.json()
      if (data.analyzed) {
        setPreference(data.preference)
      } else {
        setPreference(null)
      }
      setSavedCount(data.savedCount || 0)
    } catch (error) {
      console.error('嗜好取得エラー:', error)
    } finally {
      setPreferenceLoading(false)
    }
  }

  // AI分析を実行
  const runAnalysis = async () => {
    setAnalyzing(true)
    try {
      const apiUrl = getApiUrl()
      const response = await fetch(`${apiUrl}/api/preference/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true'
        }
      })
      const data = await response.json()
      if (data.success) {
        setPreference(data.preference)
      } else {
        alert(data.error || '分析に失敗しました')
      }
    } catch (error) {
      console.error('分析エラー:', error)
      alert('分析中にエラーが発生しました')
    } finally {
      setAnalyzing(false)
    }
  }

  // 店舗を削除
  const deleteSavedPlace = async (placeId: string) => {
    if (!confirm('この店舗を削除しますか？')) return
    
    try {
      const apiUrl = getApiUrl()
      await fetch(`${apiUrl}/api/saved-places/delete?placeId=${encodeURIComponent(placeId)}`, {
        method: 'DELETE',
        headers: { 'ngrok-skip-browser-warning': 'true' }
      })
      setSavedPlaces(prev => prev.filter(p => p.placeId !== placeId))
      setTotalPlaces(prev => prev - 1)
    } catch (error) {
      console.error('削除エラー:', error)
    }
  }

  // 編集を開始
  const startEditing = (place: SavedPlace) => {
    setEditingPlace(place)
    setEditForm({
      placeName: place.placeName,
      placeAddress: place.placeAddress || '',
      placeType: place.placeType || 'restaurant',
      placeRating: place.placeRating ? String(place.placeRating) : '',
      note: place.note || ''
    })
    setShowEditModal(true)
  }

  // 編集を保存
  const saveEdit = async () => {
    if (!editingPlace) return
    
    setSavingEdit(true)
    try {
      const apiUrl = getApiUrl()
      const requestBody: Record<string, unknown> = {
        placeId: editingPlace.placeId,
        placeName: editForm.placeName.trim(),
      }
      if (editForm.placeAddress) requestBody.placeAddress = editForm.placeAddress
      if (editForm.placeType) requestBody.placeType = editForm.placeType
      if (editForm.placeRating) requestBody.placeRating = parseFloat(editForm.placeRating)
      if (editingPlace.placeLat) requestBody.placeLat = editingPlace.placeLat
      if (editingPlace.placeLng) requestBody.placeLng = editingPlace.placeLng
      if (editForm.note.trim()) requestBody.note = editForm.note.trim()
      if (editingPlace.placePhone) requestBody.placePhone = editingPlace.placePhone
      if (editingPlace.placeWebsite) requestBody.placeWebsite = editingPlace.placeWebsite
      if (editingPlace.placeGoogleMapsUri) requestBody.placeGoogleMapsUri = editingPlace.placeGoogleMapsUri
      if (editingPlace.photoUrl) requestBody.photoUrl = editingPlace.photoUrl

      const response = await fetch(`${apiUrl}/api/saved-places/save`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true'
        },
        body: JSON.stringify(requestBody)
      })

      if (!response.ok) {
        throw new Error('更新に失敗しました')
      }

      // ローカル状態を更新
      setSavedPlaces(prev => prev.map(p => 
        p.placeId === editingPlace.placeId 
          ? {
              ...p,
              placeName: editForm.placeName.trim(),
              placeAddress: editForm.placeAddress,
              placeType: editForm.placeType,
              placeRating: editForm.placeRating ? parseFloat(editForm.placeRating) : undefined,
              note: editForm.note.trim()
            }
          : p
      ))

      setShowEditModal(false)
      setEditingPlace(null)
      
      // マップデータも更新
      fetchMapData()
    } catch (error) {
      console.error('更新エラー:', error)
      alert('更新に失敗しました')
    } finally {
      setSavingEdit(false)
    }
  }

  // キーワードで店舗を検索
  const searchPlaces = async () => {
    if (!searchKeyword.trim()) return
    
    setSearching(true)
    setSearchResults([])
    try {
      const response = await apiFetch(`/api/google/search?query=${encodeURIComponent(searchKeyword)}&max=3`)
      const data = await response.json()
      
      if (data.places && data.places.length > 0) {
        const results = data.places.slice(0, 3).map((place: {
          id: string
          displayName: { text: string }
          formattedAddress: string
          location: { latitude: number; longitude: number }
          rating?: number
          types?: string[]
          photos?: Array<{ url?: string }>
        }) => ({
          id: place.id,
          name: place.displayName?.text || '',
          address: place.formattedAddress || '',
          lat: place.location?.latitude || 0,
          lng: place.location?.longitude || 0,
          rating: place.rating,
          types: place.types,
          photos: place.photos?.map(p => p.url).filter((url): url is string => !!url) || []
        }))
        setSearchResults(results)
      }
    } catch (error) {
      console.error('検索エラー:', error)
    } finally {
      setSearching(false)
    }
  }

  // 検索結果から選択して自動入力
  const selectSearchResult = (result: typeof searchResults[0]) => {
    // 住所から都道府県・市区町村を抽出
    // 形式例: "日本、〒150-0041 東京都渋谷区神南1丁目2−3"
    let cleanAddress = result.address
    // 「日本、〒XXX-XXXX 」を除去
    cleanAddress = cleanAddress.replace(/^日本、〒[\d-]+\s*/, '')
    // 「〒XXX-XXXX 」を除去
    cleanAddress = cleanAddress.replace(/^〒[\d-]+\s*/, '')
    
    // 都道府県を抽出
    let prefecture = ''
    let city = ''
    let town = ''
    
    // 都道府県パターン
    const prefMatch = cleanAddress.match(/^(東京都|北海道|大阪府|京都府|.+?県)/)
    if (prefMatch) {
      prefecture = prefMatch[1]
      cleanAddress = cleanAddress.slice(prefecture.length)
    }
    
    // 市区町村パターン（市、区、郡XX町/村）
    const cityMatch = cleanAddress.match(/^(.+?(?:市|区|郡.+?(?:町|村)))/)
    if (cityMatch) {
      city = cityMatch[1]
      cleanAddress = cleanAddress.slice(city.length)
    }
    
    // 残りを町名として扱う（番地の前まで）
    const townMatch = cleanAddress.match(/^(.+?)(?:\d|$)/)
    if (townMatch && townMatch[1]) {
      town = townMatch[1].trim()
    }

    // placeTypeを判定
    let placeType = 'restaurant'
    if (result.types) {
      if (result.types.includes('ramen_restaurant')) placeType = 'ramen_restaurant'
      else if (result.types.includes('sushi_restaurant')) placeType = 'sushi_restaurant'
      else if (result.types.includes('japanese_restaurant')) placeType = 'japanese_restaurant'
      else if (result.types.includes('chinese_restaurant')) placeType = 'chinese_restaurant'
      else if (result.types.includes('italian_restaurant')) placeType = 'italian_restaurant'
      else if (result.types.includes('korean_restaurant')) placeType = 'korean_restaurant'
      else if (result.types.includes('cafe')) placeType = 'cafe'
      else if (result.types.includes('bar')) placeType = 'bar'
    }

    setManualForm(prev => ({
      ...prev,
      placeName: result.name,
      prefecture,
      city,
      town,
      lat: result.lat,
      lng: result.lng,
      placeType,
      placeRating: result.rating ? String(result.rating) : ''
    }))

    // 写真がある場合は最初の写真を選択、写真リストも保持
    if (result.photos && result.photos.length > 0) {
      setAvailablePhotos(result.photos)
      setSelectedPhotoUrl(result.photos[0])
    } else {
      setAvailablePhotos([])
      setSelectedPhotoUrl('')
    }

    // 都道府県・市区町村のプルダウン選択状態はリセット（直接入力された値が優先）
    setPrefectures([])
    setCities([])
    setCitiesData([])
    setTowns([])
    
    setSearchKeyword('')
    setSearchResults([])
  }

  // 手動で店舗を追加
  const handleAddManualPlace = async () => {
    if (!manualForm.placeName.trim()) {
      alert('店舗名を入力してください')
      return
    }

    setAddingPlace(true)
    try {
      const apiUrl = getApiUrl()
      const placeId = `manual_${Date.now()}_${Math.random().toString(36).slice(2)}`
      
      // 住所を組み合わせて作成
      const addressParts = [manualForm.prefecture, manualForm.city, manualForm.town].filter(Boolean)
      const placeAddress = addressParts.length > 0 ? addressParts.join('') : undefined

      // 送信データを構築（undefinedは除外される）
      const requestBody: Record<string, unknown> = {
        placeId,
        placeName: manualForm.placeName.trim(),
      }
      if (placeAddress) requestBody.placeAddress = placeAddress
      if (manualForm.placeType) requestBody.placeType = manualForm.placeType
      if (manualForm.placeRating) requestBody.placeRating = parseFloat(manualForm.placeRating)
      if (manualForm.lat !== null) requestBody.placeLat = Number(manualForm.lat)
      if (manualForm.lng !== null) requestBody.placeLng = Number(manualForm.lng)
      if (manualForm.note.trim()) requestBody.note = manualForm.note.trim()
      if (selectedPhotoUrl) requestBody.photoUrl = selectedPhotoUrl

      console.log('送信データ:', JSON.stringify(requestBody))

      const response = await fetch(`${apiUrl}/api/saved-places/save`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true'
        },
        body: JSON.stringify(requestBody)
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => null)
        console.error('保存エラー:', response.status, errorData)
        throw new Error(errorData?.error || '保存に失敗しました')
      }

      // フォームをリセット
      setManualForm({
        placeName: '',
        prefecture: '',
        city: '',
        town: '',
        lat: null,
        lng: null,
        placeType: 'restaurant',
        placeRating: '',
        note: ''
      })
      setCities([])
      setCitiesData([])
      setTowns([])
      setSearchKeyword('')
      setSearchResults([])
      setSelectedPhotoUrl('')
      setAvailablePhotos([])
      setShowAddModal(false)
      
      // 一覧を再読み込み
      fetchSavedPlaces()
      fetchMapData()
    } catch (error) {
      console.error('保存エラー:', error)
      alert(error instanceof Error ? error.message : '保存に失敗しました')
    } finally {
      setAddingPlace(false)
    }
  }

  // 初期読み込み
  useEffect(() => {
    fetchMapData()
    fetchSavedPlaces()
    fetchPreference()
  }, [])

  // Leafletスクリプトを読み込み
  useEffect(() => {
    if (typeof window !== 'undefined' && !document.getElementById('leaflet-css')) {
      const link = document.createElement('link')
      link.id = 'leaflet-css'
      link.rel = 'stylesheet'
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
      document.head.appendChild(link)

      const script = document.createElement('script')
      script.id = 'leaflet-js'
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
      script.async = true
      document.head.appendChild(script)
    }
  }, [])

  // マップを初期化
  useEffect(() => {
    if (activeTab !== 'report' || !mapData || mapData.totalPlaces === 0) return
    if (!mapContainerRef.current || !window.L) return

    // 既存のマップをクリーンアップ
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove()
      mapInstanceRef.current = null
    }

    const map = L.map(mapContainerRef.current, {
      scrollWheelZoom: true,
      zoomControl: true,
      dragging: true
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors'
    }).addTo(map)

    // ジャンルから色を取得する関数
    const getGenreColor = (genre: string): string => {
      const genreInfo = mapData.genreBreakdown.find(g => g.genre === genre)
      return genreInfo?.color || '#f59e0b'
    }

    // マーカーを追加してboundsを計算
    const bounds: [number, number][] = []
    markersRef.current = []
    
    // フィルタリングされたマーカー
    const filteredMarkers = selectedGenreFilter 
      ? mapData.markers.filter(m => m.genre === selectedGenreFilter)
      : mapData.markers
    
    filteredMarkers.forEach((marker, index) => {
      bounds.push([marker.lat, marker.lng])
      
      const markerColor = getGenreColor(marker.genre)
      // 色を少し暗くした版を作成
      const darkerColor = markerColor.replace(/^#/, '')
      const r = Math.max(0, parseInt(darkerColor.slice(0, 2), 16) - 30)
      const g = Math.max(0, parseInt(darkerColor.slice(2, 4), 16) - 30)
      const b = Math.max(0, parseInt(darkerColor.slice(4, 6), 16) - 30)
      const gradientEnd = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
      
      const icon = L.divIcon({
        className: 'custom-marker',
        html: `<div style="
          background: linear-gradient(135deg, ${markerColor} 0%, ${gradientEnd} 100%);
          color: white;
          width: 32px;
          height: 32px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: bold;
          font-size: 13px;
          border: 3px solid white;
          box-shadow: 0 3px 10px rgba(0,0,0,0.3);
          cursor: pointer;
          transition: transform 0.2s;
        ">${index + 1}</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16]
      })

      // タッチデバイス判定
      const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0
      
      // スマホ用にコンパクトなレイアウト
      const popupContent = `
        <div class="map-popup-content" style="min-width: ${isTouchDevice ? '180px' : '200px'}; max-width: ${isTouchDevice ? '220px' : '280px'}; padding: 4px;">
          ${marker.photoUrl ? `
            <div style="margin: -4px -4px 8px -4px; border-radius: 6px 6px 0 0; overflow: hidden;">
              <img src="${marker.photoUrl}" alt="${marker.placeName}" 
                   style="width: 100%; height: ${isTouchDevice ? '70px' : '100px'}; object-fit: cover; display: block;"
                   onerror="this.parentElement.style.display='none'" />
            </div>
          ` : ''}
          <h4 style="margin: 0 0 6px 0; font-size: ${isTouchDevice ? '13px' : '14px'}; font-weight: bold; color: #1f2937; line-height: 1.3;">${marker.placeName}</h4>
          <p style="margin: 0 0 4px 0; font-size: ${isTouchDevice ? '10px' : '11px'}; color: #6b7280;">
            <span style="background: ${markerColor}20; color: ${markerColor}; padding: 2px 5px; border-radius: 4px; font-weight: bold; font-size: ${isTouchDevice ? '9px' : '10px'};">${marker.genre}</span>
            ${marker.rating ? `<span style="margin-left: 6px; color: #f59e0b; font-weight: bold;">⭐ ${marker.rating.toFixed(1)}</span>` : ''}
          </p>
          ${marker.placeAddress && !isTouchDevice ? `<p style="margin: 0 0 4px 0; font-size: 10px; color: #6b7280; line-height: 1.3;">📍 ${marker.placeAddress}</p>` : ''}
          <p style="margin: 0 0 8px 0; font-size: ${isTouchDevice ? '9px' : '10px'}; color: #9ca3af;">保存: ${marker.savedAt}</p>
          <div style="display: flex; gap: 6px; flex-wrap: wrap;">
            ${marker.googleMapsUri || (marker.lat && marker.lng) ? `
              <a href="${marker.googleMapsUri || `https://www.google.com/maps/search/?api=1&query=${marker.lat},${marker.lng}`}" target="_blank" rel="noopener noreferrer" 
                 style="flex: 1; min-width: 70px; padding: ${isTouchDevice ? '6px 8px' : '7px 10px'}; background: #4285f4; color: white; 
                        text-decoration: none; border-radius: 5px; font-size: ${isTouchDevice ? '10px' : '11px'}; font-weight: bold; text-align: center;">
                Google
              </a>
            ` : ''}
            <button onclick="window.editPlaceFromMap('${marker.placeId}')" 
                    style="flex: 1; min-width: 50px; padding: ${isTouchDevice ? '6px 8px' : '7px 10px'}; background: #dbeafe; color: #1d4ed8; border: none; 
                           border-radius: 5px; font-size: ${isTouchDevice ? '10px' : '11px'}; font-weight: bold; cursor: pointer;">
              編集
            </button>
          </div>
        </div>
      `

      const leafletMarker = L.marker([marker.lat, marker.lng], { icon })
        .addTo(map)
        .bindPopup(popupContent, { 
          maxWidth: isTouchDevice ? 230 : 300, 
          minWidth: isTouchDevice ? 180 : 200,
          autoPan: true,
          autoPanPadding: [20, 20]
        })
      
      markersRef.current.push(leafletMarker)
      
      // ホバーでポップアップを開く（PCのみ）
      if (!isTouchDevice) {
        leafletMarker.on('mouseover', () => {
          leafletMarker.openPopup()
        })
      }
    })

    // 全マーカーが見えるように調整
    if (bounds.length > 0) {
      const latLngBounds = L.latLngBounds(bounds)
      map.fitBounds(latLngBounds, { padding: [50, 50], maxZoom: 15 })
      mapBoundsRef.current = latLngBounds  // boundsを保存
    } else {
      map.setView([mapData.centerLat, mapData.centerLng], 13)
    }

    mapInstanceRef.current = map

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
      }
      markersRef.current = []
    }
  }, [activeTab, mapData, selectedGenreFilter])

  // マップポップアップから編集を開始するためのグローバル関数を設定
  useEffect(() => {
    const editHandler = (placeId: string) => {
      console.log('editPlaceFromMap called with:', placeId)
      console.log('savedPlaces:', savedPlaces)
      console.log('mapData markers:', mapData?.markers)
      
      // savedPlacesからplace情報を取得して編集モーダルを開く
      const place = savedPlaces.find(p => p.placeId === placeId)
      console.log('found place:', place)
      
      if (place) {
        setEditingPlace(place)
        setEditForm({
          placeName: place.placeName,
          placeAddress: place.placeAddress || '',
          placeType: place.placeType || 'restaurant',
          placeRating: place.placeRating ? String(place.placeRating) : '',
          note: place.note || ''
        })
        setShowEditModal(true)
      } else {
        // savedPlacesにない場合はマップデータから基本情報を取得
        const marker = mapData?.markers.find(m => m.placeId === placeId)
        console.log('found marker:', marker)
        
        if (marker) {
          const tempPlace: SavedPlace = {
            id: '',
            placeId: marker.placeId,
            placeName: marker.placeName,
            placeAddress: marker.placeAddress,
            placeRating: marker.rating,
            placeType: marker.genreRaw,
            placeLat: marker.lat,
            placeLng: marker.lng,
            photoUrl: marker.photoUrl,
            placeGoogleMapsUri: marker.googleMapsUri,
            createdAt: marker.savedAt
          }
          setEditingPlace(tempPlace)
          setEditForm({
            placeName: tempPlace.placeName,
            placeAddress: tempPlace.placeAddress || '',
            placeType: tempPlace.placeType || 'restaurant',
            placeRating: tempPlace.placeRating ? String(tempPlace.placeRating) : '',
            note: tempPlace.note || ''
          })
          setShowEditModal(true)
        }
      }
    }
    
    ;(window as unknown as { editPlaceFromMap: typeof editHandler }).editPlaceFromMap = editHandler
    
    return () => {
      delete (window as unknown as { editPlaceFromMap?: typeof editHandler }).editPlaceFromMap
    }
  }, [savedPlaces, mapData])

  // ジャンル日本語変換
  const translateGenre = (genre: string) => {
    const translations: Record<string, string> = {
      'restaurant': 'レストラン',
      'cafe': 'カフェ',
      'bar': 'バー',
      'japanese_restaurant': '和食',
      'chinese_restaurant': '中華',
      'italian_restaurant': 'イタリアン',
      'ramen_restaurant': 'ラーメン',
      'sushi_restaurant': '寿司',
      'korean_restaurant': '韓国料理',
      'indian_restaurant': 'インド料理',
      'thai_restaurant': 'タイ料理',
      'fast_food_restaurant': 'ファストフード',
      'coffee_shop': 'コーヒー',
      'ice_cream_shop': 'アイス',
      'dessert_shop': 'スイーツ',
    }
    return translations[genre] || genre
  }

  return (
    <div 
      className="history-container"
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(135deg, #fef3c7 0%, #fcd34d 50%, #f59e0b 100%)',
        padding: '20px'
      }}
    >
      {/* ヘッダー */}
      <div 
        className="history-header"
        style={{
          maxWidth: '1200px',
          margin: '0 auto 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <h1 style={{ margin: 0, fontSize: '1.8rem', color: '#78350f' }}>
          🍽️ あなたのグルメ履歴
        </h1>
        <a
          href="/gourmet"
          style={{
            padding: '10px 20px',
            background: 'white',
            color: '#78350f',
            borderRadius: '8px',
            textDecoration: 'none',
            fontWeight: 'bold',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
          }}
        >
          🔍 検索に戻る
        </a>
      </div>

      {/* タブ */}
      <div 
        className="history-tabs"
        style={{
          maxWidth: '1200px',
          margin: '0 auto 20px',
          display: 'flex',
          gap: '8px',
          background: 'rgba(255,255,255,0.3)',
          padding: '8px',
          borderRadius: '12px'
        }}
      >
        {[
          { key: 'report', label: '🗺️ レポート', desc: 'マイグルメマップ' },
          { key: 'history', label: '💾 履歴', desc: '保存した店舗' },
          { key: 'analysis', label: '🤖 AI分析', desc: '嗜好分析' }
        ].map(tab => (
          <button
            key={tab.key}
            className="history-tab-btn"
            onClick={() => setActiveTab(tab.key as 'report' | 'history' | 'analysis')}
            style={{
              flex: 1,
              padding: '16px',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              background: activeTab === tab.key
                ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)'
                : 'white',
              color: activeTab === tab.key ? 'white' : '#78350f',
              fontWeight: 'bold',
              fontSize: '1rem',
              transition: 'all 0.2s',
              boxShadow: activeTab === tab.key
                ? '0 4px 12px rgba(245, 158, 11, 0.4)'
                : '0 2px 4px rgba(0,0,0,0.1)'
            }}
          >
            <div>{tab.label}</div>
            <div style={{ fontSize: '0.75rem', opacity: 0.8, marginTop: '4px' }}>{tab.desc}</div>
          </button>
        ))}
      </div>

      {/* コンテンツ */}
      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
        {/* レポートタブ */}
        {activeTab === 'report' && (
          <div 
            className="history-content"
            style={{
              background: 'white',
              borderRadius: '16px',
              padding: '24px',
              boxShadow: '0 4px 16px rgba(0,0,0,0.1)'
            }}
          >
            <h2 style={{ margin: '0 0 16px', color: '#78350f' }}>🗺️ マイグルメマップ</h2>
            
            {mapLoading ? (
              <div style={{ textAlign: 'center', padding: '60px' }}>
                <div style={{ fontSize: '2rem', marginBottom: '16px' }}>🔄</div>
                <p>読み込み中...</p>
              </div>
            ) : !mapData || mapData.totalPlaces === 0 ? (
              <div style={{
                textAlign: 'center',
                padding: '60px',
                background: '#fef3c7',
                borderRadius: '12px'
              }}>
                <div style={{ fontSize: '3rem', marginBottom: '16px' }}>📍</div>
                <p style={{ color: '#78350f', fontSize: '1.1rem' }}>
                  まだ保存した店舗がありません
                </p>
                <p style={{ color: '#92400e', fontSize: '0.9rem' }}>
                  検索結果から気になるお店を保存してください
                </p>
              </div>
            ) : (
              <>
                <div 
                  className="genre-breakdown"
                  style={{
                    display: 'flex',
                    gap: '16px',
                    marginBottom: '16px',
                    flexWrap: 'wrap'
                  }}
                >
                  <button
                    type="button"
                    className="genre-badge"
                    onClick={() => setSelectedGenreFilter(null)}
                    style={{
                      background: selectedGenreFilter === null 
                        ? 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)'
                        : '#f3f4f6',
                      padding: '12px 16px',
                      borderRadius: '10px',
                      textAlign: 'center',
                      border: selectedGenreFilter === null ? '2px solid #f59e0b' : '2px solid transparent',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      flex: '1 1 auto',
                      minWidth: '80px'
                    }}
                  >
                    <div className="genre-count" style={{ fontSize: '1.5rem', fontWeight: 'bold', color: selectedGenreFilter === null ? '#78350f' : '#666' }}>
                      {mapData.totalPlaces}
                    </div>
                    <div className="genre-label" style={{ fontSize: '0.75rem', color: selectedGenreFilter === null ? '#92400e' : '#666' }}>全店舗</div>
                  </button>
                  {mapData.genreBreakdown.slice(0, 5).map((g, i) => (
                    <button
                      key={i}
                      type="button"
                      className="genre-badge"
                      onClick={() => setSelectedGenreFilter(selectedGenreFilter === g.genre ? null : g.genre)}
                      style={{
                        background: selectedGenreFilter === g.genre 
                          ? `linear-gradient(135deg, ${g.color}20 0%, ${g.color}40 100%)`
                          : '#f3f4f6',
                        padding: '12px 16px',
                        borderRadius: '10px',
                        textAlign: 'center',
                        border: selectedGenreFilter === g.genre ? `2px solid ${g.color}` : '2px solid transparent',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        flex: '1 1 auto',
                        minWidth: '70px'
                      }}
                    >
                      <div className="genre-count" style={{ fontSize: '1.2rem', fontWeight: 'bold', color: g.color }}>
                        {g.count}
                      </div>
                      <div className="genre-label" style={{ fontSize: '0.75rem', color: selectedGenreFilter === g.genre ? g.color : '#666' }}>
                        {g.genre}
                      </div>
                    </button>
                  ))}
                </div>

                {/* 地図コントロール */}
                <div 
                  className="map-controls"
                  style={{
                    display: 'flex',
                    justifyContent: 'flex-end',
                    gap: '8px',
                    marginBottom: '12px',
                    flexWrap: 'wrap'
                  }}
                >
                  <button
                    type="button"
                    className="map-btn"
                    onClick={zoomIn}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '6px',
                      border: '1px solid #d1d5db',
                      background: 'white',
                      color: '#374151',
                      cursor: 'pointer',
                      fontSize: '1rem',
                      fontWeight: 'bold',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    ＋
                  </button>
                  <button
                    type="button"
                    className="map-btn"
                    onClick={zoomOut}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '6px',
                      border: '1px solid #d1d5db',
                      background: 'white',
                      color: '#374151',
                      cursor: 'pointer',
                      fontSize: '1rem',
                      fontWeight: 'bold',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    ー
                  </button>
                  <button
                    type="button"
                    className="map-btn"
                    onClick={resetMapView}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '6px',
                      border: '1px solid #f59e0b',
                      background: '#fef3c7',
                      color: '#92400e',
                      cursor: 'pointer',
                      fontSize: '0.85rem',
                      fontWeight: 'bold',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    🔄 全店舗表示
                  </button>
                </div>

                <div
                  ref={mapContainerRef}
                  className="map-container"
                  style={{
                    height: '500px',
                    borderRadius: '12px',
                    overflow: 'hidden',
                    border: '2px solid #e5e7eb'
                  }}
                />
              </>
            )}
          </div>
        )}

        {/* 履歴タブ */}
        {activeTab === 'history' && (
          <div 
            className="history-content"
            style={{
              background: 'white',
              borderRadius: '16px',
              padding: '24px',
              boxShadow: '0 4px 16px rgba(0,0,0,0.1)'
            }}
          >
            <div 
              className="history-tab-header"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '16px',
                flexWrap: 'wrap',
                gap: '12px'
              }}
            >
              <h2 style={{ margin: 0, color: '#78350f' }}>💾 保存した店舗</h2>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  onClick={() => setShowAddModal(true)}
                  className="modal-btn"
                  style={{
                    padding: '10px 20px',
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    color: 'white',
                    border: 'none',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontWeight: 'bold',
                    fontSize: '0.9rem',
                    boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)'
                  }}
                >
                  ✏️ 手動で追加
                </button>
                <span style={{
                  background: '#fef3c7',
                  padding: '8px 16px',
                  borderRadius: '20px',
                  color: '#78350f',
                  fontWeight: 'bold'
                }}>
                  {totalPlaces}件
                </span>
              </div>
            </div>

            {placesLoading ? (
              <div style={{ textAlign: 'center', padding: '60px' }}>
                <div style={{ fontSize: '2rem', marginBottom: '16px' }}>🔄</div>
                <p>読み込み中...</p>
              </div>
            ) : savedPlaces.length === 0 ? (
              <div style={{
                textAlign: 'center',
                padding: '60px',
                background: '#fef3c7',
                borderRadius: '12px'
              }}>
                <div style={{ fontSize: '3rem', marginBottom: '16px' }}>💾</div>
                <p style={{ color: '#78350f', fontSize: '1.1rem' }}>
                  まだ保存した店舗がありません
                </p>
                <p style={{ color: '#92400e', fontSize: '0.9rem' }}>
                  検索結果から「保存する」ボタンをクリックしてお店を保存してください
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {savedPlaces.map(place => (
                  <div
                    key={place.id}
                    className="history-item"
                    style={{
                      display: 'flex',
                      gap: '16px',
                      padding: '16px',
                      background: place.placeId.startsWith('manual_') ? '#f0fdf4' : '#f9fafb',
                      borderRadius: '12px',
                      alignItems: 'flex-start',
                      flexWrap: 'wrap',
                      borderLeft: place.placeId.startsWith('manual_') ? '4px solid #10b981' : 'none'
                    }}
                  >
                    {place.photoUrl && (
                      <img
                        src={place.photoUrl}
                        alt=""
                        style={{
                          width: '80px',
                          height: '80px',
                          objectFit: 'cover',
                          borderRadius: '8px'
                        }}
                      />
                    )}
                    <div style={{ flex: 1 }}>
                      <h3 style={{ margin: '0 0 4px', fontSize: '1.1rem', color: '#1f2937' }}>
                        {place.placeName}
                        {place.placeId.startsWith('manual_') && (
                          <span style={{
                            marginLeft: '8px',
                            background: '#d1fae5',
                            color: '#065f46',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            fontSize: '0.7rem',
                            verticalAlign: 'middle'
                          }}>
                            手動登録
                          </span>
                        )}
                      </h3>
                      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                        {place.placeType && (
                          <span style={{
                            background: '#dbeafe',
                            color: '#1e40af',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontSize: '0.8rem'
                          }}>
                            {translateGenre(place.placeType)}
                          </span>
                        )}
                        {place.placeRating && (
                          <span style={{ fontSize: '0.9rem', color: '#f59e0b' }}>
                            ⭐ {place.placeRating.toFixed(1)}
                          </span>
                        )}
                      </div>
                      {place.placeAddress && (
                        <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: '#6b7280' }}>
                          📍 {place.placeAddress}
                        </p>
                      )}
                      {place.note && (
                        <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: '#6b7280', fontStyle: 'italic' }}>
                          💬 {place.note}
                        </p>
                      )}
                      <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: '#9ca3af' }}>
                        保存日: {new Date(place.createdAt).toLocaleDateString('ja-JP')}
                      </p>
                    </div>
                    <div 
                      className="history-item-actions"
                      style={{ 
                        display: 'flex', 
                        flexDirection: 'row', 
                        gap: '8px',
                        flexWrap: 'wrap',
                        justifyContent: 'flex-end'
                      }}
                    >
                      {/* Google マップリンク（既存URLまたは緯度経度から生成） */}
                      {(place.placeGoogleMapsUri || (place.placeLat && place.placeLng)) && (
                        <a
                          href={place.placeGoogleMapsUri || `https://www.google.com/maps?q=${place.placeLat},${place.placeLng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="modal-btn"
                          style={{
                            padding: '8px 16px',
                            background: '#4285f4',
                            color: 'white',
                            borderRadius: '6px',
                            textDecoration: 'none',
                            fontSize: '0.85rem',
                            textAlign: 'center',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          Google マップ
                        </a>
                      )}
                      <button
                        onClick={() => startEditing(place)}
                        className="modal-btn"
                        style={{
                          padding: '8px 16px',
                          background: '#dbeafe',
                          color: '#1d4ed8',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          fontSize: '0.85rem',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        ✏️ 編集
                      </button>
                      <button
                        onClick={() => deleteSavedPlace(place.placeId)}
                        className="modal-btn"
                        style={{
                          padding: '8px 16px',
                          background: '#fee2e2',
                          color: '#dc2626',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          fontSize: '0.85rem',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        削除
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 手動入力モーダル */}
            {showAddModal && (
              <div 
                className="modal-overlay"
                style={{
                  position: 'fixed',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  background: 'rgba(0,0,0,0.5)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 1000,
                  padding: '20px'
                }}
              >
                <div 
                  className="modal-content"
                  style={{
                    background: 'white',
                    borderRadius: '16px',
                    padding: '24px',
                    maxWidth: '500px',
                    width: '100%',
                    maxHeight: '90vh',
                    overflowY: 'auto'
                  }}
                >
                  <h3 style={{ margin: '0 0 20px', color: '#78350f' }}>✏️ 店舗を手動で追加</h3>
                  
                  {/* 🔍 店舗検索 */}
                  <div style={{ 
                    background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
                    borderRadius: '12px',
                    padding: '16px',
                    marginBottom: '16px'
                  }}>
                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', color: '#78350f' }}>
                      🔍 キーワードで店舗を検索
                    </label>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="text"
                        placeholder="例: 渋谷 ラーメン"
                        value={searchKeyword}
                        onChange={(e) => setSearchKeyword(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && searchPlaces()}
                        style={{
                          flex: 1,
                          padding: '10px 12px',
                          border: '2px solid #f59e0b',
                          borderRadius: '8px',
                          fontSize: '1rem'
                        }}
                      />
                      <button
                        type="button"
                        onClick={searchPlaces}
                        disabled={searching || !searchKeyword.trim()}
                        style={{
                          padding: '10px 20px',
                          background: searching ? '#9ca3af' : '#f59e0b',
                          color: 'white',
                          border: 'none',
                          borderRadius: '8px',
                          fontWeight: 'bold',
                          cursor: searching ? 'not-allowed' : 'pointer'
                        }}
                      >
                        {searching ? '...' : '検索'}
                      </button>
                    </div>
                    
                    {/* 検索結果 */}
                    {searchResults.length > 0 && (
                      <div style={{ marginTop: '12px' }}>
                        <p style={{ fontSize: '0.85rem', color: '#78350f', marginBottom: '8px', fontWeight: 'bold' }}>
                          ✨ 検索結果（クリックで選択）
                        </p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {searchResults.map((result) => (
                            <button
                              key={result.id}
                              type="button"
                              onClick={() => selectSearchResult(result)}
                              style={{
                                padding: '12px',
                                background: 'white',
                                border: '2px solid #fbbf24',
                                borderRadius: '8px',
                                textAlign: 'left',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                                display: 'flex',
                                gap: '12px',
                                alignItems: 'flex-start'
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.borderColor = '#f59e0b'
                                e.currentTarget.style.background = '#fffbeb'
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.borderColor = '#fbbf24'
                                e.currentTarget.style.background = 'white'
                              }}
                            >
                              {result.photos && result.photos[0] && (
                                <img
                                  src={result.photos[0]}
                                  alt=""
                                  style={{
                                    width: '60px',
                                    height: '60px',
                                    objectFit: 'cover',
                                    borderRadius: '6px',
                                    flexShrink: 0
                                  }}
                                />
                              )}
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 'bold', color: '#78350f', marginBottom: '4px' }}>
                                  {result.name}
                                </div>
                                <div style={{ fontSize: '0.8rem', color: '#6b7280' }}>
                                  {result.address}
                                </div>
                                {result.rating && (
                                  <div style={{ fontSize: '0.8rem', color: '#f59e0b', marginTop: '4px' }}>
                                    ⭐ {result.rating.toFixed(1)}
                                  </div>
                                )}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div style={{ 
                    borderTop: '1px dashed #e5e7eb',
                    paddingTop: '16px',
                    marginBottom: '8px',
                    textAlign: 'center',
                    color: '#9ca3af',
                    fontSize: '0.85rem'
                  }}>
                    または直接入力
                  </div>

                  {/* 写真選択エリア（検索で選択した場合に表示） */}
                  {availablePhotos.length > 0 && (
                    <div style={{
                      background: '#f0fdf4',
                      borderRadius: '12px',
                      padding: '16px',
                      marginBottom: '8px'
                    }}>
                      <label style={{ display: 'block', marginBottom: '10px', fontWeight: 'bold', color: '#166534' }}>
                        📷 サムネイル画像を選択
                      </label>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {availablePhotos.map((photo, index) => (
                          <button
                            key={index}
                            type="button"
                            onClick={() => setSelectedPhotoUrl(photo)}
                            style={{
                              padding: 0,
                              border: selectedPhotoUrl === photo ? '3px solid #10b981' : '3px solid transparent',
                              borderRadius: '8px',
                              cursor: 'pointer',
                              overflow: 'hidden',
                              background: 'white',
                              transition: 'all 0.2s'
                            }}
                          >
                            <img
                              src={photo}
                              alt={`写真 ${index + 1}`}
                              style={{
                                width: '70px',
                                height: '70px',
                                objectFit: 'cover',
                                display: 'block'
                              }}
                            />
                          </button>
                        ))}
                      </div>
                      {selectedPhotoUrl && (
                        <p style={{ fontSize: '0.8rem', color: '#16a34a', marginTop: '8px', marginBottom: 0 }}>
                          ✓ 選択中: {availablePhotos.indexOf(selectedPhotoUrl) + 1}枚目
                        </p>
                      )}
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {/* 店舗名 */}
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold', color: '#374151' }}>
                        店舗名 <span style={{ color: '#dc2626' }}>*</span>
                      </label>
                      <input
                        type="text"
                        value={manualForm.placeName}
                        onChange={(e) => setManualForm(prev => ({ ...prev, placeName: e.target.value }))}
                        placeholder="例: 山田食堂"
                        style={{
                          width: '100%',
                          padding: '12px',
                          border: '2px solid #e5e7eb',
                          borderRadius: '8px',
                          fontSize: '1rem',
                          boxSizing: 'border-box'
                        }}
                      />
                    </div>

                    {/* 住所（都道府県→市区町村→町域） */}
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold', color: '#374151' }}>
                        住所
                      </label>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {/* 都道府県 */}
                        <select
                          value={manualForm.prefecture}
                          onChange={(e) => {
                            const pref = e.target.value
                            setManualForm(prev => ({ ...prev, prefecture: pref, city: '', town: '' }))
                            setTowns([])
                            fetchCities(pref)
                          }}
                          style={{
                            width: '100%',
                            padding: '12px',
                            border: '2px solid #e5e7eb',
                            borderRadius: '8px',
                            fontSize: '1rem',
                            boxSizing: 'border-box',
                            background: 'white'
                          }}
                        >
                          <option value="">都道府県を選択</option>
                          {prefectures.map(pref => (
                            <option key={pref} value={pref}>{pref}</option>
                          ))}
                        </select>

                        {/* 市区町村 */}
                        {manualForm.prefecture && (
                          <select
                            value={manualForm.city}
                            onChange={(e) => {
                              const city = e.target.value
                              // 市区町村の緯度経度を設定
                              const cityInfo = citiesData.find(c => c.city === city)
                              setManualForm(prev => ({
                                ...prev,
                                city,
                                town: '',
                                lat: cityInfo?.lat || null,
                                lng: cityInfo?.lng || null
                              }))
                              fetchTowns(manualForm.prefecture, city)
                            }}
                            disabled={loadingGeo}
                            style={{
                              width: '100%',
                              padding: '12px',
                              border: '2px solid #e5e7eb',
                              borderRadius: '8px',
                              fontSize: '1rem',
                              boxSizing: 'border-box',
                              background: loadingGeo ? '#f3f4f6' : 'white'
                            }}
                          >
                            <option value="">{loadingGeo ? '読み込み中...' : '市区町村を選択'}</option>
                            {cities.map(city => (
                              <option key={city} value={city}>{city}</option>
                            ))}
                          </select>
                        )}

                        {/* 町域 */}
                        {manualForm.city && (
                          <select
                            value={manualForm.town}
                            onChange={(e) => {
                              const townName = e.target.value
                              // 町域の緯度経度を設定（より正確な位置）
                              const townInfo = towns.find(t => t.name === townName)
                              setManualForm(prev => ({
                                ...prev,
                                town: townName,
                                lat: townInfo?.lat || prev.lat,
                                lng: townInfo?.lng || prev.lng
                              }))
                            }}
                            disabled={loadingGeo}
                            style={{
                              width: '100%',
                              padding: '12px',
                              border: '2px solid #e5e7eb',
                              borderRadius: '8px',
                              fontSize: '1rem',
                              boxSizing: 'border-box',
                              background: loadingGeo ? '#f3f4f6' : 'white'
                            }}
                          >
                            <option value="">{loadingGeo ? '読み込み中...' : '町域を選択（任意）'}</option>
                            {towns.map(town => (
                              <option key={town.name} value={town.name}>{town.name}</option>
                            ))}
                          </select>
                        )}

                        {/* 選択中の住所プレビュー */}
                        {(manualForm.prefecture || manualForm.city || manualForm.town) && (
                          <div style={{
                            padding: '8px 12px',
                            background: '#f0fdf4',
                            borderRadius: '6px',
                            fontSize: '0.9rem',
                            color: '#065f46'
                          }}>
                            📍 {[manualForm.prefecture, manualForm.city, manualForm.town].filter(Boolean).join('')}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* ジャンル */}
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold', color: '#374151' }}>
                        ジャンル
                      </label>
                      <select
                        value={manualForm.placeType}
                        onChange={(e) => setManualForm(prev => ({ ...prev, placeType: e.target.value }))}
                        style={{
                          width: '100%',
                          padding: '12px',
                          border: '2px solid #e5e7eb',
                          borderRadius: '8px',
                          fontSize: '1rem',
                          boxSizing: 'border-box',
                          background: 'white'
                        }}
                      >
                        <option value="restaurant">レストラン</option>
                        <option value="japanese_restaurant">和食</option>
                        <option value="ramen_restaurant">ラーメン</option>
                        <option value="sushi_restaurant">寿司</option>
                        <option value="chinese_restaurant">中華</option>
                        <option value="italian_restaurant">イタリアン</option>
                        <option value="korean_restaurant">韓国料理</option>
                        <option value="indian_restaurant">インド料理</option>
                        <option value="thai_restaurant">タイ料理</option>
                        <option value="fast_food_restaurant">ファストフード</option>
                        <option value="cafe">カフェ</option>
                        <option value="bar">バー</option>
                        <option value="dessert_shop">スイーツ</option>
                      </select>
                    </div>

                    {/* 評価（0.5刻み） */}
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold', color: '#374151' }}>
                        評価
                        {manualForm.placeRating && (
                          <span style={{ marginLeft: '8px', color: '#f59e0b' }}>
                            ⭐ {manualForm.placeRating}
                          </span>
                        )}
                      </label>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {[1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map(rating => (
                          <button
                            key={rating}
                            type="button"
                            onClick={() => setManualForm(prev => ({ 
                              ...prev, 
                              placeRating: prev.placeRating === String(rating) ? '' : String(rating) 
                            }))}
                            style={{
                              padding: '8px 12px',
                              borderRadius: '6px',
                              border: manualForm.placeRating === String(rating) 
                                ? '2px solid #f59e0b' 
                                : '2px solid #e5e7eb',
                              background: manualForm.placeRating === String(rating)
                                ? 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)'
                                : 'white',
                              color: manualForm.placeRating === String(rating) ? '#92400e' : '#374151',
                              cursor: 'pointer',
                              fontSize: '0.9rem',
                              fontWeight: manualForm.placeRating === String(rating) ? 'bold' : 'normal',
                              transition: 'all 0.2s'
                            }}
                          >
                            {rating}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* メモ */}
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold', color: '#374151' }}>
                        メモ
                      </label>
                      <textarea
                        value={manualForm.note}
                        onChange={(e) => setManualForm(prev => ({ ...prev, note: e.target.value }))}
                        placeholder="例: ランチがおすすめ！"
                        rows={3}
                        style={{
                          width: '100%',
                          padding: '12px',
                          border: '2px solid #e5e7eb',
                          borderRadius: '8px',
                          fontSize: '1rem',
                          boxSizing: 'border-box',
                          resize: 'vertical'
                        }}
                      />
                    </div>
                  </div>

                  {/* ボタン */}
                  <div style={{
                    display: 'flex',
                    gap: '12px',
                    marginTop: '24px',
                    justifyContent: 'flex-end'
                  }}>
                    <button
                      onClick={() => {
                        setSearchKeyword('')
                        setSearchResults([])
                        setSelectedPhotoUrl('')
                        setAvailablePhotos([])
                        setShowAddModal(false)
                      }}
                      disabled={addingPlace}
                      style={{
                        padding: '12px 24px',
                        background: '#f3f4f6',
                        color: '#374151',
                        border: 'none',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        fontWeight: 'bold'
                      }}
                    >
                      キャンセル
                    </button>
                    <button
                      onClick={handleAddManualPlace}
                      disabled={addingPlace || !manualForm.placeName.trim()}
                      style={{
                        padding: '12px 24px',
                        background: !manualForm.placeName.trim() ? '#d1d5db' : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                        color: 'white',
                        border: 'none',
                        borderRadius: '8px',
                        cursor: !manualForm.placeName.trim() ? 'not-allowed' : 'pointer',
                        fontWeight: 'bold'
                      }}
                    >
                      {addingPlace ? '保存中...' : '保存する'}
                    </button>
                  </div>
                </div>
              </div>
            )}

          </div>
        )}

        {/* AI分析タブ */}
        {activeTab === 'analysis' && (
          <div 
            className="history-content analysis-section"
            style={{
              background: 'white',
              borderRadius: '16px',
              padding: '24px',
              boxShadow: '0 4px 16px rgba(0,0,0,0.1)'
            }}
          >
            <h2 style={{ margin: '0 0 16px', color: '#78350f' }}>🤖 AI嗜好分析</h2>

            <div style={{
              background: '#fef3c7',
              padding: '16px',
              borderRadius: '12px',
              marginBottom: '20px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px'
            }}>
              <div>
                <span style={{ fontWeight: 'bold', color: '#78350f' }}>保存店舗数: {savedCount}件</span>
                <span style={{ marginLeft: '8px', color: '#92400e', fontSize: '0.9rem' }}>
                  （分析には3件以上必要）
                </span>
              </div>
              <button
                onClick={runAnalysis}
                disabled={analyzing || savedCount < 3}
                style={{
                  padding: '12px 24px',
                  background: savedCount < 3 ? '#d1d5db' : 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: savedCount < 3 ? 'not-allowed' : 'pointer',
                  fontWeight: 'bold',
                  fontSize: '1rem'
                }}
              >
                {analyzing ? '分析中...' : '🤖 AIで分析する'}
              </button>
            </div>

            {preferenceLoading ? (
              <div style={{ textAlign: 'center', padding: '60px' }}>
                <div style={{ fontSize: '2rem', marginBottom: '16px' }}>🔄</div>
                <p>読み込み中...</p>
              </div>
            ) : !preference ? (
              <div style={{
                textAlign: 'center',
                padding: '60px',
                background: '#f3f4f6',
                borderRadius: '12px'
              }}>
                <div style={{ fontSize: '3rem', marginBottom: '16px' }}>🤖</div>
                <p style={{ color: '#4b5563', fontSize: '1.1rem' }}>
                  まだ分析が行われていません
                </p>
                <p style={{ color: '#6b7280', fontSize: '0.9rem' }}>
                  上の「AIで分析する」ボタンをクリックしてください
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* サマリー */}
                <div style={{
                  background: 'linear-gradient(135deg, #ede9fe 0%, #ddd6fe 100%)',
                  padding: '20px',
                  borderRadius: '12px'
                }}>
                  <h3 style={{ margin: '0 0 12px', color: '#5b21b6' }}>📝 あなたの食の傾向</h3>
                  <p style={{ margin: 0, fontSize: '1.1rem', lineHeight: 1.6, color: '#4c1d95' }}>
                    {preference.preferenceSummary}
                  </p>
                </div>

                {/* 好きなジャンル */}
                {preference.favoriteCuisines && preference.favoriteCuisines.length > 0 && (
                  <div>
                    <h3 style={{ margin: '0 0 12px', color: '#78350f' }}>🍽️ 好きな料理ジャンル</h3>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {preference.favoriteCuisines.map((cuisine, i) => (
                        <span key={i} style={{
                          background: '#fef3c7',
                          color: '#92400e',
                          padding: '8px 16px',
                          borderRadius: '20px',
                          fontWeight: 'bold'
                        }}>
                          {cuisine}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* 味覚スコア */}
                {preference.tasteScores && (
                  <div>
                    <h3 style={{ margin: '0 0 12px', color: '#78350f' }}>📊 味覚プロファイル</h3>
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
                      gap: '12px'
                    }}>
                      {[
                        { key: 'spicy', label: '🌶️ 辛いもの', value: preference.tasteScores.spicy },
                        { key: 'sweet', label: '🍰 甘いもの', value: preference.tasteScores.sweet },
                        { key: 'salty', label: '🧂 しょっぱい', value: preference.tasteScores.salty },
                        { key: 'sour', label: '🍋 酸っぱい', value: preference.tasteScores.sour },
                        { key: 'healthy', label: '🥗 ヘルシー', value: preference.tasteScores.healthy },
                        { key: 'volume', label: '🍖 ガッツリ', value: preference.tasteScores.volume },
                      ].map(item => (
                        <div key={item.key} style={{
                          background: '#f3f4f6',
                          padding: '12px',
                          borderRadius: '8px'
                        }}>
                          <div style={{ fontSize: '0.85rem', marginBottom: '8px' }}>{item.label}</div>
                          <div style={{
                            height: '8px',
                            background: '#e5e7eb',
                            borderRadius: '4px',
                            overflow: 'hidden'
                          }}>
                            <div style={{
                              width: `${item.value}%`,
                              height: '100%',
                              background: 'linear-gradient(90deg, #f59e0b, #ef4444)',
                              borderRadius: '4px'
                            }} />
                          </div>
                          <div style={{
                            fontSize: '0.8rem',
                            color: '#6b7280',
                            marginTop: '4px',
                            textAlign: 'right'
                          }}>
                            {item.value}%
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* インサイト */}
                {preference.insights && preference.insights.length > 0 && (
                  <div>
                    <h3 style={{ margin: '0 0 12px', color: '#78350f' }}>💡 分析インサイト</h3>
                    <ul style={{
                      margin: 0,
                      paddingLeft: '20px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px'
                    }}>
                      {preference.insights.map((insight, i) => (
                        <li key={i} style={{ color: '#4b5563', lineHeight: 1.5 }}>{insight}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* おすすめ */}
                {preference.recommendations && preference.recommendations.length > 0 && (
                  <div style={{
                    background: '#ecfdf5',
                    padding: '16px',
                    borderRadius: '12px'
                  }}>
                    <h3 style={{ margin: '0 0 12px', color: '#065f46' }}>✨ おすすめ</h3>
                    <ul style={{ margin: 0, paddingLeft: '20px' }}>
                      {preference.recommendations.map((rec, i) => (
                        <li key={i} style={{ color: '#047857', marginBottom: '4px' }}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 分析情報 */}
                <div style={{
                  fontSize: '0.85rem',
                  color: '#9ca3af',
                  textAlign: 'right'
                }}>
                  {preference.analysisCount}件の店舗を分析
                  {preference.lastAnalyzedAt && (
                    <span> • 最終分析: {new Date(preference.lastAnalyzedAt).toLocaleString('ja-JP')}</span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 編集モーダル（全タブ共通） */}
      {showEditModal && editingPlace && (
        <div 
          className="modal-overlay"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '20px'
          }}
        >
          <div 
            className="modal-content"
            style={{
              background: 'white',
              borderRadius: '16px',
              padding: '24px',
              maxWidth: '500px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto'
            }}
          >
            <h3 style={{ margin: '0 0 20px', color: '#1d4ed8' }}>✏️ 店舗情報を編集</h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* 店舗名 */}
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold', color: '#374151' }}>
                  店舗名 <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  type="text"
                  value={editForm.placeName}
                  onChange={(e) => setEditForm(prev => ({ ...prev, placeName: e.target.value }))}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    border: '2px solid #e5e7eb',
                    borderRadius: '8px',
                    fontSize: '1rem',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* 住所 */}
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold', color: '#374151' }}>
                  住所
                </label>
                <input
                  type="text"
                  value={editForm.placeAddress}
                  onChange={(e) => setEditForm(prev => ({ ...prev, placeAddress: e.target.value }))}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    border: '2px solid #e5e7eb',
                    borderRadius: '8px',
                    fontSize: '1rem',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* カテゴリ */}
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold', color: '#374151' }}>
                  カテゴリ
                </label>
                <select
                  value={editForm.placeType}
                  onChange={(e) => setEditForm(prev => ({ ...prev, placeType: e.target.value }))}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    border: '2px solid #e5e7eb',
                    borderRadius: '8px',
                    fontSize: '1rem',
                    boxSizing: 'border-box'
                  }}
                >
                  <option value="restaurant">レストラン</option>
                  <option value="ramen_restaurant">ラーメン</option>
                  <option value="sushi_restaurant">寿司</option>
                  <option value="japanese_restaurant">和食</option>
                  <option value="chinese_restaurant">中華</option>
                  <option value="italian_restaurant">イタリアン</option>
                  <option value="korean_restaurant">韓国料理</option>
                  <option value="cafe">カフェ</option>
                  <option value="bar">バー</option>
                </select>
              </div>

              {/* 評価 */}
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold', color: '#374151' }}>
                  評価（1.0〜5.0）
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {[1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0].map(rating => (
                    <button
                      key={rating}
                      type="button"
                      onClick={() => setEditForm(prev => ({ ...prev, placeRating: rating.toString() }))}
                      style={{
                        padding: '8px 12px',
                        border: `2px solid ${editForm.placeRating === rating.toString() ? '#1d4ed8' : '#e5e7eb'}`,
                        borderRadius: '6px',
                        background: editForm.placeRating === rating.toString() ? '#dbeafe' : 'white',
                        color: editForm.placeRating === rating.toString() ? '#1d4ed8' : '#374151',
                        fontWeight: 'bold',
                        cursor: 'pointer',
                        transition: 'all 0.2s'
                      }}
                    >
                      {rating.toFixed(1)}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setEditForm(prev => ({ ...prev, placeRating: '' }))}
                    style={{
                      padding: '8px 12px',
                      border: `2px solid ${editForm.placeRating === '' ? '#1d4ed8' : '#e5e7eb'}`,
                      borderRadius: '6px',
                      background: editForm.placeRating === '' ? '#dbeafe' : 'white',
                      color: editForm.placeRating === '' ? '#1d4ed8' : '#374151',
                      fontWeight: 'bold',
                      cursor: 'pointer',
                      transition: 'all 0.2s'
                    }}
                  >
                    なし
                  </button>
                </div>
              </div>

              {/* メモ */}
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold', color: '#374151' }}>
                  メモ
                </label>
                <textarea
                  value={editForm.note}
                  onChange={(e) => setEditForm(prev => ({ ...prev, note: e.target.value }))}
                  placeholder="例: また行きたい！"
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    border: '2px solid #e5e7eb',
                    borderRadius: '8px',
                    fontSize: '1rem',
                    resize: 'vertical',
                    boxSizing: 'border-box'
                  }}
                />
              </div>
            </div>

            {/* ボタン */}
            <div style={{
              display: 'flex',
              gap: '12px',
              marginTop: '24px',
              justifyContent: 'flex-end'
            }}>
              <button
                onClick={() => {
                  setShowEditModal(false)
                  setEditingPlace(null)
                }}
                disabled={savingEdit}
                style={{
                  padding: '12px 24px',
                  background: '#f3f4f6',
                  color: '#374151',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontWeight: 'bold'
                }}
              >
                キャンセル
              </button>
              <button
                onClick={saveEdit}
                disabled={savingEdit || !editForm.placeName.trim()}
                style={{
                  padding: '12px 24px',
                  background: !editForm.placeName.trim() ? '#d1d5db' : 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: !editForm.placeName.trim() ? 'not-allowed' : 'pointer',
                  fontWeight: 'bold'
                }}
              >
                {savingEdit ? '保存中...' : '保存する'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* レスポンシブスタイル */}
      <style jsx global>{`
        /* Leaflet attribution スタイル */
        .leaflet-control-attribution {
          font-size: 9px !important;
          background: rgba(255,255,255,0.6) !important;
          padding: 2px 5px !important;
        }
        .leaflet-control-attribution a {
          color: #666 !important;
        }
        
        /* タブレット用 */
        @media (max-width: 1024px) {
          .history-container {
            padding: 16px !important;
          }
        }
        
        /* スマホ用 */
        @media (max-width: 768px) {
          /* ヘッダー */
          .history-header {
            flex-direction: column !important;
            gap: 12px !important;
            align-items: flex-start !important;
          }
          
          .history-header h1 {
            font-size: 1.4rem !important;
          }
          
          .history-header a {
            padding: 8px 16px !important;
            font-size: 0.85rem !important;
          }
          
          /* タブ */
          .history-tabs {
            flex-direction: row !important;
            gap: 4px !important;
            overflow-x: auto !important;
            -webkit-overflow-scrolling: touch !important;
          }
          
          .history-tab-btn {
            padding: 10px 12px !important;
            font-size: 0.85rem !important;
            min-width: 90px !important;
            flex-shrink: 0 !important;
          }
          
          .history-tab-btn div:last-child {
            font-size: 0.65rem !important;
            display: none;
          }
          
          /* コンテンツカード */
          .history-content {
            padding: 16px !important;
            border-radius: 12px !important;
          }
          
          .history-content h2 {
            font-size: 1.2rem !important;
          }
          
          /* 地図コントロール */
          .map-controls {
            flex-direction: row !important;
            gap: 6px !important;
            flex-wrap: wrap !important;
            justify-content: flex-end !important;
          }
          
          .map-btn {
            padding: 6px 10px !important;
            font-size: 0.8rem !important;
          }
          
          /* 地図コンテナ */
          .map-container {
            height: 300px !important;
          }
          
          /* Leaflet attribution スマホ用 */
          .leaflet-control-attribution {
            font-size: 8px !important;
            max-width: 150px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          
          /* ジャンル内訳 */
          .genre-breakdown {
            display: grid !important;
            grid-template-columns: repeat(3, 1fr) !important;
            gap: 6px !important;
          }
          
          .genre-badge {
            padding: 8px 4px !important;
            min-width: unset !important;
            border-radius: 8px !important;
          }
          
          .genre-badge .genre-count {
            font-size: 1rem !important;
          }
          
          .genre-badge .genre-label {
            font-size: 0.6rem !important;
          }
          
          /* 履歴アイテム */
          .history-item {
            flex-direction: column !important;
            padding: 12px !important;
            gap: 12px !important;
          }
          
          .history-item img {
            width: 100% !important;
            height: 150px !important;
            border-radius: 8px !important;
          }
          
          .history-item-actions {
            width: 100% !important;
            flex-direction: row !important;
            justify-content: flex-start !important;
          }
          
          /* モーダル */
          .modal-overlay {
            padding: 10px !important;
          }
          
          .modal-content {
            padding: 16px !important;
            border-radius: 12px !important;
            max-height: 92vh !important;
          }
          
          .modal-content h3 {
            font-size: 1.1rem !important;
          }
          
          /* フォーム入力 */
          .modal-content input,
          .modal-content select,
          .modal-content textarea {
            font-size: 16px !important;
            padding: 10px 12px !important;
          }
          
          /* ボタン */
          .modal-btn {
            padding: 8px 12px !important;
            font-size: 0.85rem !important;
          }
          
          /* 評価ボタン */
          .rating-btn {
            padding: 6px 10px !important;
            font-size: 0.85rem !important;
          }
          
          /* 検索結果カード */
          .search-result-card {
            padding: 10px !important;
          }
          
          /* 写真サムネイル */
          .photo-thumbnail {
            width: 50px !important;
            height: 50px !important;
          }
          
          /* AI分析 */
          .analysis-section {
            padding: 14px !important;
          }
          
          .analysis-section h3 {
            font-size: 1rem !important;
          }
          
          .taste-scores {
            grid-template-columns: 1fr !important;
            gap: 8px !important;
          }
          
          .insight-item {
            padding: 10px !important;
            font-size: 0.85rem !important;
          }
          
          /* 履歴タブヘッダー */
          .history-tab-header {
            flex-direction: column !important;
            gap: 12px !important;
            align-items: stretch !important;
          }
          
          .history-tab-header h2 {
            margin-bottom: 0 !important;
          }
          
          .history-tab-header button {
            width: 100% !important;
          }
        }
        
        /* 小さいスマホ用 */
        @media (max-width: 480px) {
          .history-header h1 {
            font-size: 1.2rem !important;
          }
          
          .history-content {
            padding: 10px !important;
          }
          
          .map-container {
            height: 250px !important;
          }
          
          .modal-content {
            padding: 12px !important;
          }
          
          .rating-btn {
            padding: 5px 8px !important;
            font-size: 0.8rem !important;
          }
          
          .genre-breakdown {
            grid-template-columns: repeat(3, 1fr) !important;
            gap: 4px !important;
          }
          
          .genre-badge {
            padding: 6px 2px !important;
          }
          
          .genre-badge .genre-count {
            font-size: 0.85rem !important;
          }
          
          .genre-badge .genre-label {
            font-size: 0.55rem !important;
          }
          
          .history-tab-btn {
            padding: 8px 10px !important;
            font-size: 0.8rem !important;
            min-width: 80px !important;
          }
        }
        
        /* タッチデバイス用 */
        @media (hover: none) {
          .history-item:hover,
          .genre-badge:hover,
          .modal-btn:hover {
            transform: none !important;
          }
        }
      `}</style>
    </div>
  )
}
