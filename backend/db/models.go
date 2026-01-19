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
	ID                string       `json:"id"`
	UserID            string       `json:"userId"`
	AnalysisCount     int          `json:"analysisCount"`
	PreferenceSummary string       `json:"preferenceSummary,omitempty"`
	FavoriteCuisines  []string     `json:"favoriteCuisines,omitempty"`
	TasteScores       *TasteScores `json:"tasteScores,omitempty"`
	Insights          []string     `json:"insights,omitempty"`
	Recommendations   []string     `json:"recommendations,omitempty"`
	LastAnalyzedAt    *time.Time   `json:"lastAnalyzedAt,omitempty"`
	CreatedAt         time.Time    `json:"createdAt"`
	UpdatedAt         time.Time    `json:"updatedAt"`
}

// SavedPlace represents a place saved by user (favorites)
type SavedPlace struct {
	ID                 string    `json:"id"`
	UserID             string    `json:"userId"`
	PlaceID            string    `json:"placeId"`
	PlaceName          string    `json:"placeName"`
	PlaceAddress       string    `json:"placeAddress,omitempty"`
	PlaceRating        *float64  `json:"placeRating,omitempty"`
	PlaceReviewCount   *int      `json:"placeReviewCount,omitempty"`
	PlaceType          string    `json:"placeType,omitempty"`
	PlaceLat           *float64  `json:"placeLat,omitempty"`
	PlaceLng           *float64  `json:"placeLng,omitempty"`
	PlacePhone         string    `json:"placePhone,omitempty"`
	PlaceWebsite       string    `json:"placeWebsite,omitempty"`
	PlaceGoogleMapsUri string    `json:"placeGoogleMapsUri,omitempty"`
	PhotoUrl           string    `json:"photoUrl,omitempty"`
	Note               string    `json:"note,omitempty"`
	CreatedAt          time.Time `json:"createdAt"`
}

// DefaultUserID is the guest user ID for unauthenticated users
const DefaultUserID = "00000000-0000-0000-0000-000000000001"

// ========== SavedPlace Functions ==========

// SavePlace saves a place to user's favorites
func SavePlace(place *SavedPlace) error {
	if DB == nil {
		return nil
	}

	query := `
		INSERT INTO saved_places 
		(user_id, place_id, place_name, place_address, place_rating, place_review_count,
		 place_type, place_lat, place_lng, place_phone, place_website, place_google_maps_uri, photo_url, note)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
		ON CONFLICT (user_id, place_id) DO UPDATE SET
			place_name = EXCLUDED.place_name,
			place_address = EXCLUDED.place_address,
			place_rating = EXCLUDED.place_rating,
			place_review_count = EXCLUDED.place_review_count,
			place_type = EXCLUDED.place_type,
			place_lat = EXCLUDED.place_lat,
			place_lng = EXCLUDED.place_lng,
			place_phone = EXCLUDED.place_phone,
			place_website = EXCLUDED.place_website,
			place_google_maps_uri = EXCLUDED.place_google_maps_uri,
			photo_url = EXCLUDED.photo_url,
			note = COALESCE(EXCLUDED.note, saved_places.note)
		RETURNING id, created_at
	`
	err := DB.QueryRow(
		query,
		place.UserID,
		place.PlaceID,
		place.PlaceName,
		place.PlaceAddress,
		place.PlaceRating,
		place.PlaceReviewCount,
		place.PlaceType,
		place.PlaceLat,
		place.PlaceLng,
		place.PlacePhone,
		place.PlaceWebsite,
		place.PlaceGoogleMapsUri,
		place.PhotoUrl,
		place.Note,
	).Scan(&place.ID, &place.CreatedAt)

	return err
}

// DeleteSavedPlace removes a place from user's favorites
func DeleteSavedPlace(userID string, placeID string) error {
	if DB == nil {
		return nil
	}

	query := `DELETE FROM saved_places WHERE user_id = $1 AND place_id = $2`
	_, err := DB.Exec(query, userID, placeID)
	return err
}

