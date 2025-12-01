# 🍽️ うまいもんサーチ

気分で選ぶ飲食店検索アプリケーション。ワードツリーから気分を選択するだけで、AIがあなたにぴったりのお店をおすすめします。

## 🏗️ アーキテクチャ

```
┌─────────────────┐         ┌─────────────────┐         ┌──────────────────┐
│                 │         │                 │         │                  │
│   Frontend      │ ─HTTP─> │   Backend       │ ─HTTP─> │  Google Places   │
│   (Next.js)     │         │   (Go)          │         │  API             │
│   Port: 3000    │         │   Port: 8080    │         │                  │
│                 │         │        │        │         └──────────────────┘
│                 │         │        │        │
│                 │         │        ├────────┼───────> ┌──────────────────┐
│                 │         │        │        │         │  Gemini API      │
│                 │         │        │        │         │  (AIおすすめ)     │
│                 │         │        │        │         └──────────────────┘
│                 │         │        │        │
│                 │         │        └────────┼───────> ┌──────────────────┐
│                 │         │                 │         │  YouTube Data    │
│                 │         │                 │         │  API (動画検索)   │
│                 │         │                 │         │                  │
└─────────────────┘         └─────────────────┘         └──────────────────┘
```

## 📋 機能

### メイン機能
- 🌳 **ワードツリー検索**: 気分を表すワードを選んで店舗を検索
- 🤖 **AIおすすめ**: Gemini APIが気分に合った店舗を厳選しておすすめ
- 📍 **位置情報**: 現在地または住所入力で周辺の店舗を検索
- 🗺️ **地図表示**: 検索結果を地図上にマーカーで表示
- 🎬 **関連動画**: YouTube Data APIで店舗に関連する動画を検索・表示

### サブ機能
- 🛠️ **ツリーエディタ**: ワードツリーをカスタマイズ可能
- ⭐ **評価・レビュー**: Google Placesの評価情報を表示
- 📱 **レスポンシブ対応**: PC・タブレット・スマホに対応

## 🚀 クイックスタート

### 前提条件

