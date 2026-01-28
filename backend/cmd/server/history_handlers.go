package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/logbii/hack1_sato/backend/db"
	"github.com/logbii/hack1_sato/backend/vertexai"
)

// handleGetPreference はユーザーの嗜好分析結果を返す
func handleGetPreference(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "GETメソッドのみ対応"})
		return
	}

	if !db.IsAvailable() {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "データベースが利用できません"})
		return
	}

	userID := getUserIDFromRequest(r)

	pref, err := db.GetUserPreference(userID)
	if err != nil {
		log.Printf("[嗜好取得] データベースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "嗜好データの取得に失敗しました"})
		return
	}

	// 保存店舗数を取得
	savedCount, _ := db.GetSavedPlacesCount(userID)

	if pref == nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"analyzed":      false,
			"message":       "まだ分析が行われていません。保存した店舗を元に分析を実行してください。",
			"savedCount":    savedCount,
			"requiredCount": 3,
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"analyzed":      true,
		"preference":    pref,
		"savedCount":    savedCount,
		"requiredCount": 3,
	})
}

// handleAnalyzePreference は保存した店舗を分析して嗜好を生成する
func handleAnalyzePreference(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "POST" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "POSTメソッドのみ対応"})
		return
	}

	if !db.IsAvailable() {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "データベースが利用できません"})
		return
	}

	userID := getUserIDFromRequest(r)

	// 保存店舗を取得
	places, err := db.GetAllSavedPlaces(userID)
	if err != nil {
		log.Printf("[嗜好分析] 店舗取得エラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "保存店舗の取得に失敗しました"})
		return
	}

	if len(places) < 3 {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{
			Error: fmt.Sprintf("分析には最低3件の保存店舗が必要です（現在: %d件）", len(places)),
		})
		return
	}

	geminiAPIKey := os.Getenv("GEMINI_API_KEY")
	if geminiAPIKey == "" {
		geminiAPIKey = os.Getenv("VERTEX_AI_API_KEY")
	}

	if geminiAPIKey == "" {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "AI分析機能が利用できません"})
		return
	}

	geminiClient := vertexai.NewGeminiClient(geminiAPIKey)

	jst := time.FixedZone("JST", 9*60*60)
	var placeData strings.Builder
	placeData.WriteString(fmt.Sprintf("保存した店舗（%d件）:\n\n", len(places)))

	genreCounts := make(map[string]int)
	areaCounts := make(map[string]int)

	for i, p := range places {
		jstTime := p.CreatedAt.In(jst)
		placeData.WriteString(fmt.Sprintf("%d. 店舗名: %s\n", i+1, p.PlaceName))
		if p.PlaceType != "" {
			genre := translatePlaceType(p.PlaceType)
			placeData.WriteString(fmt.Sprintf("   ジャンル: %s\n", genre))
			genreCounts[genre]++
		}
		if p.PlaceAddress != "" {
			placeData.WriteString(fmt.Sprintf("   場所: %s\n", p.PlaceAddress))
			area := extractAreaFromAddress(p.PlaceAddress)
			if area != "" {
				areaCounts[area]++
			}
		}
		if p.PlaceRating != nil {
			placeData.WriteString(fmt.Sprintf("   評価: %.1f\n", *p.PlaceRating))
		}
		if p.Note != "" {
			placeData.WriteString(fmt.Sprintf("   メモ: %s\n", p.Note))
		}
		placeData.WriteString(fmt.Sprintf("   保存日: %s\n\n", jstTime.Format("2006年1月2日")))
	}

	placeData.WriteString("\n【ジャンル分布】\n")
	for genre, count := range genreCounts {
		placeData.WriteString(fmt.Sprintf("- %s: %d件\n", genre, count))
	}

	if len(areaCounts) > 0 {
		placeData.WriteString("\n【エリア分布】\n")
		for area, count := range areaCounts {
			placeData.WriteString(fmt.Sprintf("- %s: %d件\n", area, count))
		}
	}

	prompt := fmt.Sprintf(`あなたは食の嗜好分析の専門家です。以下のユーザーが保存したお気に入りの店舗リストを分析し、このユーザーの食の好みを詳しく分析してください。

%s

以下のJSON形式で回答してください（必ずこの形式を厳密に守ってください）：
{
  "preferenceSummary": "このユーザーの食の嗜好を2-3文で総括的に説明",
  "favoriteCuisines": ["好きそうな料理ジャンル1", "ジャンル2", "ジャンル3"],
  "tasteScores": {
    "spicy": 75,
    "sweet": 30,
    "salty": 80,
    "sour": 20,
    "healthy": 40,
    "volume": 90
  },
  "insights": [
    "具体的な洞察1（例: 〇〇系の店舗を好む傾向がある）",
    "具体的な洞察2",
    "具体的な洞察3"
  ],
  "recommendations": [
    "おすすめポイント1（この傾向から次に試すべき店舗タイプなど）",
    "おすすめポイント2"
  ]
}

注意事項：
- 保存された店舗のジャンル分布から傾向を見つけてください
- エリアの傾向があれば言及してください
- 評価の傾向があれば言及してください
- ユーザーのメモがある場合は、その内容から好みや重視するポイントを読み取ってください
- tasteScoresは各項目を0-100の数値で、保存店舗の傾向やメモの内容から推測して評価してください
  - spicy: 辛いもの好き度
  - sweet: 甘いもの好き度
  - salty: しょっぱいもの好き度
  - sour: 酸っぱいもの好き度
  - healthy: ヘルシー志向度
  - volume: 食べる量（少なめ=0〜ガッツリ=100）
- 必ず有効なJSONを返してください`, placeData.String())

	ctx := context.Background()
	responseText, err := geminiClient.GenerateText(ctx, prompt)
	if err != nil {
		log.Printf("[嗜好分析] Gemini APIエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "AI分析中にエラーが発生しました"})
		return
	}

	responseText = strings.TrimSpace(responseText)
	if strings.HasPrefix(responseText, "\x60\x60\x60") {
		startIdx := strings.Index(responseText, "{")
		if startIdx != -1 {
			endIdx := strings.LastIndex(responseText, "}")
			if endIdx != -1 && endIdx > startIdx {
				responseText = responseText[startIdx : endIdx+1]
			}
		}
		responseText = strings.TrimSpace(responseText)
	}

	type TasteScores struct {
		Spicy   int `json:"spicy"`
		Sweet   int `json:"sweet"`
		Salty   int `json:"salty"`
		Sour    int `json:"sour"`
		Healthy int `json:"healthy"`
		Volume  int `json:"volume"`
	}

	type AnalysisResponse struct {
		PreferenceSummary string      `json:"preferenceSummary"`
		FavoriteCuisines  []string    `json:"favoriteCuisines"`
		TasteScores       TasteScores `json:"tasteScores"`
		Insights          []string    `json:"insights"`
		Recommendations   []string    `json:"recommendations"`
	}

	var analysisResp AnalysisResponse
	if err := json.Unmarshal([]byte(responseText), &analysisResp); err != nil {
		log.Printf("[嗜好分析] JSONパースエラー: %v, レスポンス: %s", err, responseText)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "AI分析結果の解析に失敗しました"})
		return
	}

	now := time.Now()
	pref := &db.UserPreference{
		UserID:            userID,
		AnalysisCount:     len(places),
		PreferenceSummary: analysisResp.PreferenceSummary,
		FavoriteCuisines:  analysisResp.FavoriteCuisines,
		TasteScores: &db.TasteScores{
			Spicy:   analysisResp.TasteScores.Spicy,
			Sweet:   analysisResp.TasteScores.Sweet,
			Salty:   analysisResp.TasteScores.Salty,
			Sour:    analysisResp.TasteScores.Sour,
			Healthy: analysisResp.TasteScores.Healthy,
			Volume:  analysisResp.TasteScores.Volume,
		},
		Insights:        analysisResp.Insights,
		Recommendations: analysisResp.Recommendations,
		LastAnalyzedAt:  &now,
	}

	if err := db.UpsertUserPreference(pref); err != nil {
		log.Printf("[嗜好分析] 保存エラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "分析結果の保存に失敗しました"})
		return
	}

	log.Printf("[嗜好分析] 分析完了: %d件の保存店舗を分析", len(places))

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":         true,
		"preference":      pref,
		"tasteScores":     analysisResp.TasteScores,
		"insights":        analysisResp.Insights,
		"recommendations": analysisResp.Recommendations,
		"analyzedCount":   len(places),
	})
}

