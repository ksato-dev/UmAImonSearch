package youtube

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
)

// Client はYouTube Data APIクライアント
type Client struct {
	apiKey     string
	httpClient *http.Client
}

// Video はYouTube動画情報
type Video struct {
	VideoID      string `json:"videoId"`
	Title        string `json:"title"`
	Description  string `json:"description"`
	ThumbnailURL string `json:"thumbnailUrl"`
	ChannelTitle string `json:"channelTitle"`
}

// SearchResponse はYouTube検索APIのレスポンス
type SearchResponse struct {
	Items []struct {
		ID struct {
			VideoID string `json:"videoId"`
		} `json:"id"`
		Snippet struct {
			Title        string `json:"title"`
			Description  string `json:"description"`
			ChannelTitle string `json:"channelTitle"`
			Thumbnails   struct {
				Medium struct {
					URL string `json:"url"`
				} `json:"medium"`
				High struct {
					URL string `json:"url"`
				} `json:"high"`
			} `json:"thumbnails"`
		} `json:"snippet"`
	} `json:"items"`
}

// NewClient は新しいYouTubeクライアントを作成
func NewClient(apiKey string) *Client {
	return &Client{
		apiKey: apiKey,
		httpClient: &http.Client{
			Timeout: 10 * time.Second,
		},
	}
}

