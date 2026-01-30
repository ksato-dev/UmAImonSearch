package main

import (
	"context"
	"encoding/json"
	"math"
	"net/http"
	"regexp"
	"strconv"
	"strings"

	"github.com/logbii/hack1_sato/backend/google"
	"github.com/logbii/hack1_sato/backend/vertexai"
)

// calculateDistance は2点間の距離を計算（メートル）
func calculateDistance(lat1, lng1, lat2, lng2 float64) float64 {
	const R = 6371000 // 地球の半径（メートル）

	lat1Rad := lat1 * math.Pi / 180
	lat2Rad := lat2 * math.Pi / 180
	dLat := (lat2 - lat1) * math.Pi / 180
	dLng := (lng2 - lng1) * math.Pi / 180

	a := math.Sin(dLat/2)*math.Sin(dLat/2) +
		math.Cos(lat1Rad)*math.Cos(lat2Rad)*
			math.Sin(dLng/2)*math.Sin(dLng/2)
	c := 2 * math.Atan2(math.Sqrt(a), math.Sqrt(1-a))

	return R * c
}

// PlaceWithDistance は場所と距離のペア
type PlaceWithDistance struct {
	Place      google.Place
	Distance   float64
	Similarity float64
}

// filterAndSortPlacesByDistance は指定範囲内の場所を距離順にソートして返す
func filterAndSortPlacesByDistance(places []google.Place, centerLat, centerLng, radiusMeters float64, limit int) []google.Place {
	placesWithDistance := make([]PlaceWithDistance, 0)
	for _, place := range places {
		distance := calculateDistance(centerLat, centerLng, place.Location.Latitude, place.Location.Longitude)
		if distance <= radiusMeters {
			placesWithDistance = append(placesWithDistance, PlaceWithDistance{
				Place:    place,
				Distance: distance,
			})
		}
	}

	// 距離でソート（近い順）
	for i := 0; i < len(placesWithDistance); i++ {
		for j := i + 1; j < len(placesWithDistance); j++ {
			if placesWithDistance[i].Distance > placesWithDistance[j].Distance {
				placesWithDistance[i], placesWithDistance[j] = placesWithDistance[j], placesWithDistance[i]
			}
		}
	}

	// 指定件数だけ取り出す
	result := make([]google.Place, 0)
	count := len(placesWithDistance)
	if limit > 0 && limit < count {
		count = limit
	}

	for i := 0; i < count; i++ {
		result = append(result, placesWithDistance[i].Place)
	}

	return result
}

