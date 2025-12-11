package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/logbii/hack1_sato/backend/vertexai"
)

// GraphNode はグラフのノードを表す
type GraphNode struct {
	ID       int      `json:"id"`
	Name     string   `json:"name"`
	Category string   `json:"category,omitempty"`
	Tags     []string `json:"tags,omitempty"`
}

// GraphEdge はグラフのエッジを表す
type GraphEdge struct {
	Source     int     `json:"source"`
	Target     int     `json:"target"`
	Similarity float64 `json:"similarity"`
	Type       string  `json:"type,omitempty"`
}

// WordGraph はワードグラフ全体を表す
type WordGraph struct {
	Nodes []GraphNode `json:"nodes"`
	Edges []GraphEdge `json:"edges"`
}

// グラフデータのキャッシュ
var cachedGraph *WordGraph

// getGraphFilePath はgraph.jsonファイルのパスを取得する
func getGraphFilePath() string {
	// まず環境変数をチェック
	if path := os.Getenv("GRAPH_JSON_PATH"); path != "" {
		return path
	}

	// Docker Compose でマウントされるパス
	dockerMountPath := "/app/resources/graph.json"
	if _, err := os.Stat(dockerMountPath); err == nil {
		return dockerMountPath
	}

	// Docker コンテナ内のパス
	dockerPath := "/root/resources/graph.json"
	if _, err := os.Stat(dockerPath); err == nil {
		return dockerPath
	}

	// 実行ファイルの場所から相対パスを計算
	execPath, err := os.Executable()
	if err != nil {
		log.Printf("実行ファイルパスの取得に失敗: %v", err)
		return "resources/graph.json"
	}

	dir := filepath.Dir(execPath)

	// 開発環境のパスを試す
	devPath := filepath.Join(dir, "..", "..", "resources", "graph.json")
	if _, err := os.Stat(devPath); err == nil {
		return devPath
	}

	// カレントディレクトリからのパスを試す
	cwd, _ := os.Getwd()
	cwdPath := filepath.Join(cwd, "resources", "graph.json")
	if _, err := os.Stat(cwdPath); err == nil {
		return cwdPath
	}

	// backend/resources/graph.json を試す
	backendPath := filepath.Join(cwd, "backend", "resources", "graph.json")
	if _, err := os.Stat(backendPath); err == nil {
		return backendPath
	}

	// デフォルト
	return "resources/graph.json"
}

// loadGraph はグラフデータを読み込む
func loadGraph() (*WordGraph, error) {
	if cachedGraph != nil {
		return cachedGraph, nil
	}

	graphPath := getGraphFilePath()
	log.Printf("📂 グラフファイルを読み込み: %s", graphPath)

	data, err := os.ReadFile(graphPath)
	if err != nil {
		return nil, err
	}

	var graph WordGraph
	if err := json.Unmarshal(data, &graph); err != nil {
		return nil, err
	}

	cachedGraph = &graph
	log.Printf("✅ グラフデータ読み込み成功: %d個のノード, %d個のエッジ", len(graph.Nodes), len(graph.Edges))
	return &graph, nil
}

// clearGraphCache はキャッシュをクリアする
func clearGraphCache() {
	cachedGraph = nil
}

// handleGetGraph はグラフデータを取得するハンドラ
func handleGetGraph(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "GETメソッドのみ対応"})
		return
	}

	graph, err := loadGraph()
	if err != nil {
		log.Printf("❌ グラフファイル読み込みエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "グラフファイルの読み込みに失敗しました: " + err.Error()})
		return
	}

	json.NewEncoder(w).Encode(graph)
}

// ConnectedNode は接続されたノードを表す
type ConnectedNode struct {
	Node       GraphNode `json:"node"`
	Similarity float64   `json:"similarity"`
}