// SearchVideos は指定したクエリでYouTube動画を検索
func (c *Client) SearchVideos(query string, maxResults int) ([]Video, error) {
	if maxResults <= 0 {
		maxResults = 1
	}
	if maxResults > 5 {
		maxResults = 5
	}

	baseURL := "https://www.googleapis.com/youtube/v3/search"
	params := url.Values{}
	params.Set("part", "snippet")
	params.Set("q", query)
	params.Set("type", "video")
	params.Set("maxResults", fmt.Sprintf("%d", maxResults))
	params.Set("videoDuration", "short") // ショート動画（4分以下）
	params.Set("order", "relevance")
	params.Set("regionCode", "JP")
	params.Set("relevanceLanguage", "ja")
	params.Set("key", c.apiKey)

	requestURL := fmt.Sprintf("%s?%s", baseURL, params.Encode())

	resp, err := c.httpClient.Get(requestURL)
	if err != nil {
		return nil, fmt.Errorf("YouTube API request failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		// エラーレスポンスの詳細を取得
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("YouTube API returned status %d: %s", resp.StatusCode, string(body))
	}

	var searchResp SearchResponse
	if err := json.NewDecoder(resp.Body).Decode(&searchResp); err != nil {
		return nil, fmt.Errorf("failed to decode YouTube API response: %w", err)
	}

	videos := make([]Video, 0, len(searchResp.Items))
	for _, item := range searchResp.Items {
		thumbnailURL := item.Snippet.Thumbnails.High.URL
		if thumbnailURL == "" {
			thumbnailURL = item.Snippet.Thumbnails.Medium.URL
		}

		videos = append(videos, Video{
			VideoID:      item.ID.VideoID,
			Title:        item.Snippet.Title,
			Description:  item.Snippet.Description,
			ThumbnailURL: thumbnailURL,
			ChannelTitle: item.Snippet.ChannelTitle,
		})
	}

	return videos, nil
}

// extractStoreKeywords は店舗名から検索用のキーワードを抽出
func extractStoreKeywords(storeName string) []string {
	keywords := []string{}
	
	// 元の店舗名を追加
	keywords = append(keywords, storeName)
	
	// 店舗名から支店名などを除去したものを抽出
	// 例: "焼肉 叙々苑 新宿店" → "叙々苑"
	// 例: "ラーメン豚山 大宮店" → "ラーメン豚山", "豚山"
	patterns := []string{
		`(.+?)[\s　]+(店|本店|支店|新宿店|渋谷店|.+店)$`,  // 〇〇 △△店
		`(.+?)(店|本店|支店)$`,                           // 〇〇店
	}
	
	for _, pattern := range patterns {
		re := regexp.MustCompile(pattern)
		if matches := re.FindStringSubmatch(storeName); len(matches) > 1 {
			cleaned := strings.TrimSpace(matches[1])
			if cleaned != "" && cleaned != storeName {
				keywords = append(keywords, cleaned)
			}
		}
	}
	
	// スペースで分割して主要な単語を抽出
	parts := strings.FieldsFunc(storeName, func(r rune) bool {
		return r == ' ' || r == '　' || r == '・' || r == '/'
	})
	for _, part := range parts {
		part = strings.TrimSpace(part)
		// 2文字以上で、一般的な接尾辞でないものを追加
		if len([]rune(part)) >= 2 && !isCommonSuffix(part) {
			if part != storeName {
				keywords = append(keywords, part)
			}
		}
	}
	
	return keywords
}

// isCommonSuffix は一般的な店舗接尾辞かどうかをチェック
func isCommonSuffix(s string) bool {
	suffixes := []string{"店", "本店", "支店", "新店", "駅前店", "東口店", "西口店", "南口店", "北口店"}
	for _, suffix := range suffixes {
		if s == suffix {
			return true
		}
	}
	return false
}

// negativeWords はネガティブなワードのリスト（これらを含む動画は除外される）
var negativeWords = []string{
	"まずい", "不味い", "マズい", "マズイ",
	"ひどい", "酷い", "ヒドい", "ヒドイ",
	"最悪", "最低",
	"がっかり", "ガッカリ",
	"失敗", "後悔",
	"炎上", "批判",
	"閉店", "潰れ",
	"食中毒", "腹痛",
	"詐欺", "ぼったくり", "ボッタクリ",
	"二度と行かない", "もう行かない",
}

// containsNegativeWord は動画のタイトルや説明文にネガティブワードが含まれているかをチェック
func containsNegativeWord(video Video) bool {
	searchText := video.Title + " " + video.Description
	for _, word := range negativeWords {
		if strings.Contains(searchText, word) {
			return true
		}
	}
	return false
}

// isVideoRelevant は動画が店舗に関連しているかをチェック
func isVideoRelevant(video Video, storeName string, keywords []string) bool {
	// タイトルと説明文を結合して検索対象とする
	searchText := strings.ToLower(video.Title + " " + video.Description)
	storeNameLower := strings.ToLower(storeName)
	
	// 完全な店舗名が含まれていれば関連あり
	if strings.Contains(searchText, storeNameLower) {
		return true
	}
	
	// キーワードのいずれかが含まれていれば関連あり
	for _, keyword := range keywords {
		keywordLower := strings.ToLower(keyword)
		// 3文字以上のキーワードのみチェック（短すぎると誤マッチが多い）
		if len([]rune(keyword)) >= 3 && strings.Contains(searchText, keywordLower) {
			return true
		}
	}
	
	return false
}

// SearchRestaurantVideos は店舗に関連する動画を複数検索
func (c *Client) SearchRestaurantVideos(storeName string, storeType string, area string, maxResults int) ([]Video, error) {
	if maxResults <= 0 {
		maxResults = 3
	}
	if maxResults > 5 {
		maxResults = 5
	}

	// 店舗名からキーワードを抽出
	keywords := extractStoreKeywords(storeName)

	// 検索クエリを構築
	query := storeName
	if storeType != "" {
		query += " " + storeType
	}
	if area != "" {
		query += " " + area
	}
	query += " グルメ"

	// より多くの結果を取得してフィルタリング
	searchCount := maxResults * 3 // フィルタリング後に十分な数が残るように多めに取得
	if searchCount > 10 {
		searchCount = 10
	}

	videos, err := c.SearchVideos(query, searchCount)
	if err != nil {
		return nil, err
	}

	// 関連性のある動画のみをフィルタリング
	filteredVideos := filterRelevantVideos(videos, storeName, keywords, maxResults)

	// フィルタリング後に結果が少ない場合、店舗名だけで再検索
	if len(filteredVideos) == 0 {
		videos, err = c.SearchVideos(storeName+" 飲食店", searchCount)
		if err != nil {
			return nil, err
		}
		filteredVideos = filterRelevantVideos(videos, storeName, keywords, maxResults)
	}

	return filteredVideos, nil
}

// filterRelevantVideos は関連性のある動画をフィルタリング
func filterRelevantVideos(videos []Video, storeName string, keywords []string, maxResults int) []Video {
	filtered := make([]Video, 0)
	for _, video := range videos {
		// ネガティブワードを含む動画は除外
		if containsNegativeWord(video) {
			continue
		}
		if isVideoRelevant(video, storeName, keywords) {
			filtered = append(filtered, video)
			if len(filtered) >= maxResults {
				break
			}
		}
	}
	return filtered
}

