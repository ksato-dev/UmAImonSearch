#!/bin/bash
# =============================================================================
# AWS EC2 全自動デプロイスクリプト - うまいもんサーチ
# 
# 使用方法:
#   ./deploy.sh          - EC2作成 + アプリデプロイ（全自動）
#   ./deploy.sh destroy  - リソース削除
# =============================================================================

set -e

# 色付き出力
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_step() {
    echo ""
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${GREEN}$1${NC}"
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
}

# 設定
PROJECT_NAME="umamonearch"
REGION="us-east-1"
INSTANCE_TYPE="t3.micro"
KEY_NAME="${PROJECT_NAME}-key"
SG_NAME="${PROJECT_NAME}-sg"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

# 環境変数ファイル読み込み
if [ -f "${SCRIPT_DIR}/env" ]; then
    source "${SCRIPT_DIR}/env"
fi

# =============================================================================
# 前提条件チェック
# =============================================================================
check_prerequisites() {
    print_step "🔍 前提条件チェック"
    
    # AWS CLI
    if ! command -v aws &> /dev/null; then
        echo -e "${RED}❌ AWS CLIがインストールされていません${NC}"
        echo "インストール: brew install awscli"
        exit 1
    fi
    echo "✅ AWS CLI: $(aws --version | head -1)"
    
    # 認証情報
    if [ -z "$AWS_ACCESS_KEY_ID" ] || [ -z "$AWS_SECRET_ACCESS_KEY" ]; then
        echo -e "${RED}❌ AWS認証情報が設定されていません${NC}"
        echo "scripts/aws/env ファイルを確認してください"
        exit 1
    fi
    echo "✅ AWS認証情報: 設定済み"
    
    # rsync
    if ! command -v rsync &> /dev/null; then
        echo -e "${RED}❌ rsyncがインストールされていません${NC}"
        exit 1
    fi
    echo "✅ rsync: $(rsync --version | head -1)"
    
    # ngrok認証トークン（オプション）
    if [ -n "$NGROK_AUTHTOKEN" ]; then
        echo "✅ ngrok認証トークン: 設定済み（スマホ位置情報対応）"
    else
        echo -e "${YELLOW}⚠️  ngrok認証トークン: 未設定（スマホ位置情報を使う場合は設定してください）${NC}"
    fi
}

