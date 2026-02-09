# 🍽️ うまいもんサーチ

気分で選ぶ飲食店検索アプリケーション。ワードツリーから気分を選択するだけで、AIがあなたにぴったりのお店をおすすめします。

## 🎬 デモ

<!-- TODO: 下記手順でURLを差し替えてください
  1. GitHubでこのリポジトリのIssueを新規作成（または既存Issueを開く）
  2. コメント欄に docs/assets/demo-video.mp4 をドラッグ＆ドロップ
  3. 生成されたURL（https://github.com/user-attachments/assets/xxxxx）をコピー
  4. 下の行のURLを差し替え
-->

https://github.com/user-attachments/assets/54f242ef-fdff-4c47-8e99-76b32195fafc

> 動画が表示されない場合は [こちらからダウンロード](docs/assets/demo-video.mp4) してご覧ください。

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

## 🔄 処理パイプライン

### 全体フロー

```mermaid
flowchart TB
    subgraph User["👤 ユーザー操作"]
        A[アプリにアクセス] --> B{位置情報の取得方法}
        B -->|現在地| C[📍 現在地を取得ボタン]
        B -->|住所入力| D[📝 住所を入力]
        C --> E[ワードツリーから気分を選択]
        D --> E
        E --> F[🔍 この気分で検索ボタン]
    end

    subgraph Frontend["🖥️ フロントエンド処理"]
        C --> G[Browser Geolocation API<br/>navigator.geolocation]
        G --> H[緯度経度を取得]
        H --> I[Backend: 逆ジオコーディング<br/>座標→住所変換]
        I --> J[位置情報をStateに保存]
        D --> J
        F --> K[POST /api/gourmet/search-by-mood-path]
    end

    subgraph Backend["⚙️ バックエンド処理"]
        K --> L{位置情報の種類}
        L -->|緯度経度| M[そのまま使用]
        L -->|住所のみ| N[Geocoding API<br/>住所→緯度経度変換]
        N --> M
        
        M --> O[Reverse Geocoding<br/>緯度経度→エリア名]
        O --> P[🤖 Gemini API #1<br/>ワードパス→検索クエリ変換]
        P --> Q[📍 Google Places API<br/>Text Search 店舗検索]
        Q --> R[距離フィルタリング<br/>5km以内・近い順ソート]
        R --> S[🤖 Gemini API #2<br/>おすすめ店舗選定<br/>自信度スコア付与]
        S --> T[自信度フィルタリング<br/>閾値以上の店舗のみ]
    end

    subgraph Parallel["⚡ 並列処理"]
        T --> U[🎬 YouTube動画検索<br/>各店舗の関連動画取得]
        T --> V[🖼️ 画像URL生成<br/>店舗写真のURL作成]
    end

    subgraph Result["📊 結果表示"]
        U --> W[レスポンス生成]
        V --> W
        W --> X[おすすめ店舗リスト<br/>+ おすすめ理由<br/>+ 動画情報]
        X --> Y[🗺️ 地図にマーカー表示]
        X --> Z[📋 店舗カード表示]
    end
```

### 現在地取得シーケンス

```mermaid
sequenceDiagram
    participant U as 👤 ユーザー
    participant BR as 🌐 ブラウザ
    participant F as 🖥️ Frontend
    participant B as ⚙️ Backend
    participant G as 📍 Google Geocoding

    U->>F: 「📍 現在地を取得」ボタンをクリック
    F->>BR: navigator.geolocation.getCurrentPosition()
    BR->>U: 位置情報の許可ダイアログ表示
    
    alt 許可した場合
        U->>BR: 許可
        BR-->>F: position.coords (緯度, 経度)
        F->>F: 緯度・経度をStateに保存
        F->>B: GET /api/google/reverse-geocode?lat=...&lng=...
        B->>G: Geocoding API (逆ジオコーディング)
        G-->>B: 住所文字列
        B-->>F: { address: "東京都渋谷区..." }
        F->>F: 住所をStateに保存
        F-->>U: ✅ 現在地が設定されました
    else 拒否した場合
        U->>BR: 拒否
        BR-->>F: GeolocationPositionError
        F-->>U: ❌ 現在地の取得に失敗しました
    end
```

### 店舗検索シーケンス

