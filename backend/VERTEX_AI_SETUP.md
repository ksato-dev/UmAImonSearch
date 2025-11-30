# Gemini API / Vertex AI 設定ガイド

## 概要

「うまいもんサーチ」では、以下のAI機能を使用できます：

1. **Gemini API**: 検索クエリの最適化、おすすめ店舗の選定
2. **Vertex AI エンベディング**: キーワードとの意味的類似度フィルタリング（オプション）

## クイックスタート

### 方法1: Gemini API（推奨・簡単）

1. [Google AI Studio](https://aistudio.google.com/) にアクセス
2. 「Get API key」をクリック
3. APIキーを作成してコピー
4. `.env`ファイルに設定：

```bash
GEMINI_API_KEY=your_gemini_api_key_here
```

これだけでAI機能が有効になります！

### 方法2: Vertex AI（企業向け）

より高度な制御が必要な場合は、Vertex AIを使用できます。

## Gemini API の設定

### 1. APIキーの取得

1. [Google AI Studio](https://aistudio.google.com/) にアクセス
2. Googleアカウントでログイン
3. 「Get API key」をクリック
4. 「Create API key」でキーを作成
5. APIキーをコピー

### 2. 環境変数の設定

`backend/.env` ファイルに追加：

```bash
GEMINI_API_KEY=your_gemini_api_key_here
```

### 3. 動作確認

サーバー起動時に以下のログが表示されれば成功：

```
🍽️ うまいもんサーチ サーバー起動: http://localhost:8080
```

検索実行時に以下のようなログが表示されます：

```
[検索クエリ変換] LLM変換成功: '焼肉 ステーキ' (肉系のがっつりしたお店を検索するため)
[ワードパス検索] 5件のおすすめ店舗を生成
```

## Vertex AI の設定（詳細）

企業環境やより高度な制御が必要な場合は、Vertex AIを使用できます。

### 1. GCPプロジェクトの準備

1. [Google Cloud Console](https://console.cloud.google.com/) にアクセス
2. プロジェクトを作成または選択
3. Vertex AI API を有効化
   - APIとサービス > ライブラリ > "Vertex AI API" を検索して有効化

### 2. 認証情報の取得

#### サービスアカウントを使用する場合（推奨）

1. IAMと管理 > サービスアカウント > サービスアカウントを作成
2. 名前を入力（例: `umamonearch-ai`）
3. ロールを追加: `Vertex AI User`
4. キーを作成 > JSON形式でダウンロード
5. アクセストークンを取得：

```bash
# サービスアカウントで認証
gcloud auth activate-service-account --key-file=path/to/service-account-key.json

# アクセストークンを取得
gcloud auth print-access-token
```

#### 個人アカウントを使用する場合

```bash
# GCPにログイン
gcloud auth login

# アクセストークンを取得
gcloud auth print-access-token
```

**注意**: アクセストークンは1時間で期限切れになります。

### 3. 環境変数の設定

`backend/.env` ファイルに追加：

```bash
# Vertex AI Settings
VERTEX_AI_PROJECT_ID=your-gcp-project-id
VERTEX_AI_LOCATION=asia-northeast1
VERTEX_AI_API_KEY=your_access_token_here
```

#### プロジェクトIDの確認方法

```bash
# gcloud コマンドで確認
gcloud config get-value project

# すべてのプロジェクト一覧を表示
gcloud projects list
```

#### リージョンの選択

| リージョン | 説明 | 推奨度 |
|---------|------|--------|
| `asia-northeast1` | 東京 | ⭐⭐⭐ 推奨（日本国内で最も近い） |
| `asia-northeast2` | 大阪 | ⭐⭐ |
| `us-central1` | アイオワ（米国） | ⭐ |

## AI機能の動作

### Gemini APIが設定されている場合

1. **検索クエリの最適化**
   - ワードパス（例: 「がっつり」→「肉」→「焼肉」）
   - → 最適な検索クエリに変換（例: 「焼肉 ステーキ」）

2. **おすすめ店舗の選定**
   - 検索結果から気分に最も合う店舗を選定
   - 各店舗におすすめ理由を生成

### Gemini APIが設定されていない場合

- ルールベースでクエリ変換（最後のワードを使用）
- 検索結果がそのまま表示
- おすすめ理由は「AI分析が利用できませんでした」

## Vertex AI エンベディング（オプション）

エンベディングを使用すると、キーワードとの意味的類似度でフィルタリングできます。

### 設定

Vertex AI の環境変数（`VERTEX_AI_PROJECT_ID`, `VERTEX_AI_LOCATION`, `VERTEX_AI_API_KEY`）をすべて設定すると、自動的に有効になります。

### 動作

検索時に以下のようなログが表示されます：

```
[エンベディングフィルタ] 開始: キーワード='ラーメン', 店舗数=60, 最小類似度=0.30
[エンベディングフィルタ] ラーメン花月: 類似度=0.856
[エンベディングフィルタ] ❌ 除外: カフェスターバックス (類似度0.234 < 閾値0.30)
[エンベディングフィルタ] 完了: 60件 → 42件（70.0%）
```

### 使用モデル

- **モデル名**: `text-multilingual-embedding-002`
- **特徴**: 多言語対応（日本語を含む）
- **ベクトル次元**: 300次元（768次元から自動削減）

## トラブルシューティング

### Gemini APIエラー

```
[ワードパス検索] Gemini APIエラー: ...
```

**確認事項:**
- `GEMINI_API_KEY` が正しく設定されているか
- APIキーの有効期限が切れていないか
- API使用量の上限に達していないか

### Vertex AI認証エラー

```
APIエラー: ステータス 401
```

**解決方法:**
- アクセストークンが期限切れの場合、再取得：
  ```bash
  gcloud auth print-access-token
  ```

### エンベディングフィルタが動作しない

```
⚠️ Vertex AI設定が不完全です。エンベディングフィルタは無効です
```

**確認事項:**
- `VERTEX_AI_PROJECT_ID`, `VERTEX_AI_LOCATION`, `VERTEX_AI_API_KEY` がすべて設定されているか

## 料金

### Gemini API

- 無料枠: 毎日一定数のリクエスト
- 詳細: [Gemini API Pricing](https://ai.google.dev/pricing)

### Vertex AI

- **Gemini**: リクエスト数と入出力トークン数に基づく従量課金
- **エンベディング**: 1,000リクエストあたり約$0.025
- 毎月 $200 の無料枠あり
- 詳細: [Vertex AI Pricing](https://cloud.google.com/vertex-ai/pricing)

## 参考リンク

- [Google AI Studio](https://aistudio.google.com/)
- [Gemini API ドキュメント](https://ai.google.dev/docs?hl=ja)
- [Vertex AI ドキュメント](https://cloud.google.com/vertex-ai/docs)
- [Vertex AI テキストエンベディング](https://cloud.google.com/vertex-ai/generative-ai/docs/embeddings/get-text-embeddings?hl=ja)
