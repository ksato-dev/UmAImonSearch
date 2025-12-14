package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"sync"

	"github.com/logbii/hack1_sato/backend/db"
	"github.com/logbii/hack1_sato/backend/google"
	"github.com/logbii/hack1_sato/backend/vertexai"
	"github.com/logbii/hack1_sato/backend/youtube"
)

// MoodTreeNode はワードツリーのノード
type MoodTreeNode struct {
	Name     string         `json:"name"`
	Children []MoodTreeNode `json:"children"`
}

// RecommendedPlace はおすすめ店舗と理由
type RecommendedPlace struct {
	Place      google.Place    `json:"place"`
	Reason     string          `json:"reason"`
	Confidence int             `json:"confidence"` // AI自信度（0-100）
	Videos     []youtube.Video `json:"videos,omitempty"`
}

// RecommendPlacesResponse はおすすめ店舗のレスポンス
type RecommendPlacesResponse struct {
	RecommendedPlaces []RecommendedPlace `json:"recommendedPlaces"`
	Analysis          string             `json:"analysis,omitempty"`
}

// formatAddressForAnalysis は分析用に住所を整形（国名、郵便番号、番地を削除）
func formatAddressForAnalysis(fullAddress string) string {
	formatted := fullAddress

	formatted = strings.TrimPrefix(formatted, "日本、")
	formatted = strings.TrimPrefix(formatted, "日本,")
	formatted = strings.TrimPrefix(formatted, "Japan, ")
	formatted = strings.TrimPrefix(formatted, "Japan,")

	re := regexp.MustCompile(`〒?[０-９0-9]{3}[-−ー]?[０-９0-9]{4}\s*`)
	formatted = re.ReplaceAllString(formatted, "")

	re = regexp.MustCompile(`([０-９0-9]+丁目).*$`)
	formatted = re.ReplaceAllString(formatted, "$1")

	re = regexp.MustCompile(`[０-９0-9]+[-−ー–—][０-９0-9]+[-−ー–—]?[０-９0-9]*\s*$`)
	formatted = re.ReplaceAllString(formatted, "")

	formatted = strings.TrimRight(formatted, ",、\t\n\r ")

	return formatted
}

// getTypeDisplayName はタイプ名を日本語に変換
func getTypeDisplayName(typeName string) string {
	typeMap := map[string]string{
		"restaurant":    "レストラン",
		"cafe":          "カフェ",
		"bar":           "バー",
		"bakery":        "ベーカリー",
		"meal_takeaway": "テイクアウト",
		"meal_delivery": "デリバリー",
		"food":          "飲食店",
	}

	if displayName, ok := typeMap[typeName]; ok {
		return displayName
	}
	return typeName
}

// minInt は2つの整数の最小値を返す
func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}

// handleGetMoodTree はワードツリーを返す
func handleGetMoodTree(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "GETメソッドのみ対応"})
		return
	}

	_, currentFile, _, ok := runtime.Caller(0)
	if !ok {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ファイルパスの取得に失敗しました"})
		return
	}

	baseDir := filepath.Dir(filepath.Dir(filepath.Dir(currentFile)))
	treePath := filepath.Join(baseDir, "resources", "tree.json")

	log.Printf("[ワードツリー] ファイルパス: %s", treePath)

	data, err := os.ReadFile(treePath)
	if err != nil {
		log.Printf("[ワードツリー] ファイル読み込みエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ワードツリーの読み込みに失敗しました: " + err.Error()})
		return
	}

	w.Write(data)
}

// MoodPathSearchRequest はワードパス検索のリクエスト
type MoodPathSearchRequest struct {
	MoodPath            []string `json:"moodPath"`
	Lat                 float64  `json:"lat"`
	Lng                 float64  `json:"lng"`
	Address             string   `json:"address"`
	Count               int      `json:"count"`
	ConfidenceThreshold int      `json:"confidenceThreshold"` // AI自信度の閾値（0-100）、0の場合はデフォルト70
	EnableVideoSearch   *bool    `json:"enableVideoSearch"`   // nil=デフォルト(true), true=有効, false=無効
}