// handleGetConnectedNodes は指定ノードに接続されたノードを取得するハンドラ
func handleGetConnectedNodes(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "GETメソッドのみ対応"})
		return
	}

	// クエリパラメータからノードIDを取得
	nodeIDStr := r.URL.Query().Get("nodeId")
	if nodeIDStr == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "nodeIdが必要です"})
		return
	}

	nodeID, err := strconv.Atoi(nodeIDStr)
	if err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "nodeIdは数値である必要があります"})
		return
	}

	// 最小類似度（オプション）
	minSimilarity := 0.0
	if minSimStr := r.URL.Query().Get("minSimilarity"); minSimStr != "" {
		if minSim, err := strconv.ParseFloat(minSimStr, 64); err == nil {
			minSimilarity = minSim
		}
	}

	// 最大件数（オプション）
	maxCount := 20
	if maxCountStr := r.URL.Query().Get("maxCount"); maxCountStr != "" {
		if mc, err := strconv.Atoi(maxCountStr); err == nil && mc > 0 {
			maxCount = mc
		}
	}

	graph, err := loadGraph()
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "グラフの読み込みに失敗しました"})
		return
	}

	// ノードIDからノードを取得
	var sourceNode *GraphNode
	nodeMap := make(map[int]*GraphNode)
	for i := range graph.Nodes {
		nodeMap[graph.Nodes[i].ID] = &graph.Nodes[i]
		if graph.Nodes[i].ID == nodeID {
			sourceNode = &graph.Nodes[i]
		}
	}

	if sourceNode == nil {
		w.WriteHeader(http.StatusNotFound)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "指定されたノードが見つかりません"})
		return
	}

	// 接続されたノードを収集
	var connectedNodes []ConnectedNode
	for _, edge := range graph.Edges {
		var targetID int
		if edge.Source == nodeID {
			targetID = edge.Target
		} else if edge.Target == nodeID {
			targetID = edge.Source
		} else {
			continue
		}

		if edge.Similarity < minSimilarity {
			continue
		}

		if targetNode, ok := nodeMap[targetID]; ok {
			connectedNodes = append(connectedNodes, ConnectedNode{
				Node:       *targetNode,
				Similarity: edge.Similarity,
			})
		}
	}

	// 類似度でソート（高い順）
	sort.Slice(connectedNodes, func(i, j int) bool {
		return connectedNodes[i].Similarity > connectedNodes[j].Similarity
	})

	// 最大件数に制限
	if len(connectedNodes) > maxCount {
		connectedNodes = connectedNodes[:maxCount]
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"sourceNode":     sourceNode,
		"connectedNodes": connectedNodes,
		"totalCount":     len(connectedNodes),
	})
}

// handleGetNodeByName はノード名からノードを検索するハンドラ
func handleGetNodeByName(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "GETメソッドのみ対応"})
		return
	}

	name := r.URL.Query().Get("name")
	if name == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "nameが必要です"})
		return
	}

	graph, err := loadGraph()
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "グラフの読み込みに失敗しました"})
		return
	}

	for _, node := range graph.Nodes {
		if node.Name == name {
			json.NewEncoder(w).Encode(node)
			return
		}
	}

	w.WriteHeader(http.StatusNotFound)
	json.NewEncoder(w).Encode(ErrorResponse{Error: "指定されたノードが見つかりません"})
}

// handleUpdateGraph はグラフデータを更新するハンドラ
func handleUpdateGraph(w http.ResponseWriter, r *http.Request) {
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
	var graph WordGraph
	if err := json.Unmarshal(body, &graph); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "不正なJSON形式です: " + err.Error()})
		return
	}

	// 整形して保存
	formattedJSON, err := json.MarshalIndent(graph, "", "  ")
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "JSONの整形に失敗しました"})
		return
	}

	graphPath := getGraphFilePath()
	log.Printf("📝 グラフファイルを更新: %s", graphPath)

	// ファイルに書き込み
	if err := os.WriteFile(graphPath, formattedJSON, 0644); err != nil {
		log.Printf("❌ ファイル書き込みエラー: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ファイルの書き込みに失敗しました: " + err.Error()})
		return
	}

	// キャッシュをクリア
	clearGraphCache()

	log.Printf("✅ グラフデータ更新成功: %d個のノード, %d個のエッジ", len(graph.Nodes), len(graph.Edges))
	json.NewEncoder(w).Encode(SuccessResponse{
		Message: "グラフデータを更新しました",
		Data: map[string]interface{}{
			"nodes": len(graph.Nodes),
			"edges": len(graph.Edges),
		},
	})
}

// AddNodeRequest はノード追加リクエスト
type AddNodeRequest struct {
	Name     string `json:"name"`
	Category string `json:"category,omitempty"`
}

