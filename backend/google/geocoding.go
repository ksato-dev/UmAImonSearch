package google

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
)

// GeocodingResponse はGeocoding APIのレスポンス
type GeocodingResponse struct {
	Results []GeocodingResult `json:"results"`
	Status  string            `json:"status"`
}

// GeocodingResult はジオコーディングの結果
type GeocodingResult struct {
	FormattedAddress string   `json:"formatted_address"`
	Geometry         Geometry `json:"geometry"`
}

// Geometry は位置情報
type Geometry struct {
	Location     LatLng `json:"location"`
	LocationType string `json:"location_type"`
}

// LatLng は緯度経度
type LatLng struct {
	Lat float64 `json:"lat"`
	Lng float64 `json:"lng"`
}

// Geocode は住所から緯度経度を取得する
func (c *Client) Geocode(address string) (*LatLng, error) {
	baseURL := "https://maps.googleapis.com/maps/api/geocode/json"
	
	log.Printf("[Google Geocoding] 住所をジオコーディング: '%s'", address)
	
	params := url.Values{}
	params.Set("address", address)
	params.Set("key", c.apiKey)
	params.Set("language", "ja")
	
	requestURL := fmt.Sprintf("%s?%s", baseURL, params.Encode())
	
	resp, err := c.httpClient.Get(requestURL)
	if err != nil {
		log.Printf("[Google Geocoding] リクエストエラー: %v", err)
		return nil, fmt.Errorf("リクエストエラー: %w", err)
	}
	defer resp.Body.Close()
	
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		log.Printf("[Google Geocoding] レスポンス読み取りエラー: %v", err)
		return nil, fmt.Errorf("レスポンス読み取りエラー: %w", err)
	}
	
	log.Printf("[Google Geocoding] レスポンスステータス: %d", resp.StatusCode)
	
	if resp.StatusCode != http.StatusOK {
		log.Printf("[Google Geocoding] APIエラー: %s", string(body))
		return nil, fmt.Errorf("APIエラー: ステータス %d", resp.StatusCode)
	}
	
	var result GeocodingResponse
	if err := json.Unmarshal(body, &result); err != nil {
		log.Printf("[Google Geocoding] JSONパースエラー: %v", err)
		return nil, fmt.Errorf("JSONパースエラー: %w", err)
	}
	
	if result.Status != "OK" {
		log.Printf("[Google Geocoding] ステータスエラー: %s", result.Status)
		return nil, fmt.Errorf("ジオコーディング失敗: %s", result.Status)
	}
	
	if len(result.Results) == 0 {
		log.Println("[Google Geocoding] 結果が見つかりませんでした")
		return nil, fmt.Errorf("住所が見つかりませんでした")
	}
	
	location := &LatLng{
		Lat: result.Results[0].Geometry.Location.Lat,
		Lng: result.Results[0].Geometry.Location.Lng,
	}
	
	log.Printf("[Google Geocoding] 成功: lat=%.6f, lng=%.6f (住所: %s)", 
		location.Lat, location.Lng, result.Results[0].FormattedAddress)
	
	return location, nil
}

// ReverseGeocode は緯度経度から住所を取得する
func (c *Client) ReverseGeocode(lat, lng float64) (string, error) {
	baseURL := "https://maps.googleapis.com/maps/api/geocode/json"
	
	log.Printf("[Google Reverse Geocoding] 緯度経度から住所を取得: lat=%.6f, lng=%.6f", lat, lng)
	
	params := url.Values{}
	params.Set("latlng", fmt.Sprintf("%.6f,%.6f", lat, lng))
	params.Set("key", c.apiKey)
	params.Set("language", "ja")
	
	requestURL := fmt.Sprintf("%s?%s", baseURL, params.Encode())
	
	resp, err := c.httpClient.Get(requestURL)
	if err != nil {
		log.Printf("[Google Reverse Geocoding] リクエストエラー: %v", err)
		return "", fmt.Errorf("リクエストエラー: %w", err)
	}
	defer resp.Body.Close()
	
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		log.Printf("[Google Reverse Geocoding] レスポンス読み取りエラー: %v", err)
		return "", fmt.Errorf("レスポンス読み取りエラー: %w", err)
	}
	
	log.Printf("[Google Reverse Geocoding] レスポンスステータス: %d", resp.StatusCode)
	
	if resp.StatusCode != http.StatusOK {
		log.Printf("[Google Reverse Geocoding] APIエラー: %s", string(body))
		return "", fmt.Errorf("APIエラー: ステータス %d", resp.StatusCode)
	}
	
	var result GeocodingResponse
	if err := json.Unmarshal(body, &result); err != nil {
		log.Printf("[Google Reverse Geocoding] JSONパースエラー: %v", err)
		return "", fmt.Errorf("JSONパースエラー: %w", err)
	}
	
	if result.Status != "OK" {
		log.Printf("[Google Reverse Geocoding] ステータスエラー: %s", result.Status)
		return "", fmt.Errorf("逆ジオコーディング失敗: %s", result.Status)
	}
	
	if len(result.Results) == 0 {
		log.Println("[Google Reverse Geocoding] 結果が見つかりませんでした")
		return "", fmt.Errorf("住所が見つかりませんでした")
	}
	
	address := result.Results[0].FormattedAddress
	log.Printf("[Google Reverse Geocoding] 成功: %s", address)
	
	return address, nil
}

