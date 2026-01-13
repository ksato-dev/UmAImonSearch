'use client'

import { useState, useEffect } from 'react'
import '../globals.css'
import { getApiUrl } from '../lib/config'

// 統計データの型
interface HistoryStats {
  totalSearches: number
  thisMonthSearches: number
  lastMonthSearches: number
  topMoods: { mood: string; count: number }[]
  topKeywords: { keyword: string; count: number }[]
  hourlyHeatmap: number[][]
  timeSlotStats: {
    morning: number
    lunch: number
    afternoon: number
    dinner: number
    night: number
  }
  weekdayStats: { day: string; count: number }[]
  topAreas: { area: string; count: number }[]
  monthlyTrend: { month: string; count: number }[]
  averageResultCount: number
  topPlaceTypes: { type: string; count: number }[]
  // 偏り分析
  biasAnalysis?: BiasAnalysis
  // 冒険度スコア
  adventureScore?: AdventureScore
  // レコメンド
  recommendations?: Recommendations
}

// 偏り分析の型
interface BiasAnalysis {
  topGenreRatio: number
  topGenre: string
  diversityScore: number
  genreDistribution: { genre: string; ratio: number; count: number }[]
  biasMessage: string
  suggestions: string[]
  repeatRatio: number
  mostVisitedPlace?: string
  mostVisitedCount: number
}

// 冒険度スコアの型
interface AdventureScore {
  score: number
  gourmetType: string
  gourmetTypeEmoji: string
  scoreChange: number
  newPlaceRatio: number
  newGenreRatio: number
  newAreaRatio: number
  newPlacesThisMonth: number
  newGenresThisMonth: number
  newAreasThisMonth: number
  message: string
}

// レコメンドの型
interface Recommendations {
  personalizedTips: PersonalizedTip[]
  unexploredGenres: UnexploredGenre[]
  unexploredAreas: string[]
  contrastSuggestions: ContrastSuggestion[]
}

interface PersonalizedTip {
  title: string
  description: string
  reason: string
  icon: string
  category: string
}

interface UnexploredGenre {
  genre: string
  relatedGenres: string[]
  entryPoint: string
  reason: string
}

interface ContrastSuggestion {
  currentTrend: string
  suggestion: string
  reason: string
}

// マップデータの型
interface MapData {
  markers: MapMarker[]
  areaHeatmap: AreaHeat[]
  centerLat: number
  centerLng: number
  totalPlaces: number
  totalAreas: number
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
  visitCount: number
  lastVisit: string
  rating?: number
}

interface AreaHeat {
  area: string
  lat: number
  lng: number
  count: number
  intensity: number
}

interface GenreMapCount {
  genre: string
  count: number
  color: string
}

// 検索履歴の型
interface SearchResultPlace {
  id: string
  placeId: string
  placeName: string
  placeAddress?: string
  placeRating?: number
  placeReviewCount?: number
  placeType?: string
  aiReason?: string
  aiConfidence: number
  rankOrder: number
}

interface SearchHistory {
  id: string
  userId: string
  moodPath: string[]
  freewords: string[]
  locationLat?: number
  locationLng?: number
  address?: string
  resultCount: number
  createdAt: string
  places?: SearchResultPlace[]
}

// 嗜好分析結果の型
interface UserPreference {
  id: string
  userId: string
  analysisCount: number
  preferenceSummary?: string
  favoriteCuisines?: string[]
  favoriteMoods?: string[]
  tasteScores?: TasteScores
  insights?: string[]
  recommendations?: string[]
  lastAnalyzedAt?: string
}

interface PreferenceResponse {
  analyzed: boolean
  preference?: UserPreference
  historyCount: number
  requiredCount: number
  message?: string
}

interface TasteScores {
  spicy: number
  sweet: number
  salty: number
  sour: number
  healthy: number
  volume: number
}

interface AnalysisResult {
  success: boolean
  preference: UserPreference
  tasteScores: TasteScores
  insights: string[]
  recommendations: string[]
  analyzedCount: number
}

// タブの型
type TabType = 'report' | 'history' | 'analysis'
type ReportSubTab = 'basic' | 'insights' | 'recommend' | 'map'

