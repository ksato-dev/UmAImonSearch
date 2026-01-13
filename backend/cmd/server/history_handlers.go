package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/logbii/hack1_sato/backend/db"
	"github.com/logbii/hack1_sato/backend/vertexai"
)

// GetHistoriesRequest はリクエストパラメータ
type GetHistoriesRequest struct {
	Limit  int `json:"limit"`
	Offset int `json:"offset"`
}

// GetHistoriesResponse は履歴一覧レスポンス
type GetHistoriesResponse struct {
	Histories  []db.SearchHistory `json:"histories"`
	TotalCount int                `json:"totalCount"`
}

// handleGetHistories は検索履歴一覧を返す
func handleGetHistories(w http.ResponseWriter, r *http.Request) {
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

	// クエリパラメータの取得
	limit := 50
	offset := 0
	if l := r.URL.Query().Get("limit"); l != "" {
		if parsed, err := strconv.Atoi(l); err == nil && parsed > 0 && parsed <= 100 {
			limit = parsed
		}
	}
	if o := r.URL.Query().Get("offset"); o != "" {
		if parsed, err := strconv.Atoi(o); err == nil && parsed >= 0 {
			offset = parsed
		}
	}

	// ユーザーIDは現状デフォルト（将来的にログイン情報から取得）
	userID := db.DefaultUserID

	histories, err := db.GetSearchHistories(userID, limit, offset)
	if err != nil {
		log.Printf("[履歴一覧] データベースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "履歴の取得に失敗しました"})
		return
	}

	totalCount, err := db.GetSearchHistoryCount(userID)
	if err != nil {
		log.Printf("[履歴一覧] カウントエラー: %v", err)
		totalCount = len(histories)
	}

	json.NewEncoder(w).Encode(GetHistoriesResponse{
		Histories:  histories,
		TotalCount: totalCount,
	})
}

// handleGetHistoryDetail は検索履歴の詳細を返す
func handleGetHistoryDetail(w http.ResponseWriter, r *http.Request) {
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

	// IDの取得（パスから）
	historyID := r.URL.Query().Get("id")
	if historyID == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "履歴IDが必要です"})
		return
	}

	userID := db.DefaultUserID

	history, err := db.GetSearchHistoryByID(historyID, userID)
	if err != nil {
		log.Printf("[履歴詳細] データベースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "履歴の取得に失敗しました"})
		return
	}

	if history == nil {
		w.WriteHeader(http.StatusNotFound)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "履歴が見つかりません"})
		return
	}

	json.NewEncoder(w).Encode(history)
}

// handleDeleteHistory は検索履歴を削除する
func handleDeleteHistory(w http.ResponseWriter, r *http.Request) {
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

	historyID := r.URL.Query().Get("id")
	if historyID == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "履歴IDが必要です"})
		return
	}

	userID := db.DefaultUserID

	if err := db.DeleteSearchHistory(historyID, userID); err != nil {
		log.Printf("[履歴削除] データベースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "履歴の削除に失敗しました"})
		return
	}

	json.NewEncoder(w).Encode(SuccessResponse{Message: "履歴を削除しました"})
}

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

	userID := db.DefaultUserID

	pref, err := db.GetUserPreference(userID)
	if err != nil {
		log.Printf("[嗜好取得] データベースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "嗜好データの取得に失敗しました"})
		return
	}

	if pref == nil {
		// 分析がまだない場合
		json.NewEncoder(w).Encode(map[string]interface{}{
			"analyzed":       false,
			"message":        "まだ分析が行われていません。履歴画面から分析を実行してください。",
			"historyCount":   0,
			"requiredCount":  5,
		})
		return
	}

	// 履歴数も返す
	historyCount, _ := db.GetSearchHistoryCount(userID)

	json.NewEncoder(w).Encode(map[string]interface{}{
		"analyzed":      true,
		"preference":    pref,
		"historyCount":  historyCount,
		"requiredCount": 5,
	})
}

