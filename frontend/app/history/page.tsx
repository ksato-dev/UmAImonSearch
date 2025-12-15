'use client'

import { useState, useEffect } from 'react'
import '../globals.css'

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

export default function HistoryPage() {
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
  const [tasteScores, setTasteScores] = useState<TasteScores | null>(null)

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
    
    const centerX = 160
    const centerY = 160
    const maxRadius = 90
    const angleStep = (Math.PI * 2) / labels.length
    
    // 各頂点の座標を計算
    const getPoint = (index: number, value: number) => {
      const angle = angleStep * index - Math.PI / 2
      const radius = (value / 100) * maxRadius
      return {
        x: centerX + radius * Math.cos(angle),
        y: centerY + radius * Math.sin(angle)
      }
    }
    
    // データポイントのパス
    const dataPoints = labels.map((_, i) => {
      const value = scores[labels[i].key as keyof TasteScores]
      return getPoint(i, value)
    })
    const dataPath = dataPoints.map((p, i) => 
      `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`
    ).join(' ') + ' Z'
    
    // グリッド線のパス（20%, 40%, 60%, 80%, 100%）
    const gridLevels = [20, 40, 60, 80, 100]
    
    return (
      <svg width="320" height="340" viewBox="0 0 320 340">
        {/* 背景のグリッド */}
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
              stroke="#e5e7eb"
              strokeWidth="1"
            />
          )
        })}
        
        {/* 軸線 */}
        {labels.map((_, i) => {
          const p = getPoint(i, 100)
          return (
            <line
              key={i}
              x1={centerX}
              y1={centerY}
              x2={p.x}
              y2={p.y}
              stroke="#e5e7eb"
              strokeWidth="1"
            />
          )
        })}
        
        {/* データエリア */}
        <path
          d={dataPath}
          fill="rgba(102, 126, 234, 0.3)"
          stroke="#667eea"
          strokeWidth="2"
        />
        
        {/* データポイント */}
        {dataPoints.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r="5"
            fill="#667eea"
            stroke="white"
            strokeWidth="2"
          />
        ))}
        
        {/* ラベル */}
        {labels.map((item, i) => {
          const labelPoint = getPoint(i, 130)
          const value = scores[item.key as keyof TasteScores]
          return (
            <g key={i}>
              <text
                x={labelPoint.x}
                y={labelPoint.y - 8}
                textAnchor="middle"
                fontSize="20"
              >
                {item.emoji}
              </text>
              <text
                x={labelPoint.x}
                y={labelPoint.y + 10}
                textAnchor="middle"
                fontSize="11"
                fill="#666"
                fontWeight="500"
              >
                {item.label}
              </text>
              <text
                x={labelPoint.x}
                y={labelPoint.y + 24}
                textAnchor="middle"
                fontSize="12"
                fill="#667eea"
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
  
  // 削除確認
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null)

  // 履歴一覧を取得
  const fetchHistories = async () => {
    try {
      setLoading(true)
      const response = await fetch('http://localhost:8080/api/history?limit=50')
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
      const response = await fetch('http://localhost:8080/api/preference')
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
      const response = await fetch(`http://localhost:8080/api/history/detail?id=${historyId}`)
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
      const response = await fetch(`http://localhost:8080/api/history/delete?id=${historyId}`, {
        method: 'DELETE'
      })
      if (!response.ok) throw new Error('削除に失敗しました')
      
      // リストから削除
      setHistories(prev => prev.filter(h => h.id !== historyId))
      setTotalCount(prev => prev - 1)
      setDeleteConfirm(null)
      
      if (selectedHistory?.id === historyId) {
        setSelectedHistory(null)
      }
    } catch (err) {
      console.error('削除エラー:', err)
    }
  }

  // 分析を実行
  const runAnalysis = async () => {
    try {
      setAnalyzing(true)
      const response = await fetch('http://localhost:8080/api/preference/analyze', {
        method: 'POST'
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || '分析に失敗しました')
      }
      const data = await response.json()
      setAnalysisResult(data)
      if (data.tasteScores) {
        setTasteScores(data.tasteScores)
      }
      setShowAnalysisModal(true)
      await fetchPreference() // 最新の嗜好を再取得
    } catch (err) {
      setError(err instanceof Error ? err.message : '分析中にエラーが発生しました')
    } finally {
      setAnalyzing(false)
    }
  }

  useEffect(() => {
    fetchHistories()
    fetchPreference()
  }, [])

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

  // ワードパスを表示用に整形
  const formatMoodPath = (moodPath: string[], freewords: string[]) => {
    const allWords = [...moodPath, ...freewords]
    return allWords.join(' → ')
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      paddingBottom: '60px'
    }}>
      {/* ヘッダー */}
      <header style={{
        padding: '40px 20px 30px',
        textAlign: 'center'
      }}>
        <h1 style={{
          color: '#fff',
          fontSize: '2rem',
          fontWeight: '700',
          marginBottom: '10px',
          textShadow: '0 2px 10px rgba(0,0,0,0.3)'
        }}>
          📜 検索履歴
        </h1>
        <p style={{
          color: 'rgba(255,255,255,0.7)',
          fontSize: '1rem'
        }}>
          過去の検索と嗜好分析
        </p>
      </header>

      <div style={{
        maxWidth: '1200px',
        margin: '0 auto',
        padding: '0 20px',
        display: 'grid',
        gridTemplateColumns: selectedHistory ? '1fr 1fr' : '1fr',
        gap: '24px'
      }}>
        {/* 左カラム: 履歴一覧 + 分析パネル */}
        <div>
          {/* 分析パネル */}
          <div style={{
            background: 'white',
            borderRadius: '16px',
            padding: '24px',
            marginBottom: '24px',
            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.2)'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '16px'
            }}>
              <h2 style={{
                color: '#667eea',
                fontSize: '1.2rem',
                fontWeight: '600',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                🧠 あなたの食の嗜好
              </h2>
              <button
                onClick={runAnalysis}
                disabled={analyzing || totalCount < 3}
                style={{
                  padding: '10px 20px',
                  borderRadius: '8px',
                  border: 'none',
                  background: analyzing || totalCount < 3 
                    ? '#e5e7eb'
                    : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                  color: analyzing || totalCount < 3 ? '#999' : '#fff',
                  fontWeight: '600',
                  fontSize: '0.9rem',
                  cursor: analyzing || totalCount < 3 ? 'not-allowed' : 'pointer',
                  transition: 'all 0.3s',
                  boxShadow: analyzing || totalCount < 3 ? 'none' : '0 4px 15px rgba(102, 126, 234, 0.3)'
                }}
              >
                {analyzing ? '分析中...' : '履歴を分析する'}
              </button>
            </div>

            {preference?.analyzed && preference.preference ? (
              <div>
                <p style={{
                  color: '#333',
                  fontSize: '0.95rem',
                  lineHeight: '1.6',
                  marginBottom: '16px'
                }}>
                  {preference.preference.preferenceSummary}
                </p>

                {/* レーダーチャート */}
                {preference.preference.tasteScores && (
                  <div style={{
                    display: 'flex',
                    justifyContent: 'center',
                    marginBottom: '20px',
                    padding: '16px',
                    background: '#f8f9fa',
                    borderRadius: '12px'
                  }}>
                    <RadarChart scores={preference.preference.tasteScores} />
                  </div>
                )}
                
                {preference.preference.favoriteCuisines && preference.preference.favoriteCuisines.length > 0 && (
                  <div style={{ marginBottom: '12px' }}>
                    <span style={{ color: '#666', fontSize: '0.85rem' }}>好みのジャンル: </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                      {preference.preference.favoriteCuisines.map((cuisine, i) => (
                        <span key={i} style={{
                          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                          color: '#fff',
                          padding: '4px 12px',
                          borderRadius: '20px',
                          fontSize: '0.85rem'
                        }}>
                          {cuisine}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {preference.preference.favoriteMoods && preference.preference.favoriteMoods.length > 0 && (
                  <div style={{ marginBottom: '12px' }}>
                    <span style={{ color: '#666', fontSize: '0.85rem' }}>よく選ぶ気分: </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                      {preference.preference.favoriteMoods.map((mood, i) => (
                        <span key={i} style={{
                          background: '#f59e0b',
                          color: '#fff',
                          padding: '4px 12px',
                          borderRadius: '20px',
                          fontSize: '0.85rem'
                        }}>
                          {mood}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* インサイト */}
                {preference.preference.insights && preference.preference.insights.length > 0 && (
                  <div style={{ marginBottom: '12px' }}>
                    <span style={{ color: '#666', fontSize: '0.85rem' }}>💡 発見された傾向:</span>
                    <ul style={{
                      listStyle: 'none',
                      padding: 0,
                      margin: '8px 0 0 0'
                    }}>
                      {preference.preference.insights.map((insight, i) => (
                        <li key={i} style={{
                          color: '#333',
                          fontSize: '0.85rem',
                          padding: '8px 12px',
                          background: 'rgba(99, 102, 241, 0.1)',
                          borderRadius: '6px',
                          marginBottom: '6px',
                          borderLeft: '3px solid #6366f1'
                        }}>
                          {insight}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* おすすめ */}
                {preference.preference.recommendations && preference.preference.recommendations.length > 0 && (
                  <div style={{ marginBottom: '12px' }}>
                    <span style={{ color: '#666', fontSize: '0.85rem' }}>✨ おすすめポイント:</span>
                    <ul style={{
                      listStyle: 'none',
                      padding: 0,
                      margin: '8px 0 0 0'
                    }}>
                      {preference.preference.recommendations.map((rec, i) => (
                        <li key={i} style={{
                          color: '#333',
                          fontSize: '0.85rem',
                          padding: '8px 12px',
                          background: 'rgba(245, 158, 11, 0.1)',
                          borderRadius: '6px',
                          marginBottom: '6px',
                          borderLeft: '3px solid #f59e0b'
                        }}>
                          {rec}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <p style={{
                  color: '#999',
                  fontSize: '0.8rem',
                  marginTop: '16px'
                }}>
                  最終分析: {preference.preference.lastAnalyzedAt 
                    ? formatDate(preference.preference.lastAnalyzedAt)
                    : '未分析'
                  }（{preference.preference.analysisCount}件の履歴を元に分析）
                </p>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '20px 0' }}>
                <p style={{
                  color: '#666',
                  fontSize: '0.95rem'
                }}>
                  {totalCount < 3 
                    ? `分析には最低3件の検索履歴が必要です（現在: ${totalCount}件）`
                    : '「履歴を分析する」ボタンを押すと、AIがあなたの食の好みを分析します'
                  }
                </p>
              </div>
            )}
          </div>

          {/* 履歴一覧 */}
          <div style={{
            background: 'white',
            borderRadius: '16px',
            padding: '20px',
            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.2)'
          }}>
            <h2 style={{
              color: '#667eea',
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
                color: '#666'
              }}>
                読み込み中...
              </div>
            ) : error ? (
              <div style={{
                textAlign: 'center',
                padding: '40px',
                color: '#c33'
              }}>
                {error}
              </div>
            ) : histories.length === 0 ? (
              <div style={{
                textAlign: 'center',
                padding: '60px 20px',
                color: '#666'
              }}>
                <p style={{ fontSize: '3rem', marginBottom: '16px' }}>🍽️</p>
                <p>まだ検索履歴がありません</p>
                <a href="/gourmet" style={{
                  display: 'inline-block',
                  marginTop: '16px',
                  padding: '12px 24px',
                  background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                  color: '#fff',
                  borderRadius: '8px',
                  textDecoration: 'none',
                  fontWeight: '600',
                  transition: 'transform 0.2s'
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
                        ? 'rgba(102, 126, 234, 0.1)' 
                        : '#f9fafb',
                      borderRadius: '12px',
                      padding: '16px',
                      border: selectedHistory?.id === history.id 
                        ? '2px solid #667eea' 
                        : '1px solid #e5e7eb',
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
                        cursor: 'pointer',
                        transition: 'all 0.2s'
                      }}
                    >
                      削除
                    </button>

                    {/* 削除確認ダイアログ */}
                    {deleteConfirm === history.id && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          right: 0,
                          bottom: 0,
                          background: 'rgba(0,0,0,0.9)',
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
                          background: 'rgba(99, 102, 241, 0.5)',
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
                      color: '#666',
                      fontSize: '0.85rem'
                    }}>
                      <span>{formatDate(history.createdAt)}</span>
                      <span>{history.resultCount}件の結果</span>
                    </div>

                    {/* 住所 */}
                    {history.address && (
                      <p style={{
                        color: '#999',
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
        </div>

        {/* 右カラム: 詳細表示 */}
        {selectedHistory && (
          <div style={{
            background: 'white',
            borderRadius: '16px',
            padding: '24px',
            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.2)',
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
                color: '#667eea',
                fontSize: '1.2rem',
                fontWeight: '600'
              }}>
                検索詳細
              </h2>
              <button
                onClick={() => setSelectedHistory(null)}
                style={{
                  background: '#f5f5f5',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '8px 12px',
                  color: '#666',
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
                color: '#666'
              }}>
                読み込み中...
              </div>
            ) : (
              <>
                {/* 検索条件 */}
                <div style={{
                  background: '#f9fafb',
                  borderRadius: '12px',
                  padding: '16px',
                  marginBottom: '20px'
                }}>
                  <p style={{
                    color: '#666',
                    fontSize: '0.85rem',
                    marginBottom: '8px'
                  }}>
                    検索した気分
                  </p>
                  <p style={{
                    color: '#333',
                    fontSize: '1rem',
                    fontWeight: '500'
                  }}>
                    {formatMoodPath(selectedHistory.moodPath, selectedHistory.freewords || [])}
                  </p>
                  
                  {selectedHistory.address && (
                    <>
                      <p style={{
                        color: '#666',
                        fontSize: '0.85rem',
                        marginTop: '12px',
                        marginBottom: '4px'
                      }}>
                        検索場所
                      </p>
                      <p style={{ color: '#333', fontSize: '0.95rem' }}>
                        📍 {selectedHistory.address}
                      </p>
                    </>
                  )}
                  
                  <p style={{
                    color: '#999',
                    fontSize: '0.8rem',
                    marginTop: '12px'
                  }}>
                    {formatDate(selectedHistory.createdAt)}
                  </p>
                </div>

                {/* 検索結果の店舗一覧 */}
                <h3 style={{
                  color: '#333',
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
                          background: '#f9fafb',
                          borderRadius: '10px',
                          padding: '14px',
                          border: '1px solid #e5e7eb'
                        }}
                      >
                        <div style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '10px'
                        }}>
                          <span style={{
                            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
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
                              color: '#333',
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
                                <span style={{ color: '#333', fontSize: '0.85rem' }}>
                                  {place.placeRating.toFixed(1)}
                                </span>
                                {place.placeReviewCount && (
                                  <span style={{ color: '#999', fontSize: '0.8rem' }}>
                                    ({place.placeReviewCount}件)
                                  </span>
                                )}
                              </div>
                            )}

                            {place.aiReason && (
                              <p style={{
                                color: '#555',
                                fontSize: '0.85rem',
                                lineHeight: '1.5',
                                marginTop: '8px',
                                padding: '8px',
                                background: 'rgba(102, 126, 234, 0.1)',
                                borderRadius: '6px',
                                borderLeft: '3px solid #667eea'
                              }}>
                                💡 {place.aiReason}
                              </p>
                            )}

                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              marginTop: '8px'
                            }}>
                              <span style={{
                                background: place.aiConfidence >= 80 
                                  ? 'rgba(34, 197, 94, 0.2)' 
                                  : place.aiConfidence >= 60 
                                    ? 'rgba(251, 191, 36, 0.2)'
                                    : 'rgba(239, 68, 68, 0.2)',
                                color: place.aiConfidence >= 80 
                                  ? '#4ade80' 
                                  : place.aiConfidence >= 60 
                                    ? '#fbbf24'
                                    : '#f87171',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                fontSize: '0.75rem',
                                fontWeight: '600'
                              }}>
                                AI自信度: {place.aiConfidence}%
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{
                    color: '#999',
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

      {/* 分析結果モーダル */}
      {showAnalysisModal && analysisResult && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.8)',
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
              borderRadius: '20px',
              padding: '32px',
              maxWidth: '600px',
              width: '100%',
              maxHeight: '80vh',
              overflowY: 'auto',
              border: '1px solid rgba(139, 92, 246, 0.3)',
              boxShadow: '0 20px 60px rgba(0,0,0,0.5)'
            }}
            onClick={e => e.stopPropagation()}
          >
            <h2 style={{
              color: '#fff',
              fontSize: '1.5rem',
              fontWeight: '700',
              marginBottom: '24px',
              textAlign: 'center'
            }}>
              🎉 分析完了！
            </h2>

            <p style={{
              color: 'rgba(255,255,255,0.9)',
              fontSize: '1rem',
              lineHeight: '1.7',
              marginBottom: '24px',
              textAlign: 'center'
            }}>
              {analysisResult.preference.preferenceSummary}
            </p>

            {/* レーダーチャート */}
            {analysisResult.tasteScores && (
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                marginBottom: '24px',
                padding: '20px',
                background: 'rgba(255,255,255,0.95)',
                borderRadius: '16px'
              }}>
                <h3 style={{
                  color: '#333',
                  fontSize: '1rem',
                  fontWeight: '600',
                  marginBottom: '16px'
                }}>
                  📊 あなたの味覚プロファイル
                </h3>
                <RadarChart scores={analysisResult.tasteScores} />
              </div>
            )}

            {analysisResult.insights && analysisResult.insights.length > 0 && (
              <div style={{ marginBottom: '24px' }}>
                <h3 style={{
                  color: '#a5b4fc',
                  fontSize: '1rem',
                  fontWeight: '600',
                  marginBottom: '12px'
                }}>
                  💡 発見された傾向
                </h3>
                <ul style={{
                  listStyle: 'none',
                  padding: 0,
                  margin: 0
                }}>
                  {analysisResult.insights.map((insight, i) => (
                    <li key={i} style={{
                      color: 'rgba(255,255,255,0.8)',
                      fontSize: '0.95rem',
                      padding: '10px 16px',
                      background: 'rgba(99, 102, 241, 0.1)',
                      borderRadius: '8px',
                      marginBottom: '8px',
                      borderLeft: '3px solid #6366f1'
                    }}>
                      {insight}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {analysisResult.recommendations && analysisResult.recommendations.length > 0 && (
              <div style={{ marginBottom: '24px' }}>
                <h3 style={{
                  color: '#fbbf24',
                  fontSize: '1rem',
                  fontWeight: '600',
                  marginBottom: '12px'
                }}>
                  ✨ おすすめポイント
                </h3>
                <ul style={{
                  listStyle: 'none',
                  padding: 0,
                  margin: 0
                }}>
                  {analysisResult.recommendations.map((rec, i) => (
                    <li key={i} style={{
                      color: 'rgba(255,255,255,0.8)',
                      fontSize: '0.95rem',
                      padding: '10px 16px',
                      background: 'rgba(251, 191, 36, 0.1)',
                      borderRadius: '8px',
                      marginBottom: '8px',
                      borderLeft: '3px solid #f59e0b'
                    }}>
                      {rec}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <button
              onClick={() => setShowAnalysisModal(false)}
              style={{
                width: '100%',
                padding: '14px',
                borderRadius: '10px',
                border: 'none',
                background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                color: '#fff',
                fontSize: '1rem',
                fontWeight: '600',
                cursor: 'pointer',
                transition: 'transform 0.2s'
              }}
            >
              閉じる
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

