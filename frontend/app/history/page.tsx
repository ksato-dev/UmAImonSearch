'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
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

// 検索履歴の型
interface SearchHistory {
  id: string
  moodPath: string[]
  freewords: string[]
  aiSearchQuery: string
  searchAddress: string
  searchLat?: number
  searchLng?: number
  resultCount: number
  createdAt: string
}

// カスタムジャンルの型
interface CustomGenre {
  id: string
  name: string
  emoji: string
  color: string
  sortOrder: number
}

// カスタムマーカーの型（職場など）
interface CustomMarkerData {
  id: string
  name: string
  emoji: string
  lat: number
  lng: number
  address?: string
  color: string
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
  interface MapClickEvent {
    latlng: LatLng
  }
  interface Map {
    setView: (center: [number, number], zoom: number) => Map
    fitBounds: (bounds: LatLngBounds, options?: Record<string, unknown>) => Map
    remove: () => void
    getCenter: () => LatLng
    getZoom: () => number
    invalidateSize: () => Map
    on: (event: string, handler: (e: MapClickEvent) => void) => Map
    closePopup: () => Map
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
    on: (event: string, handler: () => void) => Marker
    setIcon: (icon: Icon) => Marker
    remove: () => Marker
    getLatLng: () => LatLng
  }
  interface Icon {}
  interface LatLngBounds {}
}