# =============================================================================
# EC2セットアップ
# =============================================================================
setup_ec2() {
    print_step "🔑 Step 1: SSHキーペア作成"
    
    mkdir -p "${SCRIPT_DIR}/keys"
    KEY_FILE="${SCRIPT_DIR}/keys/${KEY_NAME}.pem"
    
    if aws ec2 describe-key-pairs --key-names "${KEY_NAME}" --region "${REGION}" 2>/dev/null; then
        echo "キーペア ${KEY_NAME} は既に存在します"
    else
        echo "新しいキーペアを作成中..."
        aws ec2 create-key-pair \
            --key-name "${KEY_NAME}" \
            --region "${REGION}" \
            --query 'KeyMaterial' \
            --output text > "${KEY_FILE}"
        chmod 400 "${KEY_FILE}"
        echo "✅ キーペア作成完了"
    fi

    print_step "🌐 Step 2: VPC確認"
    
    VPC_ID=$(aws ec2 describe-vpcs \
        --filters "Name=isDefault,Values=true" \
        --region "${REGION}" \
        --query 'Vpcs[0].VpcId' \
        --output text)
    
    if [ "$VPC_ID" == "None" ] || [ -z "$VPC_ID" ]; then
        echo -e "${RED}❌ デフォルトVPCが見つかりません${NC}"
        exit 1
    fi
    echo "VPC ID: ${VPC_ID}"
    
    SUBNET_ID=$(aws ec2 describe-subnets \
        --filters "Name=vpc-id,Values=${VPC_ID}" \
        --region "${REGION}" \
        --query 'Subnets[0].SubnetId' \
        --output text)
    echo "Subnet ID: ${SUBNET_ID}"

    print_step "🔒 Step 3: セキュリティグループ作成"
    
    SG_ID=$(aws ec2 describe-security-groups \
        --filters "Name=group-name,Values=${SG_NAME}" "Name=vpc-id,Values=${VPC_ID}" \
        --region "${REGION}" \
        --query 'SecurityGroups[0].GroupId' \
        --output text 2>/dev/null || echo "None")
    
    if [ "$SG_ID" == "None" ] || [ -z "$SG_ID" ]; then
        echo "新しいセキュリティグループを作成中..."
        SG_ID=$(aws ec2 create-security-group \
            --group-name "${SG_NAME}" \
            --description "Security group for ${PROJECT_NAME}" \
            --vpc-id "${VPC_ID}" \
            --region "${REGION}" \
            --query 'GroupId' \
            --output text)
        echo "✅ セキュリティグループ作成完了"
    else
        echo "セキュリティグループ ${SG_NAME} は既に存在します"
    fi
    
    # ポート開放（既存でも確認して追加）
    echo "ポートルールを確認・追加中..."
    for port in 22 80 4040; do
        aws ec2 authorize-security-group-ingress \
            --group-id "${SG_ID}" \
            --protocol tcp \
            --port ${port} \
            --cidr 0.0.0.0/0 \
            --region "${REGION}" 2>/dev/null || true
    done
    echo "✅ ポートルール設定完了 (22, 80, 4040)"
    echo "Security Group ID: ${SG_ID}"

    print_step "🖼️  Step 4: AMI取得"
    
    AMI_ID=$(aws ec2 describe-images \
        --owners amazon \
        --filters "Name=name,Values=al2023-ami-*-x86_64" "Name=state,Values=available" \
        --region "${REGION}" \
        --query 'sort_by(Images, &CreationDate)[-1].ImageId' \
        --output text)
    echo "AMI ID: ${AMI_ID}"

    print_step "🖥️  Step 5: EC2インスタンス起動"
    
    # user-dataスクリプト
    USER_DATA=$(cat << 'USERDATA'
#!/bin/bash
exec > >(tee /var/log/user-data.log | logger -t user-data -s 2>/dev/console) 2>&1

echo "🚀 初期化開始"

# システム更新
dnf update -y

# 必要なパッケージをインストール
dnf install -y docker git rsync
systemctl start docker
systemctl enable docker
usermod -aG docker ec2-user

# Docker Composeプラグインインストール（docker compose コマンド用）
mkdir -p /usr/local/lib/docker/cli-plugins
curl -SL "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/lib/docker/cli-plugins/docker-compose
chmod +x /usr/local/lib/docker/cli-plugins/docker-compose

# Docker Buildxプラグインインストール（docker compose build 用）
curl -SL "https://github.com/docker/buildx/releases/download/v0.19.3/buildx-v0.19.3.linux-amd64" -o /usr/local/lib/docker/cli-plugins/docker-buildx
chmod +x /usr/local/lib/docker/cli-plugins/docker-buildx

# ec2-user用にもシンボリックリンク作成
mkdir -p /home/ec2-user/.docker/cli-plugins
ln -sf /usr/local/lib/docker/cli-plugins/docker-compose /home/ec2-user/.docker/cli-plugins/docker-compose
ln -sf /usr/local/lib/docker/cli-plugins/docker-buildx /home/ec2-user/.docker/cli-plugins/docker-buildx
chown -R ec2-user:ec2-user /home/ec2-user/.docker

# スワップファイル作成
dd if=/dev/zero of=/swapfile bs=1M count=1024
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile swap swap defaults 0 0' >> /etc/fstab

# ngrokインストール（HTTPS用）
curl -O https://bin.equinox.io/c/bNyj1mQVY4c/ngrok-v3-stable-linux-amd64.tgz
tar xvzf ngrok-v3-stable-linux-amd64.tgz
mv ngrok /usr/local/bin/
rm ngrok-v3-stable-linux-amd64.tgz

# アプリケーションディレクトリ作成
mkdir -p /home/ec2-user/umamonearch/backend
chown -R ec2-user:ec2-user /home/ec2-user/umamonearch

# 準備完了フラグ
touch /home/ec2-user/.setup_complete

echo "✅ 初期化完了"
USERDATA
)

    # 既存インスタンス確認
    EXISTING_INSTANCE=$(aws ec2 describe-instances \
        --filters "Name=tag:Name,Values=${PROJECT_NAME}-server" "Name=instance-state-name,Values=running,pending" \
        --region "${REGION}" \
        --query 'Reservations[0].Instances[0].InstanceId' \
        --output text 2>/dev/null || echo "None")
    
    if [ "$EXISTING_INSTANCE" != "None" ] && [ -n "$EXISTING_INSTANCE" ]; then
        echo "既存のインスタンスを使用: ${EXISTING_INSTANCE}"
        INSTANCE_ID="${EXISTING_INSTANCE}"
    else
        echo "新しいインスタンスを起動中..."
        INSTANCE_ID=$(aws ec2 run-instances \
            --image-id "${AMI_ID}" \
            --instance-type "${INSTANCE_TYPE}" \
            --key-name "${KEY_NAME}" \
            --security-group-ids "${SG_ID}" \
            --subnet-id "${SUBNET_ID}" \
            --associate-public-ip-address \
            --user-data "${USER_DATA}" \
            --tag-specifications "ResourceType=instance,Tags=[{Key=Name,Value=${PROJECT_NAME}-server}]" \
            --region "${REGION}" \
            --query 'Instances[0].InstanceId' \
            --output text)
        echo "✅ インスタンス起動: ${INSTANCE_ID}"
    fi

    print_step "⏳ Step 6: インスタンス起動待ち"
    
    echo "インスタンスの起動を待っています..."
    aws ec2 wait instance-running --instance-ids "${INSTANCE_ID}" --region "${REGION}"
    
    PUBLIC_IP=$(aws ec2 describe-instances \
        --instance-ids "${INSTANCE_ID}" \
        --region "${REGION}" \
        --query 'Reservations[0].Instances[0].PublicIpAddress' \
        --output text)
    
    echo "✅ インスタンス起動完了！"
    echo "Public IP: ${PUBLIC_IP}"
    
    # 接続情報を保存
    cat > "${SCRIPT_DIR}/instance-info.txt" << EOF
INSTANCE_ID=${INSTANCE_ID}
PUBLIC_IP=${PUBLIC_IP}
KEY_FILE=${KEY_FILE}
REGION=${REGION}
EOF
}

