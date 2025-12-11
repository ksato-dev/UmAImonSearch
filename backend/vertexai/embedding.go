package vertexai

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"strings"
	"time"
)

// EmbeddingClient はVertex AI Embeddingクライアント
type EmbeddingClient struct {
	projectID     string
	location      string
	apiKey        string
	httpClient    *http.Client
	targetDims    int // 目標次元数（0の場合は元の次元数を維持）
}

// NewEmbeddingClient は新しいEmbeddingClientを作成
func NewEmbeddingClient(projectID, location, apiKey string) *EmbeddingClient {
	return &EmbeddingClient{
		projectID:  projectID,
		location:   location,
		apiKey:     apiKey,
		httpClient: &http.Client{Timeout: 30 * time.Second},
		targetDims: 0, // デフォルトは元の次元数を維持
	}
}

// SetTargetDimensions は目標次元数を設定（0の場合は元の次元数を維持）
func (c *EmbeddingClient) SetTargetDimensions(dims int) {
	c.targetDims = dims
}

// GetTargetDimensions は現在の目標次元数を取得
func (c *EmbeddingClient) GetTargetDimensions() int {
	return c.targetDims
}

// EmbeddingRequest はエンベディングリクエスト
type EmbeddingRequest struct {
	Instances []Instance `json:"instances"`
}

// Instance はエンベディングのインスタンス
type Instance struct {
	Content string `json:"content"`
}

// EmbeddingResponse はエンベディングレスポンス
type EmbeddingResponse struct {
	Predictions []Prediction `json:"predictions"`
}

// Prediction はエンベディングの予測結果
type Prediction struct {
	Embeddings EmbeddingValues `json:"embeddings"`
}

// EmbeddingValues はエンベディングの値
type EmbeddingValues struct {
	Values []float64 `json:"values"`
}