// handleAddNode はノードを追加するハンドラ
func handleAddNode(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "POST" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "POSTメソッドのみ対応"})
		return
	}

	var req AddNodeRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リクエストの解析に失敗しました"})
		return
	}
	defer r.Body.Close()

	if req.Name == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "nameが必要です"})
		return
	}

	graph, err := loadGraph()
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "グラフの読み込みに失敗しました"})
		return
	}

	// 重複チェック
	for _, node := range graph.Nodes {
		if node.Name == req.Name {
			w.WriteHeader(http.StatusConflict)
			json.NewEncoder(w).Encode(ErrorResponse{Error: "同じ名前のノードが既に存在します"})
			return
		}
	}

	// 新しいノードIDを生成
	maxID := 0
	for _, node := range graph.Nodes {
		if node.ID > maxID {
			maxID = node.ID
		}
	}
	newID := maxID + 1

	// ノードを追加
	newNode := GraphNode{
		ID:       newID,
		Name:     req.Name,
		Category: req.Category,
	}
	graph.Nodes = append(graph.Nodes, newNode)

	// 保存
	formattedJSON, err := json.MarshalIndent(graph, "", "  ")
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "JSONの整形に失敗しました"})
		return
	}

	graphPath := getGraphFilePath()
	if err := os.WriteFile(graphPath, formattedJSON, 0644); err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ファイルの書き込みに失敗しました"})
		return
	}

	// キャッシュをクリア
	clearGraphCache()

	log.Printf("✅ ノード追加成功: %s (ID: %d)", req.Name, newID)
	json.NewEncoder(w).Encode(SuccessResponse{
		Message: "ノードを追加しました",
		Data: map[string]interface{}{
			"node": newNode,
		},
	})
}

// AddEdgeRequest はエッジ追加リクエスト
type AddEdgeRequest struct {
	SourceID   int     `json:"sourceId"`
	TargetID   int     `json:"targetId"`
	Similarity float64 `json:"similarity"`
}

// handleAddEdge はエッジを追加するハンドラ
func handleAddEdge(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "POST" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "POSTメソッドのみ対応"})
		return
	}

	var req AddEdgeRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リクエストの解析に失敗しました"})
		return
	}
	defer r.Body.Close()

	if req.Similarity <= 0 || req.Similarity > 1 {
		req.Similarity = 0.7 // デフォルト類似度
	}

	graph, err := loadGraph()
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "グラフの読み込みに失敗しました"})
		return
	}

	// ノードの存在確認
	sourceExists, targetExists := false, false
	for _, node := range graph.Nodes {
		if node.ID == req.SourceID {
			sourceExists = true
		}
		if node.ID == req.TargetID {
			targetExists = true
		}
	}

	if !sourceExists || !targetExists {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "指定されたノードが存在しません"})
		return
	}

	// 重複エッジチェック
	for _, edge := range graph.Edges {
		if (edge.Source == req.SourceID && edge.Target == req.TargetID) ||
			(edge.Source == req.TargetID && edge.Target == req.SourceID) {
			w.WriteHeader(http.StatusConflict)
			json.NewEncoder(w).Encode(ErrorResponse{Error: "同じエッジが既に存在します"})
			return
		}
	}

	// エッジを追加
	newEdge := GraphEdge{
		Source:     req.SourceID,
		Target:     req.TargetID,
		Similarity: req.Similarity,
		Type:       "manual",
	}
	graph.Edges = append(graph.Edges, newEdge)

	// 保存
	formattedJSON, err := json.MarshalIndent(graph, "", "  ")
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "JSONの整形に失敗しました"})
		return
	}

	graphPath := getGraphFilePath()
	if err := os.WriteFile(graphPath, formattedJSON, 0644); err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "ファイルの書き込みに失敗しました"})
		return
	}

	// キャッシュをクリア
	clearGraphCache()

	log.Printf("✅ エッジ追加成功: %d <-> %d (類似度: %.2f)", req.SourceID, req.TargetID, req.Similarity)
	json.NewEncoder(w).Encode(SuccessResponse{
		Message: "エッジを追加しました",
		Data: map[string]interface{}{
			"edge": newEdge,
		},
	})
}

// GetRandomStartNodesResponse はランダム開始ノードのレスポンス
type GetRandomStartNodesResponse struct {
	Nodes []GraphNode `json:"nodes"`
}

// SearchSimilarNodesRequest は類似ノード検索リクエスト
type SearchSimilarNodesRequest struct {
	Query        string  `json:"query"`
	MinSimilarity float64 `json:"minSimilarity"`
	MaxCount     int     `json:"maxCount"`
}

// SimilarNode は類似ノード
type SimilarNode struct {
	Node       GraphNode `json:"node"`
	Similarity float64   `json:"similarity"`
}

