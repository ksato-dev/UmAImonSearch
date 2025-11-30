# うまいもんサーチ - バックエンド (Go)

Google Places API と Gemini API を統合した飲食店検索サーバーです。

## 機能

### メイン機能
- 🌳 **ワードツリー検索**: 気分を表すワードパスで店舗を検索
- 🤖 **AIおすすめ生成**: Gemini APIで気分に合った店舗を厳選
- 📍 **位置情報**: ジオコーディング・逆ジオコーディング

### Google Places 機能
- テキスト検索（Text Search）
- 逆ジオコーディング（緯度経度 → 住所）
- 住所からのジオコーディング

### AI機能（オプション）
- Gemini API による検索クエリの最適化
- AIによるおすすめ店舗の選定と理由生成
- Vertex AI エンベディングによるフィルタリング

## セットアップ

### 1. APIキーの取得

#### Google Places API（必須）
[Google Cloud Console](https://console.cloud.google.com/) で Places API (New) を有効化し、APIキーを取得してください。

#### Gemini API（オプション）
[Google AI Studio](https://aistudio.google.com/) でAPIキーを取得してください。

### 2. 環境変数の設定

`.env`ファイルを作成し、APIキーを設定します：

```bash
# 必須
GOOGLE_PLACES_API_KEY=your_google_places_api_key_here

# オプション（AI機能用）
GEMINI_API_KEY=your_gemini_api_key_here

# または Vertex AI を使用する場合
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

```
🍽️ うまいもんサーチ サーバー起動: http://localhost:8080
```

## APIエンドポイント

### ヘルスチェック

```
GET /api/health
```

**レスポンス:**
```json
{
  "message": "OK"
}
```

### ワードツリー取得

```
GET /api/gourmet/mood-tree
```

**レスポンス:**
```json
{
  "name": "今の気分は？",
  "children": [
    {
      "name": "がっつり食べたい",
      "children": [...]
    }
  ]
}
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
  "count": 5
}
```

または住所を指定：
```json
{
  "moodPath": ["さっぱり", "麺", "うどん"],
  "address": "東京都渋谷区",
  "count": 5
}
```

**レスポンス:**
```json
{
  "recommendedPlaces": [
    {
      "place": {
        "id": "ChIJ...",
        "displayName": { "text": "店名" },
        "formattedAddress": "住所",
        "rating": 4.5,
        "userRatingCount": 100,
        "photos": [...]
      },
      "reason": "おすすめ理由"
    }
  ],
  "analysis": "全体の分析"
}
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
GET /api/tree          # ツリーデータ取得
PUT /api/tree/update   # ツリーデータ更新
```

## プロジェクト構造

```
backend/
├── cmd/
│   └── server/
│       ├── main.go              # サーバーエントリーポイント
│       ├── gourmet_handlers.go  # グルメ検索ハンドラー
│       ├── google_handlers.go   # Google Places ハンドラー
│       └── tree_handlers.go     # ツリーエディタハンドラー
├── google/
│   ├── client.go                # Google Places API クライアント
│   ├── geocoding.go             # ジオコーディング機能
│   └── types.go                 # データ型定義
├── vertexai/
│   ├── embedding.go             # Vertex AI エンベディング
│   └── gemini.go                # Gemini API クライアント
├── resources/
│   └── tree.json                # ワードツリーデータ
├── vendor/                      # 依存パッケージ
├── go.mod
├── go.sum
├── Dockerfile
├── .env                         # 環境変数（要作成）
├── README.md                    # このファイル
└── VERTEX_AI_SETUP.md           # Vertex AI 設定ガイド
```

## ワードツリーのカスタマイズ

`resources/tree.json` を編集することで、ワードツリーをカスタマイズできます。

```json
{
  "name": "今の気分は？",
  "children": [
    {
      "name": "がっつり食べたい",
      "children": [
        {
          "name": "肉",
          "children": [
            { "name": "焼肉" },
            { "name": "ステーキ" }
          ]
        }
      ]
    }
  ]
}
```

または、フロントエンドのツリーエディタ（http://localhost:3000/tree-editor）を使用できます。

## AI機能について

### Gemini APIが設定されている場合

1. ワードパスが検索クエリに最適化されます
2. 検索結果からAIがおすすめ店舗を選定
3. 各店舗におすすめ理由が追加されます

### Gemini APIが設定されていない場合

1. ワードパスはルールベースで検索クエリに変換
2. 検索結果がそのまま返されます
3. おすすめ理由は「AI分析が利用できませんでした」となります

## トラブルシューティング

### Google Places APIエラー

```
エラー: GOOGLE_PLACES_API_KEY が設定されていません
```

→ `.env`ファイルにGOOGLE_PLACES_API_KEYが設定されているか確認

### Gemini APIエラー

```
⚠️ GEMINI_API_KEYが設定されていません。検索結果をそのまま返します
```

→ これは警告であり、エラーではありません。AI機能なしで動作します。

### ビルドエラー

```bash
# 依存関係を再インストール
go mod tidy
go mod download
```

## 注意事項

- Google Places APIの利用には[Google Cloud利用規約](https://cloud.google.com/terms)への同意が必要です
- Gemini APIの利用には追加で料金が発生する場合があります
- APIのレート制限に注意してください
- `.env`ファイルは`.gitignore`に含まれており、Gitで管理されません

## ライセンス

このコードはサンプルとして提供されています。
