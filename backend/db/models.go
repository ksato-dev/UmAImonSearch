package db

import (
	"database/sql"
	"encoding/json"
	"time"

	"github.com/lib/pq"
)

// User represents a user in the system
type User struct {
	ID        string    `json:"id"`
	Email     string    `json:"email"`
	Name      string    `json:"name"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// SearchHistory represents a search history entry
type SearchHistory struct {
	ID          string               `json:"id"`
	UserID      string               `json:"userId"`
	MoodPath    []string             `json:"moodPath"`
	Freewords   []string             `json:"freewords"`
	LocationLat *float64             `json:"locationLat,omitempty"`
	LocationLng *float64             `json:"locationLng,omitempty"`
	Address     string               `json:"address,omitempty"`
	ResultCount int                  `json:"resultCount"`
	CreatedAt   time.Time            `json:"createdAt"`
	Places      []SearchResultPlace  `json:"places,omitempty"`
}

// SearchResultPlace represents a place in search results
type SearchResultPlace struct {
	ID             string   `json:"id"`
	SearchHistoryID string  `json:"searchHistoryId"`
	PlaceID        string   `json:"placeId"`
	PlaceName      string   `json:"placeName"`
	PlaceAddress   string   `json:"placeAddress,omitempty"`
	PlaceRating    *float64 `json:"placeRating,omitempty"`
	PlaceReviewCount *int   `json:"placeReviewCount,omitempty"`
	PlaceType      string   `json:"placeType,omitempty"`
	PlaceLat       *float64 `json:"placeLat,omitempty"`
	PlaceLng       *float64 `json:"placeLng,omitempty"`
	AIReason       string   `json:"aiReason,omitempty"`
	AIConfidence   int      `json:"aiConfidence"`
	RankOrder      int      `json:"rankOrder"`
	CreatedAt      time.Time `json:"createdAt"`
}

// TasteScores represents user's taste preference scores
type TasteScores struct {
	Spicy   int `json:"spicy"`
	Sweet   int `json:"sweet"`
	Salty   int `json:"salty"`
	Sour    int `json:"sour"`
	Healthy int `json:"healthy"`
	Volume  int `json:"volume"`
}

// UserPreference represents user's analyzed food preferences
type UserPreference struct {
	ID                       string          `json:"id"`
	UserID                   string          `json:"userId"`
	AnalysisCount            int             `json:"analysisCount"`
	PreferenceSummary        string          `json:"preferenceSummary,omitempty"`
	FavoriteCuisines         []string        `json:"favoriteCuisines,omitempty"`
	FavoriteMoods            []string        `json:"favoriteMoods,omitempty"`
	TasteScores              *TasteScores    `json:"tasteScores,omitempty"`
	Insights                 []string        `json:"insights,omitempty"`
	Recommendations          []string        `json:"recommendations,omitempty"`
	AverageRatingPreference  *float64        `json:"averageRatingPreference,omitempty"`
	SearchTimePatterns       json.RawMessage `json:"searchTimePatterns,omitempty"`
	LocationPatterns         json.RawMessage `json:"locationPatterns,omitempty"`
	LastAnalyzedAt           *time.Time      `json:"lastAnalyzedAt,omitempty"`
	CreatedAt                time.Time       `json:"createdAt"`
	UpdatedAt                time.Time       `json:"updatedAt"`
}

// DefaultUserID is the guest user ID for unauthenticated users
const DefaultUserID = "00000000-0000-0000-0000-000000000001"

// CreateSearchHistory creates a new search history entry
func CreateSearchHistory(history *SearchHistory) error {
	if DB == nil {
		return nil
	}

	query := `
		INSERT INTO search_histories (user_id, mood_path, freewords, location_lat, location_lng, address, result_count)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, created_at
	`
	err := DB.QueryRow(
		query,
		history.UserID,
		pq.Array(history.MoodPath),
		pq.Array(history.Freewords),
		history.LocationLat,
		history.LocationLng,
		history.Address,
		history.ResultCount,
	).Scan(&history.ID, &history.CreatedAt)

	return err
}

// CreateSearchResultPlace creates a search result place entry
func CreateSearchResultPlace(place *SearchResultPlace) error {
	if DB == nil {
		return nil
	}

	query := `
		INSERT INTO search_result_places 
		(search_history_id, place_id, place_name, place_address, place_rating, place_review_count, 
		 place_type, place_lat, place_lng, ai_reason, ai_confidence, rank_order)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
		RETURNING id, created_at
	`
	err := DB.QueryRow(
		query,
		place.SearchHistoryID,
		place.PlaceID,
		place.PlaceName,
		place.PlaceAddress,
		place.PlaceRating,
		place.PlaceReviewCount,
		place.PlaceType,
		place.PlaceLat,
		place.PlaceLng,
		place.AIReason,
		place.AIConfidence,
		place.RankOrder,
	).Scan(&place.ID, &place.CreatedAt)

	return err
}

// GetSearchHistories retrieves search histories for a user
func GetSearchHistories(userID string, limit int, offset int) ([]SearchHistory, error) {
	if DB == nil {
		return []SearchHistory{}, nil
	}

	query := `
		SELECT id, user_id, mood_path, freewords, location_lat, location_lng, address, result_count, created_at
		FROM search_histories
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT $2 OFFSET $3
	`
	rows, err := DB.Query(query, userID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var histories []SearchHistory
	for rows.Next() {
		var h SearchHistory
		err := rows.Scan(
			&h.ID, &h.UserID, pq.Array(&h.MoodPath), pq.Array(&h.Freewords),
			&h.LocationLat, &h.LocationLng, &h.Address, &h.ResultCount, &h.CreatedAt,
		)
		if err != nil {
			return nil, err
		}
		histories = append(histories, h)
	}

	return histories, nil
}

// GetSearchHistoryByID retrieves a single search history with its places
func GetSearchHistoryByID(historyID string, userID string) (*SearchHistory, error) {
	if DB == nil {
		return nil, nil
	}

	// Get history
	query := `
		SELECT id, user_id, mood_path, freewords, location_lat, location_lng, address, result_count, created_at
		FROM search_histories
		WHERE id = $1 AND user_id = $2
	`
	var h SearchHistory
	err := DB.QueryRow(query, historyID, userID).Scan(
		&h.ID, &h.UserID, pq.Array(&h.MoodPath), pq.Array(&h.Freewords),
		&h.LocationLat, &h.LocationLng, &h.Address, &h.ResultCount, &h.CreatedAt,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}

	// Get places
	placesQuery := `
		SELECT id, search_history_id, place_id, place_name, place_address, place_rating, 
		       place_review_count, place_type, place_lat, place_lng, ai_reason, ai_confidence, 
		       rank_order, created_at
		FROM search_result_places
		WHERE search_history_id = $1
		ORDER BY rank_order ASC
	`
	rows, err := DB.Query(placesQuery, historyID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var p SearchResultPlace
		err := rows.Scan(
			&p.ID, &p.SearchHistoryID, &p.PlaceID, &p.PlaceName, &p.PlaceAddress,
			&p.PlaceRating, &p.PlaceReviewCount, &p.PlaceType, &p.PlaceLat, &p.PlaceLng,
			&p.AIReason, &p.AIConfidence, &p.RankOrder, &p.CreatedAt,
		)
		if err != nil {
			return nil, err
		}
		h.Places = append(h.Places, p)
	}

	return &h, nil
}

// DeleteSearchHistory deletes a search history and its places
func DeleteSearchHistory(historyID string, userID string) error {
	if DB == nil {
		return nil
	}

	query := `DELETE FROM search_histories WHERE id = $1 AND user_id = $2`
	_, err := DB.Exec(query, historyID, userID)
	return err
}

// GetSearchHistoryCount returns the count of search histories for a user
func GetSearchHistoryCount(userID string) (int, error) {
	if DB == nil {
		return 0, nil
	}

	var count int
	query := `SELECT COUNT(*) FROM search_histories WHERE user_id = $1`
	err := DB.QueryRow(query, userID).Scan(&count)
	return count, err
}

// GetUserPreference retrieves user preferences
func GetUserPreference(userID string) (*UserPreference, error) {
	if DB == nil {
		return nil, nil
	}

	query := `
		SELECT id, user_id, analysis_count, preference_summary, favorite_cuisines, 
		       favorite_moods, taste_scores, insights, recommendations,
		       average_rating_preference, search_time_patterns, 
		       location_patterns, last_analyzed_at, created_at, updated_at
		FROM user_preferences
		WHERE user_id = $1
	`
	var p UserPreference
	var tasteScoresJSON, searchTimePatternsJSON, locationPatternsJSON []byte
	err := DB.QueryRow(query, userID).Scan(
		&p.ID, &p.UserID, &p.AnalysisCount, &p.PreferenceSummary,
		pq.Array(&p.FavoriteCuisines), pq.Array(&p.FavoriteMoods),
		&tasteScoresJSON, pq.Array(&p.Insights), pq.Array(&p.Recommendations),
		&p.AverageRatingPreference, &searchTimePatternsJSON, &locationPatternsJSON,
		&p.LastAnalyzedAt, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}

	// TasteScoresをパース
	if len(tasteScoresJSON) > 0 {
		var ts TasteScores
		if err := json.Unmarshal(tasteScoresJSON, &ts); err == nil {
			p.TasteScores = &ts
		}
	}

	// JSONBフィールドをコピー
	if len(searchTimePatternsJSON) > 0 {
		p.SearchTimePatterns = searchTimePatternsJSON
	}
	if len(locationPatternsJSON) > 0 {
		p.LocationPatterns = locationPatternsJSON
	}

	return &p, nil
}

// UpsertUserPreference creates or updates user preferences
func UpsertUserPreference(pref *UserPreference) error {
	if DB == nil {
		return nil
	}

	// JSONB フィールドが空の場合はnullを渡す
	var searchTimePatterns, locationPatterns, tasteScoresJSON interface{}
	if len(pref.SearchTimePatterns) > 0 {
		searchTimePatterns = pref.SearchTimePatterns
	}
	if len(pref.LocationPatterns) > 0 {
		locationPatterns = pref.LocationPatterns
	}
	if pref.TasteScores != nil {
		tsBytes, err := json.Marshal(pref.TasteScores)
		if err == nil {
			tasteScoresJSON = tsBytes
		}
	}

	query := `
		INSERT INTO user_preferences 
		(user_id, analysis_count, preference_summary, favorite_cuisines, favorite_moods, 
		 taste_scores, insights, recommendations,
		 average_rating_preference, search_time_patterns, location_patterns, last_analyzed_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
		ON CONFLICT (user_id) 
		DO UPDATE SET 
			analysis_count = EXCLUDED.analysis_count,
			preference_summary = EXCLUDED.preference_summary,
			favorite_cuisines = EXCLUDED.favorite_cuisines,
			favorite_moods = EXCLUDED.favorite_moods,
			taste_scores = EXCLUDED.taste_scores,
			insights = EXCLUDED.insights,
			recommendations = EXCLUDED.recommendations,
			average_rating_preference = EXCLUDED.average_rating_preference,
			search_time_patterns = EXCLUDED.search_time_patterns,
			location_patterns = EXCLUDED.location_patterns,
			last_analyzed_at = EXCLUDED.last_analyzed_at,
			updated_at = NOW()
		RETURNING id, created_at, updated_at
	`
	err := DB.QueryRow(
		query,
		pref.UserID,
		pref.AnalysisCount,
		pref.PreferenceSummary,
		pq.Array(pref.FavoriteCuisines),
		pq.Array(pref.FavoriteMoods),
		tasteScoresJSON,
		pq.Array(pref.Insights),
		pq.Array(pref.Recommendations),
		pref.AverageRatingPreference,
		searchTimePatterns,
		locationPatterns,
		pref.LastAnalyzedAt,
	).Scan(&pref.ID, &pref.CreatedAt, &pref.UpdatedAt)

	return err
}

// GetAllSearchHistoriesForAnalysis retrieves all histories for analysis
func GetAllSearchHistoriesForAnalysis(userID string) ([]SearchHistory, error) {
	if DB == nil {
		return []SearchHistory{}, nil
	}

	query := `
		SELECT id, user_id, mood_path, freewords, location_lat, location_lng, address, result_count, created_at
		FROM search_histories
		WHERE user_id = $1
		ORDER BY created_at DESC
	`
	rows, err := DB.Query(query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var histories []SearchHistory
	for rows.Next() {
		var h SearchHistory
		err := rows.Scan(
			&h.ID, &h.UserID, pq.Array(&h.MoodPath), pq.Array(&h.Freewords),
			&h.LocationLat, &h.LocationLng, &h.Address, &h.ResultCount, &h.CreatedAt,
		)
		if err != nil {
			return nil, err
		}
		histories = append(histories, h)
	}

	return histories, nil
}

// HistoryStats は統計データの構造体
type HistoryStats struct {
	TotalSearches      int                    `json:"totalSearches"`
	ThisMonthSearches  int                    `json:"thisMonthSearches"`
	LastMonthSearches  int                    `json:"lastMonthSearches"`
	TopMoods           []MoodCount            `json:"topMoods"`
	TopKeywords        []KeywordCount         `json:"topKeywords"`
	HourlyHeatmap      [][]int                `json:"hourlyHeatmap"`      // [曜日][時間帯]
	TimeSlotStats      TimeSlotStats          `json:"timeSlotStats"`
	WeekdayStats       []WeekdayCount         `json:"weekdayStats"`
	TopAreas           []AreaCount            `json:"topAreas"`
	MonthlyTrend       []MonthlyCount         `json:"monthlyTrend"`
	AverageResultCount float64                `json:"averageResultCount"`
	TopPlaceTypes      []PlaceTypeCount       `json:"topPlaceTypes"`
	// 偏り分析
	BiasAnalysis       *BiasAnalysis          `json:"biasAnalysis,omitempty"`
	// 冒険度スコア
	AdventureScore     *AdventureScore        `json:"adventureScore,omitempty"`
	// レコメンド
	Recommendations    *Recommendations       `json:"recommendations,omitempty"`
}

// BiasAnalysis は食生活の偏り分析
type BiasAnalysis struct {
	// ジャンル偏り（最も多いジャンルの割合）
	TopGenreRatio      float64               `json:"topGenreRatio"`       // 0-100%
	TopGenre           string                `json:"topGenre"`
	// ジャンル多様性スコア（高いほど多様）
	DiversityScore     int                   `json:"diversityScore"`      // 0-100
	// ジャンル分布
	GenreDistribution  []GenreRatio          `json:"genreDistribution"`
	// 偏りメッセージ（ポジティブな表現）
	BiasMessage        string                `json:"biasMessage"`
	// おすすめ提案
	Suggestions        []string              `json:"suggestions"`
	// 同じ店への依存度
	RepeatRatio        float64               `json:"repeatRatio"`         // リピート率
	// 最も訪問した店
	MostVisitedPlace   string                `json:"mostVisitedPlace,omitempty"`
	MostVisitedCount   int                   `json:"mostVisitedCount"`
}

// GenreRatio はジャンルの割合
type GenreRatio struct {
	Genre   string  `json:"genre"`
	Ratio   float64 `json:"ratio"`   // 0-100%
	Count   int     `json:"count"`
}

// AdventureScore は冒険度スコア
type AdventureScore struct {
	// 総合冒険度スコア
	Score              int                   `json:"score"`              // 0-100
	// グルメタイプ
	GourmetType        string                `json:"gourmetType"`        // 冒険家/バランス型/安定志向
	GourmetTypeEmoji   string                `json:"gourmetTypeEmoji"`
	// 先月比の変化
	ScoreChange        int                   `json:"scoreChange"`        // +/-の変化
	// 詳細スコア
	NewPlaceRatio      float64               `json:"newPlaceRatio"`      // 新規店舗率 0-100
	NewGenreRatio      float64               `json:"newGenreRatio"`      // 新ジャンル率 0-100
	NewAreaRatio       float64               `json:"newAreaRatio"`       // 新エリア率 0-100
	// 今月の冒険実績
	NewPlacesThisMonth int                   `json:"newPlacesThisMonth"`
	NewGenresThisMonth int                   `json:"newGenresThisMonth"`
	NewAreasThisMonth  int                   `json:"newAreasThisMonth"`
	// メッセージ
	Message            string                `json:"message"`
}

// Recommendations は履歴ベースの推薦
type Recommendations struct {
	// 推薦理由付きの提案
	PersonalizedTips   []PersonalizedTip     `json:"personalizedTips"`
	// 未開拓ジャンル
	UnexploredGenres   []UnexploredGenre     `json:"unexploredGenres"`
	// 未開拓エリア
	UnexploredAreas    []string              `json:"unexploredAreas"`
	// 最近の傾向から逆提案
	ContrastSuggestions []ContrastSuggestion `json:"contrastSuggestions"`
}

// PersonalizedTip は履歴ベースの個別推薦
type PersonalizedTip struct {
	Title       string `json:"title"`       // タイトル
	Description string `json:"description"` // 説明
	Reason      string `json:"reason"`      // 推薦理由（履歴から）
	Icon        string `json:"icon"`        // アイコン絵文字
	Category    string `json:"category"`    // カテゴリ（genre/time/area/style）
}

// UnexploredGenre は未開拓ジャンル
type UnexploredGenre struct {
	Genre          string   `json:"genre"`          // ジャンル名
	RelatedGenres  []string `json:"relatedGenres"`  // 関連する既訪ジャンル
	EntryPoint     string   `json:"entryPoint"`     // 入り口となる提案
	Reason         string   `json:"reason"`         // なぜこれがおすすめか
}

// ContrastSuggestion は対比提案（多いものの逆）
type ContrastSuggestion struct {
	CurrentTrend string `json:"currentTrend"` // 最近の傾向
	Suggestion   string `json:"suggestion"`   // 提案
	Reason       string `json:"reason"`       // 理由
}

// MoodCount は気分の出現回数
type MoodCount struct {
	Mood  string `json:"mood"`
	Count int    `json:"count"`
}

// KeywordCount はキーワードの出現回数
type KeywordCount struct {
	Keyword string `json:"keyword"`
	Count   int    `json:"count"`
}

// TimeSlotStats は時間帯別統計
type TimeSlotStats struct {
	Morning   int `json:"morning"`   // 6-11時
	Lunch     int `json:"lunch"`     // 11-14時
	Afternoon int `json:"afternoon"` // 14-17時
	Dinner    int `json:"dinner"`    // 17-21時
	Night     int `json:"night"`     // 21-6時
}

// WeekdayCount は曜日別統計
type WeekdayCount struct {
	Day   string `json:"day"`
	Count int    `json:"count"`
}

// AreaCount はエリア別統計
type AreaCount struct {
	Area  string `json:"area"`
	Count int    `json:"count"`
}

// MonthlyCount は月別統計
type MonthlyCount struct {
	Month string `json:"month"` // "2026-01"形式
	Count int    `json:"count"`
}

// PlaceTypeCount は店舗タイプ別統計
type PlaceTypeCount struct {
	Type  string `json:"type"`
	Count int    `json:"count"`
}

// GetHistoryStats はユーザーの検索履歴統計を取得
func GetHistoryStats(userID string) (*HistoryStats, error) {
	if DB == nil {
		return nil, nil
	}

	stats := &HistoryStats{
		HourlyHeatmap: make([][]int, 7), // 日〜土
	}
	for i := range stats.HourlyHeatmap {
		stats.HourlyHeatmap[i] = make([]int, 24)
	}

	// 全履歴を取得して統計を計算
	histories, err := GetAllSearchHistoriesForAnalysis(userID)
	if err != nil {
		return nil, err
	}

	stats.TotalSearches = len(histories)

	// 現在の年月を取得 (JST)
	jst := time.FixedZone("JST", 9*60*60)
	now := time.Now().In(jst)
	thisMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, jst)
	lastMonth := thisMonth.AddDate(0, -1, 0)

	// 集計用マップ
	moodCounts := make(map[string]int)
	keywordCounts := make(map[string]int)
	areaCounts := make(map[string]int)
	monthlyCounts := make(map[string]int)
	placeTypeCounts := make(map[string]int)
	weekdayCounts := make([]int, 7)
	var totalResults int

	for _, h := range histories {
		// JSTに変換
		createdAtJST := h.CreatedAt.In(jst)

		// 今月・先月の検索数
		if createdAtJST.Year() == thisMonth.Year() && createdAtJST.Month() == thisMonth.Month() {
			stats.ThisMonthSearches++
		} else if createdAtJST.Year() == lastMonth.Year() && createdAtJST.Month() == lastMonth.Month() {
			stats.LastMonthSearches++
		}

		// 気分パスの集計
		for _, mood := range h.MoodPath {
			moodCounts[mood]++
		}

		// フリーワードの集計
		for _, kw := range h.Freewords {
			keywordCounts[kw]++
		}

		// エリアの集計（住所から市区町村を抽出）
		if h.Address != "" {
			area := extractAreaFromAddress(h.Address)
			if area != "" {
				areaCounts[area]++
			}
		}

		// 月別集計
		monthKey := createdAtJST.Format("2006-01")
		monthlyCounts[monthKey]++

		// 曜日・時間帯のヒートマップ
		weekday := int(createdAtJST.Weekday())
		hour := createdAtJST.Hour()
		stats.HourlyHeatmap[weekday][hour]++
		weekdayCounts[weekday]++

		// 時間帯別統計
		switch {
		case hour >= 6 && hour < 11:
			stats.TimeSlotStats.Morning++
		case hour >= 11 && hour < 14:
			stats.TimeSlotStats.Lunch++
		case hour >= 14 && hour < 17:
			stats.TimeSlotStats.Afternoon++
		case hour >= 17 && hour < 21:
			stats.TimeSlotStats.Dinner++
		default:
			stats.TimeSlotStats.Night++
		}

		totalResults += h.ResultCount
	}

	// 店舗タイプの集計（search_result_placesから）
	placeTypes, err := getPlaceTypeStats(userID)
	if err == nil {
		for _, pt := range placeTypes {
			placeTypeCounts[pt.Type] = pt.Count
		}
	}

	// マップをソート済みスライスに変換
	stats.TopMoods = sortAndLimitMoodCounts(moodCounts, 10)
	stats.TopKeywords = sortAndLimitKeywordCounts(keywordCounts, 10)
	stats.TopAreas = sortAndLimitAreaCounts(areaCounts, 5)
	stats.TopPlaceTypes = sortAndLimitPlaceTypeCounts(placeTypeCounts, 5)

	// 月別統計（最新6ヶ月）
	stats.MonthlyTrend = getMonthlyTrend(monthlyCounts, 6)

	// 曜日別統計
	dayNames := []string{"日", "月", "火", "水", "木", "金", "土"}
	for i, count := range weekdayCounts {
		stats.WeekdayStats = append(stats.WeekdayStats, WeekdayCount{
			Day:   dayNames[i],
			Count: count,
		})
	}

	// 平均結果数
	if len(histories) > 0 {
		stats.AverageResultCount = float64(totalResults) / float64(len(histories))
	}

	// 偏り分析と冒険度スコアを計算
	if len(histories) > 0 {
		stats.BiasAnalysis = calculateBiasAnalysis(userID, histories, placeTypeCounts)
		stats.AdventureScore = calculateAdventureScore(userID, histories, thisMonth, lastMonth, jst)
		stats.Recommendations = calculateRecommendations(histories, placeTypeCounts, stats.TimeSlotStats, areaCounts)
	}

	return stats, nil
}

// calculateBiasAnalysis は食生活の偏り分析を計算
func calculateBiasAnalysis(userID string, histories []SearchHistory, placeTypeCounts map[string]int) *BiasAnalysis {
	bias := &BiasAnalysis{}

	// ジャンル分布を計算
	totalPlaceTypes := 0
	for _, count := range placeTypeCounts {
		totalPlaceTypes += count
	}

	if totalPlaceTypes > 0 {
		// ジャンル分布を作成
		var genreRatios []GenreRatio
		maxRatio := 0.0
		maxGenre := ""
		
		for genre, count := range placeTypeCounts {
			ratio := (float64(count) / float64(totalPlaceTypes)) * 100
			genreRatios = append(genreRatios, GenreRatio{
				Genre: translatePlaceType(genre),
				Ratio: ratio,
				Count: count,
			})
			if ratio > maxRatio {
				maxRatio = ratio
				maxGenre = translatePlaceType(genre)
			}
		}

		// 降順ソート
		for i := 0; i < len(genreRatios); i++ {
			for j := i + 1; j < len(genreRatios); j++ {
				if genreRatios[j].Ratio > genreRatios[i].Ratio {
					genreRatios[i], genreRatios[j] = genreRatios[j], genreRatios[i]
				}
			}
		}

		bias.GenreDistribution = genreRatios
		bias.TopGenreRatio = maxRatio
		bias.TopGenre = maxGenre

		// 多様性スコアを計算（ジャンル数と分布の均等さから）
		uniqueGenres := len(placeTypeCounts)
		// Shannon多様性指数の簡易版
		evenness := 0.0
		if uniqueGenres > 1 {
			for _, count := range placeTypeCounts {
				p := float64(count) / float64(totalPlaceTypes)
				if p > 0 {
					evenness -= p * (p - 1.0/float64(uniqueGenres))
				}
			}
			evenness = 1 - evenness // 0-1に正規化
		}
		// 多様性スコア = ジャンル数 * 均等さ
		diversityBase := float64(uniqueGenres) / 10.0 // 10ジャンル以上で満点
		if diversityBase > 1 {
			diversityBase = 1
		}
		bias.DiversityScore = int((diversityBase*0.5 + (1-maxRatio/100)*0.5) * 100)
		if bias.DiversityScore > 100 {
			bias.DiversityScore = 100
		}
	}

	// リピート率を計算（同じ店舗への訪問）
	placeVisits := make(map[string]int)
	placeName := make(map[string]string)
	if places, err := getAllPlacesForUser(userID); err == nil {
		for _, p := range places {
			placeVisits[p.PlaceID]++
			placeName[p.PlaceID] = p.PlaceName
		}
	}

	totalVisits := 0
	repeatVisits := 0
	maxVisitCount := 0
	mostVisitedPlaceID := ""
	
	for placeID, count := range placeVisits {
		totalVisits += count
		if count > 1 {
			repeatVisits += count - 1
		}
		if count > maxVisitCount {
			maxVisitCount = count
			mostVisitedPlaceID = placeID
		}
	}

	if totalVisits > 0 {
		bias.RepeatRatio = (float64(repeatVisits) / float64(totalVisits)) * 100
	}
	if mostVisitedPlaceID != "" && maxVisitCount > 1 {
		bias.MostVisitedPlace = placeName[mostVisitedPlaceID]
		bias.MostVisitedCount = maxVisitCount
	}

	// 偏りメッセージを生成（ポジティブな表現）
	if bias.TopGenreRatio >= 50 {
		bias.BiasMessage = "最近は" + bias.TopGenre + "にハマっていますね！"
		bias.Suggestions = []string{
			"気分転換に違うジャンルも試してみませんか？",
			"同じ" + bias.TopGenre + "でも、違うエリアを開拓するのもおすすめです",
		}
	} else if bias.TopGenreRatio >= 30 {
		bias.BiasMessage = bias.TopGenre + "がお好きなようですね"
		bias.Suggestions = []string{
			"バランスの良い食生活を送られています",
			"新しいジャンルにも挑戦してみましょう",
		}
	} else {
		bias.BiasMessage = "いろいろなジャンルを楽しんでいますね！"
		bias.Suggestions = []string{
			"食の冒険家タイプです",
			"この調子で様々なグルメを開拓しましょう",
		}
	}

	return bias
}

// calculateAdventureScore は冒険度スコアを計算
func calculateAdventureScore(userID string, histories []SearchHistory, thisMonth, lastMonth time.Time, jst *time.Location) *AdventureScore {
	score := &AdventureScore{}

	// 全期間のユニークな店舗・ジャンル・エリアを取得
	allPlaces := make(map[string]bool)
	allGenres := make(map[string]bool)
	allAreas := make(map[string]bool)

	// 今月のユニークな店舗・ジャンル・エリア
	thisMonthPlaces := make(map[string]bool)
	thisMonthGenres := make(map[string]bool)
	thisMonthAreas := make(map[string]bool)

	// 先月のユニークな店舗・ジャンル・エリア
	lastMonthPlaces := make(map[string]bool)
	lastMonthGenres := make(map[string]bool)
	lastMonthAreas := make(map[string]bool)

	// 今月以前に既に訪問した店舗・ジャンル・エリア
	beforeThisMonthPlaces := make(map[string]bool)
	beforeThisMonthGenres := make(map[string]bool)
	beforeThisMonthAreas := make(map[string]bool)

	// 先月以前に既に訪問した店舗・ジャンル・エリア
	beforeLastMonthPlaces := make(map[string]bool)
	beforeLastMonthGenres := make(map[string]bool)
	beforeLastMonthAreas := make(map[string]bool)

	// 全履歴と店舗を走査
	places, _ := getAllPlacesForUser(userID)
	placeToHistory := make(map[string]time.Time)
	placeToGenre := make(map[string]string)

	for _, p := range places {
		placeToGenre[p.PlaceID] = p.PlaceType
	}

	// 履歴ごとに時期を判定
	for _, h := range histories {
		createdAtJST := h.CreatedAt.In(jst)
		area := ""
		if h.Address != "" {
			area = extractAreaFromAddress(h.Address)
		}

		isThisMonth := createdAtJST.Year() == thisMonth.Year() && createdAtJST.Month() == thisMonth.Month()
		isLastMonth := createdAtJST.Year() == lastMonth.Year() && createdAtJST.Month() == lastMonth.Month()
		isBeforeThisMonth := createdAtJST.Before(thisMonth)
		isBeforeLastMonth := createdAtJST.Before(lastMonth)

		// エリアの集計
		if area != "" {
			allAreas[area] = true
			if isThisMonth {
				thisMonthAreas[area] = true
			}
			if isLastMonth {
				lastMonthAreas[area] = true
			}
			if isBeforeThisMonth {
				beforeThisMonthAreas[area] = true
			}
			if isBeforeLastMonth {
				beforeLastMonthAreas[area] = true
			}
		}
	}

	// 店舗とジャンルの集計
	for _, p := range places {
		allPlaces[p.PlaceID] = true
		if p.PlaceType != "" {
			allGenres[p.PlaceType] = true
		}

		// 履歴の時期を取得
		historyTime, found := placeToHistory[p.SearchHistoryID]
		if !found {
			// 履歴から時期を取得
			for _, h := range histories {
				if h.ID == p.SearchHistoryID {
					historyTime = h.CreatedAt.In(jst)
					placeToHistory[p.SearchHistoryID] = historyTime
					break
				}
			}
		}

		isThisMonth := historyTime.Year() == thisMonth.Year() && historyTime.Month() == thisMonth.Month()
		isLastMonth := historyTime.Year() == lastMonth.Year() && historyTime.Month() == lastMonth.Month()
		isBeforeThisMonth := historyTime.Before(thisMonth)
		isBeforeLastMonth := historyTime.Before(lastMonth)

		if isThisMonth {
			thisMonthPlaces[p.PlaceID] = true
			if p.PlaceType != "" {
				thisMonthGenres[p.PlaceType] = true
			}
		}
		if isLastMonth {
			lastMonthPlaces[p.PlaceID] = true
			if p.PlaceType != "" {
				lastMonthGenres[p.PlaceType] = true
			}
		}
		if isBeforeThisMonth {
			beforeThisMonthPlaces[p.PlaceID] = true
			if p.PlaceType != "" {
				beforeThisMonthGenres[p.PlaceType] = true
			}
		}
		if isBeforeLastMonth {
			beforeLastMonthPlaces[p.PlaceID] = true
			if p.PlaceType != "" {
				beforeLastMonthGenres[p.PlaceType] = true
			}
		}
	}

	// 今月の新規率を計算
	newPlacesThisMonth := 0
	for placeID := range thisMonthPlaces {
		if !beforeThisMonthPlaces[placeID] {
			newPlacesThisMonth++
		}
	}
	newGenresThisMonth := 0
	for genre := range thisMonthGenres {
		if !beforeThisMonthGenres[genre] {
			newGenresThisMonth++
		}
	}
	newAreasThisMonth := 0
	for area := range thisMonthAreas {
		if !beforeThisMonthAreas[area] {
			newAreasThisMonth++
		}
	}

	// 先月の新規率を計算
	newPlacesLastMonth := 0
	for placeID := range lastMonthPlaces {
		if !beforeLastMonthPlaces[placeID] {
			newPlacesLastMonth++
		}
	}
	newGenresLastMonth := 0
	for genre := range lastMonthGenres {
		if !beforeLastMonthGenres[genre] {
			newGenresLastMonth++
		}
	}
	newAreasLastMonth := 0
	for area := range lastMonthAreas {
		if !beforeLastMonthAreas[area] {
			newAreasLastMonth++
		}
	}

	// 新規率を計算
	if len(thisMonthPlaces) > 0 {
		score.NewPlaceRatio = (float64(newPlacesThisMonth) / float64(len(thisMonthPlaces))) * 100
	}
	if len(thisMonthGenres) > 0 {
		score.NewGenreRatio = (float64(newGenresThisMonth) / float64(len(thisMonthGenres))) * 100
	}
	if len(thisMonthAreas) > 0 {
		score.NewAreaRatio = (float64(newAreasThisMonth) / float64(len(thisMonthAreas))) * 100
	}

	score.NewPlacesThisMonth = newPlacesThisMonth
	score.NewGenresThisMonth = newGenresThisMonth
	score.NewAreasThisMonth = newAreasThisMonth

	// 総合冒険度スコアを計算（重み付け平均）
	score.Score = int(score.NewPlaceRatio*0.5 + score.NewGenreRatio*0.3 + score.NewAreaRatio*0.2)
	if score.Score > 100 {
		score.Score = 100
	}

	// 先月のスコアを計算
	var lastMonthScore int
	if len(lastMonthPlaces) > 0 {
		lastPlaceRatio := (float64(newPlacesLastMonth) / float64(len(lastMonthPlaces))) * 100
		lastGenreRatio := 0.0
		if len(lastMonthGenres) > 0 {
			lastGenreRatio = (float64(newGenresLastMonth) / float64(len(lastMonthGenres))) * 100
		}
		lastAreaRatio := 0.0
		if len(lastMonthAreas) > 0 {
			lastAreaRatio = (float64(newAreasLastMonth) / float64(len(lastMonthAreas))) * 100
		}
		lastMonthScore = int(lastPlaceRatio*0.5 + lastGenreRatio*0.3 + lastAreaRatio*0.2)
	}

	score.ScoreChange = score.Score - lastMonthScore

	// グルメタイプを判定
	if score.Score >= 70 {
		score.GourmetType = "冒険家グルメ"
		score.GourmetTypeEmoji = "🚀"
		score.Message = "新しいお店を開拓するのが大好き！"
	} else if score.Score >= 40 {
		score.GourmetType = "バランス型グルメ"
		score.GourmetTypeEmoji = "⚖️"
		score.Message = "お気に入りと新規開拓のバランスが良いですね"
	} else {
		score.GourmetType = "安定志向グルメ"
		score.GourmetTypeEmoji = "🏠"
		score.Message = "お気に入りのお店を大切にするタイプ"
	}

	return score
}

// getAllPlacesForUser はユーザーの全店舗訪問記録を取得
func getAllPlacesForUser(userID string) ([]SearchResultPlace, error) {
	if DB == nil {
		return nil, nil
	}

	query := `
		SELECT srp.id, srp.search_history_id, srp.place_id, srp.place_name, 
		       COALESCE(srp.place_address, ''), srp.place_rating, srp.place_review_count,
		       COALESCE(srp.place_type, ''), srp.place_lat, srp.place_lng,
		       COALESCE(srp.ai_reason, ''), srp.ai_confidence, srp.rank_order, srp.created_at
		FROM search_result_places srp
		JOIN search_histories sh ON srp.search_history_id = sh.id
		WHERE sh.user_id = $1
		ORDER BY srp.created_at DESC
	`
	rows, err := DB.Query(query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var places []SearchResultPlace
	for rows.Next() {
		var p SearchResultPlace
		err := rows.Scan(
			&p.ID, &p.SearchHistoryID, &p.PlaceID, &p.PlaceName, &p.PlaceAddress,
			&p.PlaceRating, &p.PlaceReviewCount, &p.PlaceType, &p.PlaceLat, &p.PlaceLng,
			&p.AIReason, &p.AIConfidence, &p.RankOrder, &p.CreatedAt,
		)
		if err != nil {
			return nil, err
		}
		places = append(places, p)
	}
	return places, nil
}

// translatePlaceType は英語のplace_typeを日本語に変換
func translatePlaceType(placeType string) string {
	translations := map[string]string{
		"restaurant":          "レストラン",
		"cafe":                "カフェ",
		"bar":                 "バー",
		"bakery":              "パン屋",
		"meal_delivery":       "デリバリー",
		"meal_takeaway":       "テイクアウト",
		"japanese_restaurant": "和食",
		"chinese_restaurant":  "中華",
		"italian_restaurant":  "イタリアン",
		"french_restaurant":   "フレンチ",
		"korean_restaurant":   "韓国料理",
		"indian_restaurant":   "インド料理",
		"thai_restaurant":     "タイ料理",
		"vietnamese_restaurant": "ベトナム料理",
		"ramen_restaurant":    "ラーメン",
		"sushi_restaurant":    "寿司",
		"steak_house":         "ステーキ",
		"hamburger_restaurant": "ハンバーガー",
		"pizza_restaurant":    "ピザ",
		"seafood_restaurant":  "シーフード",
		"vegetarian_restaurant": "ベジタリアン",
		"fast_food_restaurant": "ファストフード",
		"ice_cream_shop":      "アイス",
		"dessert_shop":        "スイーツ",
		"coffee_shop":         "コーヒー",
	}
	
	if translated, ok := translations[placeType]; ok {
		return translated
	}
	return placeType
}

// extractAreaFromAddress は住所から市区町村を抽出
func extractAreaFromAddress(address string) string {
	// 日本の住所から市区町村を抽出する簡易実装
	// 例: "東京都渋谷区..." -> "渋谷区"
	// 例: "大阪府大阪市北区..." -> "大阪市北区"
	
	// 都道府県を除去
	prefixes := []string{"東京都", "北海道", "大阪府", "京都府"}
	for _, p := range prefixes {
		if len(address) > len(p) && address[:len(p)] == p {
			address = address[len(p):]
			break
		}
	}
	// 県を除去
	for i := 0; i < len(address)-3; i++ {
		if address[i:i+3] == "県" {
			address = address[i+3:]
			break
		}
	}
	
	// 市区町村を抽出
	for i := 0; i < len(address); i++ {
		r := []rune(address)
		if i < len(r) {
			char := string(r[i])
			if char == "市" || char == "区" || char == "町" || char == "村" {
				// 次の文字まで含める（「区」の後の番地などを除外）
				result := string(r[:i+1])
				// 「市」の後に「区」がある場合は「区」まで含める
				if char == "市" && i+1 < len(r) {
					for j := i + 1; j < len(r); j++ {
						if string(r[j]) == "区" {
							result = string(r[:j+1])
							break
						}
						// 数字が来たら終了
						if r[j] >= '0' && r[j] <= '9' {
							break
						}
					}
				}
				return result
			}
		}
	}
	
	// 抽出できない場合は先頭10文字
	r := []rune(address)
	if len(r) > 10 {
		return string(r[:10])
	}
	return address
}

// getPlaceTypeStats は店舗タイプ別統計を取得
func getPlaceTypeStats(userID string) ([]PlaceTypeCount, error) {
	query := `
		SELECT srp.place_type, COUNT(*) as count
		FROM search_result_places srp
		JOIN search_histories sh ON srp.search_history_id = sh.id
		WHERE sh.user_id = $1 AND srp.place_type IS NOT NULL AND srp.place_type != ''
		GROUP BY srp.place_type
		ORDER BY count DESC
		LIMIT 10
	`
	rows, err := DB.Query(query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var results []PlaceTypeCount
	for rows.Next() {
		var pt PlaceTypeCount
		if err := rows.Scan(&pt.Type, &pt.Count); err != nil {
			return nil, err
		}
		results = append(results, pt)
	}
	return results, nil
}

// sortAndLimitMoodCounts はMoodCountsをソートして上位N件を返す
func sortAndLimitMoodCounts(counts map[string]int, limit int) []MoodCount {
	var result []MoodCount
	for mood, count := range counts {
		result = append(result, MoodCount{Mood: mood, Count: count})
	}
	// 降順ソート
	for i := 0; i < len(result); i++ {
		for j := i + 1; j < len(result); j++ {
			if result[j].Count > result[i].Count {
				result[i], result[j] = result[j], result[i]
			}
		}
	}
	if len(result) > limit {
		result = result[:limit]
	}
	return result
}

// sortAndLimitKeywordCounts はKeywordCountsをソートして上位N件を返す
func sortAndLimitKeywordCounts(counts map[string]int, limit int) []KeywordCount {
	var result []KeywordCount
	for kw, count := range counts {
		result = append(result, KeywordCount{Keyword: kw, Count: count})
	}
	for i := 0; i < len(result); i++ {
		for j := i + 1; j < len(result); j++ {
			if result[j].Count > result[i].Count {
				result[i], result[j] = result[j], result[i]
			}
		}
	}
	if len(result) > limit {
		result = result[:limit]
	}
	return result
}

// sortAndLimitAreaCounts はAreaCountsをソートして上位N件を返す
func sortAndLimitAreaCounts(counts map[string]int, limit int) []AreaCount {
	var result []AreaCount
	for area, count := range counts {
		result = append(result, AreaCount{Area: area, Count: count})
	}
	for i := 0; i < len(result); i++ {
		for j := i + 1; j < len(result); j++ {
			if result[j].Count > result[i].Count {
				result[i], result[j] = result[j], result[i]
			}
		}
	}
	if len(result) > limit {
		result = result[:limit]
	}
	return result
}

// sortAndLimitPlaceTypeCounts はPlaceTypeCountsをソートして上位N件を返す
func sortAndLimitPlaceTypeCounts(counts map[string]int, limit int) []PlaceTypeCount {
	var result []PlaceTypeCount
	for t, count := range counts {
		result = append(result, PlaceTypeCount{Type: t, Count: count})
	}
	for i := 0; i < len(result); i++ {
		for j := i + 1; j < len(result); j++ {
			if result[j].Count > result[i].Count {
				result[i], result[j] = result[j], result[i]
			}
		}
	}
	if len(result) > limit {
		result = result[:limit]
	}
	return result
}

// getMonthlyTrend は最新N月の月別集計を返す
func getMonthlyTrend(counts map[string]int, months int) []MonthlyCount {
	jst := time.FixedZone("JST", 9*60*60)
	now := time.Now().In(jst)
	var result []MonthlyCount
	
	for i := months - 1; i >= 0; i-- {
		t := now.AddDate(0, -i, 0)
		key := t.Format("2006-01")
		count := counts[key]
		result = append(result, MonthlyCount{
			Month: key,
			Count: count,
		})
	}
	return result
}

// calculateRecommendations は履歴ベースの推薦を計算
func calculateRecommendations(histories []SearchHistory, placeTypeCounts map[string]int, timeStats TimeSlotStats, areaCounts map[string]int) *Recommendations {
	rec := &Recommendations{
		PersonalizedTips:    []PersonalizedTip{},
		UnexploredGenres:    []UnexploredGenre{},
		UnexploredAreas:     []string{},
		ContrastSuggestions: []ContrastSuggestion{},
	}

	// 全ジャンルリスト
	allGenres := []string{
		"japanese_restaurant", "chinese_restaurant", "italian_restaurant", "french_restaurant",
		"korean_restaurant", "indian_restaurant", "thai_restaurant", "vietnamese_restaurant",
		"ramen_restaurant", "sushi_restaurant", "steak_house", "hamburger_restaurant",
		"pizza_restaurant", "seafood_restaurant", "vegetarian_restaurant", "fast_food_restaurant",
		"cafe", "bar", "bakery", "ice_cream_shop", "dessert_shop", "coffee_shop",
	}

	// 訪問済みジャンル
	visitedGenres := make(map[string]bool)
	for genre := range placeTypeCounts {
		visitedGenres[genre] = true
	}

	// トップジャンルを特定
	var topGenre string
	var topGenreCount int
	for genre, count := range placeTypeCounts {
		if count > topGenreCount {
			topGenre = genre
			topGenreCount = count
		}
	}

	// === 1. パーソナライズされた推薦を生成 ===
	
	// 時間帯ベースの推薦
	totalTimeSlots := timeStats.Morning + timeStats.Lunch + timeStats.Afternoon + timeStats.Dinner + timeStats.Night
	if totalTimeSlots > 0 {
		// 夜利用が多い場合
		if float64(timeStats.Dinner+timeStats.Night)/float64(totalTimeSlots) > 0.6 {
			rec.PersonalizedTips = append(rec.PersonalizedTips, PersonalizedTip{
				Title:       "深夜営業のお店を探してみては？",
				Description: "遅くまでやっているお店で、ゆっくり食事を楽しめます",
				Reason:      "夜の利用が多いあなたにぴったり",
				Icon:        "🌙",
				Category:    "time",
			})
		}
		// ランチ利用が多い場合
		if float64(timeStats.Lunch)/float64(totalTimeSlots) > 0.5 {
			rec.PersonalizedTips = append(rec.PersonalizedTips, PersonalizedTip{
				Title:       "ランチセットがお得なお店",
				Description: "お昼のセットメニューでコスパ良く",
				Reason:      "ランチタイムの利用が多いあなたに",
				Icon:        "☀️",
				Category:    "time",
			})
		}
	}

	// ジャンルベースの推薦（対比提案）
	if topGenre != "" && topGenreCount >= 2 {
		topGenreJa := translatePlaceType(topGenre)
		
		// 対比となるジャンルを提案
		contrastGenres := getContrastGenres(topGenre)
		for _, contrast := range contrastGenres {
			if !visitedGenres[contrast.genre] {
				rec.ContrastSuggestions = append(rec.ContrastSuggestions, ContrastSuggestion{
					CurrentTrend: topGenreJa + "が多め",
					Suggestion:   translatePlaceType(contrast.genre) + "はいかがですか？",
					Reason:       contrast.reason,
				})
				break
			}
		}

		// トップジャンルからの気分転換提案
		rec.PersonalizedTips = append(rec.PersonalizedTips, PersonalizedTip{
			Title:       "気分転換に別ジャンルも",
			Description: "最近" + topGenreJa + "が多めです。たまには違うジャンルも楽しんでみては？",
			Reason:      topGenreJa + "の検索が" + string(rune('0'+topGenreCount)) + "回以上",
			Icon:        "🔄",
			Category:    "genre",
		})
	}

	// エリアベースの推薦
	if len(areaCounts) > 0 {
		var topArea string
		var topAreaCount int
		for area, count := range areaCounts {
			if count > topAreaCount {
				topArea = area
				topAreaCount = count
			}
		}
		if topAreaCount >= 2 {
			rec.PersonalizedTips = append(rec.PersonalizedTips, PersonalizedTip{
				Title:       "新しいエリアを開拓してみては？",
				Description: topArea + "以外のエリアでも美味しいお店を発見できるかも",
				Reason:      topArea + "での検索が多いあなたへ",
				Icon:        "📍",
				Category:    "area",
			})
		}
	}

	// === 2. 未開拓ジャンルを提案 ===
	genreRelations := getGenreRelations()
	
	for _, genre := range allGenres {
		if !visitedGenres[genre] {
			// 関連する訪問済みジャンルを探す
			var relatedVisited []string
			if relations, ok := genreRelations[genre]; ok {
				for _, related := range relations {
					if visitedGenres[related] {
						relatedVisited = append(relatedVisited, translatePlaceType(related))
					}
				}
			}
			
			if len(relatedVisited) > 0 {
				rec.UnexploredGenres = append(rec.UnexploredGenres, UnexploredGenre{
					Genre:         translatePlaceType(genre),
					RelatedGenres: relatedVisited,
					EntryPoint:    getEntryPoint(genre),
					Reason:        relatedVisited[0] + "が好きなら、" + translatePlaceType(genre) + "もきっと気に入るはず",
				})
			}
		}
	}
	
	// 未開拓ジャンルは最大3つまで
	if len(rec.UnexploredGenres) > 3 {
		rec.UnexploredGenres = rec.UnexploredGenres[:3]
	}

	return rec
}

// getContrastGenres は対比となるジャンルを返す
type contrastGenre struct {
	genre  string
	reason string
}

func getContrastGenres(genre string) []contrastGenre {
	contrasts := map[string][]contrastGenre{
		"ramen_restaurant": {
			{genre: "japanese_restaurant", reason: "ラーメン以外の和食で、ヘルシーに"},
			{genre: "italian_restaurant", reason: "麺つながりでパスタも"},
		},
		"japanese_restaurant": {
			{genre: "chinese_restaurant", reason: "アジア料理つながりで中華も"},
			{genre: "italian_restaurant", reason: "洋食も試してみては？"},
		},
		"italian_restaurant": {
			{genre: "french_restaurant", reason: "同じ欧州料理でフレンチも"},
			{genre: "japanese_restaurant", reason: "和食でさっぱりと"},
		},
		"chinese_restaurant": {
			{genre: "korean_restaurant", reason: "アジア料理つながりで韓国料理も"},
			{genre: "thai_restaurant", reason: "スパイシー系でタイ料理も"},
		},
		"korean_restaurant": {
			{genre: "japanese_restaurant", reason: "焼肉の次は和食もおすすめ"},
		},
		"fast_food_restaurant": {
			{genre: "cafe", reason: "たまにはゆっくりカフェで"},
			{genre: "japanese_restaurant", reason: "和食でバランスを"},
		},
		"cafe": {
			{genre: "bar", reason: "夜はバーでリラックス"},
		},
		"ice_cream_shop": {
			{genre: "cafe", reason: "スイーツならカフェも"},
			{genre: "bakery", reason: "パン屋さんのスイーツも美味しい"},
		},
		"dessert_shop": {
			{genre: "cafe", reason: "カフェでゆっくりスイーツタイム"},
		},
	}
	
	if c, ok := contrasts[genre]; ok {
		return c
	}
	// デフォルト
	return []contrastGenre{
		{genre: "japanese_restaurant", reason: "和食でリフレッシュ"},
	}
}

// getGenreRelations はジャンル間の関連性を返す
func getGenreRelations() map[string][]string {
	return map[string][]string{
		"sushi_restaurant":      {"japanese_restaurant", "seafood_restaurant"},
		"ramen_restaurant":      {"japanese_restaurant", "chinese_restaurant"},
		"italian_restaurant":    {"french_restaurant", "pizza_restaurant"},
		"french_restaurant":     {"italian_restaurant"},
		"korean_restaurant":     {"japanese_restaurant", "chinese_restaurant"},
		"thai_restaurant":       {"vietnamese_restaurant", "indian_restaurant", "chinese_restaurant"},
		"vietnamese_restaurant": {"thai_restaurant", "chinese_restaurant"},
		"indian_restaurant":     {"thai_restaurant"},
		"steak_house":           {"hamburger_restaurant", "japanese_restaurant"},
		"hamburger_restaurant":  {"fast_food_restaurant", "steak_house"},
		"pizza_restaurant":      {"italian_restaurant", "fast_food_restaurant"},
		"seafood_restaurant":    {"japanese_restaurant", "sushi_restaurant"},
		"bakery":                {"cafe", "dessert_shop"},
		"dessert_shop":          {"cafe", "ice_cream_shop", "bakery"},
		"ice_cream_shop":        {"dessert_shop", "cafe"},
		"coffee_shop":           {"cafe"},
		"bar":                   {"cafe"},
	}
}

// getEntryPoint は未開拓ジャンルへの入り口となる提案を返す
func getEntryPoint(genre string) string {
	entryPoints := map[string]string{
		"sushi_restaurant":      "まずは回転寿司から気軽に",
		"ramen_restaurant":      "人気ラーメン店ランキングをチェック",
		"italian_restaurant":    "パスタランチセットがおすすめ",
		"french_restaurant":     "カジュアルフレンチから始めてみては",
		"korean_restaurant":     "サムギョプサルやチーズタッカルビが人気",
		"indian_restaurant":     "ナンカレーセットが定番",
		"thai_restaurant":       "パッタイやグリーンカレーから",
		"vietnamese_restaurant": "フォーやバインミーが入りやすい",
		"steak_house":           "ランチステーキがお手頃",
		"hamburger_restaurant":  "グルメバーガー店を試してみて",
		"pizza_restaurant":      "窯焼きピザのお店がおすすめ",
		"seafood_restaurant":    "海鮮丼や刺身定食から",
		"bakery":                "朝のモーニングセットがおすすめ",
		"dessert_shop":          "季節限定スイーツをチェック",
		"ice_cream_shop":        "人気のジェラート店へ",
		"coffee_shop":           "スペシャルティコーヒーを試してみて",
		"bar":                   "カジュアルバルから始めてみては",
		"cafe":                  "おしゃれカフェでまったり",
	}
	
	if entry, ok := entryPoints[genre]; ok {
		return entry
	}
	return "まずは気軽に試してみて"
}

// MapData はマイグルメマップ用のデータ
type MapData struct {
	Markers        []MapMarker     `json:"markers"`
	AreaHeatmap    []AreaHeat      `json:"areaHeatmap"`
	CenterLat      float64         `json:"centerLat"`
	CenterLng      float64         `json:"centerLng"`
	TotalPlaces    int             `json:"totalPlaces"`
	TotalAreas     int             `json:"totalAreas"`
	GenreBreakdown []GenreMapCount `json:"genreBreakdown"`
}

// MapMarker は地図上のマーカー
type MapMarker struct {
	PlaceID      string   `json:"placeId"`
	PlaceName    string   `json:"placeName"`
	PlaceAddress string   `json:"placeAddress"`
	Lat          float64  `json:"lat"`
	Lng          float64  `json:"lng"`
	Genre        string   `json:"genre"`
	GenreRaw     string   `json:"genreRaw"`
	VisitCount   int      `json:"visitCount"`
	LastVisit    string   `json:"lastVisit"`
	Rating       *float64 `json:"rating,omitempty"`
}

// AreaHeat はエリアごとの訪問頻度
type AreaHeat struct {
	Area      string  `json:"area"`
	Lat       float64 `json:"lat"`
	Lng       float64 `json:"lng"`
	Count     int     `json:"count"`
	Intensity float64 `json:"intensity"`
}

// GenreMapCount はジャンル別の店舗数
type GenreMapCount struct {
	Genre string `json:"genre"`
	Count int    `json:"count"`
	Color string `json:"color"`
}

// GetMapData はマイグルメマップ用のデータを取得
func GetMapData(userID string) (*MapData, error) {
	if DB == nil {
		return nil, nil
	}

	mapData := &MapData{
		Markers:        []MapMarker{},
		AreaHeatmap:    []AreaHeat{},
		GenreBreakdown: []GenreMapCount{},
	}

	places, err := getAllPlacesForUser(userID)
	if err != nil {
		return nil, err
	}

	if len(places) == 0 {
		return mapData, nil
	}

	placeVisits := make(map[string]int)
	placeLastVisit := make(map[string]time.Time)
	placeData := make(map[string]SearchResultPlace)
	genreCounts := make(map[string]int)
	areaCoords := make(map[string]struct{ lat, lng float64; count int })

	jst := time.FixedZone("JST", 9*60*60)

	for _, p := range places {
		placeVisits[p.PlaceID]++
		
		if p.PlaceLat != nil && p.PlaceLng != nil {
			if existing, ok := placeData[p.PlaceID]; !ok || (existing.PlaceLat == nil) {
				placeData[p.PlaceID] = p
			}
		} else if _, ok := placeData[p.PlaceID]; !ok {
			placeData[p.PlaceID] = p
		}

		visitTime := p.CreatedAt.In(jst)
		if last, ok := placeLastVisit[p.PlaceID]; !ok || visitTime.After(last) {
			placeLastVisit[p.PlaceID] = visitTime
		}

		if p.PlaceType != "" {
			genreCounts[p.PlaceType]++
		}

		if p.PlaceLat != nil && p.PlaceLng != nil {
			area := extractAreaFromAddress(p.PlaceAddress)
			if area != "" {
				if existing, ok := areaCoords[area]; ok {
					areaCoords[area] = struct{ lat, lng float64; count int }{
						lat:   (existing.lat*float64(existing.count) + *p.PlaceLat) / float64(existing.count+1),
						lng:   (existing.lng*float64(existing.count) + *p.PlaceLng) / float64(existing.count+1),
						count: existing.count + 1,
					}
				} else {
					areaCoords[area] = struct{ lat, lng float64; count int }{
						lat:   *p.PlaceLat,
						lng:   *p.PlaceLng,
						count: 1,
					}
				}
			}
		}
	}

	var sumLat, sumLng float64
	var coordCount int

	for placeID, data := range placeData {
		if data.PlaceLat == nil || data.PlaceLng == nil {
			continue
		}

		marker := MapMarker{
			PlaceID:      placeID,
			PlaceName:    data.PlaceName,
			PlaceAddress: data.PlaceAddress,
			Lat:          *data.PlaceLat,
			Lng:          *data.PlaceLng,
			Genre:        translatePlaceType(data.PlaceType),
			GenreRaw:     data.PlaceType,
			VisitCount:   placeVisits[placeID],
			Rating:       data.PlaceRating,
		}

		if lastVisit, ok := placeLastVisit[placeID]; ok {
			marker.LastVisit = lastVisit.Format("2006-01-02")
		}

		mapData.Markers = append(mapData.Markers, marker)

		sumLat += *data.PlaceLat
		sumLng += *data.PlaceLng
		coordCount++
	}

	if coordCount > 0 {
		mapData.CenterLat = sumLat / float64(coordCount)
		mapData.CenterLng = sumLng / float64(coordCount)
	}

	maxAreaCount := 0
	for _, data := range areaCoords {
		if data.count > maxAreaCount {
			maxAreaCount = data.count
		}
	}

	for area, data := range areaCoords {
		intensity := 0.0
		if maxAreaCount > 0 {
			intensity = float64(data.count) / float64(maxAreaCount)
		}
		mapData.AreaHeatmap = append(mapData.AreaHeatmap, AreaHeat{
			Area:      area,
			Lat:       data.lat,
			Lng:       data.lng,
			Count:     data.count,
			Intensity: intensity,
		})
	}

	genreColors := map[string]string{
		"japanese_restaurant": "#dc2626",
		"chinese_restaurant":  "#ea580c",
		"italian_restaurant":  "#16a34a",
		"french_restaurant":   "#2563eb",
		"korean_restaurant":   "#9333ea",
		"ramen_restaurant":    "#eab308",
		"cafe":                "#8b5cf6",
		"bar":                 "#6366f1",
		"ice_cream_shop":      "#ec4899",
		"dessert_shop":        "#f472b6",
	}

	for genre, count := range genreCounts {
		color := "#6b7280"
		if c, ok := genreColors[genre]; ok {
			color = c
		}
		mapData.GenreBreakdown = append(mapData.GenreBreakdown, GenreMapCount{
			Genre: translatePlaceType(genre),
			Count: count,
			Color: color,
		})
	}

	for i := 0; i < len(mapData.GenreBreakdown); i++ {
		for j := i + 1; j < len(mapData.GenreBreakdown); j++ {
			if mapData.GenreBreakdown[j].Count > mapData.GenreBreakdown[i].Count {
				mapData.GenreBreakdown[i], mapData.GenreBreakdown[j] = mapData.GenreBreakdown[j], mapData.GenreBreakdown[i]
			}
		}
	}

	mapData.TotalPlaces = len(mapData.Markers)
	mapData.TotalAreas = len(mapData.AreaHeatmap)

	return mapData, nil
}