// handleSearchSimilarNodes はフリーワードに類似したノードを検索するハンドラ
func handleSearchSimilarNodes(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "POST" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "POSTメソッドのみ対応"})
		return
	}

	var req SearchSimilarNodesRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リクエストの解析に失敗しました"})
		return
	}
	defer r.Body.Close()

	if req.Query == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "queryが必要です"})
		return
	}

	// デフォルト値
	if req.MinSimilarity <= 0 {
		req.MinSimilarity = 0.6
	}
	if req.MaxCount <= 0 {
		req.MaxCount = 15
	}

	// embeddingClientが設定されていない場合はエラー
	if embeddingClient == nil {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "エンベディングサービスが利用できません"})
		return
	}

	// グラフを読み込み
	graph, err := loadGraph()
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "グラフの読み込みに失敗しました"})
		return
	}

	// エンベディング付きグラフを読み込み
	graphWithEmbeddings, err := loadGraphWithEmbeddings()
	if err != nil {
		log.Printf("[類似ノード検索] エンベディング付きグラフが見つかりません。テキストマッチングにフォールバック")
		// テキストマッチングにフォールバック
		similarNodes := searchByTextMatch(graph, req.Query, req.MaxCount)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"similarNodes": similarNodes,
			"method":       "text_match",
		})
		return
	}

	// グラフのエンベディング次元数を取得
	graphEmbeddingDim := 768 // デフォルト
	for _, node := range graphWithEmbeddings.Nodes {
		if len(node.Embedding) > 0 {
			graphEmbeddingDim = len(node.Embedding)
			break
		}
	}
	log.Printf("[類似ノード検索] グラフのエンベディング次元数: %d", graphEmbeddingDim)

	// クエリのエンベディングを取得（グラフの次元数に合わせる）
	ctx := r.Context()
	
	// グラフの次元数に合わせてエンベディングを取得
	originalDims := embeddingClient.GetTargetDimensions()
	if graphEmbeddingDim == 768 {
		// 768次元の場合は次元削減なし
		embeddingClient.SetTargetDimensions(0)
	} else {
		// それ以外の次元数の場合はその次元数を設定
		embeddingClient.SetTargetDimensions(graphEmbeddingDim)
	}
	
	queryEmbedding, err := embeddingClient.GetEmbedding(ctx, req.Query)
	
	// 元の設定に戻す
	embeddingClient.SetTargetDimensions(originalDims)
	
	if err != nil {
		log.Printf("[類似ノード検索] エンベディング取得エラー: %v。テキストマッチングにフォールバック", err)
		similarNodes := searchByTextMatch(graph, req.Query, req.MaxCount)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"similarNodes": similarNodes,
			"method":       "text_match",
		})
		return
	}
	
	log.Printf("[類似ノード検索] クエリエンベディング次元数: %d (グラフ: %d)", len(queryEmbedding), graphEmbeddingDim)

	// 類似度を計算
	var similarNodes []SimilarNode
	for _, node := range graphWithEmbeddings.Nodes {
		if len(node.Embedding) == 0 {
			continue
		}

		similarity, err := vertexai.CosineSimilarity(queryEmbedding, node.Embedding)
		if err != nil {
			continue
		}

		if similarity >= req.MinSimilarity {
			// GraphNodeに変換（エンベディングなし）
			graphNode := GraphNode{
				ID:       node.ID,
				Name:     node.Name,
				Category: node.Category,
				Tags:     node.Tags,
			}
			similarNodes = append(similarNodes, SimilarNode{
				Node:       graphNode,
				Similarity: similarity,
			})
		}
	}

	// 類似度でソート
	sort.Slice(similarNodes, func(i, j int) bool {
		return similarNodes[i].Similarity > similarNodes[j].Similarity
	})

	// 最大件数に制限
	if len(similarNodes) > req.MaxCount {
		similarNodes = similarNodes[:req.MaxCount]
	}

	log.Printf("[類似ノード検索] '%s' に対して %d 件の類似ノードを発見", req.Query, len(similarNodes))

	json.NewEncoder(w).Encode(map[string]interface{}{
		"similarNodes": similarNodes,
		"method":       "embedding",
	})
}

// GraphNodeWithEmbedding はエンベディング付きグラフノード
type GraphNodeWithEmbedding struct {
	ID        int       `json:"id"`
	Name      string    `json:"name"`
	Category  string    `json:"category,omitempty"`
	Tags      []string  `json:"tags,omitempty"`
	Embedding []float64 `json:"embedding,omitempty"`
}

// WordGraphWithEmbeddings はエンベディング付きワードグラフ
type WordGraphWithEmbeddings struct {
	Nodes []GraphNodeWithEmbedding `json:"nodes"`
	Edges []GraphEdge              `json:"edges"`
}

var cachedGraphWithEmbeddings *WordGraphWithEmbeddings

// loadGraphWithEmbeddings はエンベディング付きグラフを読み込む
func loadGraphWithEmbeddings() (*WordGraphWithEmbeddings, error) {
	if cachedGraphWithEmbeddings != nil {
		return cachedGraphWithEmbeddings, nil
	}

	// scripts/graph_with_embeddings.json を探す
	paths := []string{
		"/app/scripts/graph_with_embeddings.json",
		"scripts/graph_with_embeddings.json",
		"../scripts/graph_with_embeddings.json",
		"../../scripts/graph_with_embeddings.json",
	}

	var data []byte
	var err error
	for _, path := range paths {
		data, err = os.ReadFile(path)
		if err == nil {
			log.Printf("[エンベディング] グラフファイルを読み込み: %s", path)
			break
		}
	}

	if data == nil {
		return nil, fmt.Errorf("エンベディング付きグラフが見つかりません")
	}

	var graph WordGraphWithEmbeddings
	if err := json.Unmarshal(data, &graph); err != nil {
		return nil, err
	}

	cachedGraphWithEmbeddings = &graph
	return &graph, nil
}