// handleGetMapData はマイグルメマップ用のデータを返す
func handleGetMapData(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "GETメソッドのみ対応"})
		return
	}

	if !db.IsAvailable() {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "データベースが利用できません"})
		return
	}

	userID := getUserIDFromRequest(r)

	mapData, err := db.GetMapData(userID)
	if err != nil {
		log.Printf("[マップデータ取得] エラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "マップデータの取得に失敗しました"})
		return
	}

	if mapData == nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"markers":     []interface{}{},
			"totalPlaces": 0,
			"message":     "データがありません",
		})
		return
	}

	json.NewEncoder(w).Encode(mapData)
}

func translatePlaceType(placeType string) string {
	// カスタムジャンルの場合（custom_焼肉 → 焼肉）
	if len(placeType) > 7 && placeType[:7] == "custom_" {
		return placeType[7:]
	}

	translations := map[string]string{
		"restaurant":            "レストラン",
		"cafe":                  "カフェ",
		"bar":                   "バー",
		"bakery":                "パン屋",
		"japanese_restaurant":   "和食",
		"chinese_restaurant":    "中華",
		"italian_restaurant":    "イタリアン",
		"french_restaurant":     "フレンチ",
		"korean_restaurant":     "韓国料理",
		"indian_restaurant":     "インド料理",
		"thai_restaurant":       "タイ料理",
		"vietnamese_restaurant": "ベトナム料理",
		"ramen_restaurant":      "ラーメン",
		"sushi_restaurant":      "寿司",
		"steak_house":           "ステーキ",
		"hamburger_restaurant":  "ハンバーガー",
		"pizza_restaurant":      "ピザ",
		"seafood_restaurant":    "シーフード",
		"fast_food_restaurant":  "ファストフード",
		"ice_cream_shop":        "アイス",
		"dessert_shop":          "スイーツ",
		"coffee_shop":           "コーヒー",
	}
	if translated, ok := translations[placeType]; ok {
		return translated
	}
	return placeType
}