```mermaid
sequenceDiagram
    participant U as 👤 ユーザー
    participant F as 🖥️ Frontend
    participant B as ⚙️ Backend
    participant GM as 🤖 Gemini API
    participant GP as 📍 Google Places
    participant YT as 🎬 YouTube API

    U->>F: ワードツリーで気分選択
    U->>F: 「🔍 この気分で検索」ボタンをクリック
    F->>B: POST /api/gourmet/search-by-mood-path
    Note over F,B: { moodPath, lat, lng, address, count, confidenceThreshold }

    rect rgb(240, 248, 255)
        Note over B: Step 1: 位置情報処理
        opt 住所入力の場合
            B->>GP: Geocoding (住所→座標)
            GP-->>B: 緯度経度
        end
        B->>GP: Reverse Geocoding (座標→エリア名)
        GP-->>B: エリア名 (例: 渋谷区道玄坂)
    end

    rect rgb(255, 248, 240)
        Note over B,GM: Step 2: 検索クエリ生成
        B->>GM: ワードパス + エリア名
        Note over GM: 「がっつり→肉→焼肉」<br/>→「焼肉 渋谷」
        GM-->>B: 最適化された検索クエリ
    end

    rect rgb(240, 255, 240)
        Note over B,GP: Step 3: 店舗検索
        B->>GP: Text Search (検索クエリ, 位置バイアス)
        GP-->>B: 店舗リスト (最大20件)
        B->>B: 距離フィルタリング (5km以内・近い順)
    end

    rect rgb(255, 240, 255)
        Note over B,GM: Step 4: AIおすすめ選定
        B->>GM: 店舗リスト + ユーザーの気分
        Note over GM: 店舗を評価し<br/>自信度スコアを付与
        GM-->>B: おすすめ店舗 + 理由 + 自信度
        B->>B: 自信度フィルタリング (閾値以上のみ)
    end

    rect rgb(240, 255, 255)
        Note over B,YT: Step 5: 並列処理
        par YouTube動画検索
            loop 各店舗 (最大5並列)
                B->>YT: 店舗名 + ジャンル + エリア
                YT-->>B: 関連動画 (最大3本)
            end
        and 画像URL生成
            B->>B: 店舗写真のURL作成
        end
    end

    B-->>F: おすすめ店舗リスト (JSON)
    Note over B,F: { recommendedPlaces, analysis }
    F->>F: 地図にマーカー配置
    F->>F: 店舗カード描画
    F-->>U: 結果表示 (地図 + カード + 動画)
```

### 位置情報の取得方法

| 方式 | 説明 | 精度 |
|------|------|------|
| **Browser Geolocation** | スマホのGPS、PCのWiFi/IPから取得 | 高〜中 |
| **住所入力** | ユーザーが直接入力 → Geocoding APIで座標変換 | ユーザー依存 |
| **逆ジオコーディング** | 座標からエリア名を取得（検索クエリ生成用） | - |

## 📋 機能

### メイン機能
- 🌳 **ワードツリー検索**: 気分を表すワードを選んで店舗を検索
- 🤖 **AIおすすめ**: Gemini APIが気分に合った店舗を厳選しておすすめ
- 🔥 **自信度表示**: AIの自信度に基づいてカードを色分け表示（90%以上は「高マッチ」バッジ付き）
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
- Gemini API キー（[Google AI Studio](https://aistudio.google.com/)から取得）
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
GEMINI_API_KEY=your_gemini_api_key_here

# オプション（動画機能用）
YOUTUBE_API_KEY=your_youtube_api_key_here

# オプション（Vertex AI エンベディングを使用する場合）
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
        "displayName": { "text": "焼肉店名" },
        "formattedAddress": "東京都...",
        "rating": 4.5
      },
      "reason": "肉好きにおすすめの本格焼肉店です",
      "confidence": 92,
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

### `POST /api/tree/add-freeword`
フリーワードをツリーに追加

**リクエスト:**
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

Gemini APIキーが設定されていない場合、エラーが返されます。Gemini APIキーは必須です。

### 動画が表示されない

YouTube Data APIキーが設定されていない場合、動画機能はスキップされます。

### ポートが既に使用されている

```bash
# ポートを確認
netstat -ano | findstr :3000
netstat -ano | findstr :8080
```

## 📚 ドキュメント

| ドキュメント | 説明 |
|-------------|------|
| [FLOW.md](./docs/FLOW.md) | 処理フロー（ユーザー視点・図解） |
| [QUICKSTART.md](./QUICKSTART.md) | クイックスタートガイド |
| [backend/README.md](./backend/README.md) | バックエンドAPI詳細 |
| [frontend/README.md](./frontend/README.md) | フロントエンド詳細 |
| [backend/VERTEX_AI_SETUP.md](./backend/VERTEX_AI_SETUP.md) | Vertex AI設定ガイド |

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
