# 🚀 クイックスタートガイド

このガイドに従って、5分で「うまいもんサーチ」を起動できます。

## ステップ 1: APIキーの取得

### Google Places API キー（必須）

1. [Google Cloud Console](https://console.cloud.google.com/)にアクセス
2. 新しいプロジェクトを作成（または既存のプロジェクトを選択）
3. 「APIとサービス」→「ライブラリ」に移動
4. **Places API (New)** を検索して有効化
5. 「APIとサービス」→「認証情報」→「認証情報を作成」→「APIキー」
6. APIキーをコピー

### Gemini API キー（オプション - AI機能用）

1. [Google AI Studio](https://aistudio.google.com/)にアクセス
2. 「Get API key」をクリック
3. APIキーを作成してコピー

### YouTube Data API キー（オプション - 動画機能用）

1. [Google Cloud Console](https://console.cloud.google.com/)にアクセス
2. 「APIとサービス」→「ライブラリ」に移動
3. **YouTube Data API v3** を検索して有効化
4. 「APIとサービス」→「認証情報」→「認証情報を作成」→「APIキー」
5. APIキーをコピー（Places APIと同じキーでも可）

## ステップ 2: 環境変数の設定

```bash
# backendディレクトリに移動
cd backend
```

`backend/.env` ファイルを作成して以下を設定：

```env
# 必須
GOOGLE_PLACES_API_KEY=your_google_places_api_key_here

# オプション（AI機能用 - 設定するとAIおすすめ機能が有効になります）
GEMINI_API_KEY=your_gemini_api_key_here

# オプション（動画機能用 - 設定すると店舗の関連動画が表示されます）
YOUTUBE_API_KEY=your_youtube_api_key_here
```

### Windows (PowerShell) の場合

```powershell
cd backend
# メモ帳で.envファイルを作成
notepad .env
# 上記の内容を貼り付けて保存
```

### Mac/Linux の場合

```bash
cd backend
cat > .env << 'EOF'
GOOGLE_PLACES_API_KEY=your_google_places_api_key_here
GEMINI_API_KEY=your_gemini_api_key_here
YOUTUBE_API_KEY=your_youtube_api_key_here
EOF
# 実際のAPIキーに置き換えてください
```

## ステップ 3: Docker Composeで起動

プロジェクトルートに戻って実行：

```bash
cd ..
docker-compose up --build
```

初回起動は5〜10分程度かかります。以下のメッセージが表示されたら起動完了です：

```
umamonearch-backend   | 🍽️ うまいもんサーチ サーバー起動: http://localhost:8080
umamonearch-frontend  | ▲ Next.js 14.x.x
umamonearch-frontend  | - Local:        http://localhost:3000
```

## ステップ 4: アプリケーションにアクセス

ブラウザで以下のURLを開きます：

**フロントエンド**: http://localhost:3000

## 🎉 完了！

これで「うまいもんサーチ」が使用できます。

### 試しに検索してみましょう

1. **現在地を取得**
   - 「📍 現在地を取得」ボタンをクリック
   - ブラウザの位置情報許可を承認

2. **気分を選択**
   - ワードツリーから気分を選択していきます
   - 例: 「がっつり食べたい」→「肉」→「焼肉」

3. **検索実行**
   - 「🔍 この気分で検索」ボタンをクリック
   - AIがあなたの気分にぴったりのお店をおすすめします

4. **動画を見る**（YouTube APIキー設定時）
   - 店舗カードの動画サムネイルをクリック
   - 全画面モーダルで関連動画を視聴できます

### ツリーエディタを使う

http://localhost:3000/tree-editor

ワードツリーをカスタマイズできます。新しいキーワードを追加したり、構造を変更できます。

## 🛑 停止方法

ターミナルで `Ctrl + C` を押すか、別のターミナルで：

```bash
docker-compose down
```

## 🔄 再起動方法

```bash
docker-compose up
```

（`--build`オプションは、コードを変更した場合のみ必要）

## 🐛 問題が発生した場合

### ポートが既に使用されている

```bash
# エラー: Bind for 0.0.0.0:3000 failed: port is already allocated

# Windows
netstat -ano | findstr :3000
netstat -ano | findstr :8080

# Mac/Linux
lsof -i :3000
lsof -i :8080
```

### Google Places APIキーのエラー

```bash
# エラー: GOOGLE_PLACES_API_KEY が設定されていません

# .envファイルが正しく作成されているか確認
type backend\.env   # Windows
cat backend/.env    # Mac/Linux
```

### AI機能が動作しない

```
⚠️ GEMINI_API_KEYが設定されていません。検索結果をそのまま返します
```

これは警告であり、エラーではありません。Gemini APIキーを設定すると、AIおすすめ機能が有効になります。設定しない場合は、検索結果がそのまま表示されます。

### 動画が表示されない

```
[YouTube検索] YOUTUBE_API_KEYが設定されていません。動画検索をスキップします
```

これは警告であり、エラーではありません。YouTube Data APIキーを設定すると、店舗の関連動画が表示されます。

### コンテナが起動しない

```bash
# すべてのコンテナとボリュームを削除して再起動
docker-compose down -v
docker-compose up --build
```

### バックエンドに接続できない

```bash
# バックエンドが起動しているか確認
curl http://localhost:8080/api/health

# 正常な場合のレスポンス: {"message":"OK"}
```

## 📚 次のステップ

- [README.md](./README.md) でAPI仕様を確認
- [backend/README.md](./backend/README.md) でGoのコード詳細を確認
- [frontend/README.md](./frontend/README.md) でNext.jsのコード詳細を確認
- [backend/VERTEX_AI_SETUP.md](./backend/VERTEX_AI_SETUP.md) でVertex AI設定を確認

## 💡 ヒント

### バックグラウンドで起動

```bash
docker-compose up -d
```

### ログを確認

```bash
docker-compose logs -f
```

### 特定のサービスのログを確認

```bash
docker-compose logs -f backend
docker-compose logs -f frontend
```

### コンテナの状態を確認

```bash
docker-compose ps
```

---

それでは、素敵なお店探しをお楽しみください！ 🍽️✨