func extractAreaFromAddress(address string) string {
	prefixes := []string{"東京都", "北海道", "大阪府", "京都府"}
	for _, p := range prefixes {
		if len(address) > len(p) && address[:len(p)] == p {
			address = address[len(p):]
			break
		}
	}
	for i := 0; i < len(address)-3; i++ {
		if address[i:i+3] == "県" {
			address = address[i+3:]
			break
		}
	}

	r := []rune(address)
	for i := 0; i < len(r); i++ {
		char := string(r[i])
		if char == "市" || char == "区" || char == "町" || char == "村" {
			result := string(r[:i+1])
			if char == "市" && i+1 < len(r) {
				for j := i + 1; j < len(r); j++ {
					if string(r[j]) == "区" {
						result = string(r[:j+1])
						break
					}
					if r[j] >= '0' && r[j] <= '9' {
						break
					}
				}
			}
			return result
		}
	}

	if len(r) > 10 {
		return string(r[:10])
	}
	return address
}
// ========== Search History Handlers ==========

// handleGetSearchHistory は検索履歴を取得する
func handleGetSearchHistory(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "GETメソッドのみ対応"})
		return
	}

	if !db.IsAvailable() {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "データベースが利用できません"})
		return
	}

	userID := getUserIDFromRequest(r)

	histories, err := db.GetSearchHistory(userID, 50)
	if err != nil {
		log.Printf("[検索履歴取得] エラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "検索履歴の取得に失敗しました"})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"histories": histories,
		"count":     len(histories),
	})
}

