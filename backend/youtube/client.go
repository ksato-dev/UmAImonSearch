package youtube

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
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
		return nil, fmt.Errorf("YouTube API returned status %d", resp.StatusCode)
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

// SearchRestaurantVideos は店舗に関連する動画を複数検索
func (c *Client) SearchRestaurantVideos(storeName string, storeType string, area string, maxResults int) ([]Video, error) {
	if maxResults <= 0 {
		maxResults = 3
	}
	if maxResults > 5 {
		maxResults = 5
	}

	// 検索クエリを構築
	query := storeName
	if storeType != "" {
		query += " " + storeType
	}
	if area != "" {
		query += " " + area
	}
	query += " グルメ"

	videos, err := c.SearchVideos(query, maxResults)
	if err != nil {
		return nil, err
	}

	if len(videos) == 0 {
		// 店舗名だけで再検索
		videos, err = c.SearchVideos(storeName+" 飲食店", maxResults)
		if err != nil {
			return nil, err
		}
	}

	return videos, nil
}