// GetEmbedding はテキストのエンベディングを取得
func (c *EmbeddingClient) GetEmbedding(ctx context.Context, text string) ([]float64, error) {
	// Vertex AI Embedding API エンドポイント（text-multilingual-embedding-002を使用）
	// 多言語対応で日本語にも対応
	endpoint := fmt.Sprintf(
		"https://%s-aiplatform.googleapis.com/v1/projects/%s/locations/%s/publishers/google/models/text-multilingual-embedding-002:predict",
		c.location,
		c.projectID,
		c.location,
	)

	// リクエストボディを作成
	reqBody := EmbeddingRequest{
		Instances: []Instance{
			{Content: text},
		},
	}

	jsonBody, err := json.Marshal(reqBody)
	if err != nil {
		return nil, fmt.Errorf("JSONマーシャルエラー: %w", err)
	}

	// HTTPリクエストを作成
	req, err := http.NewRequestWithContext(ctx, "POST", endpoint, strings.NewReader(string(jsonBody)))
	if err != nil {
		return nil, fmt.Errorf("リクエスト作成エラー: %w", err)
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", fmt.Sprintf("Bearer %s", c.apiKey))

	log.Printf("[Vertex AI Embedding] リクエスト: %s (テキスト長: %d文字)", text[:min(50, len(text))], len(text))

	// リクエスト送信
	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("リクエスト送信エラー: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("レスポンス読み取りエラー: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		log.Printf("[Vertex AI Embedding] エラーレスポンス: %s", string(body))
		return nil, fmt.Errorf("APIエラー: ステータス %d, レスポンス: %s", resp.StatusCode, string(body))
	}

	// レスポンスをパース
	var embeddingResp EmbeddingResponse
	if err := json.Unmarshal(body, &embeddingResp); err != nil {
		return nil, fmt.Errorf("JSONパースエラー: %w", err)
	}

	if len(embeddingResp.Predictions) == 0 || len(embeddingResp.Predictions[0].Embeddings.Values) == 0 {
		return nil, fmt.Errorf("エンベディングが空です")
	}

	embedding := embeddingResp.Predictions[0].Embeddings.Values
	originalDims := len(embedding)
	
	// 次元削減（必要に応じて）
	if c.targetDims > 0 && originalDims > c.targetDims {
		embedding = reduceDimensions(embedding, c.targetDims)
		log.Printf("[Vertex AI Embedding] 次元削減: %d → %d", originalDims, len(embedding))
	} else {
		log.Printf("[Vertex AI Embedding] 成功: ベクトル次元数 %d", originalDims)
	}
	
	return embedding, nil
}

// GetEmbeddingsBatch は複数のテキストのエンベディングをバッチで取得
func (c *EmbeddingClient) GetEmbeddingsBatch(ctx context.Context, texts []string) ([][]float64, error) {
	if len(texts) == 0 {
		return nil, fmt.Errorf("テキストが空です")
	}
	
	// バッチサイズの制限（GCP APIの制限: 一度に250が上限）
	const maxBatchSize = 250
	if len(texts) > maxBatchSize {
		return nil, fmt.Errorf("バッチサイズが大きすぎます: %d (最大: %d)", len(texts), maxBatchSize)
	}
	
	// Vertex AI Embedding API エンドポイント
	endpoint := fmt.Sprintf(
		"https://%s-aiplatform.googleapis.com/v1/projects/%s/locations/%s/publishers/google/models/text-multilingual-embedding-002:predict",
		c.location,
		c.projectID,
		c.location,
	)
	
	// リクエストボディを作成
	instances := make([]Instance, len(texts))
	for i, text := range texts {
		instances[i] = Instance{Content: text}
	}
	
	reqBody := EmbeddingRequest{
		Instances: instances,
	}
	
	jsonBody, err := json.Marshal(reqBody)
	if err != nil {
		return nil, fmt.Errorf("JSONマーシャルエラー: %w", err)
	}
	
	// HTTPリクエストを作成
	req, err := http.NewRequestWithContext(ctx, "POST", endpoint, strings.NewReader(string(jsonBody)))
	if err != nil {
		return nil, fmt.Errorf("リクエスト作成エラー: %w", err)
	}
	
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", fmt.Sprintf("Bearer %s", c.apiKey))
	
	log.Printf("[Vertex AI Embedding Batch] リクエスト: %d件のテキスト", len(texts))
	
	// リクエスト送信
	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("リクエスト送信エラー: %w", err)
	}
	defer resp.Body.Close()
	
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("レスポンス読み取りエラー: %w", err)
	}
	
	if resp.StatusCode != http.StatusOK {
		log.Printf("[Vertex AI Embedding Batch] エラーレスポンス: %s", string(body))
		return nil, fmt.Errorf("APIエラー: ステータス %d, レスポンス: %s", resp.StatusCode, string(body))
	}
	
	// レスポンスをパース
	var embeddingResp EmbeddingResponse
	if err := json.Unmarshal(body, &embeddingResp); err != nil {
		return nil, fmt.Errorf("JSONパースエラー: %w", err)
	}
	
	if len(embeddingResp.Predictions) != len(texts) {
		return nil, fmt.Errorf("レスポンス数が一致しません: 期待=%d, 実際=%d", len(texts), len(embeddingResp.Predictions))
	}
	
	// エンベディングを抽出
	embeddings := make([][]float64, len(embeddingResp.Predictions))
	for i, pred := range embeddingResp.Predictions {
		embedding := pred.Embeddings.Values
		originalDims := len(embedding)
		
		// 次元削減（必要に応じて）
		if c.targetDims > 0 && originalDims > c.targetDims {
			embedding = reduceDimensions(embedding, c.targetDims)
		}
		
		embeddings[i] = embedding
	}
	
	log.Printf("[Vertex AI Embedding Batch] 成功: %d件, 次元数=%d", len(embeddings), len(embeddings[0]))
	return embeddings, nil
}

// reduceDimensions はベクトルの次元を削減
// 768次元から300次元に削減する場合、最初の300次元を取る方法を使用
// エンベディングモデルでは通常、最初の次元がより重要であることが多い
func reduceDimensions(embedding []float64, targetDims int) []float64 {
	if len(embedding) <= targetDims {
		return embedding
	}
	
	// 最初のN次元を取る（シンプルで効果的）
	// エンベディングモデルでは、通常最初の次元がより重要であることが多い
	result := make([]float64, targetDims)
	copy(result, embedding[:targetDims])
	
	return result
}

// CosineSimilarity はコサイン類似度を計算
func CosineSimilarity(a, b []float64) (float64, error) {
	if len(a) != len(b) {
		return 0, fmt.Errorf("ベクトルの次元が異なります: %d vs %d", len(a), len(b))
	}

	var dotProduct, normA, normB float64
	for i := 0; i < len(a); i++ {
		dotProduct += a[i] * b[i]
		normA += a[i] * a[i]
		normB += b[i] * b[i]
	}

	if normA == 0 || normB == 0 {
		return 0, fmt.Errorf("ゼロベクトルが含まれています")
	}

	return dotProduct / (math.Sqrt(normA) * math.Sqrt(normB)), nil
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}

