# うまいもんサーチ - バックエンド (Go)

Google Places API、Gemini API、YouTube Data API を統合した飲食店検索サーバーです。

## 機能

### メイン機能
- 🌳 **ワードツリー検索**: 気分を表すワードパスで店舗を検索
- 🤖 **AIおすすめ生成**: Gemini APIで気分に合った店舗を厳選
- 📍 **位置情報**: ジオコーディング・逆ジオコーディング
- 🎬 **関連動画検索**: YouTube Data APIで店舗に関連する動画を検索

### Google Places 機能
- テキスト検索（Text Search）
- 逆ジオコーディング（緯度経度 → 住所）
- 住所からのジオコーディング

### AI機能（必須）
- Gemini API による検索クエリの最適化
- AIによるおすすめ店舗の選定と理由生成
- AI自信度による店舗フィルタリング

### エンベディング機能（オプション）
- Vertex AI エンベディングによる類似度フィルタリング

### YouTube機能（オプション）
- 店舗名・ジャンル・エリアに基づく動画検索
- ショート動画優先検索
- 複数動画の取得（最大3本/店舗）

## セットアップ

### 1. APIキーの取得

#### Google Places API（必須）
[Google Cloud Console](https://console.cloud.google.com/) で Places API (New) を有効化し、APIキーを取得してください。

#### Gemini API（オプション）
[Google AI Studio](https://aistudio.google.com/) でAPIキーを取得してください。

#### YouTube Data API（オプション）
[Google Cloud Console](https://console.cloud.google.com/) で YouTube Data API v3 を有効化し、APIキーを取得してください。

### 2. 環境変数の設定

`.env`ファイルを作成し、APIキーを設定します：

```bash
# 必須
GOOGLE_PLACES_API_KEY=your_google_places_api_key_here
GEMINI_API_KEY=your_gemini_api_key_here

# オプション（動画機能用）
YOUTUBE_API_KEY=your_youtube_api_key_here

# オプション（Vertex AI エンベディングを使用する場合）
# VERTEX_AI_PROJECT_ID=your_gcp_project_id
# VERTEX_AI_LOCATION=asia-northeast1
# VERTEX_AI_API_KEY=your_access_token

# サーバーポート（デフォルト: 8080）
PORT=8080
```

### 3. 依存関係のインストール

```bash
cd backend
go mod download
```

## 使い方

### サーバーの起動

```bash
cd backend/cmd/server
go run .
```

サーバーは `http://localhost:8080` で起動します。

## APIエンドポイント

### ヘルスチェック

```
GET /api/health
```

### ワードツリー取得

```
GET /api/gourmet/mood-tree
```

### ワードパス検索

```
POST /api/gourmet/search-by-mood-path
```

**リクエストボディ:**
```json
{
  "moodPath": ["がっつり食べたい", "肉", "焼肉"],
  "lat": 35.681236,
  "lng": 139.767125,
  "address": "",
  "count": 5,
  "confidenceThreshold": 70,
  "enableVideoSearch": true
}
```

| パラメータ | 必須 | 説明 |
|-----------|------|------|
| `moodPath` | ✅ | 選択したワードのパス配列 |
| `lat`/`lng` | ※ | 緯度経度（`address`と排他） |
| `address` | ※ | 住所文字列（`lat`/`lng`と排他） |
| `count` | - | 取得件数（3〜20、デフォルト10） |
| `confidenceThreshold` | - | AI自信度の閾値（0-100、デフォルト70） |
| `enableVideoSearch` | - | YouTube動画検索の有効/無効（デフォルトtrue） |

**レスポンス:**
```json
{
  "recommendedPlaces": [
    {
      "place": {
        "id": "ChIJ...",
        "displayName": { "text": "店名" },
        "formattedAddress": "住所",
        "rating": 4.5
      },
      "reason": "おすすめ理由",
      "confidence": 85,
      "videos": [
        {
          "videoId": "xxx",
          "title": "動画タイトル",
          "thumbnailUrl": "https://i.ytimg.com/..."
        }
      ]
    }
  ],
  "analysis": "全体の分析"
}
```

| レスポンスフィールド | 説明 |
|---------------------|------|
| `confidence` | AIの自信度スコア（0-100）。90以上は高マッチとしてフロントエンドで強調表示 |
```

### Google Places テキスト検索

```
GET /api/google/search?query=渋谷+ラーメン&lat=35.6&lng=139.7
```

### 逆ジオコーディング

```
GET /api/google/reverse-geocode?lat=35.681236&lng=139.767125
```

### ツリーエディタAPI

```
GET /api/tree              # ツリーデータ取得
PUT /api/tree/update       # ツリーデータ更新
POST /api/tree/add-freeword # フリーワード追加
```

### フリーワード追加

```
POST /api/tree/add-freeword
```

**リクエストボディ:**
```json
{
  "freeword": "ラーメン二郎"
}
```

**レスポンス:**
```json
{
  "message": "フリーワードを追加しました",
  "data": {
    "freeword": "ラーメン二郎",
    "category": "フリーワード検索履歴"
  }
}
```

## プロジェクト構造

```
backend/
├── cmd/server/
│   ├── main.go              # サーバーエントリーポイント
│   ├── gourmet_handlers.go  # グルメ検索ハンドラー
│   ├── google_handlers.go   # Google Places ハンドラー
│   └── tree_handlers.go     # ツリーエディタハンドラー
├── google/                  # Google Places API クライアント
├── youtube/                 # YouTube Data API クライアント
├── vertexai/                # Gemini API クライアント
├── resources/tree.json      # ワードツリーデータ
├── vendor/                  # 依存パッケージ
├── go.mod
├── go.sum
├── Dockerfile
├── .env                     # 環境変数（要作成）
└── README.md
```

## 機能の動作

### Gemini APIが設定されている場合
- ワードパスが検索クエリに最適化されます
- 検索結果からAIがおすすめ店舗を選定
- 各店舗におすすめ理由が追加されます

### Gemini APIが設定されていない場合
- エラーが返されます（Gemini APIは必須）

### YouTube APIが設定されている場合
- おすすめ店舗ごとにYouTube動画を検索
- 各店舗に最大3本の関連動画が追加されます

### YouTube APIが設定されていない場合
- 動画検索はスキップされます

## トラブルシューティング

### ビルドエラー

```bash
go mod tidy
go mod vendor
```

## 注意事項

- Google Places API / Gemini API / YouTube Data APIの利用には[Google Cloud利用規約](https://cloud.google.com/terms)への同意が必要です
- 各APIの利用には料金が発生する場合があります
- APIのレート制限に注意してください
- `.env`ファイルは`.gitignore`に含まれており、Gitで管理されません

## ライセンス

このコードはサンプルとして提供されています。