// filterPlacesByEmbedding はエンベディングでキーワードとの類似度をチェックしてフィルタリング
func filterPlacesByEmbedding(ctx context.Context, places []google.Place, keyword string, minSimilarity float64) []google.Place {
	if embeddingClient == nil {
		return places
	}

	if keyword == "" {
		return places
	}

	// 店舗の説明文を事前に作成
	placeDescriptions := make([]string, len(places))
	for i, place := range places {
		cleanName := removeBranchName(place.DisplayName.Text)
		description := cleanName

		if place.PrimaryTypeDisplayName.Text != "" {
			description += " " + place.PrimaryTypeDisplayName.Text
		}
		typeCount := 0
		for _, t := range place.Types {
			if typeCount >= 3 {
				break
			}
			description += " " + t
			typeCount++
		}
		placeDescriptions[i] = description
	}

	// 完全一致チェック
	filtered := make([]google.Place, 0)
	nonExactMatchIndices := make([]int, 0)

	for i, description := range placeDescriptions {
		if strings.Contains(strings.ToLower(description), strings.ToLower(keyword)) {
			filtered = append(filtered, places[i])
		} else {
			nonExactMatchIndices = append(nonExactMatchIndices, i)
		}
	}

	if len(nonExactMatchIndices) == 0 {
		return filtered
	}

	// 完全一致しなかった店舗のdescriptionのみを取得
	nonExactMatchDescriptions := make([]string, len(nonExactMatchIndices))
	for i, idx := range nonExactMatchIndices {
		nonExactMatchDescriptions[i] = placeDescriptions[idx]
	}

	// キーワードのエンベディングを取得
	keywordEmbedding, err := embeddingClient.GetEmbedding(ctx, keyword)
	if err != nil {
		return filtered
	}

	// バッチサイズの制限
	const gcpBatchNumber = 250

	// 店舗のエンベディングをバッチで取得
	placeEmbeddings := make([][]float64, len(nonExactMatchDescriptions))
	maxIdx := len(nonExactMatchDescriptions) / gcpBatchNumber

	for i := 0; i <= maxIdx; i++ {
		var partialDescriptions []string
		if i >= maxIdx {
			partialDescriptions = nonExactMatchDescriptions[i*gcpBatchNumber:]
		} else {
			partialDescriptions = nonExactMatchDescriptions[i*gcpBatchNumber : (i+1)*gcpBatchNumber]
		}

		if len(partialDescriptions) == 0 {
			continue
		}

		currEmbeddings, err := embeddingClient.GetEmbeddingsBatch(ctx, partialDescriptions)
		if err != nil {
			return filtered
		}

		if len(currEmbeddings) != len(partialDescriptions) {
			return filtered
		}

		startIdx := i * gcpBatchNumber
		for j, embedding := range currEmbeddings {
			placeEmbeddings[startIdx+j] = embedding
		}
	}

	// 完全一致しなかった店舗の類似度を計算
	for i, idx := range nonExactMatchIndices {
		place := places[idx]
		placeEmbedding := placeEmbeddings[i]

		similarity, err := vertexai.CosineSimilarity(keywordEmbedding, placeEmbedding)
		if err != nil {
			filtered = append(filtered, place)
			continue
		}

		if similarity >= minSimilarity {
			filtered = append(filtered, place)
		}
	}

	return filtered
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}

// removeBranchName は店舗名から支店名などの情報を除去
func removeBranchName(placeName string) string {
	patterns := []string{
		`\s*\([^)]+店\)\s*$`,
		`\s*（[^）]+店）\s*$`,
		`\s*\[[^\]]+店\]\s*$`,
		`\s*【[^】]+店】\s*$`,
		`\s*「[^」]+店」\s*$`,
		`\s+[^　\s]+駅前店\s*$`,
		`\s+[^　\s]+駅店\s*$`,
		`\s+[^　\s]+支店\s*$`,
		`\s+[^　\s]+店舗名\s*$`,
		`\s+[^　\s]+店舗\s*$`,
		`\s+[^　\s]+ショップ\s*$`,
		`\s+[^　\s]+ストア\s*$`,
		`\s+[^　\s]+店\s*$`,
	}

	result := placeName
	for _, pattern := range patterns {
		re := regexp.MustCompile(pattern)
		result = re.ReplaceAllString(result, "")
	}

	result = strings.TrimSpace(result)
	if result == "" {
		result = placeName
	}

	return result
}

