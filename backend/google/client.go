package google

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
)

const (
	// Google Places API (New) のベースURL
	placesAPIURL = "https://places.googleapis.com/v1/places"
)

// Client はGoogle Places APIのクライアント
type Client struct {
	apiKey     string
	httpClient *http.Client
}

// NewClient は新しいGoogle Places APIクライアントを作成する
func NewClient(apiKey string) *Client {
	return &Client{
		apiKey:     apiKey,
		httpClient: &http.Client{},
	}
}

// TextSearchMultiple は複数ページのテキスト検索を実行して最大60件まで取得する
func (c *Client) TextSearchMultiple(req TextSearchRequest, totalDesired int) (*PlacesResponse, error) {
	allPlaces := make([]Place, 0)
	
	// 1回で最大20件まで
	if req.MaxResultCount == 0 || req.MaxResultCount > 20 {
		req.MaxResultCount = 20
	}
	
	log.Printf("[Google Places] TextSearchMultiple開始: 目標%d件取得（1回あたり最大20件、最大3ページ=60件）", totalDesired)
	
	// 最大3ページ（60件）まで取得可能
	maxPages := 3
	nextPageToken := ""
	
	for page := 0; page < maxPages && len(allPlaces) < totalDesired; page++ {
		log.Printf("[Google Places] ページ%d/%dを取得中... (現在の累計: %d件)", page+1, maxPages, len(allPlaces))
		
		// 2ページ目以降はPageTokenを設定
		if nextPageToken != "" {
			req.PageToken = nextPageToken
			log.Printf("[Google Places] PageToken使用: %s", nextPageToken[:min(20, len(nextPageToken))])
		}
		
		result, err := c.TextSearch(req)
		if err != nil {
			log.Printf("[Google Places] ページ%dの取得エラー: %v", page+1, err)
			// エラーが発生しても、既に取得した結果は返す
			break
		}
		
		allPlaces = append(allPlaces, result.Places...)
		log.Printf("[Google Places] ページ%d: %d件取得（累計: %d件）", page+1, len(result.Places), len(allPlaces))
		
		// 次のページトークンを保存
		nextPageToken = result.NextPageToken
		
		// 次のページがない、または十分な件数が集まったら終了
		if nextPageToken == "" {
			log.Printf("[Google Places] 次のページトークンなし。検索完了")
			break
		}
		
		if len(allPlaces) >= totalDesired {
			log.Printf("[Google Places] 目標件数(%d件)に到達。検索完了", totalDesired)
			break
		}
	}
	
	log.Printf("[Google Places] TextSearchMultiple完了: 合計%d件取得", len(allPlaces))
	
	return &PlacesResponse{
		Places: allPlaces,
	}, nil
}

// TextSearch はテキストベースで場所を検索する
func (c *Client) TextSearch(req TextSearchRequest) (*PlacesResponse, error) {
	url := placesAPIURL + ":searchText"
	
	log.Printf("[Google Places] TextSearch開始: query='%s'", req.TextQuery)
	
	// デフォルト値の設定
	if req.LanguageCode == "" {
		req.LanguageCode = "ja"
	}
	if req.MaxResultCount == 0 {
		req.MaxResultCount = 20
	}
	// 上限チェック
	if req.MaxResultCount > 20 {
		req.MaxResultCount = 20
		log.Printf("[Google Places] MaxResultCountを20に制限（APIの上限）")
	}
	
	body, err := json.Marshal(req)
	if err != nil {
		log.Printf("[Google Places] リクエストのマーシャルエラー: %v", err)
		return nil, fmt.Errorf("リクエストのマーシャルエラー: %w", err)
	}
	
	log.Printf("[Google Places] リクエストボディ: %s", string(body))
	
	httpReq, err := http.NewRequest("POST", url, bytes.NewBuffer(body))
	if err != nil {
		log.Printf("[Google Places] リクエスト作成エラー: %v", err)
		return nil, fmt.Errorf("リクエスト作成エラー: %w", err)
	}
	
	// ヘッダーの設定
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("X-Goog-Api-Key", c.apiKey)
	httpReq.Header.Set("X-Goog-FieldMask", "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.priceLevel,places.types,places.primaryType,places.primaryTypeDisplayName,places.photos,places.currentOpeningHours,places.internationalPhoneNumber,places.nationalPhoneNumber,places.websiteUri,places.googleMapsUri,nextPageToken")
	
	log.Printf("[Google Places] APIリクエスト送信: %s", url)
	log.Printf("[Google Places] APIキー（最初の10文字）: %s...", c.apiKey[:min(10, len(c.apiKey))])
	
	resp, err := c.httpClient.Do(httpReq)
	if err != nil {
		log.Printf("[Google Places] APIリクエストエラー: %v", err)
		return nil, fmt.Errorf("APIリクエストエラー: %w", err)
	}
	defer resp.Body.Close()
	
	log.Printf("[Google Places] レスポンスステータス: %d", resp.StatusCode)
	
	responseBody, err := io.ReadAll(resp.Body)
	if err != nil {
		log.Printf("[Google Places] レスポンス読み取りエラー: %v", err)
		return nil, fmt.Errorf("レスポンス読み取りエラー: %w", err)
	}
	
	log.Printf("[Google Places] レスポンスボディ（最初の500文字）: %s", string(responseBody[:min(500, len(responseBody))]))

	if resp.StatusCode != http.StatusOK {
		log.Printf("[Google Places] APIエラー: %s (ステータス: %d)", string(responseBody), resp.StatusCode)
		return nil, fmt.Errorf("APIエラー: %s (ステータス: %d)", string(responseBody), resp.StatusCode)
	}
	
	// レスポンス全体を一時的にmapに読み込んで確認
	var rawResult map[string]interface{}
	if err := json.Unmarshal(responseBody, &rawResult); err == nil {
		if token, ok := rawResult["nextPageToken"]; ok {
			log.Printf("[Google Places] レスポンスにnextPageTokenフィールド発見: %v", token)
		} else {
			log.Printf("[Google Places] レスポンスにnextPageTokenフィールドなし。キー一覧: %v", getKeys(rawResult))
		}
	}
	
	var result PlacesResponse
	if err := json.Unmarshal(responseBody, &result); err != nil {
		log.Printf("[Google Places] JSONパースエラー: %v", err)
		return nil, fmt.Errorf("JSONパースエラー: %w", err)
	}

	log.Printf("[Google Places] TextSearch成功: %d件の結果", len(result.Places))
	if result.NextPageToken != "" {
		log.Printf("[Google Places] nextPageToken あり: %s", result.NextPageToken[:min(30, len(result.NextPageToken))])
	} else {
		log.Printf("[Google Places] nextPageToken なし（構造体にマッピングされなかった）")
	}

	return &result, nil
}