// handleSaveSearchHistory は検索履歴を保存する
func handleSaveSearchHistory(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "POST" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "POSTメソッドのみ対応"})
		return
	}

	if !db.IsAvailable() {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "データベースが利用できません"})
		return
	}

	var req struct {
		MoodPath      []string `json:"moodPath"`
		Freewords     []string `json:"freewords"`
		AISearchQuery string   `json:"aiSearchQuery"`
		SearchAddress string   `json:"searchAddress"`
		SearchLat     *float64 `json:"searchLat"`
		SearchLng     *float64 `json:"searchLng"`
		ResultCount   int      `json:"resultCount"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リクエストの解析に失敗しました"})
		return
	}

	history := &db.SearchHistory{
		UserID:        getUserIDFromRequest(r),
		MoodPath:      req.MoodPath,
		Freewords:     req.Freewords,
		AISearchQuery: req.AISearchQuery,
		SearchAddress: req.SearchAddress,
		SearchLat:     req.SearchLat,
		SearchLng:     req.SearchLng,
		ResultCount:   req.ResultCount,
	}

	if err := db.SaveSearchHistory(history); err != nil {
		log.Printf("[検索履歴保存] エラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "検索履歴の保存に失敗しました"})
		return
	}

	log.Printf("[検索履歴保存] 保存完了: %s", history.ID)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"history": history,
	})
}

// ========== Custom Genre Handlers ==========

// handleGetCustomGenres はカスタムジャンル一覧を取得する
func handleGetCustomGenres(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "GETメソッドのみ対応"})
		return
	}

	if !db.IsAvailable() {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "データベースが利用できません"})
		return
	}

	userID := getUserIDFromRequest(r)

	genres, err := db.GetCustomGenres(userID)
	if err != nil {
		log.Printf("[カスタムジャンル取得] エラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "カスタムジャンルの取得に失敗しました"})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"genres": genres,
		"count":  len(genres),
	})
}

// handleCreateCustomGenre はカスタムジャンルを作成する
func handleCreateCustomGenre(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "POST" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "POSTメソッドのみ対応"})
		return
	}

	if !db.IsAvailable() {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "データベースが利用できません"})
		return
	}

	var req struct {
		Name      string `json:"name"`
		Emoji     string `json:"emoji"`
		Color     string `json:"color"`
		SortOrder int    `json:"sortOrder"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リクエストの解析に失敗しました"})
		return
	}

	if req.Name == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ジャンル名は必須です"})
		return
	}

	genre := &db.CustomGenre{
		UserID:    getUserIDFromRequest(r),
		Name:      req.Name,
		Emoji:     req.Emoji,
		Color:     req.Color,
		SortOrder: req.SortOrder,
	}

	if err := db.CreateCustomGenre(genre); err != nil {
		log.Printf("[カスタムジャンル作成] エラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "カスタムジャンルの作成に失敗しました"})
		return
	}

	log.Printf("[カスタムジャンル作成] 作成完了: %s", genre.Name)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"genre":   genre,
	})
}

// handleUpdateCustomGenre はカスタムジャンルを更新する
func handleUpdateCustomGenre(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "PUT" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "PUTメソッドのみ対応"})
		return
	}

	if !db.IsAvailable() {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "データベースが利用できません"})
		return
	}

	var req struct {
		ID        string `json:"id"`
		Name      string `json:"name"`
		Emoji     string `json:"emoji"`
		Color     string `json:"color"`
		SortOrder int    `json:"sortOrder"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リクエストの解析に失敗しました"})
		return
	}

	if req.ID == "" || req.Name == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "IDとジャンル名は必須です"})
		return
	}

	genre := &db.CustomGenre{
		ID:        req.ID,
		UserID:    getUserIDFromRequest(r),
		Name:      req.Name,
		Emoji:     req.Emoji,
		Color:     req.Color,
		SortOrder: req.SortOrder,
	}

	if err := db.UpdateCustomGenre(genre); err != nil {
		log.Printf("[カスタムジャンル更新] エラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "カスタムジャンルの更新に失敗しました"})
		return
	}

	log.Printf("[カスタムジャンル更新] 更新完了: %s", genre.Name)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"genre":   genre,
	})
}

// handleDeleteCustomGenre はカスタムジャンルを削除する
func handleDeleteCustomGenre(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "DELETE" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "DELETEメソッドのみ対応"})
		return
	}

	if !db.IsAvailable() {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "データベースが利用できません"})
		return
	}

	var req struct {
		ID string `json:"id"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リクエストの解析に失敗しました"})
		return
	}

	if req.ID == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "IDは必須です"})
		return
	}

	if err := db.DeleteCustomGenre(getUserIDFromRequest(r), req.ID); err != nil {
		log.Printf("[カスタムジャンル削除] エラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "カスタムジャンルの削除に失敗しました"})
		return
	}

	log.Printf("[カスタムジャンル削除] 削除完了: %s", req.ID)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
	})
}
