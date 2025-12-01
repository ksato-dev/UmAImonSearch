package google

import "encoding/json"

// PlacesResponse はGoogle Places API (New)のレスポンス構造
type PlacesResponse struct {
	Places          []Place `json:"places"`
	NextPageToken   string  `json:"nextPageToken,omitempty"`
}

// Place はGoogle Places APIの場所情報
type Place struct {
	ID                    string              `json:"id"`
	FormattedAddress      string              `json:"formattedAddress"`
	Location              Location            `json:"location"`
	Rating                float64             `json:"rating"`
	UserRatingCount       int                 `json:"userRatingCount"`
	DisplayName           DisplayName         `json:"displayName"`
	PrimaryType           string              `json:"primaryType"`
	PrimaryTypeDisplayName DisplayName        `json:"primaryTypeDisplayName"`
	Types                 []string            `json:"types"`
	Photos                []Photo             `json:"photos"`
	Reviews               []Review            `json:"reviews"`
	CurrentOpeningHours   *OpeningHours       `json:"currentOpeningHours,omitempty"`
	InternationalPhoneNumber string           `json:"internationalPhoneNumber"`
	NationalPhoneNumber   string              `json:"nationalPhoneNumber"`
	PriceLevel            string              `json:"priceLevel"`
	WebsiteURI            string              `json:"websiteUri"`
	GoogleMapsURI         string              `json:"googleMapsUri"`
	Viewport              Viewport            `json:"viewport"`
}

// Location は緯度経度
type Location struct {
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
}

// DisplayName は表示名
type DisplayName struct {
	Text         string `json:"text"`
	LanguageCode string `json:"languageCode"`
}

// Photo は写真情報
type Photo struct {
	Name                  string            `json:"name"`
	WidthPx               int               `json:"widthPx"`
	HeightPx              int               `json:"heightPx"`
	AuthorAttributions    []Attribution     `json:"authorAttributions"`
	URL                   string            `json:"url,omitempty"` // 生成された画像URL
}

// Attribution は著作者情報
type Attribution struct {
	DisplayName string `json:"displayName"`
	URI         string `json:"uri"`
	PhotoURI    string `json:"photoUri"`
}

// Review はレビュー情報
type Review struct {
	Name               string      `json:"name"`
	RelativePublishTime string     `json:"relativePublishTimeDescription"`
	Rating             int         `json:"rating"`
	Text               DisplayName `json:"text"`
	OriginalText       DisplayName `json:"originalText"`
	AuthorAttribution  Attribution `json:"authorAttribution"`
	PublishTime        string      `json:"publishTime"`
}

// OpeningHours は営業時間情報
type OpeningHours struct {
	OpenNow      bool          `json:"openNow"`
	Periods      []Period      `json:"periods"`
	WeekdayDescriptions []string `json:"weekdayDescriptions"`
}

// Period は営業時間の期間
type Period struct {
	Open  DayTime `json:"open"`
	Close DayTime `json:"close"`
}

// DayTime は曜日と時刻
type DayTime struct {
	Day    int             `json:"day"`
	Hour   int             `json:"hour"`
	Minute int             `json:"minute"`
	Date   json.RawMessage `json:"date,omitempty"`
}

// Viewport はビューポート（地図の表示範囲）
type Viewport struct {
	Low  Location `json:"low"`
	High Location `json:"high"`
}

// TextSearchRequest はテキスト検索リクエスト
type TextSearchRequest struct {
	TextQuery         string        `json:"textQuery"`
	LanguageCode      string        `json:"languageCode,omitempty"`
	LocationBias      *LocationBias `json:"locationBias,omitempty"`
	MaxResultCount    int           `json:"maxResultCount,omitempty"`
	IncludedType      string        `json:"includedType,omitempty"`
	PageToken         string        `json:"pageToken,omitempty"` // 次のページを取得するためのトークン
}

// NearbySearchRequest は周辺検索リクエスト
type NearbySearchRequest struct {
	LanguageCode        string               `json:"languageCode,omitempty"`
	LocationRestriction *LocationRestriction `json:"locationRestriction"`
	IncludedTypes       []string             `json:"includedTypes,omitempty"`
	MaxResultCount      int                  `json:"maxResultCount,omitempty"`
}

// LocationBias は位置バイアス
type LocationBias struct {
	Circle *Circle `json:"circle,omitempty"`
}

// LocationRestriction は位置制限
type LocationRestriction struct {
	Circle *Circle `json:"circle,omitempty"`
}

// Circle は円形の検索範囲
type Circle struct {
	Center Location `json:"center"`
	Radius float64  `json:"radius"`
}

// PlaceDetailsRequest は場所詳細リクエスト
type PlaceDetailsRequest struct {
	PlaceID      string `json:"placeId"`
	LanguageCode string `json:"languageCode,omitempty"`
}

