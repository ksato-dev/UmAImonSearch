# うまいもんサーチ - フロントエンド

Next.js + TypeScriptで構築された「うまいもんサーチ」のフロントエンドアプリケーションです。

## 機能

- 🌳 **ワードツリー検索**: 気分を選んで飲食店を検索
- 📍 **位置情報**: 現在地取得または住所入力
- 🗺️ **地図表示**: Leafletによる検索結果の地図表示
- 🤖 **AIおすすめ**: 気分に合った店舗をAIが厳選（バックエンドで処理）
- 🛠️ **ツリーエディタ**: ワードツリーのカスタマイズ

## 技術スタック

- Next.js 14 (App Router)
- TypeScript
- Leaflet（地図表示）
- CSS (グローバルスタイル)

## ページ構成

| パス | 説明 |
|------|------|
| `/` | `/gourmet` へリダイレクト |
| `/gourmet` | メインの検索ページ |
| `/tree-editor` | ワードツリーエディタ |

## 開発環境でのセットアップ

### 依存関係のインストール

```bash
npm install
```

### 開発サーバーの起動

```bash
npm run dev
```

ブラウザで http://localhost:3000 を開きます。

### ビルド

```bash
npm run build
npm start
```

## Docker での実行

### 単体での実行

```bash
# ビルド
docker build -t umamonearch-frontend .

# 実行
docker run -p 3000:3000 -e NEXT_PUBLIC_API_URL=http://localhost:8080 umamonearch-frontend
```

### docker-compose での実行

プロジェクトルートで以下を実行：

```bash
docker-compose up
```

## 環境変数

| 変数名 | 説明 | デフォルト |
|--------|------|-----------|
| `NEXT_PUBLIC_API_URL` | バックエンドAPIのURL | `http://localhost:8080` |

## 使用しているAPI

フロントエンドは以下のバックエンドAPIエンドポイントを使用します：

| エンドポイント | 説明 |
|---------------|------|
| `GET /api/gourmet/mood-tree` | ワードツリー取得 |
| `POST /api/gourmet/search-by-mood-path` | ワードパス検索 |
| `GET /api/google/reverse-geocode` | 逆ジオコーディング |
| `GET /api/tree` | ツリーエディタ用データ取得 |
| `PUT /api/tree/update` | ツリーデータ更新 |

## メイン検索ページ (`/gourmet`)

### 検索フロー

1. **位置情報の取得**
   - 「📍 現在地を取得」ボタンでブラウザから位置情報を取得
   - または住所を手動入力

2. **気分の選択**
   - ワードツリーから気分を表すワードを選択
   - 例: 「がっつり食べたい」→「肉」→「焼肉」

3. **検索実行**
   - 「🔍 この気分で検索」ボタンをクリック
   - AIがおすすめ店舗を選定（バックエンドで処理）

4. **結果表示**
   - 地図上にマーカーで表示
   - カード形式で店舗情報を表示
   - AIによるおすすめ理由を表示

### UI機能

- **レスポンシブデザイン**: PC・タブレット・モバイル対応
- **地図連携**: マーカークリックで店舗カードにスクロール
- **アニメーション**: カード表示時のフェードインアニメーション

## ツリーエディタ (`/tree-editor`)

ワードツリーをGUIでカスタマイズできます。

- ノードの追加・削除
- ノード名の編集
- ドラッグ＆ドロップでの並び替え
- リアルタイムプレビュー

## プロジェクト構造

```
frontend/
├── app/
│   ├── layout.tsx              # 共通レイアウト
│   ├── page.tsx                # ルート（リダイレクト）
│   ├── globals.css             # グローバルスタイル
│   ├── gourmet/
│   │   └── page.tsx            # メイン検索ページ
│   ├── tree-editor/
│   │   └── page.tsx            # ツリーエディタ
│   └── components/
│       └── GooglePlaceCard.tsx # 店舗カードコンポーネント
├── public/                     # 静的ファイル
├── Dockerfile
├── package.json
├── tsconfig.json
└── next.config.js
```

## コンポーネント

### `GooglePlaceCard`

店舗情報を表示するカードコンポーネント。

**Props:**
- `place`: Google Placesの店舗情報
- `reason`: AIによるおすすめ理由
- `index`: 表示順番号

**表示内容:**
- 店舗名
- 評価（星）とレビュー数
- 住所
- 営業状況
- 店舗写真
- おすすめ理由

## ブラウザ対応

- Chrome（最新版）
- Firefox（最新版）
- Safari（最新版）
- Edge（最新版）

## トラブルシューティング

### 地図が表示されない

Leafletのスタイルが読み込まれていない可能性があります。ブラウザのキャッシュをクリアしてリロードしてください。

### 位置情報が取得できない

- ブラウザの位置情報許可を確認
- HTTPS環境でない場合、位置情報APIは動作しません（localhost除く）

### バックエンドに接続できない

- バックエンドが起動しているか確認: `curl http://localhost:8080/api/health`
- 環境変数 `NEXT_PUBLIC_API_URL` が正しく設定されているか確認

## ライセンス

このコードはサンプルとして提供されています。