// searchByTextMatch はテキストマッチングで類似ノードを検索
func searchByTextMatch(graph *WordGraph, query string, maxCount int) []SimilarNode {
	var results []SimilarNode
	queryLower := strings.ToLower(query)

	for _, node := range graph.Nodes {
		nameLower := strings.ToLower(node.Name)
		
		var similarity float64
		if nameLower == queryLower {
			similarity = 1.0
		} else if strings.Contains(nameLower, queryLower) {
			similarity = 0.8
		} else if strings.Contains(queryLower, nameLower) {
			similarity = 0.7
		} else {
			// 共通の文字数で類似度を計算
			commonChars := 0
			for _, c := range queryLower {
				if strings.ContainsRune(nameLower, c) {
					commonChars++
				}
			}
			if commonChars > 0 {
				similarity = float64(commonChars) / float64(len(queryLower)) * 0.5
			}
		}

		if similarity >= 0.3 {
			results = append(results, SimilarNode{
				Node:       node,
				Similarity: similarity,
			})
		}
	}

	// ソート
	sort.Slice(results, func(i, j int) bool {
		return results[i].Similarity > results[j].Similarity
	})

	if len(results) > maxCount {
		results = results[:maxCount]
	}

	return results
}

// RebuildGraphRequest はグラフリビルドリクエスト
type RebuildGraphRequest struct {
	TargetDimensions    int     `json:"targetDimensions"`    // 目標次元数（0=元の768次元）
	SimilarityThreshold float64 `json:"similarityThreshold"` // 類似度閾値（デフォルト0.65）
}

// GraphInfo はグラフの情報
type GraphInfo struct {
	NodeCount          int     `json:"nodeCount"`
	EdgeCount          int     `json:"edgeCount"`
	EmbeddingDimension int     `json:"embeddingDimension"`
	AvgConnections     float64 `json:"avgConnections"`
	SimilarityThreshold float64 `json:"similarityThreshold"`
}

// リビルド状態の管理
var (
	rebuildStatus     string = "idle" // "idle", "running", "completed", "error"
	rebuildProgress   int    = 0
	rebuildMessage    string = ""
	rebuildMutex      sync.RWMutex
)

// handleGetGraphInfo はグラフの情報を返すハンドラ
func handleGetGraphInfo(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "GETメソッドのみ対応"})
		return
	}

	// グラフを読み込み
	graph, err := loadGraph()
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "グラフの読み込みに失敗しました"})
		return
	}

	// エンベディング付きグラフを読み込んで次元数を取得
	embeddingDim := 0
	graphWithEmb, err := loadGraphWithEmbeddings()
	if err == nil && len(graphWithEmb.Nodes) > 0 {
		for _, node := range graphWithEmb.Nodes {
			if len(node.Embedding) > 0 {
				embeddingDim = len(node.Embedding)
				break
			}
		}
	}

	// 平均接続数を計算
	connectionCount := make(map[int]int)
	for _, edge := range graph.Edges {
		connectionCount[edge.Source]++
		connectionCount[edge.Target]++
	}
	totalConnections := 0
	for _, count := range connectionCount {
		totalConnections += count
	}
	avgConnections := 0.0
	if len(graph.Nodes) > 0 {
		avgConnections = float64(totalConnections) / float64(len(graph.Nodes))
	}

	info := GraphInfo{
		NodeCount:          len(graph.Nodes),
		EdgeCount:          len(graph.Edges),
		EmbeddingDimension: embeddingDim,
		AvgConnections:     avgConnections,
		SimilarityThreshold: 0.7, // デフォルト値
	}

	json.NewEncoder(w).Encode(info)
}