// handleGoogleSearch はGoogle Places APIのテキスト検索
func handleGoogleSearch(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "GETメソッドのみ対応"})
		return
	}

	if googleClient == nil {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "Google Places APIが設定されていません"})
		return
	}

	query := r.URL.Query()
	textQuery := query.Get("query")
	if textQuery == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "queryパラメータは必須です"})
		return
	}

	userMaxResults := 10
	if maxStr := query.Get("max"); maxStr != "" {
		if max, err := strconv.Atoi(maxStr); err == nil {
			userMaxResults = max
		}
	}

	req := google.TextSearchRequest{
		TextQuery:      textQuery,
		LanguageCode:   "ja",
		MaxResultCount: 20,
	}

	// 位置バイアスを設定
	if latStr := query.Get("lat"); latStr != "" {
		if lngStr := query.Get("lng"); lngStr != "" {
			lat, err1 := strconv.ParseFloat(latStr, 64)
			lng, err2 := strconv.ParseFloat(lngStr, 64)
			if err1 == nil && err2 == nil {
				filterRadius := 5000.0
				if radiusStr := query.Get("radius"); radiusStr != "" {
					if r, err := strconv.ParseFloat(radiusStr, 64); err == nil {
						filterRadius = r
					}
				}

				biasRadius := filterRadius * 3
				if biasRadius < 10000 {
					biasRadius = 10000
				}

				req.LocationBias = &google.LocationBias{
					Circle: &google.Circle{
						Center: google.Location{
							Latitude:  lat,
							Longitude: lng,
						},
						Radius: biasRadius,
					},
				}
			}
		}
	} else if address := query.Get("address"); address != "" {
		location, err := googleClient.Geocode(address)
		if err == nil && location != nil {
			radius := 3000.0
			if radiusStr := query.Get("radius"); radiusStr != "" {
				if r, err := strconv.ParseFloat(radiusStr, 64); err == nil {
					radius = r
				}
			}
			req.LocationBias = &google.LocationBias{
				Circle: &google.Circle{
					Center: google.Location{
						Latitude:  location.Lat,
						Longitude: location.Lng,
					},
					Radius: radius,
				},
			}
		}
	}

	if placeType := query.Get("type"); placeType != "" {
		req.IncludedType = placeType
	}

	result, err := googleClient.TextSearchMultiple(req, 60)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: err.Error()})
		return
	}

	// エンベディングフィルタを適用
	embeddingKeyword := query.Get("embedding_keyword")
	if embeddingKeyword == "" {
		embeddingKeyword = textQuery
	}

	if embeddingKeyword != "" && embeddingClient != nil {
		minSimilarity := 0.6
		if simStr := query.Get("min_similarity"); simStr != "" {
			if sim, err := strconv.ParseFloat(simStr, 64); err == nil && sim >= 0 && sim <= 1 {
				minSimilarity = sim
			}
		}
		result.Places = filterPlacesByEmbedding(context.Background(), result.Places, embeddingKeyword, minSimilarity)
	}

	// 距離フィルタリング
	latStr := query.Get("lat")
	lngStr := query.Get("lng")

	if latStr != "" && lngStr != "" {
		lat, err1 := strconv.ParseFloat(latStr, 64)
		lng, err2 := strconv.ParseFloat(lngStr, 64)

		if err1 == nil && err2 == nil {
			radius := 5000.0
			if radiusStr := query.Get("radius"); radiusStr != "" {
				if r, err := strconv.ParseFloat(radiusStr, 64); err == nil {
					radius = r
				}
			}
			result.Places = filterAndSortPlacesByDistance(result.Places, lat, lng, radius, userMaxResults)
		}
	}

	// 写真URLを生成
	if googleClient != nil {
		for i := range result.Places {
			place := &result.Places[i]
			for j := range place.Photos {
				if place.Photos[j].Name != "" && place.Photos[j].URL == "" {
					place.Photos[j].URL = googleClient.GetPhotoURL(place.Photos[j].Name, 800)
				}
			}
		}
	}

	json.NewEncoder(w).Encode(result)
}

// ReverseGeocodeResponse は逆ジオコーディングAPIのレスポンス
type ReverseGeocodeResponse struct {
	Address string `json:"address"`
}

// handleReverseGeocode は緯度経度から住所を取得する
func handleReverseGeocode(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "GETメソッドのみ対応"})
		return
	}

	if googleClient == nil {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "Google Places APIが設定されていません"})
		return
	}

	query := r.URL.Query()

	latStr := query.Get("lat")
	lngStr := query.Get("lng")
	if latStr == "" || lngStr == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "latとlngパラメータは必須です"})
		return
	}

	lat, err1 := strconv.ParseFloat(latStr, 64)
	lng, err2 := strconv.ParseFloat(lngStr, 64)
	if err1 != nil || err2 != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "緯度経度の形式が不正です"})
		return
	}

	address, err := googleClient.ReverseGeocode(lat, lng)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: err.Error()})
		return
	}

	json.NewEncoder(w).Encode(ReverseGeocodeResponse{Address: address})
}
