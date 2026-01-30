# 🚀 AWS EC2 デプロイガイド

社内ハッカソン向けに「うまいもんサーチ」をAWS EC2にデプロイする手順です。

## 💰 コスト見積もり

| リソース | 料金 | 備考 |
|---------|------|------|
| EC2 t3.micro | 無料枠 or ~$0.01/時間 | 新規アカウントは12ヶ月無料 |
| EBS (8GB) | 無料枠 or ~$0.80/月 | 新規アカウントは30GB無料 |
| データ転送 | 無料枠 or 従量課金 | 月100GB無料 |

**ハッカソン1日のデモなら、ほぼ無料〜数百円程度で運用可能です。**

## 📋 前提条件

- AWSアカウント
- ローカルにSSHクライアント（Mac/Linuxは標準搭載）
- Google Places API / Gemini API のキー

## 🛠️ Step 1: EC2インスタンスの作成

### 1.1 AWSコンソールにログイン

[AWS Console](https://console.aws.amazon.com/) にアクセス

### 1.2 EC2インスタンスを起動

1. **EC2** サービスに移動
2. **「インスタンスを起動」** をクリック
3. 以下の設定で作成:

| 設定項目 | 値 |
|---------|-----|
| 名前 | `umamonearch-demo` |
| AMI | **Amazon Linux 2023** |
| インスタンスタイプ | **t3.micro** (無料枠対象) |
| キーペア | 新規作成または既存を選択 |
| ネットワーク設定 | 下記参照 |
| ストレージ | 8GB gp3 |

### 1.3 ネットワーク設定（セキュリティグループ）

**「編集」をクリックして以下のルールを追加:**

| タイプ | ポート | ソース | 説明 |
|-------|--------|--------|------|
| SSH | 22 | マイIP | SSH接続用 |
| HTTP | 80 | 0.0.0.0/0 | Webアクセス用 |
| カスタムTCP | 8080 | 0.0.0.0/0 | バックエンドAPI用 |

### 1.4 インスタンスを起動

**「インスタンスを起動」** をクリック

## 🔧 Step 2: EC2の初期設定

### 2.1 SSHで接続

```bash
# キーファイルの権限を設定（初回のみ）
chmod 400 ~/Downloads/your-key.pem

# EC2に接続
ssh -i ~/Downloads/your-key.pem ec2-user@<EC2のパブリックIP>
```

### 2.2 Docker & Docker Composeのインストール

```bash
# システムを更新
sudo yum update -y

# Dockerをインストール
sudo yum install -y docker

# Dockerを起動 & 自動起動設定
sudo systemctl start docker
sudo systemctl enable docker

# ec2-userをdockerグループに追加
sudo usermod -aG docker ec2-user

# Docker Composeをインストール
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# 一度ログアウトして再接続（グループ変更を反映）
exit
```

再度SSH接続:
```bash
ssh -i ~/Downloads/your-key.pem ec2-user@<EC2のパブリックIP>

# Dockerの動作確認
docker --version
docker-compose --version
```

## 📦 Step 3: アプリケーションのデプロイ

### 方法A: デプロイスクリプトを使用（推奨）

**ローカルPCで実行:**

```bash
cd /path/to/hack1_sato

# 環境変数を設定
export EC2_HOST="your-ec2-public-ip"
export KEY_PATH="~/.ssh/your-key.pem"

# デプロイスクリプトを実行
chmod +x scripts/aws/deploy-to-ec2.sh
./scripts/aws/deploy-to-ec2.sh
```

### 方法B: 手動でデプロイ

**ローカルPCで実行:**

```bash
# ファイルをEC2にアップロード
rsync -avz --progress \
    --exclude '.git' \
    --exclude 'node_modules' \
    --exclude '.next' \
    --exclude 'vendor' \
    --exclude 'credentials' \
    --exclude 'sandbox' \
    -e "ssh -i ~/.ssh/your-key.pem" \
    ./ ec2-user@<EC2のIP>:~/umamonearch/
```

**EC2上で実行:**

```bash
cd ~/umamonearch

# 環境変数ファイルを作成
nano backend/.env
```

以下の内容を入力:
```env
GOOGLE_PLACES_API_KEY=your_google_places_api_key
GEMINI_API_KEY=your_gemini_api_key
YOUTUBE_API_KEY=your_youtube_api_key
```

```bash
# コンテナを起動
docker-compose -f docker-compose.prod.yml up -d --build
```

## ✅ Step 4: 動作確認

### アプリケーションにアクセス

ブラウザで以下のURLを開く:

```
http://<EC2のパブリックIP>
```

### ヘルスチェック

```bash
# バックエンドの確認
curl http://<EC2のパブリックIP>:8080/api/health
# 期待するレスポンス: {"message":"OK"}
```

### ログの確認

```bash
# EC2上で実行
cd ~/umamonearch
docker-compose -f docker-compose.prod.yml logs -f
```

## 🔄 更新デプロイ

コードを変更した後、再デプロイする場合:

```bash
# ローカルで実行
./scripts/aws/deploy-to-ec2.sh
```

または手動で:

```bash
# EC2上で実行
cd ~/umamonearch
docker-compose -f docker-compose.prod.yml down
docker-compose -f docker-compose.prod.yml up -d --build
```

## 🛑 停止・削除

### アプリケーションの停止

```bash
# EC2上で実行
cd ~/umamonearch
docker-compose -f docker-compose.prod.yml down
```

### EC2インスタンスの停止（課金停止）

AWSコンソールで:
1. EC2 → インスタンス
2. インスタンスを選択
3. **「インスタンスの状態」→「停止」**

⚠️ **注意**: 停止してもEBSストレージの料金は発生します。完全に削除するには「終了」を選択。

## 🐛 トラブルシューティング

### コンテナが起動しない

```bash
# ログを確認
docker-compose -f docker-compose.prod.yml logs

# メモリ使用量を確認
free -m

# ディスク使用量を確認
df -h
```

### メモリ不足の場合

t3.microは1GB RAMなので、スワップを追加:

```bash
# 1GBのスワップファイルを作成
sudo dd if=/dev/zero of=/swapfile bs=1M count=1024
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile

# 永続化
echo '/swapfile swap swap defaults 0 0' | sudo tee -a /etc/fstab
```

### ポートに接続できない

1. セキュリティグループでポート80, 8080が開いているか確認
2. EC2のパブリックIPが正しいか確認
3. コンテナが起動しているか確認: `docker-compose -f docker-compose.prod.yml ps`

### APIキーのエラー

```bash
# .envファイルの内容を確認
cat backend/.env

# 環境変数がコンテナに渡っているか確認
docker-compose -f docker-compose.prod.yml exec backend env | grep API
```

## 📊 監視

### リソース使用量の確認

```bash
# CPU・メモリ使用量
docker stats

# ディスク使用量
df -h
```

### ログの確認

```bash
# 全サービスのログ
docker-compose -f docker-compose.prod.yml logs -f

# 特定サービスのログ
docker-compose -f docker-compose.prod.yml logs -f backend
docker-compose -f docker-compose.prod.yml logs -f frontend
```

## 🔐 セキュリティ注意事項

1. **APIキーは絶対にGitにコミットしない**
2. **本番環境では強力なDBパスワードを使用**
3. **ハッカソン終了後はインスタンスを削除**
4. **必要に応じてHTTPS化を検討**（Let's Encrypt + nginx）

## 📝 ハッカソン当日のチェックリスト

- [ ] EC2インスタンスが起動している
- [ ] `http://<IP>` でアプリにアクセスできる
- [ ] 位置情報の取得が動作する
- [ ] 店舗検索が正常に動作する
- [ ] YouTube動画が表示される（APIキー設定時）

---

質問があれば、お気軽にどうぞ！ 🍽️✨