// handleRebuildGraph はグラフをリビルドするハンドラ
func handleRebuildGraph(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "POST" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "POSTメソッドのみ対応"})
		return
	}

	// 現在リビルド中かチェック
	rebuildMutex.RLock()
	if rebuildStatus == "running" {
		rebuildMutex.RUnlock()
		w.WriteHeader(http.StatusConflict)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リビルドが既に実行中です"})
		return
	}
	rebuildMutex.RUnlock()

	var req RebuildGraphRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リクエストの解析に失敗しました"})
		return
	}
	defer r.Body.Close()

	// デフォルト値
	if req.SimilarityThreshold <= 0 {
		req.SimilarityThreshold = 0.65
	}

	// embeddingClientが設定されていない場合はエラー
	if embeddingClient == nil {
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "エンベディングサービスが利用できません"})
		return
	}

	// 非同期でリビルド開始
	go rebuildGraphAsync(req.TargetDimensions, req.SimilarityThreshold)

	json.NewEncoder(w).Encode(SuccessResponse{
		Message: "グラフのリビルドを開始しました",
		Data: map[string]interface{}{
			"targetDimensions":    req.TargetDimensions,
			"similarityThreshold": req.SimilarityThreshold,
		},
	})
}

// handleGetRebuildStatus はリビルド状態を返すハンドラ
func handleGetRebuildStatus(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "GETメソッドのみ対応"})
		return
	}

	rebuildMutex.RLock()
	defer rebuildMutex.RUnlock()

	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":   rebuildStatus,
		"progress": rebuildProgress,
		"message":  rebuildMessage,
	})
}

// rebuildGraphAsync はグラフを非同期でリビルドする
func rebuildGraphAsync(targetDimensions int, similarityThreshold float64) {
	rebuildMutex.Lock()
	rebuildStatus = "running"
	rebuildProgress = 0
	rebuildMessage = "リビルドを開始しています..."
	rebuildMutex.Unlock()

	defer func() {
		if r := recover(); r != nil {
			rebuildMutex.Lock()
			rebuildStatus = "error"
			rebuildMessage = fmt.Sprintf("リビルド中にエラーが発生しました: %v", r)
			rebuildMutex.Unlock()
		}
	}()

	ctx := context.Background()

	// キャッシュをクリア
	clearGraphCache()
	cachedGraphWithEmbeddings = nil

	// 1. 現在のグラフを直接ファイルから読み込み（キャッシュをバイパス）
	updateRebuildStatus(5, "現在のグラフデータを読み込んでいます...")
	graphPath := getGraphFilePath()
	log.Printf("[リビルド] グラフファイルを読み込み: %s", graphPath)
	
	graphData, err := os.ReadFile(graphPath)
	if err != nil {
		setRebuildError("グラフファイルの読み込みに失敗しました: " + err.Error())
		return
	}

	var graph WordGraph
	if err := json.Unmarshal(graphData, &graph); err != nil {
		setRebuildError("グラフデータの解析に失敗しました: " + err.Error())
		return
	}

	log.Printf("[リビルド] ノード数: %d", len(graph.Nodes))
	
	// 最初の数ノードの名前をログ出力（デバッグ用）
	for i := 0; i < 5 && i < len(graph.Nodes); i++ {
		log.Printf("[リビルド] ノード[%d]: ID=%d, Name=%s", i, graph.Nodes[i].ID, graph.Nodes[i].Name)
	}

	// 2. ノード名のリストを取得
	names := make([]string, len(graph.Nodes))
	for i, node := range graph.Nodes {
		names[i] = node.Name
	}

	// 3. 次元数を設定
	originalDims := embeddingClient.GetTargetDimensions()
	embeddingClient.SetTargetDimensions(targetDimensions)

	// 4. エンベディングを取得
	updateRebuildStatus(10, "エンベディングを取得しています...")
	embeddings := make([][]float64, len(names))
	batchSize := 50

	for i := 0; i < len(names); i += batchSize {
		end := i + batchSize
		if end > len(names) {
			end = len(names)
		}

		batch := names[i:end]
		progress := 10 + int(float64(end)/float64(len(names))*50)
		updateRebuildStatus(progress, fmt.Sprintf("エンベディングを取得中... (%d/%d)", end, len(names)))

		batchEmbeddings, err := embeddingClient.GetEmbeddingsBatch(ctx, batch)
		if err != nil {
			embeddingClient.SetTargetDimensions(originalDims)
			setRebuildError("エンベディング取得エラー: " + err.Error())
			return
		}

		for j, emb := range batchEmbeddings {
			embeddings[i+j] = emb
		}

		// レート制限を避けるため少し待機
		if end < len(names) {
			time.Sleep(200 * time.Millisecond)
		}
	}

	// 元の設定に戻す
	embeddingClient.SetTargetDimensions(originalDims)

	// 5. エッジを計算
	updateRebuildStatus(65, "類似度を計算してエッジを構築しています...")
	var newEdges []GraphEdge
	totalPairs := len(names) * (len(names) - 1) / 2
	processedPairs := 0

	for i := 0; i < len(names); i++ {
		for j := i + 1; j < len(names); j++ {
			processedPairs++
			
			if processedPairs%1000 == 0 {
				progress := 65 + int(float64(processedPairs)/float64(totalPairs)*25)
				updateRebuildStatus(progress, fmt.Sprintf("エッジを構築中... (%d/%d ペア)", processedPairs, totalPairs))
			}

			similarity, err := vertexai.CosineSimilarity(embeddings[i], embeddings[j])
			if err != nil {
				continue
			}

			if similarity >= similarityThreshold {
				newEdges = append(newEdges, GraphEdge{
					Source:     graph.Nodes[i].ID,
					Target:     graph.Nodes[j].ID,
					Similarity: similarity,
				})
			}
		}
	}

	// エッジを類似度でソート
	sort.Slice(newEdges, func(i, j int) bool {
		return newEdges[i].Similarity > newEdges[j].Similarity
	})

	log.Printf("[リビルド] エッジ数: %d", len(newEdges))

	// 6. グラフを保存
	updateRebuildStatus(92, "グラフを保存しています...")

	// エンベディングなしのグラフを保存
	newGraph := WordGraph{
		Nodes: graph.Nodes,
		Edges: newEdges,
	}

	graphJSON, err := json.MarshalIndent(newGraph, "", "  ")
	if err != nil {
		setRebuildError("JSONの整形に失敗しました: " + err.Error())
		return
	}

	if err := os.WriteFile(graphPath, graphJSON, 0644); err != nil {
		setRebuildError("グラフの保存に失敗しました: " + err.Error())
		return
	}

	// 7. エンベディング付きグラフを保存
	updateRebuildStatus(95, "エンベディング付きグラフを保存しています...")

	nodesWithEmbeddings := make([]GraphNodeWithEmbedding, len(graph.Nodes))
	for i, node := range graph.Nodes {
		nodesWithEmbeddings[i] = GraphNodeWithEmbedding{
			ID:        node.ID,
			Name:      node.Name,
			Category:  node.Category,
			Tags:      node.Tags,
			Embedding: embeddings[i],
		}
	}

	graphWithEmbeddings := WordGraphWithEmbeddings{
		Nodes: nodesWithEmbeddings,
		Edges: newEdges,
	}

	// scripts/graph_with_embeddings.json に保存
	embGraphPath := "/app/scripts/graph_with_embeddings.json"
	if _, err := os.Stat("/app/scripts"); os.IsNotExist(err) {
		embGraphPath = "scripts/graph_with_embeddings.json"
	}

	embGraphJSON, err := json.MarshalIndent(graphWithEmbeddings, "", "  ")
	if err != nil {
		log.Printf("[リビルド] エンベディング付きグラフのJSON整形エラー: %v", err)
	} else {
		if err := os.WriteFile(embGraphPath, embGraphJSON, 0644); err != nil {
			log.Printf("[リビルド] エンベディング付きグラフの保存エラー: %v", err)
		} else {
			log.Printf("[リビルド] エンベディング付きグラフを保存: %s", embGraphPath)
		}
	}

	// キャッシュをクリア
	clearGraphCache()
	cachedGraphWithEmbeddings = nil

	updateRebuildStatus(100, "完了しました！")
	rebuildMutex.Lock()
	rebuildStatus = "completed"
	rebuildMutex.Unlock()

	log.Printf("[リビルド] 完了: %d ノード, %d エッジ, 次元数: %d", len(graph.Nodes), len(newEdges), len(embeddings[0]))
}

