#!/bin/bash
# =============================================================================
# EC2初期化スクリプト - うまいもんサーチ
# =============================================================================

set -e

# ログ出力設定
exec > >(tee /var/log/user-data.log | logger -t user-data -s 2>/dev/console) 2>&1

echo "=========================================="
echo "🚀 うまいもんサーチ 初期化開始"
echo "=========================================="

# システム更新
echo "📦 システムを更新中..."
dnf update -y

# Dockerインストール
echo "🐳 Dockerをインストール中..."
dnf install -y docker

# Dockerを起動・自動起動設定
systemctl start docker
systemctl enable docker

# ec2-userをdockerグループに追加
usermod -aG docker ec2-user

# Docker Composeインストール
echo "🐳 Docker Composeをインストール中..."
curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
chmod +x /usr/local/bin/docker-compose

# Gitインストール
echo "📦 Gitをインストール中..."
dnf install -y git

# スワップファイル作成（t3.microは1GB RAMなので）
echo "💾 スワップファイルを作成中..."
dd if=/dev/zero of=/swapfile bs=1M count=1024
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile swap swap defaults 0 0' >> /etc/fstab

# アプリケーションディレクトリ作成
echo "📁 アプリケーションディレクトリを作成中..."
mkdir -p /home/ec2-user/umamonearch
chown ec2-user:ec2-user /home/ec2-user/umamonearch

# 環境変数ファイルを作成
echo "🔐 環境変数ファイルを作成中..."
mkdir -p /home/ec2-user/umamonearch/backend
cat > /home/ec2-user/umamonearch/backend/.env << 'ENVEOF'
GOOGLE_PLACES_API_KEY=${google_places_api_key}
GEMINI_API_KEY=${gemini_api_key}
YOUTUBE_API_KEY=${youtube_api_key}
ENVEOF
chown -R ec2-user:ec2-user /home/ec2-user/umamonearch

# 準備完了フラグ
touch /home/ec2-user/.setup_complete

echo "=========================================="
echo "✅ 初期化完了！"
echo "アプリケーションをデプロイしてください"
echo "=========================================="