# =============================================================================
# アプリケーションデプロイ
# =============================================================================
deploy_app() {
    print_step "⏳ Step 7: EC2初期化完了待ち"
    
    echo "EC2の初期化完了を待っています（約2-3分）..."
    for i in {1..60}; do
        if ssh -i "${KEY_FILE}" -o StrictHostKeyChecking=no -o ConnectTimeout=5 -o BatchMode=yes ec2-user@${PUBLIC_IP} "test -f /home/ec2-user/.setup_complete" 2>/dev/null; then
            echo ""
            echo "✅ EC2の初期化が完了しました"
            break
        fi
        if [ $i -eq 60 ]; then
            echo ""
            echo -e "${RED}❌ タイムアウト: EC2の初期化が完了していません${NC}"
            exit 1
        fi
        echo -n "."
        sleep 5
    done

    print_step "🔐 Step 8: 環境変数設定"
    
    ssh -i "${KEY_FILE}" -o StrictHostKeyChecking=no -o BatchMode=yes ec2-user@${PUBLIC_IP} << ENVSSH
mkdir -p ~/umamonearch/backend

# バックエンド用.env
cat > ~/umamonearch/backend/.env << 'EOF'
GOOGLE_PLACES_API_KEY=${GOOGLE_PLACES_API_KEY}
GEMINI_API_KEY=${GEMINI_API_KEY}
YOUTUBE_API_KEY=${YOUTUBE_API_KEY}
EOF

# docker-compose用.env（ngrok等）
cat > ~/umamonearch/.env << 'EOF'
NGROK_AUTHTOKEN=${NGROK_AUTHTOKEN}
EOF

echo "✅ 環境変数ファイル作成完了"
ENVSSH

    print_step "📤 Step 9: ファイルアップロード"
    
    rsync -avz --progress \
        --exclude '.git' \
        --exclude 'node_modules' \
        --exclude '.next' \
        --exclude 'vendor' \
        --exclude '*.log' \
        --exclude 'credentials' \
        --exclude 'sandbox' \
        --exclude 'sandbox2' \
        --exclude 'terraform' \
        --exclude 'scripts/aws/keys' \
        --exclude 'scripts/aws/instance-info.txt' \
        -e "ssh -i ${KEY_FILE} -o StrictHostKeyChecking=no -o BatchMode=yes" \
        "${PROJECT_ROOT}/" "ec2-user@${PUBLIC_IP}:~/umamonearch/"

    print_step "🐳 Step 10: Dockerコンテナ起動"
    
    ssh -i "${KEY_FILE}" -o StrictHostKeyChecking=no -o BatchMode=yes ec2-user@${PUBLIC_IP} << 'DOCKERSSH'
cd ~/umamonearch

# 既存コンテナを停止
docker compose -f docker-compose.prod.yml down 2>/dev/null || true

# コンテナをビルドして起動
docker compose -f docker-compose.prod.yml up -d --build

echo ""
echo "📊 コンテナの状態:"
docker compose -f docker-compose.prod.yml ps
DOCKERSSH

    print_step "🗄️  Step 11: データベース初期化"
    
    echo "PostgreSQLの起動を待っています..."
    for i in {1..30}; do
        if ssh -i "${KEY_FILE}" -o StrictHostKeyChecking=no -o BatchMode=yes ec2-user@${PUBLIC_IP} \
            "docker compose -f ~/umamonearch/docker-compose.prod.yml exec -T postgres pg_isready -U umamonearch" 2>/dev/null; then
            echo ""
            echo "✅ PostgreSQLが起動しました"
            break
        fi
        if [ $i -eq 30 ]; then
            echo ""
            echo -e "${YELLOW}⚠️  PostgreSQLの起動確認がタイムアウトしました${NC}"
        fi
        echo -n "."
        sleep 2
    done
    
    echo "データベーススキーマを初期化中..."
    ssh -i "${KEY_FILE}" -o StrictHostKeyChecking=no -o BatchMode=yes ec2-user@${PUBLIC_IP} \
        "docker compose -f ~/umamonearch/docker-compose.prod.yml exec -T postgres psql -U umamonearch -d umamonearch < ~/umamonearch/backend/db/init.sql" 2>/dev/null
    echo "✅ データベース初期化完了"

    print_step "✅ デプロイ完了！"
    echo ""
    echo -e "🌐 アプリURL: ${GREEN}http://${PUBLIC_IP}${NC}"
    echo ""
    echo "📝 SSH接続:"
    echo "   ssh -i ${KEY_FILE} ec2-user@${PUBLIC_IP}"
    echo ""
    echo "📝 ログ確認:"
    echo "   ssh -i ${KEY_FILE} ec2-user@${PUBLIC_IP} 'cd ~/umamonearch && docker compose -f docker-compose.prod.yml logs -f'"
    echo ""
    echo -e "${GREEN}📱 スマホ用HTTPS URL（自動起動）:${NC}"
    echo "   ブラウザで http://${PUBLIC_IP}:4040 を開いてngrok URLを確認"
    echo "   または: curl -s http://${PUBLIC_IP}:4040/api/tunnels | grep -o 'https://[^\"]*'"
}