func updateRebuildStatus(progress int, message string) {
	rebuildMutex.Lock()
	rebuildProgress = progress
	rebuildMessage = message
	rebuildMutex.Unlock()
	log.Printf("[リビルド] %d%% - %s", progress, message)
}

func setRebuildError(message string) {
	rebuildMutex.Lock()
	rebuildStatus = "error"
	rebuildMessage = message
	rebuildMutex.Unlock()
	log.Printf("[リビルド] エラー: %s", message)
}

// ImportGraphRequest はグラフインポートリクエスト
type ImportGraphRequest struct {
	NodeNames        string  `json:"nodeNames"`        // ノード名（改行区切り）
	AssociationGraph string  `json:"associationGraph"` // 近傍グラフ（改行区切り）
	DefaultSimilarity float64 `json:"defaultSimilarity"` // デフォルト類似度
}

// handleImportGraph はグラフをインポートするハンドラ
func handleImportGraph(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "POST" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "POSTメソッドのみ対応"})
		return
	}

	var req ImportGraphRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "リクエストの解析に失敗しました: " + err.Error()})
		return
	}
	defer r.Body.Close()

	if req.NodeNames == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "nodeNamesが必要です"})
		return
	}

	// デフォルト類似度
	if req.DefaultSimilarity <= 0 || req.DefaultSimilarity > 1 {
		req.DefaultSimilarity = 0.7
	}

	// ノード名をパース（1行1ノード）
	nodeLines := strings.Split(strings.TrimSpace(req.NodeNames), "\n")
	var nodes []GraphNode
	for i, line := range nodeLines {
		name := strings.TrimSpace(line)
		if name == "" {
			continue
		}
		nodes = append(nodes, GraphNode{
			ID:   i + 1, // 1始まり
			Name: name,
		})
	}

	if len(nodes) == 0 {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "有効なノードがありません"})
		return
	}

	log.Printf("[インポート] ノード数: %d", len(nodes))

	// エッジをパース
	var edges []GraphEdge
	if req.AssociationGraph != "" {
		assocLines := strings.Split(strings.TrimSpace(req.AssociationGraph), "\n")
		for _, line := range assocLines {
			line = strings.TrimSpace(line)
			if line == "" || line == "nodes" {
				continue
			}

			// カンマ区切りでパース
			parts := strings.Split(line, ",")
			if len(parts) < 2 {
				continue
			}

			// 最初の番号がソースノード
			sourceID, err := strconv.Atoi(strings.TrimSpace(parts[0]))
			if err != nil {
				continue
			}

			// 残りが接続先ノード
			for i := 1; i < len(parts); i++ {
				targetID, err := strconv.Atoi(strings.TrimSpace(parts[i]))
				if err != nil {
					continue
				}

				// 重複チェック（無向グラフなので source < target で統一）
				src, tgt := sourceID, targetID
				if src > tgt {
					src, tgt = tgt, src
				}

				// 既存エッジチェック
				exists := false
				for _, e := range edges {
					if (e.Source == src && e.Target == tgt) || (e.Source == tgt && e.Target == src) {
						exists = true
						break
					}
				}
				if !exists {
					edges = append(edges, GraphEdge{
						Source:     src,
						Target:     tgt,
						Similarity: req.DefaultSimilarity,
						Type:       "imported",
					})
				}
			}
		}
	}

	log.Printf("[インポート] エッジ数: %d", len(edges))

	// グラフを作成
	newGraph := WordGraph{
		Nodes: nodes,
		Edges: edges,
	}

	// 保存
	graphPath := getGraphFilePath()
	graphJSON, err := json.MarshalIndent(newGraph, "", "  ")
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "JSONの整形に失敗しました"})
		return
	}

	if err := os.WriteFile(graphPath, graphJSON, 0644); err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "グラフの保存に失敗しました"})
		return
	}

	// キャッシュをクリア
	clearGraphCache()
	cachedGraphWithEmbeddings = nil

	log.Printf("[インポート] グラフをインポートしました: %d ノード, %d エッジ", len(nodes), len(edges))

	json.NewEncoder(w).Encode(SuccessResponse{
		Message: "グラフをインポートしました",
		Data: map[string]interface{}{
			"nodeCount": len(nodes),
			"edgeCount": len(edges),
		},
	})
}