// handleSearchByMoodPath はワードパスで店舗を検索する
func handleSearchByMoodPath(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "POST" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "POSTメソッドのみ対応"})
		return
	}

	if googleClient == nil {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "Google Places APIが設定されていません"})
		return
	}

	var req MoodPathSearchRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リクエストのパースに失敗しました: " + err.Error()})
		return
	}

	var lat, lng float64
	if req.Lat != 0 && req.Lng != 0 {
		lat = req.Lat
		lng = req.Lng
	} else if req.Address != "" {
		location, err := googleClient.Geocode(req.Address)
		if err != nil {
			w.WriteHeader(http.StatusBadRequest)
			json.NewEncoder(w).Encode(ErrorResponse{Error: "住所から位置を取得できませんでした: " + err.Error()})
			return
		}
		lat = location.Lat
		lng = location.Lng
	} else {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "lat/lngまたはaddressが必要です"})
		return
	}

	if len(req.MoodPath) == 0 {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "moodPathが必要です"})
		return
	}

	// 住所情報を取得（逆ジオコーディング）
	var areaName string
	if req.Address != "" {
		areaName = req.Address
	} else {
		address, err := googleClient.ReverseGeocode(lat, lng)
		if err != nil {
			log.Printf("[ワードパス検索] 逆ジオコーディングエラー: %v", err)
		} else {
			areaName = formatAddressForAnalysis(address)
		}
	}

	log.Printf("[ワードパス検索] 位置: lat=%.6f, lng=%.6f, 地域: %s, パス: %v", lat, lng, areaName, req.MoodPath)

	// ワードパスをLLMで検索用テキストに変換
	searchQuery := convertMoodPathToSearchQuery(req.MoodPath, areaName)
	log.Printf("[ワードパス検索] 検索クエリ: %s", searchQuery)

	// Text Searchで店舗を検索
	searchReq := google.TextSearchRequest{
		TextQuery:      searchQuery,
		LanguageCode:   "ja",
		MaxResultCount: 20,
		LocationBias: &google.LocationBias{
			Circle: &google.Circle{
				Center: google.Location{
					Latitude:  lat,
					Longitude: lng,
				},
				Radius: 5000,
			},
		},
	}

	result, err := googleClient.TextSearch(searchReq)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "店舗検索に失敗しました: " + err.Error()})
		return
	}

	if result.Places == nil || len(result.Places) == 0 {
		w.WriteHeader(http.StatusOK)
		json.NewEncoder(w).Encode(RecommendPlacesResponse{
			RecommendedPlaces: []RecommendedPlace{},
			Analysis:          "条件に合う店舗が見つかりませんでした",
		})
		return
	}

	log.Printf("[ワードパス検索] %d件の店舗を取得（フィルタリング前）", len(result.Places))

	// 距離でフィルタリング＆ソート（5km以内、最大20件）
	if len(result.Places) > 0 {
		result.Places = filterAndSortPlacesByDistance(result.Places, lat, lng, 5000, 20)
		log.Printf("[ワードパス検索] 距離フィルタリング後: %d件", len(result.Places))
	}

	if len(result.Places) == 0 {
		w.WriteHeader(http.StatusOK)
		json.NewEncoder(w).Encode(RecommendPlacesResponse{
			RecommendedPlaces: []RecommendedPlace{},
			Analysis:          "指定の範囲内に条件に合う店舗が見つかりませんでした",
		})
		return
	}

	// おすすめ件数の設定（デフォルト10件、最大20件）
	maxRecommendations := 10
	if req.Count >= 3 && req.Count <= 20 {
		maxRecommendations = req.Count
	}

	// Gemini APIでおすすめを生成
	geminiAPIKey := os.Getenv("GEMINI_API_KEY")
	if geminiAPIKey == "" {
		geminiAPIKey = os.Getenv("VERTEX_AI_API_KEY")
	}

	if geminiAPIKey == "" {
		log.Println("[ワードパス検索] GEMINI_API_KEYが設定されていません")
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "AI分析機能が利用できません。GEMINI_API_KEYを設定してください"})
		return
	}

	geminiClient := vertexai.NewGeminiClient(geminiAPIKey)

	moodDescription := strings.Join(req.MoodPath, " → ")

	var placesInfo strings.Builder
	placesInfo.WriteString(fmt.Sprintf("検索結果: %d件の店舗\n\n", len(result.Places)))
	maxPlacesForGemini := 30
	if len(result.Places) < maxPlacesForGemini {
		maxPlacesForGemini = len(result.Places)
	}
	for i := 0; i < maxPlacesForGemini; i++ {
		place := result.Places[i]
		placeType := place.PrimaryType
		if placeType == "" && len(place.Types) > 0 {
			placeType = place.Types[0]
		}
		typeDisplay := getTypeDisplayName(placeType)
		// place.DisplayName.Text は店舗名（例: "一蘭 渋谷店", "スターバックス コーヒー 新宿南口店"）
		placesInfo.WriteString(fmt.Sprintf("%d. %s\n", i+1, place.DisplayName.Text))
		// typeDisplay は店舗タイプの日本語表示名（例: "レストラン", "カフェ", "バー", "ベーカリー"）
		placesInfo.WriteString(fmt.Sprintf("   タイプ: %s\n", typeDisplay))
		if place.Rating > 0 {
			placesInfo.WriteString(fmt.Sprintf("   評価: %.1f (レビュー数: %d)\n", place.Rating, place.UserRatingCount))
		}
		if place.FormattedAddress != "" {
			placesInfo.WriteString(fmt.Sprintf("   住所: %s\n", place.FormattedAddress))
		}
		placesInfo.WriteString("\n")
	}

	prompt := fmt.Sprintf(`あなたは飲食店の専門の美食家です。以下のユーザーの気分と検索結果の店舗情報を基に、ユーザーに最適なおすすめ店舗を選んでください。

ユーザーの気分（選択したワードパス）:
%s

%s

以下のJSON形式で回答してください（必ずこの形式を厳密に守ってください）：
{
  "recommendedPlaces": [
    {
      "index": 1,
      "confidence": 85,
      "reason": "おすすめ理由を1-2文で簡潔に説明"
    }
  ],
  "analysis": "全体の分析とおすすめのポイントを2-3文で説明"
}

注意事項：
- recommendedPlacesは最大%d件作成してください
- indexは上記の店舗リストの番号（1から始まる、最大%dまで）
- confidenceはおすすめの自信度（0-100の整数）を指定してください
  - 90-100: ユーザーの気分に非常によく合致する
  - 70-89: ユーザーの気分に合致する
  - 50-69: ある程度合致するが確信が持てない
  - 0-49: あまり合致しない（この店舗は含めないでください）
- ユーザーの気分（ワードパス）に最も合致する店舗を優先的に選んでください
- 評価が高い店舗やレビュー数が多い店舗も考慮してください
- 自信度が低い店舗は無理に含めないでください（件数が少なくても構いません）
- 必ず有効なJSONを返してください（コメントや追加の説明は不要）`, moodDescription, placesInfo.String(), maxRecommendations, maxPlacesForGemini)

	ctx := context.Background()
	responseText, err := geminiClient.GenerateText(ctx, prompt)
	if err != nil {
		log.Printf("[ワードパス検索] Gemini APIエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "AI分析中にエラーが発生しました。しばらく待ってから再度お試しください"})
		return
	}

	// JSONをパース - マークダウンのコードブロックを除去
	responseText = strings.TrimSpace(responseText)
	// ```json または ``` で始まる場合、JSONの開始{と終了}を抽出
	if strings.HasPrefix(responseText, "```") {
		// JSONオブジェクトの開始位置を見つける
		startIdx := strings.Index(responseText, "{")
		if startIdx != -1 {
			// 最後の}を見つける
			endIdx := strings.LastIndex(responseText, "}")
			if endIdx != -1 && endIdx > startIdx {
				responseText = responseText[startIdx : endIdx+1]
			}
		}
		responseText = strings.TrimSpace(responseText)
	}

	type GeminiRecommendResponse struct {
		RecommendedPlaces []struct {
			Index      int    `json:"index"`
			Confidence int    `json:"confidence"`
			Reason     string `json:"reason"`
		} `json:"recommendedPlaces"`
		Analysis string `json:"analysis"`
	}

	var geminiResp GeminiRecommendResponse
	if err := json.Unmarshal([]byte(responseText), &geminiResp); err != nil {
		log.Printf("[ワードパス検索] JSONパースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "AI応答の解析に失敗しました。再度お試しください"})
		return
	}

	// おすすめ店舗を抽出（自信度フィルタリング）
	// confidenceThresholdが0または未指定の場合はデフォルト70
	confidenceThreshold := req.ConfidenceThreshold
	if confidenceThreshold <= 0 {
		confidenceThreshold = 70
	}
	log.Printf("[ワードパス検索] 自信度閾値: %d%%", confidenceThreshold)
	recommendedPlaces := make([]RecommendedPlace, 0)
	usedIndices := make(map[int]bool)
	filteredCount := 0
	for _, rec := range geminiResp.RecommendedPlaces {
		index := rec.Index - 1
		if index >= 0 && index < len(result.Places) && !usedIndices[index] {
			// 自信度が閾値未満の店舗はフィルタリング
			if rec.Confidence < confidenceThreshold {
				log.Printf("[ワードパス検索] 自信度が低いためフィルタ: %s (confidence: %d < %d)", result.Places[index].DisplayName.Text, rec.Confidence, confidenceThreshold)
				filteredCount++
				continue
			}
			recommendedPlaces = append(recommendedPlaces, RecommendedPlace{
				Place:      result.Places[index],
				Reason:     rec.Reason,
				Confidence: rec.Confidence,
			})
			usedIndices[index] = true
		}
	}
	if filteredCount > 0 {
		log.Printf("[ワードパス検索] 自信度が低い店舗を%d件フィルタしました", filteredCount)
	}

	if len(recommendedPlaces) == 0 {
		log.Printf("[ワードパス検索] AIがおすすめ店舗を選定できませんでした")
		w.WriteHeader(http.StatusOK)
		json.NewEncoder(w).Encode(RecommendPlacesResponse{
			RecommendedPlaces: []RecommendedPlace{},
			Analysis:          "条件に合うおすすめ店舗を選定できませんでした。検索条件を変更して再度お試しください",
		})
		return
	}

	log.Printf("[ワードパス検索] %d件のおすすめ店舗を生成", len(recommendedPlaces))

	// YouTube動画検索と画像URL生成を同時並列で実行
	var mainWg sync.WaitGroup

	// YouTube動画を検索して追加（並列処理）
	// enableVideoSearchがnilの場合はデフォルトでtrue（有効）
	enableVideoSearch := req.EnableVideoSearch == nil || *req.EnableVideoSearch
	youtubeAPIKey := os.Getenv("YOUTUBE_API_KEY")
	if enableVideoSearch && youtubeAPIKey != "" {
		mainWg.Add(1)
		go func() {
			defer mainWg.Done()
			youtubeClient := youtube.NewClient(youtubeAPIKey)
			
			// 各店舗の動画検索を並列実行
			var videoWg sync.WaitGroup
			semaphore := make(chan struct{}, 5) // 最大5並列
			var mu sync.Mutex
			
			for i := range recommendedPlaces {
				videoWg.Add(1)
				go func(idx int) {
					defer videoWg.Done()
					
					// セマフォを取得（並列数を制限）
					semaphore <- struct{}{}
					defer func() { <-semaphore }()
					
					place := recommendedPlaces[idx].Place
					// 店舗タイプを取得
					storeType := ""
					if place.PrimaryTypeDisplayName.Text != "" {
						storeType = place.PrimaryTypeDisplayName.Text
					} else if place.PrimaryType != "" {
						storeType = getTypeDisplayName(place.PrimaryType)
					}
					
					videos, err := youtubeClient.SearchRestaurantVideos(place.DisplayName.Text, storeType, areaName, 3)
					if err != nil {
						log.Printf("[YouTube検索] %s の動画検索エラー: %v", place.DisplayName.Text, err)
						return
					}
					if len(videos) > 0 {
						mu.Lock()
						recommendedPlaces[idx].Videos = videos
						mu.Unlock()
						log.Printf("[YouTube検索] %s の動画を%d件取得", place.DisplayName.Text, len(videos))
					}
				}(i)
			}
			
			videoWg.Wait()
			log.Printf("[YouTube検索] 全店舗の動画検索完了")
		}()
	} else if !enableVideoSearch {
		log.Println("[YouTube検索] 動画検索が無効化されています。スキップします")
	} else {
		log.Println("[YouTube検索] YOUTUBE_API_KEYが設定されていません。動画検索をスキップします")
	}

	// 画像URLを生成して追加（並列処理）
	placesAPIKey := os.Getenv("GOOGLE_PLACES_API_KEY")
	if placesAPIKey != "" {
		mainWg.Add(1)
		go func() {
			defer mainWg.Done()
			for i := range recommendedPlaces {
				place := &recommendedPlaces[i].Place
				for j := range place.Photos {
					if place.Photos[j].Name != "" {
						place.Photos[j].URL = fmt.Sprintf("https://places.googleapis.com/v1/%s/media?maxWidthPx=800&key=%s", place.Photos[j].Name, placesAPIKey)
					}
				}
			}
			log.Printf("[画像URL生成] 全店舗の画像URL生成完了")
		}()
	}

	// YouTube検索と画像URL生成の両方が完了するまで待機
	mainWg.Wait()

	// 履歴を保存（非同期で行う）
	go saveSearchHistory(req, areaName, recommendedPlaces)

	json.NewEncoder(w).Encode(RecommendPlacesResponse{
		RecommendedPlaces: recommendedPlaces,
		Analysis:          geminiResp.Analysis,
	})
}

// convertMoodPathToSearchQuery はワードパスをLLMで検索用テキストに変換する
func convertMoodPathToSearchQuery(moodPath []string, areaName string) string {
	if len(moodPath) == 0 {
		if areaName != "" {
			return areaName + " レストラン"
		}
		return "レストラン"
	}

	geminiAPIKey := os.Getenv("GEMINI_API_KEY")
	if geminiAPIKey == "" {
		geminiAPIKey = os.Getenv("VERTEX_AI_API_KEY")
	}

	if geminiAPIKey == "" {
		log.Println("[検索クエリ変換] GEMINI_API_KEYが設定されていません。ルールベース変換を使用")
		query := buildSearchQueryFromMoodPath(moodPath)
		if areaName != "" {
			return areaName + " " + query
		}
		return query
	}

	geminiClient := vertexai.NewGeminiClient(geminiAPIKey)

	moodPathStr := strings.Join(moodPath, " → ")

	prompt := fmt.Sprintf(`あなたは飲食店検索の専門家です。以下のユーザーの気分（選択パス）を、Google Places APIで飲食店を検索するための最適な検索クエリに変換してください。

ユーザーの気分（選択パス）:
%s

検索対象地域: %s

以下の形式で回答してください（JSON形式）:
{
  "searchQuery": "検索に使用するキーワード（地域名は含めない）",
  "explanation": "なぜこのキーワードを選んだか（1文）"
}

注意事項：
- 検索クエリは具体的な料理名やジャンルを含めてください
- 抽象的な表現（「がっつり」「熱々」など）は具体的な料理名に変換してください
- 最大3-4語程度の簡潔なクエリにしてください
- 地域名は含めないでください（別途追加します）
- 必ず有効なJSONを返してください`, moodPathStr, areaName)

	ctx := context.Background()
	responseText, err := geminiClient.GenerateText(ctx, prompt)
	if err != nil {
		log.Printf("[検索クエリ変換] Gemini APIエラー: %v。ルールベース変換を使用", err)
		query := buildSearchQueryFromMoodPath(moodPath)
		if areaName != "" {
			return areaName + " " + query
		}
		return query
	}

	responseText = strings.TrimSpace(responseText)
	// ```json または ``` で始まる場合、JSONの開始{と終了}を抽出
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

	type QueryResponse struct {
		SearchQuery string `json:"searchQuery"`
		Explanation string `json:"explanation"`
	}

	var queryResp QueryResponse
	if err := json.Unmarshal([]byte(responseText), &queryResp); err != nil {
		log.Printf("[検索クエリ変換] JSONパースエラー: %v。ルールベース変換を使用", err)
		query := buildSearchQueryFromMoodPath(moodPath)
		if areaName != "" {
			return areaName + " " + query
		}
		return query
	}

	if queryResp.SearchQuery == "" {
		log.Println("[検索クエリ変換] 空のクエリが返されました。ルールベース変換を使用")
		query := buildSearchQueryFromMoodPath(moodPath)
		if areaName != "" {
			return areaName + " " + query
		}
		return query
	}

	log.Printf("[検索クエリ変換] LLM変換成功: '%s' (%s)", queryResp.SearchQuery, queryResp.Explanation)

	if areaName != "" {
		return areaName + " " + queryResp.SearchQuery
	}
	return queryResp.SearchQuery
}

// buildSearchQueryFromMoodPath はワードパスから検索クエリを構築する（フォールバック用）
func buildSearchQueryFromMoodPath(moodPath []string) string {
	if len(moodPath) == 0 {
		return "レストラン"
	}

	lastItem := moodPath[len(moodPath)-1]
	keywords := []string{lastItem}

	cuisineKeywords := map[string]bool{
		"和食": true, "中華": true, "イタリアン": true, "洋食": true,
		"ラーメン": true, "うどん": true, "そば": true, "寿司": true,
		"焼き鳥": true, "居酒屋": true, "カフェ": true, "バー": true,
		"韓国料理": true, "タイ料理": true, "ピザ": true, "ハンバーガー": true,
	}

	for i := len(moodPath) - 2; i >= 0; i-- {
		word := moodPath[i]
		if cuisineKeywords[word] {
			keywords = append(keywords, word)
		}
		if strings.HasSuffix(word, "ラーメン") ||
			strings.HasSuffix(word, "うどん") ||
			strings.HasSuffix(word, "そば") ||
			strings.HasSuffix(word, "丼") ||
			strings.HasSuffix(word, "定食") ||
			strings.HasSuffix(word, "チゲ") ||
			strings.HasSuffix(word, "チキン") ||
			strings.HasSuffix(word, "ポテト") {
			if word != lastItem {
				keywords = append(keywords, word)
			}
		}
	}

	if len(keywords) > 3 {
		keywords = keywords[:3]
	}

	return strings.Join(keywords, " ")
}

// saveSearchHistory は検索履歴を保存する（非同期で呼び出される）
func saveSearchHistory(req MoodPathSearchRequest, address string, places []RecommendedPlace) {
	if !db.IsAvailable() {
		return
	}

	// MoodPathからフリーワードを分離（暫定的に全てMoodPathとして扱う）
	// 実際にはフロントエンドからフリーワードを別途送信する必要がある
	history := &db.SearchHistory{
		UserID:      db.DefaultUserID,
		MoodPath:    req.MoodPath,
		Freewords:   []string{},
		Address:     address,
		ResultCount: len(places),
	}

	if req.Lat != 0 {
		history.LocationLat = &req.Lat
	}
	if req.Lng != 0 {
		history.LocationLng = &req.Lng
	}

	if err := db.CreateSearchHistory(history); err != nil {
		log.Printf("[履歴保存] 履歴作成エラー: %v", err)
		return
	}

	// 各店舗を保存
	for i, rp := range places {
		place := &db.SearchResultPlace{
			SearchHistoryID: history.ID,
			PlaceID:         rp.Place.ID,
			PlaceName:       rp.Place.DisplayName.Text,
			PlaceAddress:    rp.Place.FormattedAddress,
			PlaceType:       rp.Place.PrimaryType,
			AIReason:        rp.Reason,
			AIConfidence:    rp.Confidence,
			RankOrder:       i + 1,
		}

		if rp.Place.Rating > 0 {
			rating := rp.Place.Rating
			place.PlaceRating = &rating
		}
		if rp.Place.UserRatingCount > 0 {
			count := rp.Place.UserRatingCount
			place.PlaceReviewCount = &count
		}
		if rp.Place.Location.Latitude != 0 {
			lat := rp.Place.Location.Latitude
			place.PlaceLat = &lat
		}
		if rp.Place.Location.Longitude != 0 {
			lng := rp.Place.Location.Longitude
			place.PlaceLng = &lng
		}

		if err := db.CreateSearchResultPlace(place); err != nil {
			log.Printf("[履歴保存] 店舗保存エラー: %v", err)
		}
	}

	log.Printf("[履歴保存] 履歴を保存しました: ID=%s, 店舗数=%d", history.ID, len(places))
}
