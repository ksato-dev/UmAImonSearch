package main

import (
	"encoding/json"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
)

// TreeNode はツリー構造のノードを表す
type TreeNode struct {
	Name     string     `json:"name"`
	Children []TreeNode `json:"children"`
}

// getTreeFilePath はtree.jsonファイルのパスを取得する
func getTreeFilePath() string {
	// まず環境変数をチェック
	if path := os.Getenv("TREE_JSON_PATH"); path != "" {
		return path
	}
	
	// Docker Compose でマウントされるパス (./backend -> /app)
	dockerMountPath := "/app/resources/tree.json"
	if _, err := os.Stat(dockerMountPath); err == nil {
		return dockerMountPath
	}
	
	// Docker コンテナ内のパス (/root/resources/tree.json)
	dockerPath := "/root/resources/tree.json"
	if _, err := os.Stat(dockerPath); err == nil {
		return dockerPath
	}
	
	// 実行ファイルの場所から相対パスを計算
	execPath, err := os.Executable()
	if err != nil {
		log.Printf("実行ファイルパスの取得に失敗: %v", err)
		return "resources/tree.json"
	}
	
	// 開発環境: backend/cmd/server から実行
	// 本番環境: バイナリから実行
	dir := filepath.Dir(execPath)
	
	// 開発環境のパスを試す
	devPath := filepath.Join(dir, "..", "..", "resources", "tree.json")
	if _, err := os.Stat(devPath); err == nil {
		return devPath
	}
	
	// カレントディレクトリからのパスを試す
	cwd, _ := os.Getwd()
	cwdPath := filepath.Join(cwd, "resources", "tree.json")
	if _, err := os.Stat(cwdPath); err == nil {
		return cwdPath
	}
	
	// backend/resources/tree.json を試す
	backendPath := filepath.Join(cwd, "backend", "resources", "tree.json")
	if _, err := os.Stat(backendPath); err == nil {
		return backendPath
	}
	
	// デフォルト
	return "resources/tree.json"
}

// handleGetTree はツリーデータを取得するハンドラ
func handleGetTree(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "GETメソッドのみ対応"})
		return
	}

	treePath := getTreeFilePath()
	log.Printf("📂 ツリーファイルを読み込み: %s", treePath)

	data, err := os.ReadFile(treePath)
	if err != nil {
		log.Printf("❌ ツリーファイル読み込みエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ツリーファイルの読み込みに失敗しました: " + err.Error()})
		return
	}

	// JSONの整合性チェック
	var tree []TreeNode
	if err := json.Unmarshal(data, &tree); err != nil {
		log.Printf("❌ JSON パースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "JSONのパースに失敗しました: " + err.Error()})
		return
	}

	log.Printf("✅ ツリーデータ取得成功: %d個のルートノード", len(tree))
	w.Write(data)
}

// AddFreewordRequest はフリーワード追加リクエスト
type AddFreewordRequest struct {
	Freeword string `json:"freeword"`
}

// handleAddFreeword はフリーワードをツリーに追加するハンドラ
func handleAddFreeword(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "POST" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "POSTメソッドのみ対応"})
		return
	}

	// リクエストボディを読み込み
	var req AddFreewordRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リクエストの解析に失敗しました"})
		return
	}
	defer r.Body.Close()

	if req.Freeword == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "フリーワードが空です"})
		return
	}

	// 現在のツリーを読み込み
	treePath := getTreeFilePath()
	data, err := os.ReadFile(treePath)
	if err != nil {
		log.Printf("❌ ツリーファイル読み込みエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ツリーファイルの読み込みに失敗しました"})
		return
	}

	var tree []TreeNode
	if err := json.Unmarshal(data, &tree); err != nil {
		log.Printf("❌ JSON パースエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "JSONのパースに失敗しました"})
		return
	}

	// 「フリーワード検索履歴」カテゴリを探す、なければ作成
	freewordCategoryName := "フリーワード検索履歴"
	var freewordCategory *TreeNode
	for i := range tree {
		if tree[i].Name == freewordCategoryName {
			freewordCategory = &tree[i]
			break
		}
	}

	if freewordCategory == nil {
		// 新しいカテゴリを作成
		newCategory := TreeNode{
			Name:     freewordCategoryName,
			Children: []TreeNode{},
		}
		tree = append(tree, newCategory)
		freewordCategory = &tree[len(tree)-1]
		log.Printf("📁 新しいカテゴリを作成: %s", freewordCategoryName)
	}

	// 重複チェック
	for _, child := range freewordCategory.Children {
		if child.Name == req.Freeword {
			log.Printf("ℹ️ フリーワードは既に存在します: %s", req.Freeword)
			json.NewEncoder(w).Encode(SuccessResponse{
				Message: "フリーワードは既に登録されています",
				Data: map[string]interface{}{
					"freeword": req.Freeword,
					"exists":   true,
				},
			})
			return
		}
	}

	// フリーワードを追加
	newNode := TreeNode{
		Name:     req.Freeword,
		Children: []TreeNode{},
	}
	freewordCategory.Children = append(freewordCategory.Children, newNode)

	// 整形して保存
	formattedJSON, err := json.MarshalIndent(tree, "", "    ")
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "JSONの整形に失敗しました"})
		return
	}

	if err := os.WriteFile(treePath, formattedJSON, 0644); err != nil {
		log.Printf("❌ ファイル書き込みエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ファイルの書き込みに失敗しました"})
		return
	}

	log.Printf("✅ フリーワードを追加しました: %s", req.Freeword)
	json.NewEncoder(w).Encode(SuccessResponse{
		Message: "フリーワードを追加しました",
		Data: map[string]interface{}{
			"freeword": req.Freeword,
			"category": freewordCategoryName,
		},
	})
}

// handleUpdateTree はツリーデータを更新するハンドラ
func handleUpdateTree(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "PUT" && r.Method != "POST" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "PUT/POSTメソッドのみ対応"})
		return
	}

	// リクエストボディを読み込み
	body, err := io.ReadAll(r.Body)
	if err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リクエストボディの読み込みに失敗しました"})
		return
	}
	defer r.Body.Close()

	// JSONの整合性チェック
	var tree []TreeNode
	if err := json.Unmarshal(body, &tree); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "不正なJSON形式です: " + err.Error()})
		return
	}

	// 整形して保存
	formattedJSON, err := json.MarshalIndent(tree, "", "    ")
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "JSONの整形に失敗しました"})
		return
	}

	treePath := getTreeFilePath()
	log.Printf("📝 ツリーファイルを更新: %s", treePath)

	// ファイルに書き込み
	if err := os.WriteFile(treePath, formattedJSON, 0644); err != nil {
		log.Printf("❌ ファイル書き込みエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ファイルの書き込みに失敗しました: " + err.Error()})
		return
	}

	log.Printf("✅ ツリーデータ更新成功: %d個のルートノード", len(tree))
	json.NewEncoder(w).Encode(SuccessResponse{
		Message: "ツリーデータを更新しました",
		Data: map[string]interface{}{
			"rootNodes": len(tree),
		},
	})
}

