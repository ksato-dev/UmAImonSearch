package vertexai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
)

// GeminiClient はGemini APIのクライアント
// Google AI StudioのAPIキーを使用（Vertex AIではなく）
type GeminiClient struct {
	apiKey     string
	httpClient *http.Client
}

// NewGeminiClient は新しいGeminiClientを作成
// APIキーのみで動作（projectIDとlocationは不要）
func NewGeminiClient(apiKey string) *GeminiClient {
	return &GeminiClient{
		apiKey:     apiKey,
		httpClient: &http.Client{},
	}
}

// GenerateContentRequest はGemini APIのリクエスト
type GenerateContentRequest struct {
	Contents []Content `json:"contents"`
}

// Content はコンテンツ
type Content struct {
	Parts []Part `json:"parts"`
}

// Part はパート
type Part struct {
	Text string `json:"text"`
}

// GenerateContentResponse はGemini APIのレスポンス
type GenerateContentResponse struct {
	Candidates []Candidate `json:"candidates"`
}

// Candidate は候補
type Candidate struct {
	Content Content `json:"content"`
}

// GenerateText はGemini 2.5 Flashを使ってテキストを生成
// Google AI StudioのAPIキーを使用（参考: gemini_rest_api.py）
func (c *GeminiClient) GenerateText(ctx context.Context, prompt string) (string, error) {
	// Google AI Studio Gemini API エンドポイント
	// モデル名: gemini-2.5-flash (Gemini 2.5 Flash)
	// エンドポイント形式: https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
	endpoint := "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"

	// リクエストボディを作成（generateContent API形式）
	log.Printf("[Gemini 2.5 Flash] プロンプト: %s", prompt)
	reqBody := map[string]interface{}{
		"contents": []map[string]interface{}{
			{
				"parts": []map[string]interface{}{
					{
						"text": prompt,
					},
				},
			},
		},
		"generationConfig": map[string]interface{}{
			"temperature":     0.7,
			"maxOutputTokens": 8192, // 2048から4096に増加（おすすめ店舗の詳細な理由に対応）
			"topP":            0.95,
			"topK":            40,
		},
	}

	jsonBody, err := json.Marshal(reqBody)
	if err != nil {
		return "", fmt.Errorf("JSONマーシャルエラー: %w", err)
	}

	// HTTPリクエストを作成
	req, err := http.NewRequestWithContext(ctx, "POST", endpoint, bytes.NewBuffer(jsonBody))
	if err != nil {
		return "", fmt.Errorf("リクエスト作成エラー: %w", err)
	}

	// Google AI Studio APIキーを使用（x-goog-api-keyヘッダー）
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-goog-api-key", c.apiKey)

	log.Printf("[Gemini 2.5 Flash] リクエスト送信: %s (プロンプト長: %d文字)", endpoint, len(prompt))
	log.Printf("[Gemini 2.5 Flash] モデル: gemini-2.5-flash")

	// リクエスト送信
	resp, err := c.httpClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("リクエスト送信エラー: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", fmt.Errorf("レスポンス読み取りエラー: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		log.Printf("[Gemini] エラーレスポンス: %s", string(body))
		return "", fmt.Errorf("APIエラー: ステータス %d, レスポンス: %s", resp.StatusCode, string(body))
	}

	// デバッグ: レスポンスボディ全体をログに出力（最初の1000文字）
	bodyStr := string(body)
	if len(bodyStr) > 1000 {
		log.Printf("[Gemini] レスポンスボディ（最初の1000文字）: %s...", bodyStr[:1000])
	} else {
		log.Printf("[Gemini] レスポンスボディ全体: %s", bodyStr)
	}

	// レスポンスをパース
	var result map[string]interface{}
	if err := json.Unmarshal(body, &result); err != nil {
		log.Printf("[Gemini] レスポンスボディ全体: %s", bodyStr)
		return "", fmt.Errorf("JSONパースエラー: %w", err)
	}

	// デバッグ: レスポンス構造をログに出力
	log.Printf("[Gemini] レスポンスキー: %v", getKeys(result))

	// レスポンス構造を解析（generateContent API形式）
	candidates, ok := result["candidates"].([]interface{})
	if !ok || len(candidates) == 0 {
		log.Printf("[Gemini] レスポンス構造: %+v", result)
		// レスポンスボディ全体をログに出力（デバッグ用）
		responseJSON, _ := json.MarshalIndent(result, "", "  ")
		log.Printf("[Gemini] レスポンス全体: %s", string(responseJSON))
		return "", fmt.Errorf("候補が見つかりません")
	}

	candidate, ok := candidates[0].(map[string]interface{})
	if !ok {
		log.Printf("[Gemini] candidateの型が不正: %T", candidates[0])
		return "", fmt.Errorf("候補の形式が不正です")
	}

	log.Printf("[Gemini] candidateキー: %v", getKeys(candidate))

	content, ok := candidate["content"].(map[string]interface{})
	if !ok {
		log.Printf("[Gemini] contentが見つからない。candidate: %+v", candidate)
		return "", fmt.Errorf("コンテンツが見つかりません")
	}

	log.Printf("[Gemini] contentキー: %v", getKeys(content))
	log.Printf("[Gemini] content全体: %+v", content)

	// finishReasonを確認
	finishReason, hasFinishReason := candidate["finishReason"].(string)
	if hasFinishReason {
		log.Printf("[Gemini] finishReason: %s", finishReason)
	}

	// partsを確認（存在しない場合もある）
	parts, hasParts := content["parts"].([]interface{})
	if !hasParts {
		// partsが存在しない場合、contentオブジェクト全体を確認
		contentJSON, _ := json.MarshalIndent(content, "", "  ")
		log.Printf("[Gemini] partsフィールドが存在しない。content全体: %s", string(contentJSON))
		
		// candidate全体もJSON形式で出力
		candidateJSON, _ := json.MarshalIndent(candidate, "", "  ")
		log.Printf("[Gemini] candidate全体（JSON）: %s", string(candidateJSON))
		
		// finishReasonがMAX_TOKENSの場合でも、partsが存在しない場合はエラー
		if finishReason == "MAX_TOKENS" {
			return "", fmt.Errorf("レスポンスが長すぎてトークン数が上限に達しましたが、生成されたテキストが見つかりません。maxOutputTokensを増やすか、プロンプトを短くしてください")
		}
		
		return "", fmt.Errorf("パートが見つかりません（finishReason: %s）。レスポンス構造が期待と異なる可能性があります", finishReason)
	}

	if len(parts) == 0 {
		log.Printf("[Gemini] partsが空です。finishReason: %s", finishReason)
		if finishReason == "MAX_TOKENS" {
			return "", fmt.Errorf("レスポンスが長すぎてトークン数が上限に達しました。maxOutputTokensを増やすか、プロンプトを短くしてください")
		}
		return "", fmt.Errorf("パートが空です（finishReason: %s）", finishReason)
	}

	log.Printf("[Gemini] parts数: %d, 最初のpart: %+v", len(parts), parts[0])

	part, ok := parts[0].(map[string]interface{})
	if !ok {
		log.Printf("[Gemini] partの型が不正: %T", parts[0])
		return "", fmt.Errorf("パートの形式が不正です")
	}

	log.Printf("[Gemini] partキー: %v", getKeys(part))

	text, ok := part["text"].(string)
	if !ok {
		log.Printf("[Gemini] textが見つからない。part: %+v", part)
		return "", fmt.Errorf("テキストが見つかりません")
	}

	log.Printf("[Gemini] レスポンス取得成功 (長さ: %d文字)", len(text))
	return text, nil
}

// getKeys はマップのキー一覧を取得（デバッグ用）
func getKeys(m map[string]interface{}) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	return keys
}

// minInt は2つの整数の最小値を返す（embedding.goのminと重複を避けるため）
func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}