export default function HistoryPage() {
  const [activeTab, setActiveTab] = useState<TabType>('report')
  const [reportSubTab, setReportSubTab] = useState<ReportSubTab>('basic')
  const [stats, setStats] = useState<HistoryStats | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [mapData, setMapData] = useState<MapData | null>(null)
  const [mapLoading, setMapLoading] = useState(false)
  
  const [histories, setHistories] = useState<SearchHistory[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  // 詳細表示
  const [selectedHistory, setSelectedHistory] = useState<SearchHistory | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  
  // 分析関連
  const [preference, setPreference] = useState<PreferenceResponse | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null)
  const [showAnalysisModal, setShowAnalysisModal] = useState(false)

  // 削除確認
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null)

  // 統計データを取得
  const fetchStats = async () => {
    try {
      setStatsLoading(true)
      const response = await fetch(`${getApiUrl()}/api/history/stats`)
      if (!response.ok) throw new Error('統計の取得に失敗しました')
      const data = await response.json()
      setStats(data)
    } catch (err) {
      console.error('統計取得エラー:', err)
    } finally {
      setStatsLoading(false)
    }
  }

  // マップデータを取得
  const fetchMapData = async () => {
    try {
      setMapLoading(true)
      const response = await fetch(`${getApiUrl()}/api/history/map`)
      if (!response.ok) throw new Error('マップデータの取得に失敗しました')
      const data = await response.json()
      setMapData(data)
    } catch (err) {
      console.error('マップデータ取得エラー:', err)
    } finally {
      setMapLoading(false)
    }
  }

  // 履歴一覧を取得
  const fetchHistories = async () => {
    try {
      setLoading(true)
      const response = await fetch(`${getApiUrl()}/api/history?limit=50`)
      if (!response.ok) throw new Error('履歴の取得に失敗しました')
      const data = await response.json()
      setHistories(data.histories || [])
      setTotalCount(data.totalCount || 0)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'エラーが発生しました')
    } finally {
      setLoading(false)
    }
  }

  // 嗜好データを取得
  const fetchPreference = async () => {
    try {
      const response = await fetch(`${getApiUrl()}/api/preference`)
      if (!response.ok) throw new Error('嗜好データの取得に失敗しました')
      const data = await response.json()
      setPreference(data)
    } catch (err) {
      console.error('嗜好データ取得エラー:', err)
    }
  }

  // 詳細を取得
  const fetchDetail = async (historyId: string) => {
    try {
      setDetailLoading(true)
      const response = await fetch(`${getApiUrl()}/api/history/detail?id=${historyId}`)
      if (!response.ok) throw new Error('詳細の取得に失敗しました')
      const data = await response.json()
      setSelectedHistory(data)
    } catch (err) {
      console.error('詳細取得エラー:', err)
    } finally {
      setDetailLoading(false)
    }
  }

  // 履歴を削除
  const deleteHistory = async (historyId: string) => {
    try {
      const response = await fetch(`${getApiUrl()}/api/history/delete?id=${historyId}`, {
        method: 'DELETE'
      })
      if (!response.ok) throw new Error('削除に失敗しました')
      
      setHistories(prev => prev.filter(h => h.id !== historyId))
      setTotalCount(prev => prev - 1)
      setDeleteConfirm(null)
      
      if (selectedHistory?.id === historyId) {
        setSelectedHistory(null)
      }
      
      // 統計も再取得
      fetchStats()
    } catch (err) {
      console.error('削除エラー:', err)
    }
  }

  // 分析を実行
  const runAnalysis = async () => {
    try {
      setAnalyzing(true)
      const response = await fetch(`${getApiUrl()}/api/preference/analyze`, {
        method: 'POST'
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || '分析に失敗しました')
      }
      const data = await response.json()
      setAnalysisResult(data)
      setShowAnalysisModal(true)
      await fetchPreference()
    } catch (err) {
      setError(err instanceof Error ? err.message : '分析中にエラーが発生しました')
    } finally {
      setAnalyzing(false)
    }
  }

  useEffect(() => {
    fetchStats()
    fetchHistories()
    fetchPreference()
  }, [])

  // マップタブ選択時にデータ取得
  useEffect(() => {
    if (reportSubTab === 'map' && !mapData && !mapLoading) {
      fetchMapData()
    }
  }, [reportSubTab])

  // 日時フォーマット
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr)
    return date.toLocaleDateString('ja-JP', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  // 月を日本語に変換
  const formatMonth = (monthStr: string) => {
    const [year, month] = monthStr.split('-')
    return `${parseInt(month)}月`
  }

  // ジャンル別の色を取得
  const getGenreColor = (genreRaw: string): string => {
    const colors: Record<string, string> = {
      'japanese_restaurant': '#dc2626',
      'chinese_restaurant': '#ea580c',
      'italian_restaurant': '#16a34a',
      'french_restaurant': '#2563eb',
      'korean_restaurant': '#9333ea',
      'ramen_restaurant': '#eab308',
      'cafe': '#8b5cf6',
      'bar': '#6366f1',
      'ice_cream_shop': '#ec4899',
      'dessert_shop': '#f472b6',
      'indian_restaurant': '#f97316',
      'thai_restaurant': '#84cc16'
    }
    return colors[genreRaw] || '#6b7280'
  }

  // ジャンル別の絵文字を取得
  const getGenreEmoji = (genreRaw: string): string => {
    const emojis: Record<string, string> = {
      'japanese_restaurant': '🍣',
      'chinese_restaurant': '🥟',
      'italian_restaurant': '🍝',
      'french_restaurant': '🥐',
      'korean_restaurant': '🥘',
      'ramen_restaurant': '🍜',
      'cafe': '☕',
      'bar': '🍸',
      'ice_cream_shop': '🍨',
      'dessert_shop': '🧁',
      'indian_restaurant': '🍛',
      'thai_restaurant': '🍲',
      'restaurant': '🍽️'
    }
    return emojis[genreRaw] || '📍'
  }

  // 時間帯の名前を取得
  const getTimeSlotName = (slot: string) => {
    const names: Record<string, string> = {
      morning: '朝食',
      lunch: 'ランチ',
      afternoon: 'おやつ',
      dinner: 'ディナー',
      night: '深夜'
    }
    return names[slot] || slot
  }

  // 時間帯の絵文字
  const getTimeSlotEmoji = (slot: string) => {
    const emojis: Record<string, string> = {
      morning: '🌅',
      lunch: '☀️',
      afternoon: '🍵',
      dinner: '🌙',
      night: '🌃'
    }
    return emojis[slot] || '🍽️'
  }

  // ワードパスを表示用に整形
  const formatMoodPath = (moodPath: string[], freewords: string[]) => {
    const allWords = [...moodPath, ...freewords]
    return allWords.join(' → ')
  }

  // レーダーチャートコンポーネント
  const RadarChart = ({ scores }: { scores: TasteScores }) => {
    const labels = [
      { key: 'spicy', label: '辛さ', emoji: '🌶️' },
      { key: 'sweet', label: '甘さ', emoji: '🍰' },
      { key: 'salty', label: 'しょっぱさ', emoji: '🧂' },
      { key: 'sour', label: '酸っぱさ', emoji: '🍋' },
      { key: 'healthy', label: 'ヘルシー', emoji: '🥗' },
      { key: 'volume', label: '量', emoji: '🍚' },
    ]
    
    const centerX = 140
    const centerY = 140
    const maxRadius = 80
    const angleStep = (Math.PI * 2) / labels.length
    
    const getPoint = (index: number, value: number) => {
      const angle = angleStep * index - Math.PI / 2
      const radius = (value / 100) * maxRadius
      return {
        x: centerX + radius * Math.cos(angle),
        y: centerY + radius * Math.sin(angle)
      }
    }
    
    const dataPoints = labels.map((_, i) => {
      const value = scores[labels[i].key as keyof TasteScores]
      return getPoint(i, value)
    })
    const dataPath = dataPoints.map((p, i) => 
      `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`
    ).join(' ') + ' Z'
    
    const gridLevels = [25, 50, 75, 100]
    
    return (
      <svg width="280" height="300" viewBox="0 0 280 300">
        {gridLevels.map((level) => {
          const points = labels.map((_, i) => {
            const p = getPoint(i, level)
            return `${p.x},${p.y}`
          }).join(' ')
          return (
            <polygon
              key={level}
              points={points}
              fill="none"
              stroke="rgba(255,255,255,0.15)"
              strokeWidth="1"
            />
          )
        })}
        
        {labels.map((_, i) => {
          const p = getPoint(i, 100)
          return (
            <line
              key={i}
              x1={centerX}
              y1={centerY}
              x2={p.x}
              y2={p.y}
              stroke="rgba(255,255,255,0.15)"
              strokeWidth="1"
            />
          )
        })}
        
        <defs>
          <linearGradient id="radarGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f472b6" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.6" />
          </linearGradient>
        </defs>
        
        <path
          d={dataPath}
          fill="url(#radarGradient)"
          stroke="#f472b6"
          strokeWidth="2"
        />
        
        {dataPoints.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r="4"
            fill="#f472b6"
            stroke="white"
            strokeWidth="2"
          />
        ))}
        
        {labels.map((item, i) => {
          const labelPoint = getPoint(i, 125)
          const value = scores[item.key as keyof TasteScores]
          return (
            <g key={i}>
              <text
                x={labelPoint.x}
                y={labelPoint.y - 6}
                textAnchor="middle"
                fontSize="16"
              >
                {item.emoji}
              </text>
              <text
                x={labelPoint.x}
                y={labelPoint.y + 10}
                textAnchor="middle"
                fontSize="10"
                fill="rgba(255,255,255,0.7)"
                fontWeight="500"
              >
                {item.label}
              </text>
              <text
                x={labelPoint.x}
                y={labelPoint.y + 24}
                textAnchor="middle"
                fontSize="11"
                fill="#f472b6"
                fontWeight="bold"
              >
                {value}
              </text>
            </g>
          )
        })}
      </svg>
    )
  }

  // 行動ヒートマップコンポーネント
  const HeatmapChart = ({ data }: { data: number[][] }) => {
    const days = ['日', '月', '火', '水', '木', '金', '土']
    const hours = Array.from({ length: 24 }, (_, i) => i)
    
    // 時間帯をグループ化（4時間ごと）
    const hourGroups = [
      { label: '深夜', hours: [0, 1, 2, 3, 4, 5] },
      { label: '朝', hours: [6, 7, 8, 9, 10] },
      { label: '昼', hours: [11, 12, 13] },
      { label: '午後', hours: [14, 15, 16] },
      { label: '夜', hours: [17, 18, 19, 20] },
      { label: '深夜', hours: [21, 22, 23] },
    ]
    
    // 最大値を取得
    const maxValue = Math.max(...data.flat(), 1)
    
    // 時間帯ごとの合計を計算
    const getGroupSum = (dayIndex: number, hourList: number[]) => {
      return hourList.reduce((sum, h) => sum + (data[dayIndex]?.[h] || 0), 0)
    }
    
    // 色の濃さを計算
    const getOpacity = (value: number) => {
      if (value === 0) return 0.05
      return 0.2 + (value / maxValue) * 0.8
    }
    
    return (
      <div style={{ overflowX: 'auto' }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: '50px repeat(6, 1fr)',
          gap: '4px',
          minWidth: '400px'
        }}>
          {/* ヘッダー */}
          <div />
          {hourGroups.map((group, i) => (
            <div key={i} style={{
              textAlign: 'center',
              fontSize: '0.75rem',
              color: 'rgba(255,255,255,0.6)',
              padding: '4px'
            }}>
              {group.label}
            </div>
          ))}
          
          {/* 各曜日 */}
          {days.map((day, dayIndex) => (
            <>
              <div key={`day-${dayIndex}`} style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.85rem',
                color: dayIndex === 0 || dayIndex === 6 ? '#f472b6' : 'rgba(255,255,255,0.8)',
                fontWeight: '600'
              }}>
                {day}
              </div>
              {hourGroups.map((group, groupIndex) => {
                const sum = getGroupSum(dayIndex, group.hours)
                return (
                  <div
                    key={`${dayIndex}-${groupIndex}`}
                    style={{
                      background: `rgba(244, 114, 182, ${getOpacity(sum)})`,
                      borderRadius: '6px',
                      padding: '12px 8px',
                      textAlign: 'center',
                      fontSize: '0.9rem',
                      fontWeight: '600',
                      color: sum > 0 ? '#fff' : 'rgba(255,255,255,0.3)',
                      transition: 'all 0.2s'
                    }}
                  >
                    {sum > 0 ? sum : '-'}
                  </div>
                )
              })}
            </>
          ))}
        </div>
      </div>
    )
  }

  // Spotify風レポートカード
  const ReportCard = ({ title, children, gradient = false }: { 
    title: string
    children: React.ReactNode
    gradient?: boolean 
  }) => (
    <div style={{
      background: gradient 
        ? 'linear-gradient(135deg, #1e1e2e 0%, #2d1b4e 100%)'
        : 'rgba(30, 30, 46, 0.8)',
      borderRadius: '20px',
      padding: '24px',
      border: '1px solid rgba(139, 92, 246, 0.2)',
      boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)',
      transition: 'all 0.3s'
    }}>
      <h3 style={{
        color: 'rgba(255,255,255,0.7)',
        fontSize: '0.85rem',
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: '1px',
        marginBottom: '16px'
      }}>
        {title}
      </h3>
      {children}
    </div>
  )

  // メイン時間帯を判定
  const getMainTimeSlot = () => {
    if (!stats) return null
    const slots = stats.timeSlotStats
    const max = Math.max(slots.morning, slots.lunch, slots.afternoon, slots.dinner, slots.night)
    if (max === 0) return null
    
    if (slots.lunch === max) return { name: 'ランチ派', emoji: '☀️', color: '#fbbf24' }
    if (slots.dinner === max) return { name: 'ディナー派', emoji: '🌙', color: '#8b5cf6' }
    if (slots.morning === max) return { name: '朝食派', emoji: '🌅', color: '#f472b6' }
    if (slots.afternoon === max) return { name: 'おやつ派', emoji: '🍵', color: '#22c55e' }
    return { name: '深夜派', emoji: '🌃', color: '#6366f1' }
  }

  // 成長率を計算
  const getGrowthRate = () => {
    if (!stats || stats.lastMonthSearches === 0) return null
    const rate = ((stats.thisMonthSearches - stats.lastMonthSearches) / stats.lastMonthSearches) * 100
    return rate
  }

  return (
    <div className="history-page" style={{
      minHeight: '100vh',
      background: 'linear-gradient(180deg, #0f0f1a 0%, #1a1a2e 50%, #16213e 100%)',
      paddingBottom: '80px',
      overflowX: 'hidden'
    }}>
      {/* ヘッダー */}
      <header style={{
        padding: '40px 20px 20px',
        textAlign: 'center',
        position: 'relative'
      }}>
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '300px',
          background: 'radial-gradient(ellipse at top, rgba(139, 92, 246, 0.3) 0%, transparent 70%)',
          pointerEvents: 'none'
        }} />
        
        <h1 style={{
          color: '#fff',
          fontSize: 'clamp(1.4rem, 5vw, 2.2rem)',
          fontWeight: '800',
          marginBottom: '8px',
          position: 'relative'
        }}>
          🍽️ あなたのグルメ履歴
        </h1>
        <p style={{
          color: 'rgba(255,255,255,0.5)',
          fontSize: 'clamp(0.8rem, 3vw, 0.95rem)',
          position: 'relative'
        }}>
          Your Food Journey
        </p>
      </header>

      {/* タブ */}
      <div className="history-tabs" style={{
        display: 'flex',
        justifyContent: 'center',
        gap: '8px',
        padding: '0 20px 24px',
        position: 'relative',
        zIndex: 10,
        flexWrap: 'wrap'
      }}>
        {[
          { id: 'report' as const, label: '📊 レポート', icon: '📊' },
          { id: 'history' as const, label: '📜 履歴', icon: '📜' },
          { id: 'analysis' as const, label: '🧠 AI分析', icon: '🧠' },
        ].map(tab => (
          <button
            key={tab.id}
            className="history-tab-btn"
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '12px 24px',
              borderRadius: '30px',
              border: 'none',
              background: activeTab === tab.id 
                ? 'linear-gradient(135deg, #8b5cf6 0%, #f472b6 100%)'
                : 'rgba(255,255,255,0.1)',
              color: '#fff',
              fontSize: '0.9rem',
              fontWeight: '600',
              cursor: 'pointer',
              transition: 'all 0.3s',
              boxShadow: activeTab === tab.id 
                ? '0 4px 20px rgba(139, 92, 246, 0.4)'
                : 'none',
              WebkitTapHighlightColor: 'transparent'
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div style={{
        maxWidth: '1000px',
        margin: '0 auto',
        padding: '0 20px'
      }}>
        {/* レポートタブ */}
        {activeTab === 'report' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* サブタブ切り替え */}
            <div 
              className="history-subtabs"
              style={{
                display: 'flex',
                justifyContent: 'center',
                gap: '6px',
                background: 'rgba(255,255,255,0.05)',
                borderRadius: '16px',
                padding: '6px',
                overflowX: 'auto',
                WebkitOverflowScrolling: 'touch',
                scrollbarWidth: 'none',
                msOverflowStyle: 'none'
              }}
            >
              {[
                { id: 'basic' as const, label: '基本', icon: '📊', gradient: 'linear-gradient(135deg, #8b5cf6 0%, #a78bfa 100%)' },
                { id: 'insights' as const, label: 'インサイト', icon: '💡', gradient: 'linear-gradient(135deg, #0f766e 0%, #14b8a6 100%)' },
                { id: 'recommend' as const, label: 'おすすめ', icon: '🎯', gradient: 'linear-gradient(135deg, #ea580c 0%, #f97316 100%)' },
                { id: 'map' as const, label: 'マップ', icon: '🗺️', gradient: 'linear-gradient(135deg, #0284c7 0%, #0ea5e9 100%)' },
              ].map(tab => (
                <button
                  key={tab.id}
                  className="history-subtab-btn"
                  onClick={() => setReportSubTab(tab.id)}
                  style={{
                    flex: '0 0 auto',
                    minWidth: '80px',
                    padding: '10px 14px',
                    borderRadius: '12px',
                    border: 'none',
                    background: reportSubTab === tab.id ? tab.gradient : 'transparent',
                    color: reportSubTab === tab.id ? '#fff' : 'rgba(255,255,255,0.6)',
                    fontSize: '0.85rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    whiteSpace: 'nowrap',
                    WebkitTapHighlightColor: 'transparent'
                  }}
                >
                  <span style={{ marginRight: '4px' }}>{tab.icon}</span>
                  <span className="subtab-label">{tab.label}</span>
                </button>
              ))}
            </div>

            {statsLoading ? (
              <div style={{
                textAlign: 'center',
                padding: '60px',
                color: 'rgba(255,255,255,0.5)'
              }}>
                <div style={{ fontSize: '2rem', marginBottom: '16px' }}>🔄</div>
                読み込み中...
              </div>
            ) : !stats || stats.totalSearches === 0 ? (
              <div style={{
                textAlign: 'center',
                padding: '60px 20px'
              }}>
                <div style={{ fontSize: '4rem', marginBottom: '20px' }}>🍽️</div>
                <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '1.1rem', marginBottom: '20px' }}>
                  まだ検索履歴がありません
                </p>
                <a href="/gourmet" style={{
                  display: 'inline-block',
                  padding: '14px 32px',
                  background: 'linear-gradient(135deg, #8b5cf6 0%, #f472b6 100%)',
                  color: '#fff',
                  borderRadius: '30px',
                  textDecoration: 'none',
                  fontWeight: '600',
                  boxShadow: '0 4px 20px rgba(139, 92, 246, 0.4)'
                }}>
                  サーチを始める
                </a>
              </div>
            ) : (
              <>
                {/* ===== 基本レポートタブ ===== */}
                {reportSubTab === 'basic' && (
                  <>
                    {/* サマリーカード */}
                    <div style={{
                      background: 'linear-gradient(135deg, #8b5cf6 0%, #f472b6 100%)',
                  borderRadius: '24px',
                  padding: '32px',
                  position: 'relative',
                  overflow: 'hidden'
                }}>
                  <div style={{
                    position: 'absolute',
                    top: '-50%',
                    right: '-20%',
                    width: '300px',
                    height: '300px',
                    background: 'rgba(255,255,255,0.1)',
                    borderRadius: '50%'
                  }} />
                  
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                    gap: '24px',
                    position: 'relative'
                  }}>
                    <div>
                      <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem', marginBottom: '4px' }}>
                        総検索回数
                      </p>
                      <p style={{ color: '#fff', fontSize: '2.5rem', fontWeight: '800' }}>
                        {stats.totalSearches}
                        <span style={{ fontSize: '1rem', fontWeight: '400' }}>回</span>
                      </p>
                    </div>
                    <div>
                      <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem', marginBottom: '4px' }}>
                        今月
                      </p>
                      <p style={{ color: '#fff', fontSize: '2.5rem', fontWeight: '800' }}>
                        {stats.thisMonthSearches}
                        <span style={{ fontSize: '1rem', fontWeight: '400' }}>回</span>
                      </p>
                      {getGrowthRate() !== null && (
                        <p style={{
                          fontSize: '0.8rem',
                          color: getGrowthRate()! >= 0 ? '#22c55e' : '#f87171',
                          marginTop: '4px'
                        }}>
                          {getGrowthRate()! >= 0 ? '▲' : '▼'} {Math.abs(getGrowthRate()!).toFixed(0)}% vs 先月
                        </p>
                      )}
                    </div>
                    {getMainTimeSlot() && (
                      <div>
                        <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem', marginBottom: '4px' }}>
                          あなたは
                        </p>
                        <p style={{ color: '#fff', fontSize: '1.8rem', fontWeight: '800' }}>
                          {getMainTimeSlot()!.emoji} {getMainTimeSlot()!.name}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2カラムレイアウト */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                  gap: '20px'
                }}>
                  {/* トップ気分 */}
                  <ReportCard title="🔥 よく使う気分ワード">
                    {stats.topMoods.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {stats.topMoods.slice(0, 5).map((mood, i) => (
                          <div key={i} style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '12px'
                          }}>
                            <span style={{
                              width: '28px',
                              height: '28px',
                              borderRadius: '50%',
                              background: i === 0 
                                ? 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%)'
                                : i === 1 
                                  ? 'linear-gradient(135deg, #9ca3af 0%, #6b7280 100%)'
                                  : i === 2
                                    ? 'linear-gradient(135deg, #cd7f32 0%, #a0522d 100%)'
                                    : 'rgba(255,255,255,0.1)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '0.8rem',
                              fontWeight: '700',
                              color: '#fff'
                            }}>
                              {i + 1}
                            </span>
                            <span style={{
                              flex: 1,
                              color: '#fff',
                              fontSize: '1rem',
                              fontWeight: '500'
                            }}>
                              {mood.mood}
                            </span>
                            <span style={{
                              color: '#f472b6',
                              fontSize: '1rem',
                              fontWeight: '700'
                            }}>
                              {mood.count}回
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p style={{ color: 'rgba(255,255,255,0.4)' }}>データがありません</p>
                    )}
                  </ReportCard>

                  {/* 時間帯分布 */}
                  <ReportCard title="⏰ 時間帯パターン">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {Object.entries(stats.timeSlotStats).map(([slot, count]) => {
                        const total = Object.values(stats.timeSlotStats).reduce((a, b) => a + b, 0)
                        const percent = total > 0 ? (count / total) * 100 : 0
                        return (
                          <div key={slot}>
                            <div style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              marginBottom: '4px'
                            }}>
                              <span style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.9rem' }}>
                                {getTimeSlotEmoji(slot)} {getTimeSlotName(slot)}
                              </span>
                              <span style={{ color: '#f472b6', fontWeight: '600' }}>
                                {count}回
                              </span>
                            </div>
                            <div style={{
                              height: '8px',
                              background: 'rgba(255,255,255,0.1)',
                              borderRadius: '4px',
                              overflow: 'hidden'
                            }}>
                              <div style={{
                                height: '100%',
                                width: `${percent}%`,
                                background: 'linear-gradient(90deg, #8b5cf6 0%, #f472b6 100%)',
                                borderRadius: '4px',
                                transition: 'width 0.5s ease'
                              }} />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </ReportCard>

                  {/* 曜日分布 */}
                  <ReportCard title="📅 曜日パターン">
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-end',
                      height: '120px',
                      paddingTop: '20px'
                    }}>
                      {stats.weekdayStats.map((day, i) => {
                        const maxCount = Math.max(...stats.weekdayStats.map(d => d.count), 1)
                        const height = (day.count / maxCount) * 100
                        return (
                          <div key={i} style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '8px',
                            flex: 1
                          }}>
                            <span style={{
                              color: '#f472b6',
                              fontSize: '0.8rem',
                              fontWeight: '600'
                            }}>
                              {day.count > 0 ? day.count : ''}
                            </span>
                            <div style={{
                              width: '100%',
                              maxWidth: '32px',
                              height: `${Math.max(height, 5)}%`,
                              background: day.count > 0 
                                ? 'linear-gradient(180deg, #f472b6 0%, #8b5cf6 100%)'
                                : 'rgba(255,255,255,0.1)',
                              borderRadius: '4px 4px 0 0',
                              transition: 'height 0.5s ease'
                            }} />
                            <span style={{
                              color: i === 0 || i === 6 ? '#f472b6' : 'rgba(255,255,255,0.6)',
                              fontSize: '0.85rem',
                              fontWeight: '600'
                            }}>
                              {day.day}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </ReportCard>

                  {/* エリア */}
                  {stats.topAreas.length > 0 && (
                    <ReportCard title="📍 よく検索するエリア">
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {stats.topAreas.map((area, i) => (
                          <span key={i} style={{
                            background: i === 0 
                              ? 'linear-gradient(135deg, #8b5cf6 0%, #f472b6 100%)'
                              : 'rgba(255,255,255,0.1)',
                            color: '#fff',
                            padding: '8px 16px',
                            borderRadius: '20px',
                            fontSize: '0.9rem',
                            fontWeight: '500'
                          }}>
                            {area.area} ({area.count})
                          </span>
                        ))}
                      </div>
                    </ReportCard>
                  )}
                </div>

                {/* ヒートマップ */}
                <ReportCard title="🗓️ 行動ヒートマップ（曜日 × 時間帯）" gradient>
                  <HeatmapChart data={stats.hourlyHeatmap} />
                  <p style={{
                    color: 'rgba(255,255,255,0.4)',
                    fontSize: '0.75rem',
                    textAlign: 'center',
                    marginTop: '12px'
                  }}>
                    ※ 色が濃いほど検索頻度が高い時間帯です
                  </p>
                </ReportCard>

                {/* 月別トレンド */}
                {stats.monthlyTrend.some(m => m.count > 0) && (
                  <ReportCard title="📈 月別トレンド">
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-end',
                      height: '150px',
                      paddingTop: '20px'
                    }}>
                      {stats.monthlyTrend.map((month, i) => {
                        const maxCount = Math.max(...stats.monthlyTrend.map(m => m.count), 1)
                        const height = (month.count / maxCount) * 100
                        return (
                          <div key={i} style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '8px',
                            flex: 1
                          }}>
                            <span style={{
                              color: '#f472b6',
                              fontSize: '0.85rem',
                              fontWeight: '600'
                            }}>
                              {month.count > 0 ? month.count : ''}
                            </span>
                            <div style={{
                              width: '100%',
                              maxWidth: '48px',
                              height: `${Math.max(height, 5)}%`,
                              background: month.count > 0 
                                ? 'linear-gradient(180deg, #22c55e 0%, #16a34a 100%)'
                                : 'rgba(255,255,255,0.1)',
                              borderRadius: '4px 4px 0 0',
                              transition: 'height 0.5s ease'
                            }} />
                            <span style={{
                              color: 'rgba(255,255,255,0.6)',
                              fontSize: '0.8rem'
                            }}>
                              {formatMonth(month.month)}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </ReportCard>
                )}

                  </>
                )}

                {/* ===== インサイトタブ ===== */}
                {reportSubTab === 'insights' && (
                  <>
                    {/* 冒険度スコア */}
                {stats.adventureScore && (
                  <div style={{
                    background: 'linear-gradient(135deg, #0f766e 0%, #14b8a6 50%, #2dd4bf 100%)',
                    borderRadius: '24px',
                    padding: '28px',
                    position: 'relative',
                    overflow: 'hidden',
                    gridColumn: '1 / -1'
                  }}>
                    <div style={{
                      position: 'absolute',
                      top: '-30%',
                      right: '-10%',
                      width: '200px',
                      height: '200px',
                      background: 'rgba(255,255,255,0.1)',
                      borderRadius: '50%'
                    }} />
                    
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '16px',
                      marginBottom: '20px',
                      position: 'relative'
                    }}>
                      <div style={{
                        fontSize: '3.5rem',
                        lineHeight: 1
                      }}>
                        {stats.adventureScore.gourmetTypeEmoji}
                      </div>
                      <div>
                        <h3 style={{
                          color: '#fff',
                          fontSize: '1.4rem',
                          fontWeight: '700',
                          marginBottom: '4px'
                        }}>
                          あなたは「{stats.adventureScore.gourmetType}」
                        </h3>
                        <p style={{
                          color: 'rgba(255,255,255,0.8)',
                          fontSize: '0.95rem'
                        }}>
                          {stats.adventureScore.message}
                        </p>
                      </div>
                    </div>

                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                      gap: '16px',
                      position: 'relative'
                    }}>
                      {/* 冒険度スコア */}
                      <div style={{
                        background: 'rgba(255,255,255,0.15)',
                        borderRadius: '16px',
                        padding: '16px',
                        textAlign: 'center'
                      }}>
                        <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.8rem', marginBottom: '4px' }}>
                          冒険度スコア
                        </p>
                        <p style={{ color: '#fff', fontSize: '2.2rem', fontWeight: '800' }}>
                          {stats.adventureScore.score}
                          <span style={{ fontSize: '1rem' }}>点</span>
                        </p>
                        {stats.adventureScore.scoreChange !== 0 && (
                          <p style={{
                            color: stats.adventureScore.scoreChange > 0 ? '#86efac' : '#fca5a5',
                            fontSize: '0.85rem',
                            marginTop: '4px'
                          }}>
                            {stats.adventureScore.scoreChange > 0 ? '▲' : '▼'} 
                            {Math.abs(stats.adventureScore.scoreChange)}pt vs 先月
                          </p>
                        )}
                      </div>

                      {/* 新規店舗 */}
                      <div style={{
                        background: 'rgba(255,255,255,0.15)',
                        borderRadius: '16px',
                        padding: '16px',
                        textAlign: 'center'
                      }}>
                        <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.8rem', marginBottom: '4px' }}>
                          🏪 今月の新規店舗
                        </p>
                        <p style={{ color: '#fff', fontSize: '2rem', fontWeight: '700' }}>
                          {stats.adventureScore.newPlacesThisMonth}
                          <span style={{ fontSize: '0.9rem' }}>店</span>
                        </p>
                        <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.8rem' }}>
                          新規率 {stats.adventureScore.newPlaceRatio.toFixed(0)}%
                        </p>
                      </div>

                      {/* 新ジャンル */}
                      <div style={{
                        background: 'rgba(255,255,255,0.15)',
                        borderRadius: '16px',
                        padding: '16px',
                        textAlign: 'center'
                      }}>
                        <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.8rem', marginBottom: '4px' }}>
                          🍽️ 今月の新ジャンル
                        </p>
                        <p style={{ color: '#fff', fontSize: '2rem', fontWeight: '700' }}>
                          {stats.adventureScore.newGenresThisMonth}
                          <span style={{ fontSize: '0.9rem' }}>種</span>
                        </p>
                        <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.8rem' }}>
                          新規率 {stats.adventureScore.newGenreRatio.toFixed(0)}%
                        </p>
                      </div>

                      {/* 新エリア */}
                      <div style={{
                        background: 'rgba(255,255,255,0.15)',
                        borderRadius: '16px',
                        padding: '16px',
                        textAlign: 'center'
                      }}>
                        <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.8rem', marginBottom: '4px' }}>
                          📍 今月の新エリア
                        </p>
                        <p style={{ color: '#fff', fontSize: '2rem', fontWeight: '700' }}>
                          {stats.adventureScore.newAreasThisMonth}
                          <span style={{ fontSize: '0.9rem' }}>箇所</span>
                        </p>
                        <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.8rem' }}>
                          新規率 {stats.adventureScore.newAreaRatio.toFixed(0)}%
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* 食生活の偏り分析 */}
                {stats.biasAnalysis && (
                  <div style={{
                    gridColumn: '1 / -1',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                    gap: '20px'
                  }}>
                    {/* ジャンル分布 */}
                    <ReportCard title="🍽️ ジャンル分布" gradient>
                      <div style={{ marginBottom: '16px' }}>
                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: '12px'
                        }}>
                          <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem' }}>
                            多様性スコア
                          </span>
                          <span style={{
                            color: stats.biasAnalysis.diversityScore >= 70 ? '#22c55e' 
                              : stats.biasAnalysis.diversityScore >= 40 ? '#fbbf24' : '#f472b6',
                            fontSize: '1.2rem',
                            fontWeight: '700'
                          }}>
                            {stats.biasAnalysis.diversityScore}点
                          </span>
                        </div>
                        <div style={{
                          height: '8px',
                          background: 'rgba(255,255,255,0.1)',
                          borderRadius: '4px',
                          overflow: 'hidden'
                        }}>
                          <div style={{
                            height: '100%',
                            width: `${stats.biasAnalysis.diversityScore}%`,
                            background: stats.biasAnalysis.diversityScore >= 70 
                              ? 'linear-gradient(90deg, #22c55e 0%, #16a34a 100%)'
                              : stats.biasAnalysis.diversityScore >= 40 
                                ? 'linear-gradient(90deg, #fbbf24 0%, #f59e0b 100%)'
                                : 'linear-gradient(90deg, #f472b6 0%, #ec4899 100%)',
                            borderRadius: '4px',
                            transition: 'width 0.5s ease'
                          }} />
                        </div>
                      </div>

                      {/* ジャンル別バー */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {stats.biasAnalysis.genreDistribution.slice(0, 5).map((genre, i) => (
                          <div key={i}>
                            <div style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              marginBottom: '4px'
                            }}>
                              <span style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.85rem' }}>
                                {genre.genre}
                              </span>
                              <span style={{ color: '#f472b6', fontWeight: '600', fontSize: '0.85rem' }}>
                                {genre.ratio.toFixed(0)}%
                              </span>
                            </div>
                            <div style={{
                              height: '6px',
                              background: 'rgba(255,255,255,0.1)',
                              borderRadius: '3px',
                              overflow: 'hidden'
                            }}>
                              <div style={{
                                height: '100%',
                                width: `${genre.ratio}%`,
                                background: i === 0 
                                  ? 'linear-gradient(90deg, #f472b6 0%, #ec4899 100%)'
                                  : 'linear-gradient(90deg, #8b5cf6 0%, #a78bfa 100%)',
                                borderRadius: '3px',
                                transition: 'width 0.5s ease'
                              }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </ReportCard>

                    {/* 偏りメッセージ */}
                    <ReportCard title="💡 食生活の傾向">
                      <div style={{
                        background: 'rgba(244, 114, 182, 0.15)',
                        borderRadius: '12px',
                        padding: '16px',
                        marginBottom: '16px',
                        borderLeft: '4px solid #f472b6'
                      }}>
                        <p style={{
                          color: '#fff',
                          fontSize: '1.1rem',
                          fontWeight: '600',
                          lineHeight: '1.6'
                        }}>
                          {stats.biasAnalysis.biasMessage}
                        </p>
                      </div>

                      {stats.biasAnalysis.mostVisitedPlace && stats.biasAnalysis.mostVisitedCount > 1 && (
                        <div style={{
                          background: 'rgba(139, 92, 246, 0.15)',
                          borderRadius: '12px',
                          padding: '14px',
                          marginBottom: '16px'
                        }}>
                          <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.8rem', marginBottom: '4px' }}>
                            🏆 お気に入りのお店
                          </p>
                          <p style={{ color: '#fff', fontSize: '1rem', fontWeight: '600' }}>
                            {stats.biasAnalysis.mostVisitedPlace}
                          </p>
                          <p style={{ color: '#a78bfa', fontSize: '0.85rem', marginTop: '4px' }}>
                            {stats.biasAnalysis.mostVisitedCount}回訪問
                          </p>
                        </div>
                      )}

                      {stats.biasAnalysis.suggestions && stats.biasAnalysis.suggestions.length > 0 && (
                        <div>
                          <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.8rem', marginBottom: '8px' }}>
                            ✨ おすすめ
                          </p>
                          {stats.biasAnalysis.suggestions.map((suggestion, i) => (
                            <div key={i} style={{
                              color: 'rgba(255,255,255,0.8)',
                              fontSize: '0.9rem',
                              padding: '10px 14px',
                              background: 'rgba(255,255,255,0.05)',
                              borderRadius: '8px',
                              marginBottom: '8px'
                            }}>
                              {suggestion}
                            </div>
                          ))}
                        </div>
                      )}

                      {stats.biasAnalysis.repeatRatio > 0 && (
                        <div style={{
                          marginTop: '16px',
                          padding: '12px',
                          background: 'rgba(255,255,255,0.05)',
                          borderRadius: '8px'
                        }}>
                          <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                          }}>
                            <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem' }}>
                              🔄 リピート率
                            </span>
                            <span style={{ color: '#fbbf24', fontSize: '1rem', fontWeight: '600' }}>
                              {stats.biasAnalysis.repeatRatio.toFixed(0)}%
                            </span>
                          </div>
                        </div>
                      )}
                    </ReportCard>
                  </div>
                )}
                  </>
                )}

                {/* ===== おすすめタブ ===== */}
                {reportSubTab === 'recommend' && (
                  <>
                    {/* ヘッダー */}
                    <div style={{
                      background: 'linear-gradient(135deg, #ea580c 0%, #f97316 50%, #fb923c 100%)',
                      borderRadius: '24px',
                      padding: '28px',
                      position: 'relative',
                      overflow: 'hidden',
                      textAlign: 'center'
                    }}>
                      <div style={{
                        position: 'absolute',
                        top: '-30%',
                        right: '-10%',
                        width: '200px',
                        height: '200px',
                        background: 'rgba(255,255,255,0.1)',
                        borderRadius: '50%'
                      }} />
                      <h2 style={{
                        color: '#fff',
                        fontSize: '1.6rem',
                        fontWeight: '700',
                        marginBottom: '8px',
                        position: 'relative'
                      }}>
                        🎯 あなたへのおすすめ
                      </h2>
                      <p style={{
                        color: 'rgba(255,255,255,0.8)',
                        fontSize: '0.95rem',
                        position: 'relative'
                      }}>
                        履歴からパーソナライズされた提案
                      </p>
                    </div>

                    {stats.recommendations && (
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                        gap: '20px'
                      }}>
                        {/* パーソナライズされた提案 */}
                        {stats.recommendations.personalizedTips.length > 0 && (
                          <ReportCard title="✨ あなた向けの提案">
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                              {stats.recommendations.personalizedTips.map((tip, i) => (
                                <div key={i} style={{
                                  background: 'rgba(255,255,255,0.05)',
                                  borderRadius: '14px',
                                  padding: '16px',
                                  border: '1px solid rgba(255,255,255,0.1)'
                                }}>
                                  <div style={{
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    gap: '12px'
                                  }}>
                                    <span style={{ fontSize: '1.8rem' }}>{tip.icon}</span>
                                    <div style={{ flex: 1 }}>
                                      <h4 style={{
                                        color: '#fff',
                                        fontSize: '1rem',
                                        fontWeight: '600',
                                        marginBottom: '6px'
                                      }}>
                                        {tip.title}
                                      </h4>
                                      <p style={{
                                        color: 'rgba(255,255,255,0.7)',
                                        fontSize: '0.9rem',
                                        lineHeight: '1.5',
                                        marginBottom: '8px'
                                      }}>
                                        {tip.description}
                                      </p>
                                      <span style={{
                                        display: 'inline-block',
                                        background: 'rgba(249, 115, 22, 0.2)',
                                        color: '#fb923c',
                                        padding: '4px 10px',
                                        borderRadius: '20px',
                                        fontSize: '0.75rem',
                                        fontWeight: '500'
                                      }}>
                                        💡 {tip.reason}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </ReportCard>
                        )}

                        {/* 気分転換の提案 */}
                        {stats.recommendations.contrastSuggestions.length > 0 && (
                          <ReportCard title="🔄 気分転換にいかが？">
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                              {stats.recommendations.contrastSuggestions.map((contrast, i) => (
                                <div key={i} style={{
                                  background: 'linear-gradient(135deg, rgba(249, 115, 22, 0.15) 0%, rgba(234, 88, 12, 0.1) 100%)',
                                  borderRadius: '14px',
                                  padding: '16px',
                                  borderLeft: '4px solid #f97316'
                                }}>
                                  <p style={{
                                    color: 'rgba(255,255,255,0.6)',
                                    fontSize: '0.8rem',
                                    marginBottom: '6px'
                                  }}>
                                    📊 最近の傾向: {contrast.currentTrend}
                                  </p>
                                  <p style={{
                                    color: '#fff',
                                    fontSize: '1.1rem',
                                    fontWeight: '600',
                                    marginBottom: '6px'
                                  }}>
                                    {contrast.suggestion}
                                  </p>
                                  <p style={{
                                    color: 'rgba(255,255,255,0.6)',
                                    fontSize: '0.85rem'
                                  }}>
                                    {contrast.reason}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </ReportCard>
                        )}

                        {/* 未開拓ジャンル */}
                        {stats.recommendations.unexploredGenres.length > 0 && (
                          <ReportCard title="🆕 未開拓ジャンルに挑戦！" gradient>
                            <p style={{
                              color: 'rgba(255,255,255,0.7)',
                              fontSize: '0.85rem',
                              marginBottom: '16px'
                            }}>
                              まだ試していないジャンルをおすすめします
                            </p>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                              {stats.recommendations.unexploredGenres.map((genre, i) => (
                                <div key={i} style={{
                                  background: 'rgba(255,255,255,0.08)',
                                  borderRadius: '14px',
                                  padding: '16px',
                                  border: '1px solid rgba(255,255,255,0.1)'
                                }}>
                                  <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    marginBottom: '10px'
                                  }}>
                                    <span style={{
                                      background: 'linear-gradient(135deg, #ea580c 0%, #f97316 100%)',
                                      color: '#fff',
                                      padding: '6px 14px',
                                      borderRadius: '20px',
                                      fontSize: '0.95rem',
                                      fontWeight: '600'
                                    }}>
                                      {genre.genre}
                                    </span>
                                    <span style={{
                                      color: 'rgba(255,255,255,0.5)',
                                      fontSize: '0.75rem'
                                    }}>
                                      NEW
                                    </span>
                                  </div>
                                  
                                  {genre.relatedGenres.length > 0 && (
                                    <p style={{
                                      color: 'rgba(255,255,255,0.6)',
                                      fontSize: '0.8rem',
                                      marginBottom: '8px'
                                    }}>
                                      🔗 関連: {genre.relatedGenres.join('、')}
                                    </p>
                                  )}
                                  
                                  <p style={{
                                    color: '#fb923c',
                                    fontSize: '0.85rem',
                                    marginBottom: '8px'
                                  }}>
                                    👉 {genre.entryPoint}
                                  </p>
                                  
                                  <p style={{
                                    color: 'rgba(255,255,255,0.7)',
                                    fontSize: '0.85rem',
                                    lineHeight: '1.5'
                                  }}>
                                    {genre.reason}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </ReportCard>
                        )}
                      </div>
                    )}

                    {(!stats.recommendations || 
                      (stats.recommendations.personalizedTips.length === 0 && 
                       stats.recommendations.contrastSuggestions.length === 0 &&
                       stats.recommendations.unexploredGenres.length === 0)) && (
                      <div style={{
                        textAlign: 'center',
                        padding: '60px 20px',
                        color: 'rgba(255,255,255,0.5)'
                      }}>
                        <div style={{ fontSize: '3rem', marginBottom: '16px' }}>🔍</div>
                        <p>もう少し検索履歴が溜まると、パーソナライズされた提案ができます</p>
                      </div>
                    )}
                  </>
                )}

                {/* ===== マップタブ ===== */}
                {reportSubTab === 'map' && (
                  <>
                    {/* ヘッダー */}
                    <div style={{
                      background: 'linear-gradient(135deg, #0284c7 0%, #0ea5e9 50%, #38bdf8 100%)',
                      borderRadius: '24px',
                      padding: '28px',
                      position: 'relative',
                      overflow: 'hidden',
                      textAlign: 'center'
                    }}>
                      <div style={{
                        position: 'absolute',
                        top: '-30%',
                        right: '-10%',
                        width: '200px',
                        height: '200px',
                        background: 'rgba(255,255,255,0.1)',
                        borderRadius: '50%'
                      }} />
                      <h2 style={{
                        color: '#fff',
                        fontSize: '1.6rem',
                        fontWeight: '700',
                        marginBottom: '8px',
                        position: 'relative'
                      }}>
                        🗺️ マイグルメマップ
                      </h2>
                      <p style={{
                        color: 'rgba(255,255,255,0.8)',
                        fontSize: '0.95rem',
                        position: 'relative'
                      }}>
                        あなたが検索した場所を地図で見る
                      </p>
                    </div>

                    {mapLoading ? (
                      <div style={{
                        textAlign: 'center',
                        padding: '60px',
                        color: 'rgba(255,255,255,0.5)'
                      }}>
                        <div style={{ fontSize: '2rem', marginBottom: '16px' }}>🔄</div>
                        マップデータを読み込み中...
                      </div>
                    ) : mapData && mapData.markers.length > 0 ? (
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 300px',
                        gap: '20px'
                      }}>
                        {/* 地図エリア */}
                        <div style={{
                          background: 'rgba(30, 30, 46, 0.8)',
                          borderRadius: '20px',
                          padding: '20px',
                          border: '1px solid rgba(139, 92, 246, 0.2)',
                          minHeight: '500px'
                        }}>
                          {/* Google Mapsの代わりにシンプルなリスト表示 */}
                          <div style={{
                            background: 'linear-gradient(135deg, #1e3a5f 0%, #0f172a 100%)',
                            borderRadius: '16px',
                            padding: '20px',
                            height: '100%',
                            overflowY: 'auto'
                          }}>
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '8px',
                              marginBottom: '20px',
                              padding: '12px',
                              background: 'rgba(255,255,255,0.05)',
                              borderRadius: '12px'
                            }}>
                              <span style={{ fontSize: '1.5rem' }}>📍</span>
                              <span style={{ color: '#fff', fontSize: '1rem' }}>
                                {mapData.totalPlaces}件の場所を記録
                              </span>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                              {mapData.markers.map((marker, i) => (
                                <div
                                  key={marker.placeId + i}
                                  style={{
                                    background: 'rgba(255,255,255,0.05)',
                                    borderRadius: '12px',
                                    padding: '14px',
                                    border: '1px solid rgba(255,255,255,0.1)',
                                    transition: 'all 0.2s'
                                  }}
                                >
                                  <div style={{
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    gap: '12px'
                                  }}>
                                    <div style={{
                                      width: '36px',
                                      height: '36px',
                                      borderRadius: '50%',
                                      background: getGenreColor(marker.genreRaw),
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontSize: '1rem',
                                      flexShrink: 0
                                    }}>
                                      {getGenreEmoji(marker.genreRaw)}
                                    </div>
                                    <div style={{ flex: 1 }}>
                                      <h4 style={{
                                        color: '#fff',
                                        fontSize: '0.95rem',
                                        fontWeight: '600',
                                        marginBottom: '4px'
                                      }}>
                                        {marker.placeName}
                                      </h4>
                                      <p style={{
                                        color: 'rgba(255,255,255,0.5)',
                                        fontSize: '0.8rem',
                                        marginBottom: '6px'
                                      }}>
                                        {marker.genre} • {marker.placeAddress?.split(',')[0] || ''}
                                      </p>
                                      <div style={{
                                        display: 'flex',
                                        gap: '12px',
                                        fontSize: '0.75rem'
                                      }}>
                                        {marker.visitCount > 1 && (
                                          <span style={{ color: '#38bdf8' }}>
                                            🔄 {marker.visitCount}回検索
                                          </span>
                                        )}
                                        {marker.rating && (
                                          <span style={{ color: '#fbbf24' }}>
                                            ★ {marker.rating.toFixed(1)}
                                          </span>
                                        )}
                                        <span style={{ color: 'rgba(255,255,255,0.4)' }}>
                                          {marker.lastVisit}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* サイドバー */}
                        <div style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '16px'
                        }}>
                          {/* 統計 */}
                          <div style={{
                            background: 'rgba(30, 30, 46, 0.8)',
                            borderRadius: '16px',
                            padding: '20px',
                            border: '1px solid rgba(139, 92, 246, 0.2)'
                          }}>
                            <h3 style={{
                              color: 'rgba(255,255,255,0.7)',
                              fontSize: '0.8rem',
                              textTransform: 'uppercase',
                              letterSpacing: '1px',
                              marginBottom: '16px'
                            }}>
                              📊 統計
                            </h3>
                            <div style={{
                              display: 'grid',
                              gridTemplateColumns: '1fr 1fr',
                              gap: '12px'
                            }}>
                              <div style={{
                                background: 'rgba(255,255,255,0.05)',
                                borderRadius: '12px',
                                padding: '14px',
                                textAlign: 'center'
                              }}>
                                <p style={{ color: '#38bdf8', fontSize: '1.5rem', fontWeight: '700' }}>
                                  {mapData.totalPlaces}
                                </p>
                                <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.75rem' }}>
                                  場所
                                </p>
                              </div>
                              <div style={{
                                background: 'rgba(255,255,255,0.05)',
                                borderRadius: '12px',
                                padding: '14px',
                                textAlign: 'center'
                              }}>
                                <p style={{ color: '#a78bfa', fontSize: '1.5rem', fontWeight: '700' }}>
                                  {mapData.totalAreas}
                                </p>
                                <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.75rem' }}>
                                  エリア
                                </p>
                              </div>
                            </div>
                          </div>

                          {/* ジャンル別 */}
                          {mapData.genreBreakdown.length > 0 && (
                            <div style={{
                              background: 'rgba(30, 30, 46, 0.8)',
                              borderRadius: '16px',
                              padding: '20px',
                              border: '1px solid rgba(139, 92, 246, 0.2)'
                            }}>
                              <h3 style={{
                                color: 'rgba(255,255,255,0.7)',
                                fontSize: '0.8rem',
                                textTransform: 'uppercase',
                                letterSpacing: '1px',
                                marginBottom: '16px'
                              }}>
                                🍽️ ジャンル別
                              </h3>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                {mapData.genreBreakdown.slice(0, 6).map((genre, i) => (
                                  <div key={i} style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '10px'
                                  }}>
                                    <div style={{
                                      width: '12px',
                                      height: '12px',
                                      borderRadius: '50%',
                                      background: genre.color,
                                      flexShrink: 0
                                    }} />
                                    <span style={{
                                      flex: 1,
                                      color: 'rgba(255,255,255,0.8)',
                                      fontSize: '0.85rem'
                                    }}>
                                      {genre.genre}
                                    </span>
                                    <span style={{
                                      color: '#38bdf8',
                                      fontSize: '0.85rem',
                                      fontWeight: '600'
                                    }}>
                                      {genre.count}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* エリア別 */}
                          {mapData.areaHeatmap.length > 0 && (
                            <div style={{
                              background: 'rgba(30, 30, 46, 0.8)',
                              borderRadius: '16px',
                              padding: '20px',
                              border: '1px solid rgba(139, 92, 246, 0.2)'
                            }}>
                              <h3 style={{
                                color: 'rgba(255,255,255,0.7)',
                                fontSize: '0.8rem',
                                textTransform: 'uppercase',
                                letterSpacing: '1px',
                                marginBottom: '16px'
                              }}>
                                📍 エリア別
                              </h3>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                {mapData.areaHeatmap.slice(0, 8).map((area, i) => (
                                  <span key={i} style={{
                                    background: `rgba(56, 189, 248, ${0.2 + area.intensity * 0.6})`,
                                    color: '#fff',
                                    padding: '6px 12px',
                                    borderRadius: '20px',
                                    fontSize: '0.8rem',
                                    fontWeight: '500'
                                  }}>
                                    {area.area} ({area.count})
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div style={{
                        textAlign: 'center',
                        padding: '60px 20px',
                        color: 'rgba(255,255,255,0.5)'
                      }}>
                        <div style={{ fontSize: '3rem', marginBottom: '16px' }}>🗺️</div>
                        <p>位置情報付きの検索結果がありません</p>
                        <p style={{ fontSize: '0.85rem', marginTop: '8px' }}>
                          検索を行うと、ここに場所が記録されます
                        </p>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        )}

        {/* 履歴タブ */}
        {activeTab === 'history' && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: selectedHistory ? '1fr 1fr' : '1fr',
            gap: '24px'
          }}>
            <div style={{
              background: 'rgba(30, 30, 46, 0.8)',
              borderRadius: '20px',
              padding: '20px',
              border: '1px solid rgba(139, 92, 246, 0.2)'
            }}>
              <h2 style={{
                color: '#fff',
                fontSize: '1.1rem',
                fontWeight: '600',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <span>検索履歴 ({totalCount}件)</span>
              </h2>

              {loading ? (
                <div style={{
                  textAlign: 'center',
                  padding: '40px',
                  color: 'rgba(255,255,255,0.5)'
                }}>
                  読み込み中...
                </div>
              ) : error ? (
                <div style={{
                  textAlign: 'center',
                  padding: '40px',
                  color: '#f87171'
                }}>
                  {error}
                </div>
              ) : histories.length === 0 ? (
                <div style={{
                  textAlign: 'center',
                  padding: '60px 20px'
                }}>
                  <p style={{ fontSize: '3rem', marginBottom: '16px' }}>🍽️</p>
                  <p style={{ color: 'rgba(255,255,255,0.6)' }}>まだ検索履歴がありません</p>
                  <a href="/gourmet" style={{
                    display: 'inline-block',
                    marginTop: '16px',
                    padding: '12px 24px',
                    background: 'linear-gradient(135deg, #8b5cf6 0%, #f472b6 100%)',
                    color: '#fff',
                    borderRadius: '30px',
                    textDecoration: 'none',
                    fontWeight: '600'
                  }}>
                    サーチを始める
                  </a>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {histories.map(history => (
                    <div
                      key={history.id}
                      style={{
                        background: selectedHistory?.id === history.id 
                          ? 'rgba(139, 92, 246, 0.2)' 
                          : 'rgba(255,255,255,0.05)',
                        borderRadius: '12px',
                        padding: '16px',
                        border: selectedHistory?.id === history.id 
                          ? '2px solid #8b5cf6' 
                          : '1px solid rgba(255,255,255,0.1)',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        position: 'relative'
                      }}
                      onClick={() => fetchDetail(history.id)}
                    >
                      {/* 削除ボタン */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          setDeleteConfirm(history.id)
                        }}
                        style={{
                          position: 'absolute',
                          top: '12px',
                          right: '12px',
                          background: 'rgba(239, 68, 68, 0.2)',
                          border: 'none',
                          borderRadius: '6px',
                          padding: '6px 10px',
                          color: '#f87171',
                          fontSize: '0.8rem',
                          cursor: 'pointer'
                        }}
                      >
                        削除
                      </button>

                      {/* 削除確認 */}
                      {deleteConfirm === history.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            background: 'rgba(0,0,0,0.95)',
                            borderRadius: '12px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '16px',
                            zIndex: 10
                          }}
                        >
                          <p style={{ color: '#fff', fontSize: '0.95rem' }}>
                            この履歴を削除しますか？
                          </p>
                          <div style={{ display: 'flex', gap: '12px' }}>
                            <button
                              onClick={() => deleteHistory(history.id)}
                              style={{
                                padding: '8px 20px',
                                borderRadius: '6px',
                                border: 'none',
                                background: '#ef4444',
                                color: '#fff',
                                fontWeight: '600',
                                cursor: 'pointer'
                              }}
                            >
                              削除
                            </button>
                            <button
                              onClick={() => setDeleteConfirm(null)}
                              style={{
                                padding: '8px 20px',
                                borderRadius: '6px',
                                border: '1px solid rgba(255,255,255,0.3)',
                                background: 'transparent',
                                color: '#fff',
                                fontWeight: '600',
                                cursor: 'pointer'
                              }}
                            >
                              キャンセル
                            </button>
                          </div>
                        </div>
                      )}

                      {/* 気分パス */}
                      <div style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '6px',
                        marginBottom: '10px',
                        paddingRight: '60px'
                      }}>
                        {history.moodPath.map((word, i) => (
                          <span key={i} style={{
                            background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                            color: '#fff',
                            padding: '4px 10px',
                            borderRadius: '12px',
                            fontSize: '0.85rem',
                            fontWeight: '500'
                          }}>
                            {word}
                          </span>
                        ))}
                        {history.freewords?.map((word, i) => (
                          <span key={`fw-${i}`} style={{
                            background: 'rgba(139, 92, 246, 0.5)',
                            color: '#fff',
                            padding: '4px 10px',
                            borderRadius: '12px',
                            fontSize: '0.85rem',
                            fontWeight: '500'
                          }}>
                            {word}
                          </span>
                        ))}
                      </div>

                      {/* 日時と結果数 */}
                      <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        color: 'rgba(255,255,255,0.5)',
                        fontSize: '0.85rem'
                      }}>
                        <span>{formatDate(history.createdAt)}</span>
                        <span>{history.resultCount}件の結果</span>
                      </div>

                      {history.address && (
                        <p style={{
                          color: 'rgba(255,255,255,0.4)',
                          fontSize: '0.8rem',
                          marginTop: '6px'
                        }}>
                          📍 {history.address}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 詳細表示 */}
            {selectedHistory && (
              <div style={{
                background: 'rgba(30, 30, 46, 0.8)',
                borderRadius: '20px',
                padding: '24px',
                border: '1px solid rgba(139, 92, 246, 0.2)',
                position: 'sticky',
                top: '20px',
                maxHeight: 'calc(100vh - 40px)',
                overflowY: 'auto'
              }}>
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '20px'
                }}>
                  <h2 style={{
                    color: '#fff',
                    fontSize: '1.2rem',
                    fontWeight: '600'
                  }}>
                    検索詳細
                  </h2>
                  <button
                    onClick={() => setSelectedHistory(null)}
                    style={{
                      background: 'rgba(255,255,255,0.1)',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '8px 12px',
                      color: 'rgba(255,255,255,0.7)',
                      cursor: 'pointer'
                    }}
                  >
                    ✕ 閉じる
                  </button>
                </div>

                {detailLoading ? (
                  <div style={{
                    textAlign: 'center',
                    padding: '40px',
                    color: 'rgba(255,255,255,0.5)'
                  }}>
                    読み込み中...
                  </div>
                ) : (
                  <>
                    <div style={{
                      background: 'rgba(255,255,255,0.05)',
                      borderRadius: '12px',
                      padding: '16px',
                      marginBottom: '20px'
                    }}>
                      <p style={{
                        color: 'rgba(255,255,255,0.5)',
                        fontSize: '0.85rem',
                        marginBottom: '8px'
                      }}>
                        検索した気分
                      </p>
                      <p style={{
                        color: '#fff',
                        fontSize: '1rem',
                        fontWeight: '500'
                      }}>
                        {formatMoodPath(selectedHistory.moodPath, selectedHistory.freewords || [])}
                      </p>
                      
                      {selectedHistory.address && (
                        <>
                          <p style={{
                            color: 'rgba(255,255,255,0.5)',
                            fontSize: '0.85rem',
                            marginTop: '12px',
                            marginBottom: '4px'
                          }}>
                            検索場所
                          </p>
                          <p style={{ color: '#fff', fontSize: '0.95rem' }}>
                            📍 {selectedHistory.address}
                          </p>
                        </>
                      )}
                      
                      <p style={{
                        color: 'rgba(255,255,255,0.4)',
                        fontSize: '0.8rem',
                        marginTop: '12px'
                      }}>
                        {formatDate(selectedHistory.createdAt)}
                      </p>
                    </div>

                    <h3 style={{
                      color: '#fff',
                      fontSize: '1rem',
                      fontWeight: '600',
                      marginBottom: '12px'
                    }}>
                      おすすめされた店舗 ({selectedHistory.places?.length || 0}件)
                    </h3>

                    {selectedHistory.places && selectedHistory.places.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {selectedHistory.places.map((place, index) => (
                          <div
                            key={place.id}
                            style={{
                              background: 'rgba(255,255,255,0.05)',
                              borderRadius: '10px',
                              padding: '14px',
                              border: '1px solid rgba(255,255,255,0.1)'
                            }}
                          >
                            <div style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: '10px'
                            }}>
                              <span style={{
                                background: 'linear-gradient(135deg, #8b5cf6 0%, #f472b6 100%)',
                                color: '#fff',
                                width: '24px',
                                height: '24px',
                                borderRadius: '50%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '0.8rem',
                                fontWeight: '700',
                                flexShrink: 0
                              }}>
                                {index + 1}
                              </span>
                              <div style={{ flex: 1 }}>
                                <h4 style={{
                                  color: '#fff',
                                  fontSize: '0.95rem',
                                  fontWeight: '600',
                                  marginBottom: '4px'
                                }}>
                                  {place.placeName}
                                </h4>
                                
                                {place.placeRating && (
                                  <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    marginBottom: '6px'
                                  }}>
                                    <span style={{ color: '#f59e0b' }}>★</span>
                                    <span style={{ color: '#fff', fontSize: '0.85rem' }}>
                                      {place.placeRating.toFixed(1)}
                                    </span>
                                    {place.placeReviewCount && (
                                      <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.8rem' }}>
                                        ({place.placeReviewCount}件)
                                      </span>
                                    )}
                                  </div>
                                )}

                                {place.aiReason && (
                                  <p style={{
                                    color: 'rgba(255,255,255,0.7)',
                                    fontSize: '0.85rem',
                                    lineHeight: '1.5',
                                    marginTop: '8px',
                                    padding: '8px',
                                    background: 'rgba(139, 92, 246, 0.1)',
                                    borderRadius: '6px',
                                    borderLeft: '3px solid #8b5cf6'
                                  }}>
                                    💡 {place.aiReason}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p style={{
                        color: 'rgba(255,255,255,0.4)',
                        textAlign: 'center',
                        padding: '20px'
                      }}>
                        店舗情報がありません
                      </p>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* AI分析タブ */}
        {activeTab === 'analysis' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* 分析ボタン */}
            <div style={{
              background: 'linear-gradient(135deg, #1e1e2e 0%, #2d1b4e 100%)',
              borderRadius: '20px',
              padding: '32px',
              textAlign: 'center',
              border: '1px solid rgba(139, 92, 246, 0.3)'
            }}>
              <h2 style={{
                color: '#fff',
                fontSize: '1.5rem',
                fontWeight: '700',
                marginBottom: '12px'
              }}>
                🧠 AI嗜好分析
              </h2>
              <p style={{
                color: 'rgba(255,255,255,0.6)',
                marginBottom: '24px'
              }}>
                検索履歴からあなたの食の好みをAIが分析します
              </p>
              <button
                onClick={runAnalysis}
                disabled={analyzing || totalCount < 3}
                style={{
                  padding: '14px 40px',
                  borderRadius: '30px',
                  border: 'none',
                  background: analyzing || totalCount < 3 
                    ? 'rgba(255,255,255,0.1)'
                    : 'linear-gradient(135deg, #8b5cf6 0%, #f472b6 100%)',
                  color: analyzing || totalCount < 3 ? 'rgba(255,255,255,0.4)' : '#fff',
                  fontWeight: '600',
                  fontSize: '1rem',
                  cursor: analyzing || totalCount < 3 ? 'not-allowed' : 'pointer',
                  boxShadow: analyzing || totalCount < 3 ? 'none' : '0 4px 20px rgba(139, 92, 246, 0.4)',
                  transition: 'all 0.3s'
                }}
              >
                {analyzing ? '🔄 分析中...' : '履歴を分析する'}
              </button>
              {totalCount < 3 && (
                <p style={{
                  color: '#f472b6',
                  fontSize: '0.85rem',
                  marginTop: '12px'
                }}>
                  ※ 分析には最低3件の検索履歴が必要です（現在: {totalCount}件）
                </p>
              )}
            </div>

            {/* 分析結果 */}
            {preference?.analyzed && preference.preference && (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: '20px'
              }}>
                {/* サマリー */}
                <ReportCard title="📝 あなたの食の傾向" gradient>
                  <p style={{
                    color: '#fff',
                    fontSize: '1rem',
                    lineHeight: '1.8'
                  }}>
                    {preference.preference.preferenceSummary}
                  </p>
                </ReportCard>

                {/* レーダーチャート */}
                {preference.preference.tasteScores && (
                  <ReportCard title="📊 味覚プロファイル">
                    <div style={{ display: 'flex', justifyContent: 'center' }}>
                      <RadarChart scores={preference.preference.tasteScores} />
                    </div>
                  </ReportCard>
                )}

                {/* 好きなジャンル */}
                {preference.preference.favoriteCuisines && preference.preference.favoriteCuisines.length > 0 && (
                  <ReportCard title="🍽️ 好きなジャンル">
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {preference.preference.favoriteCuisines.map((cuisine, i) => (
                        <span key={i} style={{
                          background: 'linear-gradient(135deg, #8b5cf6 0%, #f472b6 100%)',
                          color: '#fff',
                          padding: '8px 16px',
                          borderRadius: '20px',
                          fontSize: '0.9rem',
                          fontWeight: '500'
                        }}>
                          {cuisine}
                        </span>
                      ))}
                    </div>
                  </ReportCard>
                )}

                {/* よく選ぶ気分 */}
                {preference.preference.favoriteMoods && preference.preference.favoriteMoods.length > 0 && (
                  <ReportCard title="💭 よく選ぶ気分">
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {preference.preference.favoriteMoods.map((mood, i) => (
                        <span key={i} style={{
                          background: '#f59e0b',
                          color: '#fff',
                          padding: '8px 16px',
                          borderRadius: '20px',
                          fontSize: '0.9rem',
                          fontWeight: '500'
                        }}>
                          {mood}
                        </span>
                      ))}
                    </div>
                  </ReportCard>
                )}

                {/* インサイト */}
                {preference.preference.insights && preference.preference.insights.length > 0 && (
                  <ReportCard title="💡 発見された傾向">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {preference.preference.insights.map((insight, i) => (
                        <div key={i} style={{
                          color: 'rgba(255,255,255,0.8)',
                          fontSize: '0.9rem',
                          padding: '12px 16px',
                          background: 'rgba(139, 92, 246, 0.15)',
                          borderRadius: '8px',
                          borderLeft: '3px solid #8b5cf6'
                        }}>
                          {insight}
                        </div>
                      ))}
                    </div>
                  </ReportCard>
                )}

                {/* おすすめ */}
                {preference.preference.recommendations && preference.preference.recommendations.length > 0 && (
                  <ReportCard title="✨ おすすめポイント">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {preference.preference.recommendations.map((rec, i) => (
                        <div key={i} style={{
                          color: 'rgba(255,255,255,0.8)',
                          fontSize: '0.9rem',
                          padding: '12px 16px',
                          background: 'rgba(245, 158, 11, 0.15)',
                          borderRadius: '8px',
                          borderLeft: '3px solid #f59e0b'
                        }}>
                          {rec}
                        </div>
                      ))}
                    </div>
                  </ReportCard>
                )}

                <div style={{
                  gridColumn: '1 / -1',
                  textAlign: 'center',
                  padding: '16px',
                  color: 'rgba(255,255,255,0.4)',
                  fontSize: '0.85rem'
                }}>
                  最終分析: {preference.preference.lastAnalyzedAt 
                    ? formatDate(preference.preference.lastAnalyzedAt)
                    : '未分析'
                  }（{preference.preference.analysisCount}件の履歴を元に分析）
                </div>
              </div>
            )}

            {!preference?.analyzed && totalCount >= 3 && (
              <div style={{
                textAlign: 'center',
                padding: '40px',
                color: 'rgba(255,255,255,0.5)'
              }}>
                <p>「履歴を分析する」ボタンを押すと、AIがあなたの食の好みを分析します</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 分析結果モーダル */}
      {showAnalysisModal && analysisResult && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.9)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '20px'
          }}
          onClick={() => setShowAnalysisModal(false)}
        >
          <div
            style={{
              background: 'linear-gradient(135deg, #1e1e2e 0%, #2d1b4e 100%)',
              borderRadius: '24px',
              padding: '40px',
              maxWidth: '500px',
              width: '100%',
              maxHeight: '80vh',
              overflowY: 'auto',
              border: '1px solid rgba(139, 92, 246, 0.3)',
              boxShadow: '0 20px 60px rgba(0,0,0,0.5)'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ textAlign: 'center', marginBottom: '24px' }}>
              <div style={{ fontSize: '4rem', marginBottom: '16px' }}>🎉</div>
              <h2 style={{
                color: '#fff',
                fontSize: '1.8rem',
                fontWeight: '700'
              }}>
                分析完了！
              </h2>
            </div>

            <p style={{
              color: 'rgba(255,255,255,0.8)',
              fontSize: '1rem',
              lineHeight: '1.8',
              marginBottom: '24px',
              textAlign: 'center'
            }}>
              {analysisResult.preference.preferenceSummary}
            </p>

            {analysisResult.tasteScores && (
              <div style={{
                display: 'flex',
                justifyContent: 'center',
                marginBottom: '24px'
              }}>
                <RadarChart scores={analysisResult.tasteScores} />
              </div>
            )}

            <button
              onClick={() => setShowAnalysisModal(false)}
              style={{
                width: '100%',
                padding: '16px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #8b5cf6 0%, #f472b6 100%)',
                color: '#fff',
                fontSize: '1rem',
                fontWeight: '600',
                cursor: 'pointer',
                boxShadow: '0 4px 20px rgba(139, 92, 246, 0.4)'
              }}
            >
              閉じる
            </button>
          </div>
        </div>
      )}

      {/* モバイル対応スタイル */}
      <style jsx global>{`
        /* history ページ用のモバイル対応 */
        
        /* サブタブのスクロールバー非表示 */
        .history-subtabs::-webkit-scrollbar {
          display: none;
        }
        
        /* タブレット用 */
        @media (max-width: 1024px) {
          .history-page-content {
            padding: 0 16px !important;
          }
        }
        
        /* スマホ用 */
        @media (max-width: 768px) {
          /* ヘッダー */
          .history-page header h1 {
            font-size: 1.6rem !important;
          }
          
          /* タブボタン */
          .history-tabs {
            flex-wrap: nowrap !important;
            gap: 6px !important;
            padding: 0 12px 16px !important;
            justify-content: center !important;
          }
          
          .history-tab-btn {
            padding: 10px 14px !important;
            font-size: 0.8rem !important;
            flex: 0 0 auto !important;
            min-width: auto !important;
          }
          
          /* サブタブ - 横スクロール可能に */
          .history-subtabs {
            gap: 4px !important;
            padding: 4px !important;
            justify-content: flex-start !important;
            margin: 0 -12px !important;
            padding-left: 12px !important;
            padding-right: 12px !important;
          }
          
          .history-subtab-btn {
            padding: 10px 12px !important;
            font-size: 0.8rem !important;
            min-width: 70px !important;
          }
          
          .subtab-label {
            display: inline !important;
          }
          
          /* カード */
          .history-report-card {
            padding: 16px !important;
            border-radius: 14px !important;
          }
          
          /* グリッド */
          .history-grid {
            grid-template-columns: 1fr !important;
            gap: 12px !important;
          }
          
          /* 統計数値 */
          .history-stat-value {
            font-size: 2rem !important;
          }
          
          /* 履歴リスト */
          .history-list-item {
            padding: 14px !important;
          }
          
          /* 詳細パネル */
          .history-detail-panel {
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            right: 0 !important;
            bottom: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            border-radius: 0 !important;
            z-index: 1000 !important;
          }
          
          /* モーダル */
          .history-modal {
            padding: 12px !important;
          }
          
          .history-modal-content {
            padding: 24px !important;
            max-height: 90vh !important;
          }
          
          /* SVGチャート */
          .history-chart svg {
            max-width: 100% !important;
            height: auto !important;
          }
          
          /* ボタン */
          .history-action-btn {
            padding: 12px 20px !important;
            font-size: 0.9rem !important;
            width: 100% !important;
          }
        }
        
        /* 小さいスマホ用 */
        @media (max-width: 480px) {
          .history-tab-btn {
            padding: 8px 12px !important;
            font-size: 0.75rem !important;
          }
          
          .history-subtab-btn {
            padding: 8px 10px !important;
            font-size: 0.75rem !important;
            min-width: 60px !important;
          }
        }
        
        /* 小さいスマホ用 */
        @media (max-width: 480px) {
          .history-page header {
            padding: 24px 12px 12px !important;
          }
          
          .history-page header h1 {
            font-size: 1.4rem !important;
          }
          
          .history-tab-btn {
            padding: 8px 12px !important;
            font-size: 0.75rem !important;
          }
          
          .history-report-card {
            padding: 12px !important;
          }
          
          .history-stat-value {
            font-size: 1.6rem !important;
          }
          
          .history-list-item {
            padding: 12px !important;
          }
        }
        
        /* タッチデバイス用 */
        @media (hover: none) {
          .history-tab-btn:hover,
          .history-subtab-btn:hover,
          .history-list-item:hover {
            transform: none !important;
          }
        }
      `}</style>
    </div>
  )
}