- Docker & Docker Compose
- Google Places API キー（[Google Cloud Console](https://console.cloud.google.com/)から取得）
- Gemini API キー（オプション - AI機能用）
- YouTube Data API キー（オプション - 動画機能用）

### 1. 環境変数の設定

```bash
# backendディレクトリに.envファイルを作成
cd backend
```

`backend/.env` ファイルを作成：

```env
# 必須
GOOGLE_PLACES_API_KEY=your_google_places_api_key_here

# オプション（AI機能用）
GEMINI_API_KEY=your_gemini_api_key_here

# オプション（動画機能用）
YOUTUBE_API_KEY=your_youtube_api_key_here

# または Vertex AI を使用する場合
# VERTEX_AI_PROJECT_ID=your_gcp_project_id
# VERTEX_AI_LOCATION=asia-northeast1
# VERTEX_AI_API_KEY=your_access_token
```

### 2. Docker Composeで起動

```bash
cd ..
docker-compose up --build
```

### 3. アプリケーションにアクセス

- **フロントエンド**: http://localhost:3000
- **バックエンドAPI**: http://localhost:8080

## 📁 プロジェクト構造

```
hack1_sato/
├── docker-compose.yml          # Docker Compose設定
├── README.md                   # このファイル
├── QUICKSTART.md              # クイックスタートガイド
├── credentials/               # GCP認証情報（.gitignore済み）
├── backend/                   # Goバックエンド
│   ├── Dockerfile
│   ├── go.mod / go.sum
│   ├── README.md
│   ├── VERTEX_AI_SETUP.md     # Vertex AI設定ガイド
│   ├── cmd/
│   │   └── server/
│   │       ├── main.go              # APIサーバー
│   │       ├── gourmet_handlers.go  # グルメ検索API
│   │       ├── google_handlers.go   # Google Places API
│   │       └── tree_handlers.go     # ツリーエディタAPI
│   ├── google/                # Google Places クライアント
│   │   ├── client.go
│   │   ├── geocoding.go
│   │   └── types.go
│   ├── youtube/               # YouTube Data API クライアント
│   │   └── client.go
│   ├── vertexai/             # AI機能
│   │   ├── embedding.go       # エンベディング
│   │   └── gemini.go          # Gemini API
│   └── resources/
│       └── tree.json          # ワードツリーデータ
└── frontend/                  # Next.jsフロントエンド
    ├── Dockerfile
    ├── package.json
    ├── tsconfig.json
    ├── next.config.js
    └── app/
        ├── layout.tsx
        ├── page.tsx           # リダイレクト
        ├── globals.css
        ├── gourmet/
        │   └── page.tsx       # メイン検索ページ
        ├── tree-editor/
        │   └── page.tsx       # ツリーエディタ
        └── components/
            └── GooglePlaceCard.tsx  # 店舗カード（動画表示付き）
```

## 🔌 API エンドポイント

### `GET /api/health`
ヘルスチェック

### `GET /api/gourmet/mood-tree`
ワードツリーデータを取得

**レスポンス例:**
```json
[
  {
    "name": "がっつり食べたい",
    "children": [...]
  }
]
```

### `POST /api/gourmet/search-by-mood-path`
選択したワードパスで店舗を検索

**リクエスト:**
```json
{
  "moodPath": ["がっつり食べたい", "肉", "焼肉"],
  "lat": 35.681236,
  "lng": 139.767125,
  "count": 5
}
```

**レスポンス:**
```json
{
  "recommendedPlaces": [
    {
      "place": {
        "displayName": { "text": "焼肉店名" },
        "formattedAddress": "東京都...",
        "rating": 4.5
      },
      "reason": "肉好きにおすすめの本格焼肉店です",
      "videos": [
        {
          "videoId": "xxx",
          "title": "動画タイトル",
          "thumbnailUrl": "https://...",
          "channelTitle": "チャンネル名"
        }
      ]
    }
  ],
  "analysis": "焼肉のお店を厳選しました"
}
```

### `GET /api/google/search`
Google Places テキスト検索

### `GET /api/google/reverse-geocode`
緯度経度から住所を取得

### `GET /api/tree`
ツリーエディタ用データ取得

### `PUT /api/tree/update`
ツリーデータ更新

## 🛠️ 開発環境での実行

### バックエンド（Go）

```bash
cd backend

# 依存関係のインストール
go mod download

# APIサーバーの起動
go run cmd/server/*.go
```

### フロントエンド（Next.js）

```bash
cd frontend

# 依存関係のインストール
npm install

# 開発サーバーの起動
npm run dev
```

## 🐳 Docker コマンド

```bash
# ビルドして起動
docker-compose up --build

# バックグラウンドで起動
docker-compose up -d

# ログを表示
docker-compose logs -f

# 停止
docker-compose down
```

## 🔧 トラブルシューティング

### Google Places APIキーのエラー

```bash
# .envファイルが正しく設定されているか確認
type backend\.env   # Windows
cat backend/.env    # Mac/Linux
```

### AI機能が動作しない

Gemini APIキーが設定されていない場合、AI分析機能はスキップされ、検索結果がそのまま表示されます。

### 動画が表示されない

YouTube Data APIキーが設定されていない場合、動画機能はスキップされます。

### ポートが既に使用されている

```bash
# ポートを確認
netstat -ano | findstr :3000
netstat -ano | findstr :8080
```

## 📚 参考資料

- [Google Places API ドキュメント](https://developers.google.com/maps/documentation/places/web-service?hl=ja)
- [Gemini API ドキュメント](https://ai.google.dev/docs?hl=ja)
- [YouTube Data API ドキュメント](https://developers.google.com/youtube/v3?hl=ja)
- [Next.js ドキュメント](https://nextjs.org/docs)
- [Go公式ドキュメント](https://golang.org/doc/)

## 📝 ライセンス

このプロジェクトはサンプルとして提供されています。

## ⚠️ 注意事項

- Google Places API / Gemini API / YouTube Data APIの利用には[Google Cloud利用規約](https://cloud.google.com/terms)への同意が必要です
- APIのレート制限と料金に注意してください
- `.env`ファイルと`credentials/`フォルダは`.gitignore`に含まれており、Gitで管理されません