// handleAnalyzePreference はユーザーの履歴を分析して嗜好を生成する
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

	userID := db.DefaultUserID

	// 履歴を取得
	histories, err := db.GetAllSearchHistoriesForAnalysis(userID)
	if err != nil {
		log.Printf("[嗜好分析] 履歴取得エラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "履歴の取得に失敗しました"})
		return
	}

	if len(histories) < 3 {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{
			Error: fmt.Sprintf("分析には最低3件の検索履歴が必要です（現在: %d件）", len(histories)),
		})
		return
	}

	// Gemini APIで分析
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

	// 履歴データをプロンプト用にフォーマット
	// JST (UTC+9) 固定オフセット
	jst := time.FixedZone("JST", 9*60*60)
	var historyData strings.Builder
	historyData.WriteString(fmt.Sprintf("検索履歴（%d件）:\n\n", len(histories)))
	for i, h := range histories {
		jstTime := h.CreatedAt.In(jst)
		historyData.WriteString(fmt.Sprintf("%d. 日時: %s\n", i+1, jstTime.Format("2006年1月2日 15:04")))
		historyData.WriteString(fmt.Sprintf("   気分パス: %s\n", strings.Join(h.MoodPath, " → ")))
		if len(h.Freewords) > 0 {
			historyData.WriteString(fmt.Sprintf("   追加ワード: %s\n", strings.Join(h.Freewords, ", ")))
		}
		if h.Address != "" {
			historyData.WriteString(fmt.Sprintf("   検索場所: %s\n", h.Address))
		}
		historyData.WriteString(fmt.Sprintf("   結果件数: %d件\n\n", h.ResultCount))
	}

	prompt := fmt.Sprintf(`あなたは食の嗜好分析の専門家です。以下のユーザーの検索履歴を分析し、このユーザーの食の好みを詳しく分析してください。

%s

以下のJSON形式で回答してください（必ずこの形式を厳密に守ってください）：
{
  "preferenceSummary": "このユーザーの食の嗜好を2-3文で総括的に説明",
  "favoriteCuisines": ["好きそうな料理ジャンル1", "ジャンル2", "ジャンル3"],
  "favoriteMoods": ["よく選ぶ気分・シチュエーション1", "シチュエーション2"],
  "tasteScores": {
    "spicy": 75,
    "sweet": 30,
    "salty": 80,
    "sour": 20,
    "healthy": 40,
    "volume": 90
  },
  "insights": [
    "具体的な洞察1（例: 週末は〇〇を好む傾向がある）",
    "具体的な洞察2",
    "具体的な洞察3"
  ],
  "recommendations": [
    "おすすめポイント1（検索時に活用できるアドバイス）",
    "おすすめポイント2"
  ]
}

注意事項：
- 履歴のパターンから具体的な傾向を見つけてください
- 時間帯や曜日のパターンがあれば言及してください
- 場所の傾向があれば言及してください
- tasteScoresは各項目を0-100の数値で評価してください
  - spicy: 辛いもの好き度
  - sweet: 甘いもの好き度
  - salty: しょっぱいもの好き度
  - sour: 酸っぱいもの好き度
  - healthy: ヘルシー志向度
  - volume: 食べる量（少なめ=0〜たくさん食べたい=100）
- 必ず有効なJSONを返してください`, historyData.String())

	ctx := context.Background()
	responseText, err := geminiClient.GenerateText(ctx, prompt)
	if err != nil {
		log.Printf("[嗜好分析] Gemini APIエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "AI分析中にエラーが発生しました"})
		return
	}

	// JSONをパース
	responseText = strings.TrimSpace(responseText)
	if strings.HasPrefix(responseText, "```") {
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
		FavoriteMoods     []string    `json:"favoriteMoods"`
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

	// データベースに保存
	now := time.Now()
	pref := &db.UserPreference{
		UserID:            userID,
		AnalysisCount:     len(histories),
		PreferenceSummary: analysisResp.PreferenceSummary,
		FavoriteCuisines:  analysisResp.FavoriteCuisines,
		FavoriteMoods:     analysisResp.FavoriteMoods,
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

	log.Printf("[嗜好分析] 分析完了: %d件の履歴を分析", len(histories))

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":           true,
		"preference":        pref,
		"tasteScores":       analysisResp.TasteScores,
		"insights":          analysisResp.Insights,
		"recommendations":   analysisResp.Recommendations,
		"analyzedCount":     len(histories),
	})
}

// handleGetHistoryStats は検索履歴の統計情報を返す
func handleGetHistoryStats(w http.ResponseWriter, r *http.Request) {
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

	userID := db.DefaultUserID

	stats, err := db.GetHistoryStats(userID)
	if err != nil {
		log.Printf("[統計取得] エラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "統計情報の取得に失敗しました"})
		return
	}

	if stats == nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"totalSearches": 0,
			"message":       "履歴がありません",
		})
		return
	}

	json.NewEncoder(w).Encode(stats)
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

	userID := db.DefaultUserID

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