func getKeys(m map[string]interface{}) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	return keys
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}

// NearbySearch は周辺の場所を検索する
func (c *Client) NearbySearch(req NearbySearchRequest) (*PlacesResponse, error) {
	url := placesAPIURL + ":searchNearby"
	
	// デフォルト値の設定
	if req.LanguageCode == "" {
		req.LanguageCode = "ja"
	}
	if req.MaxResultCount == 0 {
		req.MaxResultCount = 20
	}
	
	body, err := json.Marshal(req)
	if err != nil {
		return nil, fmt.Errorf("リクエストのマーシャルエラー: %w", err)
	}
	
	httpReq, err := http.NewRequest("POST", url, bytes.NewBuffer(body))
	if err != nil {
		return nil, fmt.Errorf("リクエスト作成エラー: %w", err)
	}
	
	// ヘッダーの設定
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("X-Goog-Api-Key", c.apiKey)
	// NearbySearchではnextPageTokenは使用できないため除外
	httpReq.Header.Set("X-Goog-FieldMask", "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.priceLevel,places.types,places.primaryType,places.primaryTypeDisplayName,places.photos,places.currentOpeningHours,places.internationalPhoneNumber,places.nationalPhoneNumber,places.websiteUri,places.googleMapsUri")
	
	resp, err := c.httpClient.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("APIリクエストエラー: %w", err)
	}
	defer resp.Body.Close()
	
	responseBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("レスポンス読み取りエラー: %w", err)
	}
	
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("APIエラー: %s (ステータス: %d)", string(responseBody), resp.StatusCode)
	}
	
	var result PlacesResponse
	if err := json.Unmarshal(responseBody, &result); err != nil {
		return nil, fmt.Errorf("JSONパースエラー: %w", err)
	}
	
	return &result, nil
}

// GetPlaceDetails は場所の詳細情報を取得する
func (c *Client) GetPlaceDetails(placeID string) (*Place, error) {
	url := fmt.Sprintf("%s/%s", placesAPIURL, placeID)
	
	httpReq, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return nil, fmt.Errorf("リクエスト作成エラー: %w", err)
	}
	
	// ヘッダーの設定
	httpReq.Header.Set("X-Goog-Api-Key", c.apiKey)
	httpReq.Header.Set("X-Goog-FieldMask", "id,displayName,formattedAddress,location,rating,userRatingCount,priceLevel,types,primaryType,primaryTypeDisplayName,photos,reviews,currentOpeningHours,internationalPhoneNumber,nationalPhoneNumber,websiteUri,googleMapsUri,viewport")
	
	resp, err := c.httpClient.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("APIリクエストエラー: %w", err)
	}
	defer resp.Body.Close()
	
	responseBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("レスポンス読み取りエラー: %w", err)
	}
	
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("APIエラー: %s (ステータス: %d)", string(responseBody), resp.StatusCode)
	}
	
	var place Place
	if err := json.Unmarshal(responseBody, &place); err != nil {
		return nil, fmt.Errorf("JSONパースエラー: %w", err)
	}
	
	return &place, nil
}

// GetPhotoURL は写真のURLを生成する
func (c *Client) GetPhotoURL(photoName string, maxWidth int) string {
	if maxWidth == 0 {
		maxWidth = 400
	}
	return fmt.Sprintf("https://places.googleapis.com/v1/%s/media?maxWidthPx=%d&key=%s", photoName, maxWidth, c.apiKey)
}

