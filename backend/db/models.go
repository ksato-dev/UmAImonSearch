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

