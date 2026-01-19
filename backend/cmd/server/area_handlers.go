package main

import (
	"encoding/json"
	"log"
	"net/http"

	"github.com/logbii/hack1_sato/backend/db"
)

// Area はエリア情報
type Area struct {
	ID     int    `json:"id"`
	Name   string `json:"name"`
	Region string `json:"region"`
}

// AreaDetail はエリア詳細情報
type AreaDetail struct {
	ID     int    `json:"id"`
	AreaID int    `json:"areaId"`
	Name   string `json:"name"`
}

// AreasResponse はエリア一覧レスポンス
type AreasResponse struct {
	Areas []AreaWithDetails `json:"areas"`
}

// AreaWithDetails はエリアと詳細を含む
type AreaWithDetails struct {
	ID      int          `json:"id"`
	Name    string       `json:"name"`
	Region  string       `json:"region"`
	Details []AreaDetail `json:"details"`
}

// handleGetAreas はエリア一覧を返す
func handleGetAreas(w http.ResponseWriter, r *http.Request) {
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

	// エリア一覧を取得
	areasQuery := `
		SELECT id, name, region
		FROM areas
		ORDER BY sort_order
	`
	rows, err := db.DB.Query(areasQuery)
	if err != nil {
		log.Printf("[エリア取得] クエリエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "エリアの取得に失敗しました"})
		return
	}
	defer rows.Close()

	var areas []AreaWithDetails
	for rows.Next() {
		var a AreaWithDetails
		if err := rows.Scan(&a.ID, &a.Name, &a.Region); err != nil {
			log.Printf("[エリア取得] スキャンエラー: %v", err)
			continue
		}
		a.Details = []AreaDetail{}
		areas = append(areas, a)
	}

	// 詳細を取得
	detailsQuery := `
		SELECT id, area_id, name
		FROM area_details
		ORDER BY sort_order
	`
	detailRows, err := db.DB.Query(detailsQuery)
	if err != nil {
		log.Printf("[エリア詳細取得] クエリエラー: %v", err)
		// エリアだけ返す
		json.NewEncoder(w).Encode(AreasResponse{Areas: areas})
		return
	}
	defer detailRows.Close()

	// エリアIDをキーにしたマップを作成
	areaMap := make(map[int]*AreaWithDetails)
	for i := range areas {
		areaMap[areas[i].ID] = &areas[i]
	}

	// 詳細をエリアに紐付け
	for detailRows.Next() {
		var d AreaDetail
		if err := detailRows.Scan(&d.ID, &d.AreaID, &d.Name); err != nil {
			log.Printf("[エリア詳細取得] スキャンエラー: %v", err)
			continue
		}
		if area, ok := areaMap[d.AreaID]; ok {
			area.Details = append(area.Details, d)
		}
	}

	json.NewEncoder(w).Encode(AreasResponse{Areas: areas})
}