export default function HistoryPage() {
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
  
  const [activeTab, setActiveTab] = useState<'report' | 'history' | 'analysis' | 'search-history' | 'genres'>('report')
  
  // マップデータ
  const [mapData, setMapData] = useState<MapData | null>(null)
  const [mapLoading, setMapLoading] = useState(false)
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const mapBoundsRef = useRef<L.LatLngBounds | null>(null)
  const [selectedGenreFilter, setSelectedGenreFilter] = useState<string | null>(null)
  const markersRef = useRef<{ marker: L.Marker; photoUrl: string; index: number; color: string; gradientEnd: string; genre: string; isOnMap: boolean }[]>([])
  const [showThumbnailMarkers, setShowThumbnailMarkers] = useState(false)
  const [thumbnailSize, setThumbnailSize] = useState<'small' | 'medium' | 'large'>('medium')
  const [isMapExpanded, setIsMapExpanded] = useState(false)
  
  // 現在地表示
  const [currentLocation, setCurrentLocation] = useState<{ lat: number; lng: number } | null>(null)
  const [isGettingLocation, setIsGettingLocation] = useState(false)
  const [locationError, setLocationError] = useState<string | null>(null)
  const currentLocationMarkerRef = useRef<L.Marker | null>(null)
  
  // カスタムマーカー（職場など）
  const [customMarkers, setCustomMarkers] = useState<CustomMarkerData[]>([])
  const [showCustomMarkerModal, setShowCustomMarkerModal] = useState(false)
  const [isAddingMarkerByClick, setIsAddingMarkerByClick] = useState(false)
  const [pendingMarkerLocation, setPendingMarkerLocation] = useState<{ lat: number; lng: number } | null>(null)
  const [customMarkerForm, setCustomMarkerForm] = useState({
    name: '',
    emoji: '🏢',
    address: '',
    color: '#6366f1'
  })
  const [isGeocodingAddress, setIsGeocodingAddress] = useState(false)
  const customMarkersRef = useRef<L.Marker[]>([])
  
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

  // 検索履歴
  const [searchHistories, setSearchHistories] = useState<SearchHistory[]>([])
  const [searchHistoryLoading, setSearchHistoryLoading] = useState(false)

  // カスタムジャンル
  const [customGenres, setCustomGenres] = useState<CustomGenre[]>([])
  const [customGenresLoading, setCustomGenresLoading] = useState(false)
  const [showGenreModal, setShowGenreModal] = useState(false)
  const [editingGenre, setEditingGenre] = useState<CustomGenre | null>(null)
  const [genreForm, setGenreForm] = useState({
    name: '',
    emoji: '🍽️',
    color: '#6b7280'
  })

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

  // 現在地を取得
  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('お使いのブラウザでは位置情報がサポートされていません')
      return
    }

    setIsGettingLocation(true)
    setLocationError(null)

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords
        setCurrentLocation({ lat: latitude, lng: longitude })
        setIsGettingLocation(false)
        
        // マップがあれば現在地に移動
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([latitude, longitude], 15)
        }
      },
      (error) => {
        setIsGettingLocation(false)
        switch (error.code) {
          case error.PERMISSION_DENIED:
            setLocationError('位置情報の使用が許可されていません')
            break
          case error.POSITION_UNAVAILABLE:
            setLocationError('現在地を取得できませんでした')
            break
          case error.TIMEOUT:
            setLocationError('現在地の取得がタイムアウトしました')
            break
          default:
            setLocationError('現在地の取得に失敗しました')
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    )
  }

  // カスタムマーカーをlocalStorageから読み込み
  useEffect(() => {
    const saved = localStorage.getItem('umaimo_custom_markers')
    if (saved) {
      try {
        setCustomMarkers(JSON.parse(saved))
      } catch (e) {
        console.error('カスタムマーカーの読み込みに失敗:', e)
      }
    }
  }, [])

  // カスタムマーカーをlocalStorageに保存
  useEffect(() => {
    if (customMarkers.length > 0) {
      localStorage.setItem('umaimo_custom_markers', JSON.stringify(customMarkers))
    } else {
      localStorage.removeItem('umaimo_custom_markers')
    }
  }, [customMarkers])

  // 住所からジオコーディング（Nominatim API使用）
  const geocodeAddress = async (address: string): Promise<{ lat: number; lng: number } | null> => {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=1&countrycodes=jp`,
        { headers: { 'Accept-Language': 'ja' } }
      )
      const data = await response.json()
      if (data && data.length > 0) {
        return {
          lat: parseFloat(data[0].lat),
          lng: parseFloat(data[0].lon)
        }
      }
      return null
    } catch (error) {
      console.error('ジオコーディングエラー:', error)
      return null
    }
  }

  // カスタムマーカーを追加
  const addCustomMarker = async () => {
    let lat: number
    let lng: number

    if (pendingMarkerLocation) {
      // 地図クリックで場所を指定した場合
      lat = pendingMarkerLocation.lat
      lng = pendingMarkerLocation.lng
    } else if (customMarkerForm.address) {
      // 住所入力の場合
      setIsGeocodingAddress(true)
      const coords = await geocodeAddress(customMarkerForm.address)
      setIsGeocodingAddress(false)
      
      if (!coords) {
        alert('住所から位置を取得できませんでした。住所を確認してください。')
        return
      }
      lat = coords.lat
      lng = coords.lng
    } else {
      alert('住所を入力するか、地図上でクリックして場所を指定してください。')
      return
    }

    if (!customMarkerForm.name.trim()) {
      alert('マーカー名を入力してください。')
      return
    }

    const newMarker: CustomMarkerData = {
      id: Date.now().toString(),
      name: customMarkerForm.name.trim(),
      emoji: customMarkerForm.emoji,
      lat,
      lng,
      address: customMarkerForm.address || undefined,
      color: customMarkerForm.color
    }

    setCustomMarkers(prev => [...prev, newMarker])
    setShowCustomMarkerModal(false)
    setPendingMarkerLocation(null)
    setCustomMarkerForm({ name: '', emoji: '🏢', address: '', color: '#6366f1' })
    setIsAddingMarkerByClick(false)

    // マップがあれば新しいマーカーの位置に移動
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView([lat, lng], 15)
    }
  }

  // カスタムマーカーを削除
  const deleteCustomMarker = (id: string) => {
    setCustomMarkers(prev => prev.filter(m => m.id !== id))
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

  // 検索履歴を取得
  const fetchSearchHistory = async () => {
    setSearchHistoryLoading(true)
    try {
      const response = await apiFetch('/api/search-history')
      const data = await response.json()
      setSearchHistories(data.histories || [])
    } catch (error) {
      console.error('検索履歴取得エラー:', error)
    } finally {
      setSearchHistoryLoading(false)
    }
  }

  // カスタムジャンルを取得
  const fetchCustomGenres = async () => {
    setCustomGenresLoading(true)
    try {
      const response = await apiFetch('/api/custom-genres')
      const data = await response.json()
      setCustomGenres(data.genres || [])
    } catch (error) {
      console.error('カスタムジャンル取得エラー:', error)
    } finally {
      setCustomGenresLoading(false)
    }
  }

  // カスタムジャンルを作成/更新
  const saveCustomGenre = async () => {
    try {
      const endpoint = editingGenre 
        ? '/api/custom-genres/update'
        : '/api/custom-genres/create'
      const method = editingGenre ? 'PUT' : 'POST'
      
      await apiFetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingGenre?.id,
          name: genreForm.name,
          emoji: genreForm.emoji,
          color: genreForm.color,
          sortOrder: editingGenre?.sortOrder || customGenres.length
        })
      })
      
      setShowGenreModal(false)
      setEditingGenre(null)
      setGenreForm({ name: '', emoji: '🍽️', color: '#6b7280' })
      fetchCustomGenres()
    } catch (error) {
      console.error('ジャンル保存エラー:', error)
      alert('ジャンルの保存に失敗しました')
    }
  }

  // カスタムジャンルを削除
  const deleteCustomGenre = async (id: string) => {
    if (!confirm('このジャンルを削除しますか？')) return
    
    try {
      await apiFetch('/api/custom-genres/delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      })
      fetchCustomGenres()
    } catch (error) {
      console.error('ジャンル削除エラー:', error)
      alert('ジャンルの削除に失敗しました')
    }
  }

  // AI分析を実行
  const runAnalysis = async () => {
    setAnalyzing(true)
    try {
      const response = await apiFetch('/api/preference/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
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
      await apiFetch(`/api/saved-places/delete?placeId=${encodeURIComponent(placeId)}`, {
        method: 'DELETE',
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

      const response = await apiFetch('/api/saved-places/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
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

    // 都道府県が抽出された場合は市区町村リストを取得
    if (prefecture) {
      fetchCities(prefecture)
      // 市区町村も抽出された場合は町域リストも取得
      if (city) {
        fetchTowns(prefecture, city)
      } else {
        setTowns([])
      }
    } else {
      setCities([])
      setCitiesData([])
      setTowns([])
    }
    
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

      const response = await apiFetch('/api/saved-places/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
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
    fetchSearchHistory()
    fetchCustomGenres()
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
    markersRef.current = []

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

    // マーカーを追加してboundsを計算（すべてのマーカーを作成し、フィルタは別のuseEffectで処理）
    const bounds: [number, number][] = []
    markersRef.current = []
    
    mapData.markers.forEach((marker, index) => {
      bounds.push([marker.lat, marker.lng])
      
      const markerColor = getGenreColor(marker.genre)
      // 色を少し暗くした版を作成
      const darkerColor = markerColor.replace(/^#/, '')
      const r = Math.max(0, parseInt(darkerColor.slice(0, 2), 16) - 30)
      const g = Math.max(0, parseInt(darkerColor.slice(2, 4), 16) - 30)
      const b = Math.max(0, parseInt(darkerColor.slice(4, 6), 16) - 30)
      const gradientEnd = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
      
      // サムネイルサイズの設定
      const thumbSizeConfig = {
        small: { size: 36, badge: 14, fontSize: 8, iconSize: 42 },
        medium: { size: 48, badge: 18, fontSize: 10, iconSize: 54 },
        large: { size: 64, badge: 22, fontSize: 12, iconSize: 70 }
      }
      const sizeConfig = thumbSizeConfig[thumbnailSize]

      // サムネイル表示モードか番号表示モードかでマーカーアイコンを変更
      const icon = showThumbnailMarkers && marker.photoUrl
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
              <img src="${marker.photoUrl}" style="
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
                background: linear-gradient(135deg, ${markerColor} 0%, ${gradientEnd} 100%);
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
                background: linear-gradient(135deg, ${markerColor} 0%, ${gradientEnd} 100%);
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
          autoPan: false
        })
      
      // ダブルクリックでフォーカス
      leafletMarker.on('dblclick', () => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([marker.lat, marker.lng], 17)
        }
      })
      
      // マーカーをrefに保存（後でアイコン更新・フィルタ用）
      markersRef.current.push({
        marker: leafletMarker,
        photoUrl: marker.photoUrl || '',
        index,
        color: markerColor,
        gradientEnd,
        genre: marker.genre,
        isOnMap: true
      })
      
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

    // 地図クリックでカスタムマーカー追加
    map.on('click', (e: { latlng: { lat: number; lng: number } }) => {
      // isAddingMarkerByClickモードの時のみ
      // Note: この時点でのisAddingMarkerByClickはクロージャでキャプチャされるため、
      // 外部でチェックする必要がある（windowオブジェクトを使用）
      if ((window as unknown as { __isAddingMarkerByClick?: boolean }).__isAddingMarkerByClick) {
        setPendingMarkerLocation({ lat: e.latlng.lat, lng: e.latlng.lng })
        setShowCustomMarkerModal(true)
      }
    })

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
      }
      markersRef.current = []
    }
  }, [activeTab, mapData])

  // 現在地マーカーを追加・更新
  useEffect(() => {
    if (!window.L || !mapInstanceRef.current || !currentLocation) return

    // 既存の現在地マーカーを削除
    if (currentLocationMarkerRef.current) {
      currentLocationMarkerRef.current.remove()
      currentLocationMarkerRef.current = null
    }

    // 現在地マーカーを作成（青い円とパルスアニメーション）
    const currentLocationIcon = L.divIcon({
      className: 'current-location-marker',
      html: `
        <div style="position: relative; width: 40px; height: 40px;">
          <div style="
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 20px;
            height: 20px;
            background: #3b82f6;
            border: 3px solid white;
            border-radius: 50%;
            box-shadow: 0 2px 8px rgba(59, 130, 246, 0.5);
            z-index: 2;
          "></div>
          <div style="
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 40px;
            height: 40px;
            background: rgba(59, 130, 246, 0.3);
            border-radius: 50%;
            animation: pulse 2s ease-in-out infinite;
          "></div>
        </div>
        <style>
          @keyframes pulse {
            0% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
            100% { transform: translate(-50%, -50%) scale(1.5); opacity: 0; }
          }
        </style>
      `,
      iconSize: [40, 40],
      iconAnchor: [20, 20]
    })

    const marker = L.marker([currentLocation.lat, currentLocation.lng], { 
      icon: currentLocationIcon,
      zIndexOffset: 2000  // 前面に表示
    })
      .addTo(mapInstanceRef.current)
      .bindPopup(`
        <div style="text-align: center; padding: 8px;">
          <div style="font-size: 1.2rem; margin-bottom: 4px;">📍</div>
          <div style="font-weight: bold; color: #3b82f6;">現在地</div>
        </div>
      `, { maxWidth: 150 })
      .on('dblclick', () => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([currentLocation.lat, currentLocation.lng], 17)
        }
      })

    currentLocationMarkerRef.current = marker

    return () => {
      if (currentLocationMarkerRef.current) {
        currentLocationMarkerRef.current.remove()
        currentLocationMarkerRef.current = null
      }
    }
  }, [currentLocation, mapData])

  // isAddingMarkerByClickの状態をwindowオブジェクトに同期
  useEffect(() => {
    (window as unknown as { __isAddingMarkerByClick?: boolean }).__isAddingMarkerByClick = isAddingMarkerByClick
    return undefined
  }, [isAddingMarkerByClick])

  // カスタムマーカーを地図上に表示
  useEffect(() => {
    if (!window.L || !mapInstanceRef.current) {
      return undefined
    }

    // 既存のカスタムマーカーを削除
    customMarkersRef.current.forEach((m) => {
      m.remove()
    })
    customMarkersRef.current = []

    // カスタムマーカーを追加
    if (customMarkers && Array.isArray(customMarkers)) {
      for (const cm of customMarkers) {
        const icon = L.divIcon({
          className: 'custom-place-marker',
          html: `
            <div style="
              position: relative;
              width: 36px;
              height: 36px;
              display: flex;
              align-items: center;
              justify-content: center;
            ">
              <div style="
                width: 36px;
                height: 36px;
                background: ${cm.color};
                border: 3px solid white;
                border-radius: 50%;
                box-shadow: 0 2px 8px rgba(0,0,0,0.3);
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 18px;
              ">${cm.emoji}</div>
            </div>
          `,
          iconSize: [36, 36],
          iconAnchor: [18, 18]
        })

        const marker = L.marker([cm.lat, cm.lng], { 
          icon,
          zIndexOffset: 1000  // 前面に表示（現在地より少し後ろ）
        })
          .addTo(mapInstanceRef.current!)
          .bindPopup(`
            <div style="text-align: center; padding: 8px; min-width: 120px;">
              <div style="font-size: 1.5rem; margin-bottom: 4px;">${cm.emoji}</div>
              <div style="font-weight: bold; color: ${cm.color}; margin-bottom: 4px;">${cm.name}</div>
              ${cm.address ? `<div style="font-size: 0.75rem; color: #6b7280; margin-bottom: 8px;">${cm.address}</div>` : ''}
              <button 
                onclick="window.__deleteCustomMarker && window.__deleteCustomMarker('${cm.id}')"
                style="
                  padding: 4px 12px;
                  background: #fee2e2;
                  color: #dc2626;
                  border: 1px solid #fecaca;
                  border-radius: 4px;
                  cursor: pointer;
                  font-size: 0.75rem;
                  font-weight: bold;
                "
              >削除</button>
            </div>
          `, { maxWidth: 200 })

        // ダブルクリックでフォーカス
        marker.on('dblclick', () => {
          if (mapInstanceRef.current) {
            mapInstanceRef.current.setView([cm.lat, cm.lng], 17)
          }
        })

        customMarkersRef.current.push(marker)
      }
    }

    // 削除関数をwindowに公開
    (window as unknown as { __deleteCustomMarker?: (id: string) => void }).__deleteCustomMarker = deleteCustomMarker

    return () => {
      customMarkersRef.current.forEach(marker => {
        marker.remove()
      })
      customMarkersRef.current = []
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customMarkers, mapData])

  // サムネイル表示モードまたはサイズ変更時にマーカーアイコンを更新（地図は再初期化しない）
  useEffect(() => {
    if (!window.L || markersRef.current.length === 0) return

    const L = window.L
    const thumbSizeConfig = {
      small: { size: 36, badge: 14, fontSize: 8, iconSize: 42 },
      medium: { size: 48, badge: 18, fontSize: 10, iconSize: 54 },
      large: { size: 64, badge: 22, fontSize: 12, iconSize: 70 }
    }
    const sizeConfig = thumbSizeConfig[thumbnailSize]

    markersRef.current.forEach(({ marker, photoUrl, index, color, gradientEnd }) => {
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
                background: linear-gradient(135deg, ${color} 0%, ${gradientEnd} 100%);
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
                background: linear-gradient(135deg, ${color} 0%, ${gradientEnd} 100%);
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
              background: linear-gradient(135deg, ${color} 0%, ${gradientEnd} 100%);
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

      marker.setIcon(newIcon)
    })
  }, [showThumbnailMarkers, thumbnailSize])

  // ジャンルフィルター変更時にマーカーの表示/非表示を切り替える（地図は再初期化しない）
  useEffect(() => {
    if (!mapInstanceRef.current || markersRef.current.length === 0) return

    markersRef.current.forEach((item) => {
      const shouldShow = selectedGenreFilter === null || item.genre === selectedGenreFilter
      
      if (shouldShow && !item.isOnMap) {
        // 表示すべきで、地図にない場合は追加
        item.marker.addTo(mapInstanceRef.current!)
        item.isOnMap = true
      } else if (!shouldShow && item.isOnMap) {
        // 非表示にすべきで、地図にある場合は削除
        item.marker.remove()
        item.isOnMap = false
      }
    })
  }, [selectedGenreFilter])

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

  // 認証チェック中はローディング表示
  if (isAuthChecking) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #fef3c7 0%, #fcd34d 50%, #f59e0b 100%)'
      }}>
        <div style={{ textAlign: 'center', color: '#78350f' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>📊</div>
          <div>読み込み中...</div>
        </div>
      </div>
    )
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
          gap: '6px',
          background: 'rgba(255,255,255,0.3)',
          padding: '8px',
          borderRadius: '12px',
          overflowX: 'auto',
          WebkitOverflowScrolling: 'touch'
        }}
      >
        {[
          { key: 'report', label: '🗺️ レポート', desc: 'マイグルメマップ' },
          { key: 'history', label: '⭐️ お気に入り', desc: '保存した店舗' },
          { key: 'search-history', label: '🔍 検索履歴', desc: '過去の検索' },
          { key: 'genres', label: '🏷️ ジャンル', desc: 'カスタム管理' },
          { key: 'analysis', label: '🤖 AI分析', desc: '嗜好分析' }
        ].map(tab => (
          <button
            key={tab.key}
            className="history-tab-btn"
            onClick={() => setActiveTab(tab.key as 'report' | 'history' | 'analysis' | 'search-history' | 'genres')}
            style={{
              flex: '1 0 auto',
              minWidth: 'fit-content',
              padding: '10px 8px',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              background: activeTab === tab.key
                ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)'
                : 'white',
              color: activeTab === tab.key ? 'white' : '#78350f',
              fontWeight: 'bold',
              fontSize: '0.75rem',
              whiteSpace: 'nowrap',
              transition: 'all 0.2s',
              boxShadow: activeTab === tab.key
                ? '0 4px 12px rgba(245, 158, 11, 0.4)'
                : '0 2px 4px rgba(0,0,0,0.1)'
            }}
          >
            <div>{tab.label}</div>
            <div style={{ fontSize: '0.65rem', opacity: 0.8, marginTop: '2px' }}>{tab.desc}</div>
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
                    gap: '6px',
                    marginBottom: '12px',
                    flexWrap: 'wrap'
                  }}
                >
                  <button
                    type="button"
                    className="map-btn"
                    onClick={zoomIn}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '6px',
                      border: '1px solid #d1d5db',
                      background: 'white',
                      color: '#374151',
                      cursor: 'pointer',
                      fontSize: '0.9rem',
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
                      padding: '6px 12px',
                      borderRadius: '6px',
                      border: '1px solid #d1d5db',
                      background: 'white',
                      color: '#374151',
                      cursor: 'pointer',
                      fontSize: '0.9rem',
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
                    className="map-btn map-ctrl-btn"
                    onClick={resetMapView}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '6px',
                      border: '1px solid #f59e0b',
                      background: '#fef3c7',
                      color: '#92400e',
                      cursor: 'pointer',
                      fontSize: '0.75rem',
                      fontWeight: 'bold',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    🔄 <span className="btn-text">リセット</span>
                  </button>
                  {/* 現在地ボタン */}
                  <button
                    type="button"
                    className="map-btn map-ctrl-btn"
                    onClick={getCurrentLocation}
                    disabled={isGettingLocation}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '6px',
                      border: locationError 
                        ? '1px solid #ef4444' 
                        : currentLocation 
                          ? '1px solid #3b82f6' 
                          : '1px solid #d1d5db',
                      background: locationError 
                        ? '#fef2f2' 
                        : currentLocation 
                          ? '#dbeafe' 
                          : 'white',
                      color: locationError 
                        ? '#dc2626' 
                        : currentLocation 
                          ? '#1d4ed8' 
                          : '#374151',
                      cursor: isGettingLocation ? 'wait' : 'pointer',
                      fontSize: '0.75rem',
                      fontWeight: 'bold',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      whiteSpace: 'nowrap',
                      opacity: isGettingLocation ? 0.7 : 1
                    }}
                    title={locationError || '現在地を表示'}
                  >
                    {isGettingLocation ? '⏳' : locationError ? '⚠️' : '📍'} <span className="btn-text">{isGettingLocation ? '取得中...' : '現在地'}</span>
                  </button>
                  {/* カスタムマーカー追加ボタン */}
                  <button
                    type="button"
                    className="map-btn map-ctrl-btn"
                    onClick={() => {
                      if (isAddingMarkerByClick) {
                        // クリックモードを解除
                        setIsAddingMarkerByClick(false)
                      } else {
                        // 住所入力モーダルを開く（地図クリックモードではなく）
                        setPendingMarkerLocation(null)
                        setShowCustomMarkerModal(true)
                      }
                    }}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '6px',
                      border: isAddingMarkerByClick ? '1px solid #f59e0b' : '1px solid #10b981',
                      background: isAddingMarkerByClick ? '#fef3c7' : '#d1fae5',
                      color: isAddingMarkerByClick ? '#b45309' : '#059669',
                      cursor: 'pointer',
                      fontSize: '0.75rem',
                      fontWeight: 'bold',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      whiteSpace: 'nowrap'
                    }}
                    title={isAddingMarkerByClick ? 'クリックモードを解除' : '職場などの地点を追加'}
                  >
                    📌 <span className="btn-text">{isAddingMarkerByClick ? '解除' : '地点追加'}</span>
                  </button>
                  {/* 登録地点プルダウン */}
                  {(customMarkers.length > 0 || currentLocation) && (
                    <select
                      className="map-ctrl-select"
                      value=""
                      onChange={(e) => {
                        const value = e.target.value
                        if (!value || !mapInstanceRef.current) return
                        
                        if (value === '__current__' && currentLocation) {
                          mapInstanceRef.current.setView([currentLocation.lat, currentLocation.lng], 16)
                        } else {
                          const marker = customMarkers.find(m => m.id === value)
                          if (marker) {
                            mapInstanceRef.current.setView([marker.lat, marker.lng], 16)
                          }
                        }
                      }}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '6px',
                        border: '1px solid #6366f1',
                        background: '#eef2ff',
                        color: '#4f46e5',
                        cursor: 'pointer',
                        fontSize: '0.75rem',
                        fontWeight: 'bold',
                        minWidth: '100px',
                        maxWidth: '150px'
                      }}
                    >
                      <option value="">📍 地点へ移動</option>
                      {currentLocation && (
                        <option value="__current__">📍 現在地</option>
                      )}
                      {customMarkers.map(marker => (
                        <option key={marker.id} value={marker.id}>
                          {marker.emoji} {marker.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {/* エクスパンドボタン */}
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
                      fontWeight: 'bold',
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
                    className="map-btn map-ctrl-btn"
                    onClick={() => setShowThumbnailMarkers(!showThumbnailMarkers)}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '6px',
                      border: '1px solid #ec4899',
                      background: showThumbnailMarkers ? '#ec4899' : '#fdf2f8',
                      color: showThumbnailMarkers ? 'white' : '#db2777',
                      cursor: 'pointer',
                      fontSize: '0.75rem',
                      fontWeight: 'bold',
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
                            fontWeight: 'bold',
                            borderRight: size !== 'large' ? '1px solid #d1d5db' : 'none'
                          }}
                        >
                          {size === 'small' ? '小' : size === 'medium' ? '中' : '大'}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  ref={mapContainerRef}
                  className={`map-container ${isMapExpanded ? 'map-expanded' : ''}`}
                  style={{
                    height: isMapExpanded ? '700px' : '500px',
                    borderRadius: '12px',
                    overflow: 'hidden',
                    border: '2px solid #e5e7eb',
                    transition: 'height 0.3s ease',
                    touchAction: 'none'  // スマホで地図操作時に画面スクロールを防止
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
                        <option value="ramen_restaurant">ラーメン</option>
                        <option value="sushi_restaurant">寿司</option>
                        <option value="japanese_restaurant">和食</option>
                        <option value="chinese_restaurant">中華</option>
                        <option value="italian_restaurant">イタリアン</option>
                        <option value="korean_restaurant">韓国料理</option>
                        <option value="cafe">カフェ</option>
                        <option value="bar">バー</option>
                        {customGenres.length > 0 && (
                          <optgroup label="カスタムジャンル">
                            {customGenres.map(genre => (
                              <option key={genre.id} value={`custom_${genre.name}`}>
                                {genre.emoji} {genre.name}
                              </option>
                            ))}
                          </optgroup>
                        )}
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

        {/* 検索履歴タブ */}
        {activeTab === 'search-history' && (
          <div 
            className="history-content"
            style={{
              background: 'white',
              borderRadius: '16px',
              padding: '24px',
              boxShadow: '0 4px 16px rgba(0,0,0,0.1)'
            }}
          >
            <h2 style={{ margin: '0 0 16px', color: '#78350f' }}>🔍 検索履歴</h2>
            <p style={{ color: '#6b7280', marginBottom: '20px' }}>
              過去に検索した気分やキーワードを確認できます
            </p>

            {searchHistoryLoading ? (
              <div style={{ textAlign: 'center', padding: '40px' }}>
                <div style={{ fontSize: '2rem', marginBottom: '16px' }}>🔄</div>
                <p>読み込み中...</p>
              </div>
            ) : searchHistories.length === 0 ? (
              <div style={{
                textAlign: 'center',
                padding: '60px',
                background: '#fef3c7',
                borderRadius: '12px'
              }}>
                <div style={{ fontSize: '3rem', marginBottom: '16px' }}>🔍</div>
                <p style={{ color: '#78350f', fontSize: '1.1rem' }}>
                  検索履歴がありません
                </p>
                <p style={{ color: '#92400e', fontSize: '0.9rem', marginTop: '8px' }}>
                  グルメ検索をすると、ここに履歴が表示されます
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {searchHistories.map((history) => (
                  <div
                    key={history.id}
                    style={{
                      background: '#fefce8',
                      borderRadius: '12px',
                      padding: '16px',
                      border: '1px solid #fde047'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                      <div>
                        {history.moodPath && history.moodPath.length > 0 && (
                          <div style={{ 
                            display: 'flex', 
                            gap: '8px', 
                            flexWrap: 'wrap',
                            marginBottom: '8px'
                          }}>
                            {history.moodPath.map((mood, idx) => (
                              <span
                                key={idx}
                                style={{
                                  background: '#f59e0b',
                                  color: 'white',
                                  padding: '4px 12px',
                                  borderRadius: '20px',
                                  fontSize: '0.85rem',
                                  fontWeight: 'bold'
                                }}
                              >
                                {mood}
                              </span>
                            ))}
                          </div>
                        )}
                        {history.freewords && history.freewords.length > 0 && (
                          <div style={{ 
                            display: 'flex', 
                            gap: '8px', 
                            flexWrap: 'wrap',
                            marginBottom: '8px'
                          }}>
                            {history.freewords.map((word, idx) => (
                              <span
                                key={idx}
                                style={{
                                  background: '#dbeafe',
                                  color: '#1d4ed8',
                                  padding: '4px 12px',
                                  borderRadius: '20px',
                                  fontSize: '0.85rem'
                                }}
                              >
                                ✏️ {word}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <span style={{ fontSize: '0.8rem', color: '#6b7280' }}>
                        {new Date(history.createdAt).toLocaleDateString('ja-JP', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                    </div>
                    
                    
                    <div style={{ 
                      display: 'flex', 
                      justifyContent: 'space-between',
                      fontSize: '0.85rem',
                      color: '#6b7280'
                    }}>
                      <span>📍 {history.searchAddress || '住所未指定'}</span>
                      <span>🏪 {history.resultCount}件の結果</span>
                    </div>
                  </div>
                ))}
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

        {/* ジャンル管理タブ */}
        {activeTab === 'genres' && (
          <div 
            className="history-content"
            style={{
              background: 'white',
              borderRadius: '16px',
              padding: '24px',
              boxShadow: '0 4px 16px rgba(0,0,0,0.1)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div>
                <h2 style={{ margin: '0 0 4px', color: '#78350f' }}>🏷️ カスタムジャンル管理</h2>
                <p style={{ color: '#6b7280', margin: 0, fontSize: '0.9rem' }}>
                  マイグルメマップで使用するジャンルをカスタマイズできます
                </p>
              </div>
              <button
                onClick={() => {
                  setEditingGenre(null)
                  setGenreForm({ name: '', emoji: '🍽️', color: '#6b7280' })
                  setShowGenreModal(true)
                }}
                style={{
                  padding: '10px 20px',
                  background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                  fontSize: '0.9rem'
                }}
              >
                ＋ 追加
              </button>
            </div>

            {/* デフォルトジャンル一覧 */}
            <div style={{ marginBottom: '24px' }}>
              <h3 style={{ margin: '0 0 12px', color: '#374151', fontSize: '1rem' }}>📋 デフォルトジャンル</h3>
              <div style={{ 
                display: 'flex', 
                flexWrap: 'wrap', 
                gap: '8px',
                padding: '16px',
                background: '#f3f4f6',
                borderRadius: '12px'
              }}>
                {[
                  { name: 'レストラン', emoji: '🍽️', color: '#6b7280' },
                  { name: 'ラーメン', emoji: '🍜', color: '#eab308' },
                  { name: '寿司', emoji: '🍣', color: '#dc2626' },
                  { name: '和食', emoji: '🍱', color: '#dc2626' },
                  { name: '中華', emoji: '🥟', color: '#ea580c' },
                  { name: 'イタリアン', emoji: '🍝', color: '#16a34a' },
                  { name: '韓国料理', emoji: '🌶️', color: '#9333ea' },
                  { name: 'カフェ', emoji: '☕', color: '#8b5cf6' },
                  { name: 'バー', emoji: '🍸', color: '#6366f1' }
                ].map((genre, idx) => (
                  <span
                    key={idx}
                    style={{
                      padding: '6px 12px',
                      background: 'white',
                      borderRadius: '20px',
                      fontSize: '0.85rem',
                      border: `2px solid ${genre.color}`,
                      color: genre.color
                    }}
                  >
                    {genre.emoji} {genre.name}
                  </span>
                ))}
              </div>
            </div>

            {/* カスタムジャンル一覧 */}
            <div>
              <h3 style={{ margin: '0 0 12px', color: '#374151', fontSize: '1rem' }}>✨ カスタムジャンル</h3>
              
              {customGenresLoading ? (
                <div style={{ textAlign: 'center', padding: '40px' }}>
                  <div style={{ fontSize: '2rem', marginBottom: '16px' }}>🔄</div>
                  <p>読み込み中...</p>
                </div>
              ) : customGenres.length === 0 ? (
                <div style={{
                  textAlign: 'center',
                  padding: '40px',
                  background: '#fef3c7',
                  borderRadius: '12px'
                }}>
                  <div style={{ fontSize: '2rem', marginBottom: '12px' }}>🏷️</div>
                  <p style={{ color: '#78350f', margin: 0 }}>
                    カスタムジャンルがありません
                  </p>
                  <p style={{ color: '#92400e', fontSize: '0.85rem', marginTop: '8px' }}>
                    「＋追加」ボタンから新しいジャンルを作成できます
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {customGenres.map((genre) => (
                    <div
                      key={genre.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 16px',
                        background: '#fefce8',
                        borderRadius: '10px',
                        border: '1px solid #fde047'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <span style={{
                          width: '36px',
                          height: '36px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: genre.color || '#6b7280',
                          borderRadius: '8px',
                          fontSize: '1.2rem'
                        }}>
                          {genre.emoji || '🍽️'}
                        </span>
                        <span style={{ fontWeight: 'bold', color: '#1f2937' }}>{genre.name}</span>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          onClick={() => {
                            setEditingGenre(genre)
                            setGenreForm({
                              name: genre.name,
                              emoji: genre.emoji || '🍽️',
                              color: genre.color || '#6b7280'
                            })
                            setShowGenreModal(true)
                          }}
                          style={{
                            padding: '6px 12px',
                            background: '#dbeafe',
                            color: '#1d4ed8',
                            border: 'none',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontSize: '0.85rem',
                            fontWeight: 'bold'
                          }}
                        >
                          ✏️ 編集
                        </button>
                        <button
                          onClick={() => deleteCustomGenre(genre.id)}
                          style={{
                            padding: '6px 12px',
                            background: '#fee2e2',
                            color: '#dc2626',
                            border: 'none',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontSize: '0.85rem',
                            fontWeight: 'bold'
                          }}
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ジャンル編集モーダル */}
      {showGenreModal && (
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
              maxWidth: '400px',
              width: '100%'
            }}
          >
            <h3 style={{ margin: '0 0 20px', color: '#78350f' }}>
              {editingGenre ? '✏️ ジャンルを編集' : '➕ 新しいジャンル'}
            </h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* ジャンル名 */}
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold', color: '#374151' }}>
                  ジャンル名 <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  type="text"
                  value={genreForm.name}
                  onChange={(e) => setGenreForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="例: 焼肉"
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

              {/* 絵文字 */}
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold', color: '#374151' }}>
                  絵文字
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {['🍽️', '🍖', '🍕', '🍣', '🍔', '🍛', '🥗', '🍲', '🌮', '🥘', '🍗', '🥩'].map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setGenreForm(prev => ({ ...prev, emoji }))}
                      style={{
                        width: '40px',
                        height: '40px',
                        border: genreForm.emoji === emoji ? '3px solid #f59e0b' : '2px solid #e5e7eb',
                        borderRadius: '8px',
                        background: genreForm.emoji === emoji ? '#fef3c7' : 'white',
                        fontSize: '1.3rem',
                        cursor: 'pointer'
                      }}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              {/* 色 */}
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold', color: '#374151' }}>
                  色
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {['#dc2626', '#ea580c', '#16a34a', '#2563eb', '#9333ea', '#ec4899', '#6b7280', '#f59e0b'].map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setGenreForm(prev => ({ ...prev, color }))}
                      style={{
                        width: '36px',
                        height: '36px',
                        border: genreForm.color === color ? '3px solid #1f2937' : '2px solid #e5e7eb',
                        borderRadius: '50%',
                        background: color,
                        cursor: 'pointer'
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* プレビュー */}
              <div style={{ 
                padding: '16px', 
                background: '#f3f4f6', 
                borderRadius: '12px',
                textAlign: 'center'
              }}>
                <p style={{ margin: '0 0 8px', color: '#6b7280', fontSize: '0.85rem' }}>プレビュー</p>
                <span style={{
                  padding: '8px 16px',
                  background: 'white',
                  borderRadius: '20px',
                  border: `2px solid ${genreForm.color}`,
                  color: genreForm.color,
                  fontWeight: 'bold'
                }}>
                  {genreForm.emoji} {genreForm.name || 'ジャンル名'}
                </span>
              </div>

              {/* ボタン */}
              <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
                <button
                  onClick={() => {
                    setShowGenreModal(false)
                    setEditingGenre(null)
                  }}
                  style={{
                    flex: 1,
                    padding: '12px',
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
                  onClick={saveCustomGenre}
                  disabled={!genreForm.name}
                  style={{
                    flex: 1,
                    padding: '12px',
                    background: genreForm.name 
                      ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)' 
                      : '#d1d5db',
                    color: 'white',
                    border: 'none',
                    borderRadius: '8px',
                    cursor: genreForm.name ? 'pointer' : 'not-allowed',
                    fontWeight: 'bold'
                  }}
                >
                  {editingGenre ? '更新' : '作成'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* カスタムマーカー追加モーダル */}
      {showCustomMarkerModal && (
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
          onClick={() => {
            setShowCustomMarkerModal(false)
            setPendingMarkerLocation(null)
            setIsAddingMarkerByClick(false)
          }}
        >
          <div
            className="modal-content"
            style={{
              background: 'white',
              borderRadius: '16px',
              padding: '24px',
              maxWidth: '400px',
              width: '100%',
              maxHeight: '90vh',
              overflow: 'auto'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 20px', color: '#1f2937', display: 'flex', alignItems: 'center', gap: '8px' }}>
              📌 地点を追加
            </h3>

            {/* マーカー名 */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.875rem', fontWeight: 'bold', color: '#374151' }}>
                地点名 *
              </label>
              <input
                type="text"
                value={customMarkerForm.name}
                onChange={(e) => setCustomMarkerForm(prev => ({ ...prev, name: e.target.value }))}
                placeholder="例: 職場、自宅、よく行くカフェ"
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid #d1d5db',
                  fontSize: '1rem',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* 絵文字選択 */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.875rem', fontWeight: 'bold', color: '#374151' }}>
                アイコン
              </label>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {['🏢', '🏠', '☕', '🏫', '🏥', '🏪', '🚉', '🎯', '⭐', '❤️'].map(emoji => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setCustomMarkerForm(prev => ({ ...prev, emoji }))}
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '8px',
                      border: customMarkerForm.emoji === emoji ? '2px solid #6366f1' : '1px solid #d1d5db',
                      background: customMarkerForm.emoji === emoji ? '#eef2ff' : 'white',
                      fontSize: '1.2rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            {/* 色選択 */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.875rem', fontWeight: 'bold', color: '#374151' }}>
                マーカー色
              </label>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ef4444', '#06b6d4'].map(color => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setCustomMarkerForm(prev => ({ ...prev, color }))}
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      border: customMarkerForm.color === color ? '3px solid #1f2937' : '2px solid white',
                      background: color,
                      cursor: 'pointer',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                    }}
                  />
                ))}
              </div>
            </div>

            {/* 住所入力 or 地図クリック */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.875rem', fontWeight: 'bold', color: '#374151' }}>
                場所 {pendingMarkerLocation ? '(地図で指定済み)' : '*'}
              </label>
              
              {pendingMarkerLocation ? (
                <div style={{
                  padding: '12px',
                  background: '#f0fdf4',
                  borderRadius: '8px',
                  border: '1px solid #86efac',
                  marginBottom: '8px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#166534' }}>
                    <span>✅</span>
                    <span>地図上でクリックした位置を使用します</span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '4px' }}>
                    緯度: {pendingMarkerLocation.lat.toFixed(6)}, 経度: {pendingMarkerLocation.lng.toFixed(6)}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingMarkerLocation(null)}
                    style={{
                      marginTop: '8px',
                      padding: '4px 12px',
                      background: '#fee2e2',
                      color: '#dc2626',
                      border: '1px solid #fecaca',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '0.75rem'
                    }}
                  >
                    位置をクリア
                  </button>
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    value={customMarkerForm.address}
                    onChange={(e) => setCustomMarkerForm(prev => ({ ...prev, address: e.target.value }))}
                    placeholder="例: 東京都渋谷区渋谷1-1-1"
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1px solid #d1d5db',
                      fontSize: '1rem',
                      marginBottom: '8px',
                      boxSizing: 'border-box'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setShowCustomMarkerModal(false)
                      setIsAddingMarkerByClick(true)
                    }}
                    style={{
                      width: '100%',
                      padding: '10px',
                      background: '#fef3c7',
                      color: '#b45309',
                      border: '1px solid #fcd34d',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      fontSize: '0.875rem',
                      fontWeight: 'bold',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px'
                    }}
                  >
                    🗺️ 地図をクリックして指定
                  </button>
                </>
              )}
            </div>

            {/* ボタン */}
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="button"
                onClick={() => {
                  setShowCustomMarkerModal(false)
                  setPendingMarkerLocation(null)
                  setIsAddingMarkerByClick(false)
                }}
                style={{
                  flex: 1,
                  padding: '12px',
                  background: '#f3f4f6',
                  color: '#374151',
                  border: '1px solid #d1d5db',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '1rem',
                  fontWeight: 'bold'
                }}
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={addCustomMarker}
                disabled={isGeocodingAddress || (!pendingMarkerLocation && !customMarkerForm.address) || !customMarkerForm.name.trim()}
                style={{
                  flex: 1,
                  padding: '12px',
                  background: isGeocodingAddress ? '#9ca3af' : '#10b981',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: isGeocodingAddress ? 'wait' : 'pointer',
                  fontSize: '1rem',
                  fontWeight: 'bold',
                  opacity: (!pendingMarkerLocation && !customMarkerForm.address) || !customMarkerForm.name.trim() ? 0.5 : 1
                }}
              >
                {isGeocodingAddress ? '検索中...' : '追加'}
              </button>
            </div>

            {/* 登録済みカスタムマーカー一覧 */}
            {customMarkers.length > 0 && (
              <div style={{ marginTop: '24px', borderTop: '1px solid #e5e7eb', paddingTop: '16px' }}>
                <h4 style={{ margin: '0 0 12px', fontSize: '0.875rem', color: '#6b7280' }}>登録済みの地点</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {customMarkers.map(cm => (
                    <div
                      key={cm.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        background: '#f9fafb',
                        borderRadius: '8px',
                        border: '1px solid #e5e7eb'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{
                          width: '28px',
                          height: '28px',
                          background: cm.color,
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '14px'
                        }}>
                          {cm.emoji}
                        </span>
                        <span style={{ fontWeight: 'bold', color: '#374151' }}>{cm.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteCustomMarker(cm.id)}
                        style={{
                          padding: '4px 8px',
                          background: '#fee2e2',
                          color: '#dc2626',
                          border: 'none',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '0.75rem'
                        }}
                      >
                        削除
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 地図クリックモード表示 */}
      {isAddingMarkerByClick && (
        <div
          style={{
            position: 'fixed',
            top: '80px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
            color: 'white',
            padding: '10px 16px',
            borderRadius: '12px',
            boxShadow: '0 4px 16px rgba(217, 119, 6, 0.4)',
            zIndex: 999,
            fontWeight: 'bold',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            maxWidth: 'calc(100vw - 32px)',
            fontSize: '0.9rem'
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            📍 タップで地点追加
          </span>
          <button
            type="button"
            onClick={() => setIsAddingMarkerByClick(false)}
            style={{
              padding: '6px 14px',
              background: 'rgba(255,255,255,0.95)',
              color: '#b45309',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '0.8rem',
              fontWeight: 'bold',
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
            }}
          >
            ✕ 解除
          </button>
        </div>
      )}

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
                  {customGenres.length > 0 && (
                    <optgroup label="カスタムジャンル">
                      {customGenres.map(genre => (
                        <option key={genre.id} value={`custom_${genre.name}`}>
                          {genre.emoji} {genre.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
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
          /* 地図コントロールボタン - スマホ版ではテキスト非表示 */
          .map-ctrl-btn .btn-text {
            display: none !important;
          }
          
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
          
          .map-container.map-expanded {
            height: 500px !important;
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
          
          .map-container.map-expanded {
            height: 450px !important;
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
