package main

import (
	"encoding/json"
	"log"
	"net/http"
	"os"

	"github.com/joho/godotenv"
	"github.com/logbii/hack1_sato/backend/db"
	"github.com/logbii/hack1_sato/backend/google"
	"github.com/logbii/hack1_sato/backend/vertexai"
)

type ErrorResponse struct {
	Error string `json:"error"`
}

type SuccessResponse struct {
	Message string      `json:"message"`
	Data    interface{} `json:"data,omitempty"`
}

var (
	googleClient    *google.Client
	embeddingClient *vertexai.EmbeddingClient
)

func main() {
	// .envファイルの読み込み（ローカル開発用）
	// Docker環境では env_file で環境変数が設定されるため、.envファイルは不要
	_ = godotenv.Load() // エラーは無視（Docker環境では.envファイルがないのは正常）

	// データベースの初期化
	if err := db.InitDB(); err != nil {
		log.Printf("⚠️ データベース接続エラー: %v（履歴機能は無効です）", err)
	} else {
		defer db.Close()
	}

	// Google Places APIキーの取得
	googleAPIKey := os.Getenv("GOOGLE_PLACES_API_KEY")
	if googleAPIKey == "" {
		log.Fatal("エラー: GOOGLE_PLACES_API_KEY が設定されていません")
	}

	// Vertex AI の設定を取得
	vertexProjectID := os.Getenv("VERTEX_AI_PROJECT_ID")
	vertexLocation := os.Getenv("VERTEX_AI_LOCATION")
	vertexAPIKey := os.Getenv("VERTEX_AI_API_KEY")

	// クライアントの初期化
	googleClient = google.NewClient(googleAPIKey)

	// Vertex AI Embeddingクライアントの初期化（オプション）
	if vertexProjectID != "" && vertexLocation != "" && vertexAPIKey != "" {
		embeddingClient = vertexai.NewEmbeddingClient(vertexProjectID, vertexLocation, vertexAPIKey)
		embeddingClient.SetTargetDimensions(300)
		log.Println("✅ Vertex AI Embeddingクライアントを初期化しました（次元数: 300）")
	} else {
		log.Println("⚠️ Vertex AI設定が不完全です。エンベディングフィルタは無効です")
	}

	// ルーティング
	http.HandleFunc("/", handleRoot)
	http.HandleFunc("/api/health", handleHealth)

	// ユーザー認証 API
	http.HandleFunc("/api/auth/register", handleRegister)
	http.HandleFunc("/api/auth/login", handleLogin)
	http.HandleFunc("/api/auth/user", handleGetCurrentUser)
	http.HandleFunc("/api/auth/users", handleGetAllUsers)

	// Google Places API（必要なもののみ）
	http.HandleFunc("/api/google/search", handleGoogleSearch)
	http.HandleFunc("/api/google/reverse-geocode", handleReverseGeocode)

	// グルメサーチ
	http.HandleFunc("/api/gourmet/mood-tree", handleGetMoodTree)
	http.HandleFunc("/api/gourmet/search-by-mood-path", handleSearchByMoodPath)

	// 保存店舗 API
	http.HandleFunc("/api/saved-places", handleGetSavedPlaces)
	http.HandleFunc("/api/saved-places/save", handleSavePlace)
	http.HandleFunc("/api/saved-places/delete", handleDeleteSavedPlace)
	http.HandleFunc("/api/saved-places/ids", handleGetSavedPlaceIDs)
	http.HandleFunc("/api/saved-places/check", handleCheckSavedPlace)

	// 分析・マップ API
	http.HandleFunc("/api/history/map", handleGetMapData)
	http.HandleFunc("/api/preference", handleGetPreference)
	http.HandleFunc("/api/preference/analyze", handleAnalyzePreference)

	// 検索履歴 API
	http.HandleFunc("/api/search-history", handleGetSearchHistory)
	http.HandleFunc("/api/search-history/save", handleSaveSearchHistory)

	// カスタムジャンル API
	http.HandleFunc("/api/custom-genres", handleGetCustomGenres)
	http.HandleFunc("/api/custom-genres/create", handleCreateCustomGenre)
	http.HandleFunc("/api/custom-genres/update", handleUpdateCustomGenre)
	http.HandleFunc("/api/custom-genres/delete", handleDeleteCustomGenre)

	// ツリーエディタ API
	http.HandleFunc("/api/tree", handleGetTree)
	http.HandleFunc("/api/tree/update", handleUpdateTree)
	http.HandleFunc("/api/tree/add-freeword", handleAddFreeword)

	// エリアマスター API
	http.HandleFunc("/api/areas", handleGetAreas)

	// CORS対応
	handler := enableCORS(http.DefaultServeMux)

	// ポート番号の取得
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	log.Printf("🍽️ うまいもんサーチ サーバー起動: http://localhost:%s\n", port)
	if err := http.ListenAndServe(":"+port, handler); err != nil {
		log.Fatal(err)
	}
}

// CORS対応のミドルウェア
func enableCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, ngrok-skip-browser-warning")

		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusOK)
			return
		}

		next.ServeHTTP(w, r)
	})
}

// ルートハンドラ
func handleRoot(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(SuccessResponse{
		Message: "うまいもんサーチ API サーバー",
		Data: map[string]interface{}{
			"endpoints": []string{
				"GET /api/health - ヘルスチェック",
				"POST /api/auth/register - ユーザー登録",
				"POST /api/auth/login - ログイン",
				"GET /api/auth/users - ユーザー一覧",
				"GET /api/gourmet/mood-tree - ワードツリー取得",
				"POST /api/gourmet/search-by-mood-path - ワードパス検索",
				"GET /api/tree - ツリーデータ取得",
				"PUT /api/tree/update - ツリーデータ更新",
			},
		},
	})
}

// ヘルスチェック
func handleHealth(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(SuccessResponse{
		Message: "OK",
	})
}
