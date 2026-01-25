package main

import (
	"encoding/json"
	"log"
	"net/http"

	"github.com/logbii/hack1_sato/backend/db"
)

// RegisterRequest はユーザー登録リクエスト
type RegisterRequest struct {
	Name  string `json:"name"`
	Email string `json:"email,omitempty"`
}

// LoginRequest はログインリクエスト
type LoginRequest struct {
	Name string `json:"name"`
}

// handleRegister はユーザーを登録する
func handleRegister(w http.ResponseWriter, r *http.Request) {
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

	var req RegisterRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リクエストの形式が不正です"})
		return
	}

	if req.Name == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ユーザー名は必須です"})
		return
	}

	// 既存ユーザーをチェック（同名ユーザーがいればエラー）
	existingUser, err := db.GetUserByName(req.Name)
	if err != nil {
		log.Printf("[ユーザー登録] データベースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "登録処理に失敗しました"})
		return
	}

	if existingUser != nil {
		// 既存ユーザーがいればエラー
		log.Printf("[ユーザー登録] 同名ユーザーが既に存在: %s (%s)", existingUser.Name, existingUser.ID)
		w.WriteHeader(http.StatusConflict)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "このユーザー名は既に使用されています。ログインタブからログインしてください。"})
		return
	}

	// 新規ユーザーを作成
	user := &db.User{
		Name:  req.Name,
		Email: req.Email,
	}

	if err := db.CreateUser(user); err != nil {
		log.Printf("[ユーザー登録] データベースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ユーザー登録に失敗しました"})
		return
	}

	log.Printf("[ユーザー登録] 登録成功: %s (%s)", user.Name, user.ID)

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":   true,
		"message":   "ユーザーを登録しました",
		"user":      user,
		"isNewUser": true,
	})
}

// handleLogin はユーザーをログインさせる（簡易版：名前のみで認証）
func handleLogin(w http.ResponseWriter, r *http.Request) {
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

	var req LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リクエストの形式が不正です"})
		return
	}

	if req.Name == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ユーザー名は必須です"})
		return
	}

	user, err := db.GetUserByName(req.Name)
	if err != nil {
		log.Printf("[ログイン] データベースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ログイン処理に失敗しました"})
		return
	}

	if user == nil {
		w.WriteHeader(http.StatusNotFound)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ユーザーが見つかりません。先に登録してください。"})
		return
	}

	log.Printf("[ログイン] ログイン成功: %s (%s)", user.Name, user.ID)

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "ログインしました",
		"user":    user,
	})
}

// handleGetCurrentUser は現在のユーザー情報を返す（IDで取得）
func handleGetCurrentUser(w http.ResponseWriter, r *http.Request) {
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

	userID := r.URL.Query().Get("userId")
	if userID == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ユーザーIDが必要です"})
		return
	}

	user, err := db.GetUserByID(userID)
	if err != nil {
		log.Printf("[ユーザー取得] データベースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ユーザー情報の取得に失敗しました"})
		return
	}

	if user == nil {
		w.WriteHeader(http.StatusNotFound)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ユーザーが見つかりません"})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"user":    user,
	})
}

// handleGetAllUsers はすべてのユーザー一覧を返す（選択用）
func handleGetAllUsers(w http.ResponseWriter, r *http.Request) {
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

	users, err := db.GetAllUsers()
	if err != nil {
		log.Printf("[ユーザー一覧] データベースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ユーザー一覧の取得に失敗しました"})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"users":   users,
		"count":   len(users),
	})
}

// getUserIDFromRequest はリクエストからユーザーIDを取得する
// クエリパラメータまたはJSONボディから取得し、未指定の場合はデフォルトユーザーIDを返す
func getUserIDFromRequest(r *http.Request) string {
	// クエリパラメータから取得
	userID := r.URL.Query().Get("userId")
	if userID != "" {
		return userID
	}
	// デフォルトユーザーIDを返す
	return db.DefaultUserID
}