// handleGetRandomStartNodes はランダムな開始ノードを返すハンドラ（接続数が多いノードを優先）
func handleGetRandomStartNodes(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "GETメソッドのみ対応"})
		return
	}

	// 件数（オプション）
	count := 8
	if countStr := r.URL.Query().Get("count"); countStr != "" {
		if c, err := strconv.Atoi(countStr); err == nil && c > 0 {
			count = c
		}
	}

	graph, err := loadGraph()
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(ErrorResponse{Error: "グラフの読み込みに失敗しました"})
		return
	}

	// 各ノードの接続数を計算
	connectionCount := make(map[int]int)
	for _, edge := range graph.Edges {
		connectionCount[edge.Source]++
		connectionCount[edge.Target]++
	}

	// 接続数でソート
	type nodeWithCount struct {
		Node  GraphNode
		Count int
	}
	var nodesWithCount []nodeWithCount
	for _, node := range graph.Nodes {
		nodesWithCount = append(nodesWithCount, nodeWithCount{
			Node:  node,
			Count: connectionCount[node.ID],
		})
	}
	sort.Slice(nodesWithCount, func(i, j int) bool {
		return nodesWithCount[i].Count > nodesWithCount[j].Count
	})

	// 上位から選択（接続数が多いノードを優先）
	var selectedNodes []GraphNode
	for i := 0; i < len(nodesWithCount) && len(selectedNodes) < count; i++ {
		selectedNodes = append(selectedNodes, nodesWithCount[i].Node)
	}

	json.NewEncoder(w).Encode(GetRandomStartNodesResponse{
		Nodes: selectedNodes,
	})
}

