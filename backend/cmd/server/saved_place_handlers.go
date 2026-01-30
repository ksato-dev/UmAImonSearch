package main

import (
	"encoding/json"
	"log"
	"net/http"
	"strconv"

	"github.com/logbii/hack1_sato/backend/db"
)

// SavePlaceRequest は店舗保存リクエスト
type SavePlaceRequest struct {
	PlaceID            string   `json:"placeId"`
	PlaceName          string   `json:"placeName"`
	PlaceAddress       string   `json:"placeAddress,omitempty"`
	PlaceRating        *float64 `json:"placeRating,omitempty"`
	PlaceReviewCount   *int     `json:"placeReviewCount,omitempty"`
	PlaceType          string   `json:"placeType,omitempty"`
	PlaceLat           *float64 `json:"placeLat,omitempty"`
	PlaceLng           *float64 `json:"placeLng,omitempty"`
	PlacePhone         string   `json:"placePhone,omitempty"`
	PlaceWebsite       string   `json:"placeWebsite,omitempty"`
	PlaceGoogleMapsUri string   `json:"placeGoogleMapsUri,omitempty"`
	PhotoUrl           string   `json:"photoUrl,omitempty"`
	Note               string   `json:"note,omitempty"`
}

// GetSavedPlacesResponse は保存店舗一覧レスポンス
type GetSavedPlacesResponse struct {
	Places     []db.SavedPlace `json:"places"`
	TotalCount int             `json:"totalCount"`
}

// handleSavePlace は店舗を保存する
func handleSavePlace(w http.ResponseWriter, r *http.Request) {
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

	var req SavePlaceRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リクエストの形式が不正です"})
		return
	}

	if req.PlaceID == "" || req.PlaceName == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "店舗IDと店舗名は必須です"})
		return
	}

	userID := getUserIDFromRequest(r)

	place := &db.SavedPlace{
		UserID:             userID,
		PlaceID:            req.PlaceID,
		PlaceName:          req.PlaceName,
		PlaceAddress:       req.PlaceAddress,
		PlaceRating:        req.PlaceRating,
		PlaceReviewCount:   req.PlaceReviewCount,
		PlaceType:          req.PlaceType,
		PlaceLat:           req.PlaceLat,
		PlaceLng:           req.PlaceLng,
		PlacePhone:         req.PlacePhone,
		PlaceWebsite:       req.PlaceWebsite,
		PlaceGoogleMapsUri: req.PlaceGoogleMapsUri,
		PhotoUrl:           req.PhotoUrl,
		Note:               req.Note,
	}

	if err := db.SavePlace(place); err != nil {
		log.Printf("[店舗保存] データベースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "店舗の保存に失敗しました"})
		return
	}

	log.Printf("[店舗保存] 保存成功: %s (%s)", place.PlaceName, place.PlaceID)

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "店舗を保存しました",
		"place":   place,
	})
}

// handleDeleteSavedPlace は保存した店舗を削除する
func handleDeleteSavedPlace(w http.ResponseWriter, r *http.Request) {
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

	placeID := r.URL.Query().Get("placeId")
	if placeID == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "店舗IDが必要です"})
		return
	}

	userID := getUserIDFromRequest(r)

	if err := db.DeleteSavedPlace(userID, placeID); err != nil {
		log.Printf("[店舗削除] データベースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "店舗の削除に失敗しました"})
		return
	}

	log.Printf("[店舗削除] 削除成功: %s", placeID)

	json.NewEncoder(w).Encode(SuccessResponse{Message: "店舗の保存を解除しました"})
}

// handleGetSavedPlaces は保存した店舗一覧を返す
func handleGetSavedPlaces(w http.ResponseWriter, r *http.Request) {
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

	userID := getUserIDFromRequest(r)

	places, err := db.GetSavedPlaces(userID, limit, offset)
	if err != nil {
		log.Printf("[保存店舗一覧] データベースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "保存店舗の取得に失敗しました"})
		return
	}

	totalCount, err := db.GetSavedPlacesCount(userID)
	if err != nil {
		log.Printf("[保存店舗一覧] カウントエラー: %v", err)
		totalCount = len(places)
	}

	json.NewEncoder(w).Encode(GetSavedPlacesResponse{
		Places:     places,
		TotalCount: totalCount,
	})
}

// handleGetSavedPlaceIDs は保存済み店舗IDの一覧を返す（保存状態チェック用）
func handleGetSavedPlaceIDs(w http.ResponseWriter, r *http.Request) {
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

	placeIDs, err := db.GetSavedPlaceIDs(userID)
	if err != nil {
		log.Printf("[保存店舗ID一覧] データベースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "保存店舗の取得に失敗しました"})
		return
	}

	// 配列に変換
	ids := make([]string, 0, len(placeIDs))
	for id := range placeIDs {
		ids = append(ids, id)
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"placeIds": ids,
	})
}

// handleCheckSavedPlace は店舗が保存済みかチェックする
func handleCheckSavedPlace(w http.ResponseWriter, r *http.Request) {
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

	placeID := r.URL.Query().Get("placeId")
	if placeID == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "店舗IDが必要です"})
		return
	}

	userID := getUserIDFromRequest(r)

	isSaved, err := db.IsSavedPlace(userID, placeID)
	if err != nil {
		log.Printf("[保存チェック] データベースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "確認に失敗しました"})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"isSaved": isSaved,
		"placeId": placeID,
	})
}