# =============================================================================
# リソース削除
# =============================================================================
destroy() {
    print_step "🗑️  リソース削除"
    
    echo -e "${YELLOW}⚠️  警告: この操作は取り消せません！${NC}"
    read -p "本当に削除しますか？ (yes/no): " confirm
    
    if [ "$confirm" != "yes" ]; then
        echo "キャンセルしました"
        exit 0
    fi
    
    # インスタンス削除
    INSTANCE_ID=$(aws ec2 describe-instances \
        --filters "Name=tag:Name,Values=${PROJECT_NAME}-server" "Name=instance-state-name,Values=running,pending,stopped" \
        --region "${REGION}" \
        --query 'Reservations[0].Instances[0].InstanceId' \
        --output text 2>/dev/null || echo "None")
    
    if [ "$INSTANCE_ID" != "None" ] && [ -n "$INSTANCE_ID" ]; then
        echo "EC2インスタンスを終了中: ${INSTANCE_ID}"
        aws ec2 terminate-instances --instance-ids "${INSTANCE_ID}" --region "${REGION}" > /dev/null
        echo "インスタンスの終了を待っています..."
        aws ec2 wait instance-terminated --instance-ids "${INSTANCE_ID}" --region "${REGION}"
        echo "✅ インスタンス終了完了"
    fi
    
    # セキュリティグループ削除
    SG_ID=$(aws ec2 describe-security-groups \
        --filters "Name=group-name,Values=${SG_NAME}" \
        --region "${REGION}" \
        --query 'SecurityGroups[0].GroupId' \
        --output text 2>/dev/null || echo "None")
    
    if [ "$SG_ID" != "None" ] && [ -n "$SG_ID" ]; then
        echo "セキュリティグループを削除中: ${SG_ID}"
        aws ec2 delete-security-group --group-id "${SG_ID}" --region "${REGION}" 2>/dev/null || true
        echo "✅ セキュリティグループ削除完了"
    fi
    
    # キーペア削除
    if aws ec2 describe-key-pairs --key-names "${KEY_NAME}" --region "${REGION}" 2>/dev/null; then
        echo "キーペアを削除中: ${KEY_NAME}"
        aws ec2 delete-key-pair --key-name "${KEY_NAME}" --region "${REGION}"
        echo "✅ キーペア削除完了"
    fi
    
    # ローカルファイル削除
    rm -rf "${SCRIPT_DIR}/keys"
    rm -f "${SCRIPT_DIR}/instance-info.txt"
    
    print_step "✅ すべてのリソースを削除しました"
}

# =============================================================================
# メイン処理
# =============================================================================
main() {
    case "${1:-deploy}" in
        deploy|"")
            check_prerequisites
            setup_ec2
            deploy_app
            ;;
        destroy)
            destroy
            ;;
        *)
            echo "使用方法: $0 [deploy|destroy]"
            echo ""
            echo "  deploy  - EC2作成 + アプリデプロイ（デフォルト）"
            echo "  destroy - リソース削除"
            exit 1
            ;;
    esac
}

main "$@"