// GetSavedPlaces retrieves all saved places for a user
func GetSavedPlaces(userID string, limit int, offset int) ([]SavedPlace, error) {
	if DB == nil {
		return []SavedPlace{}, nil
	}

	query := `
		SELECT id, user_id, place_id, place_name, 
		       COALESCE(place_address, ''), place_rating, place_review_count,
		       COALESCE(place_type, ''), place_lat, place_lng,
		       COALESCE(place_phone, ''), COALESCE(place_website, ''),
		       COALESCE(place_google_maps_uri, ''), COALESCE(photo_url, ''),
		       COALESCE(note, ''), created_at
		FROM saved_places
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT $2 OFFSET $3
	`
	rows, err := DB.Query(query, userID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var places []SavedPlace
	for rows.Next() {
		var p SavedPlace
		err := rows.Scan(
			&p.ID, &p.UserID, &p.PlaceID, &p.PlaceName, &p.PlaceAddress,
			&p.PlaceRating, &p.PlaceReviewCount, &p.PlaceType, &p.PlaceLat, &p.PlaceLng,
			&p.PlacePhone, &p.PlaceWebsite, &p.PlaceGoogleMapsUri, &p.PhotoUrl,
			&p.Note, &p.CreatedAt,
		)
		if err != nil {
			return nil, err
		}
		places = append(places, p)
	}

	return places, nil
}

// GetAllSavedPlaces retrieves all saved places for a user (no limit)
func GetAllSavedPlaces(userID string) ([]SavedPlace, error) {
	if DB == nil {
		return []SavedPlace{}, nil
	}

	query := `
		SELECT id, user_id, place_id, place_name, 
		       COALESCE(place_address, ''), place_rating, place_review_count,
		       COALESCE(place_type, ''), place_lat, place_lng,
		       COALESCE(place_phone, ''), COALESCE(place_website, ''),
		       COALESCE(place_google_maps_uri, ''), COALESCE(photo_url, ''),
		       COALESCE(note, ''), created_at
		FROM saved_places
		WHERE user_id = $1
		ORDER BY created_at DESC
	`
	rows, err := DB.Query(query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var places []SavedPlace
	for rows.Next() {
		var p SavedPlace
		err := rows.Scan(
			&p.ID, &p.UserID, &p.PlaceID, &p.PlaceName, &p.PlaceAddress,
			&p.PlaceRating, &p.PlaceReviewCount, &p.PlaceType, &p.PlaceLat, &p.PlaceLng,
			&p.PlacePhone, &p.PlaceWebsite, &p.PlaceGoogleMapsUri, &p.PhotoUrl,
			&p.Note, &p.CreatedAt,
		)
		if err != nil {
			return nil, err
		}
		places = append(places, p)
	}

	return places, nil
}

// GetSavedPlacesCount returns the count of saved places for a user
func GetSavedPlacesCount(userID string) (int, error) {
	if DB == nil {
		return 0, nil
	}

	var count int
	query := `SELECT COUNT(*) FROM saved_places WHERE user_id = $1`
	err := DB.QueryRow(query, userID).Scan(&count)
	return count, err
}

// IsSavedPlace checks if a place is saved by the user
func IsSavedPlace(userID string, placeID string) (bool, error) {
	if DB == nil {
		return false, nil
	}

	var exists bool
	query := `SELECT EXISTS(SELECT 1 FROM saved_places WHERE user_id = $1 AND place_id = $2)`
	err := DB.QueryRow(query, userID, placeID).Scan(&exists)
	return exists, err
}

// GetSavedPlaceIDs returns all saved place IDs for a user (for quick lookup)
func GetSavedPlaceIDs(userID string) (map[string]bool, error) {
	if DB == nil {
		return map[string]bool{}, nil
	}

	query := `SELECT place_id FROM saved_places WHERE user_id = $1`
	rows, err := DB.Query(query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := make(map[string]bool)
	for rows.Next() {
		var placeID string
		if err := rows.Scan(&placeID); err != nil {
			return nil, err
		}
		result[placeID] = true
	}

	return result, nil
}

// ========== UserPreference Functions ==========

// GetUserPreference retrieves user preferences
func GetUserPreference(userID string) (*UserPreference, error) {
	if DB == nil {
		return nil, nil
	}

	query := `
		SELECT id, user_id, analysis_count, preference_summary, favorite_cuisines, 
		       taste_scores, insights, recommendations,
		       last_analyzed_at, created_at, updated_at
		FROM user_preferences
		WHERE user_id = $1
	`
	var p UserPreference
	var tasteScoresJSON []byte
	err := DB.QueryRow(query, userID).Scan(
		&p.ID, &p.UserID, &p.AnalysisCount, &p.PreferenceSummary,
		pq.Array(&p.FavoriteCuisines),
		&tasteScoresJSON, pq.Array(&p.Insights), pq.Array(&p.Recommendations),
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

	return &p, nil
}

// UpsertUserPreference creates or updates user preferences
func UpsertUserPreference(pref *UserPreference) error {
	if DB == nil {
		return nil
	}

	var tasteScoresJSON interface{}
	if pref.TasteScores != nil {
		tsBytes, err := json.Marshal(pref.TasteScores)
		if err == nil {
			tasteScoresJSON = tsBytes
		}
	}

	query := `
		INSERT INTO user_preferences 
		(user_id, analysis_count, preference_summary, favorite_cuisines, 
		 taste_scores, insights, recommendations, last_analyzed_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		ON CONFLICT (user_id) 
		DO UPDATE SET 
			analysis_count = EXCLUDED.analysis_count,
			preference_summary = EXCLUDED.preference_summary,
			favorite_cuisines = EXCLUDED.favorite_cuisines,
			taste_scores = EXCLUDED.taste_scores,
			insights = EXCLUDED.insights,
			recommendations = EXCLUDED.recommendations,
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
		tasteScoresJSON,
		pq.Array(pref.Insights),
		pq.Array(pref.Recommendations),
		pref.LastAnalyzedAt,
	).Scan(&pref.ID, &pref.CreatedAt, &pref.UpdatedAt)

	return err
}

// ========== Map Data Functions (based on saved_places) ==========

// MapData はマイグルメマップ用のデータ
type MapData struct {
	Markers        []MapMarker     `json:"markers"`
	CenterLat      float64         `json:"centerLat"`
	CenterLng      float64         `json:"centerLng"`
	TotalPlaces    int             `json:"totalPlaces"`
	GenreBreakdown []GenreMapCount `json:"genreBreakdown"`
}

// MapMarker は地図上のマーカー
type MapMarker struct {
	PlaceID          string   `json:"placeId"`
	PlaceName        string   `json:"placeName"`
	PlaceAddress     string   `json:"placeAddress"`
	Lat              float64  `json:"lat"`
	Lng              float64  `json:"lng"`
	Genre            string   `json:"genre"`
	GenreRaw         string   `json:"genreRaw"`
	Rating           *float64 `json:"rating,omitempty"`
	PhotoUrl         string   `json:"photoUrl,omitempty"`
	GoogleMapsUri    string   `json:"googleMapsUri,omitempty"`
	SavedAt          string   `json:"savedAt"`
}

// GenreMapCount はジャンル別の店舗数
type GenreMapCount struct {
	Genre string `json:"genre"`
	Count int    `json:"count"`
	Color string `json:"color"`
}

// GetMapData はマイグルメマップ用のデータを取得（saved_placesベース）
func GetMapData(userID string) (*MapData, error) {
	if DB == nil {
		return nil, nil
	}

	mapData := &MapData{
		Markers:        []MapMarker{},
		GenreBreakdown: []GenreMapCount{},
	}

	places, err := GetAllSavedPlaces(userID)
	if err != nil {
		return nil, err
	}

	if len(places) == 0 {
		return mapData, nil
	}

	genreCounts := make(map[string]int)
	var sumLat, sumLng float64
	var coordCount int

	jst := time.FixedZone("JST", 9*60*60)

	for _, p := range places {
		if p.PlaceLat == nil || p.PlaceLng == nil {
			continue
		}

		marker := MapMarker{
			PlaceID:       p.PlaceID,
			PlaceName:     p.PlaceName,
			PlaceAddress:  p.PlaceAddress,
			Lat:           *p.PlaceLat,
			Lng:           *p.PlaceLng,
			Genre:         translatePlaceType(p.PlaceType),
			GenreRaw:      p.PlaceType,
			Rating:        p.PlaceRating,
			PhotoUrl:      p.PhotoUrl,
			GoogleMapsUri: p.PlaceGoogleMapsUri,
			SavedAt:       p.CreatedAt.In(jst).Format("2006-01-02"),
		}

		mapData.Markers = append(mapData.Markers, marker)

		sumLat += *p.PlaceLat
		sumLng += *p.PlaceLng
		coordCount++

		if p.PlaceType != "" {
			genreCounts[p.PlaceType]++
		}
	}

	if coordCount > 0 {
		mapData.CenterLat = sumLat / float64(coordCount)
		mapData.CenterLng = sumLng / float64(coordCount)
	}

	// ジャンル別カウント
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

	// 降順ソート
	for i := 0; i < len(mapData.GenreBreakdown); i++ {
		for j := i + 1; j < len(mapData.GenreBreakdown); j++ {
			if mapData.GenreBreakdown[j].Count > mapData.GenreBreakdown[i].Count {
				mapData.GenreBreakdown[i], mapData.GenreBreakdown[j] = mapData.GenreBreakdown[j], mapData.GenreBreakdown[i]
			}
		}
	}

	mapData.TotalPlaces = len(mapData.Markers)

	return mapData, nil
}

// translatePlaceType は英語のplace_typeを日本語に変換
func translatePlaceType(placeType string) string {
	translations := map[string]string{
		"restaurant":           "レストラン",
		"cafe":                 "カフェ",
		"bar":                  "バー",
		"bakery":               "パン屋",
		"meal_delivery":        "デリバリー",
		"meal_takeaway":        "テイクアウト",
		"japanese_restaurant":  "和食",
		"chinese_restaurant":   "中華",
		"italian_restaurant":   "イタリアン",
		"french_restaurant":    "フレンチ",
		"korean_restaurant":    "韓国料理",
		"indian_restaurant":    "インド料理",
		"thai_restaurant":      "タイ料理",
		"vietnamese_restaurant": "ベトナム料理",
		"ramen_restaurant":     "ラーメン",
		"sushi_restaurant":     "寿司",
		"steak_house":          "ステーキ",
		"hamburger_restaurant": "ハンバーガー",
		"pizza_restaurant":     "ピザ",
		"seafood_restaurant":   "シーフード",
		"vegetarian_restaurant": "ベジタリアン",
		"fast_food_restaurant": "ファストフード",
		"ice_cream_shop":       "アイス",
		"dessert_shop":         "スイーツ",
		"coffee_shop":          "コーヒー",
	}

	if translated, ok := translations[placeType]; ok {
		return translated
	}
	return placeType
}
