#!/bin/bash
# =============================================================================
# Terraform + アプリデプロイ 統合スクリプト
# 
# 使用方法:
#   ./deploy.sh          - インフラ構築 + アプリデプロイ
#   ./deploy.sh infra    - インフラ構築のみ
#   ./deploy.sh app      - アプリデプロイのみ
#   ./deploy.sh destroy  - インフラ削除
# =============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

# 色付き出力
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

print_step() {
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${GREEN}$1${NC}"
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

# Terraform/OpenTofuがインストールされているか確認
check_terraform() {
    # OpenTofuを優先、なければTerraformを使用
    if command -v tofu &> /dev/null; then
        TF_CMD="tofu"
    elif command -v terraform &> /dev/null; then
        TF_CMD="terraform"
    else
        print_error "TerraformまたはOpenTofuがインストールされていません"
        echo ""
        echo "インストール方法:"
        echo "  Mac:   brew install opentofu"
        echo "  Linux: https://opentofu.org/docs/intro/install/"
        exit 1
    fi
    echo "使用コマンド: ${TF_CMD}"
}

# インフラ構築
deploy_infra() {
    print_step "🏗️  インフラを構築中..."
    
    cd "${SCRIPT_DIR}"
    
    # キーディレクトリ作成
    mkdir -p keys
    
    # Terraform/OpenTofu初期化
    echo "📦 初期化中..."
    $TF_CMD init
    
    # プラン確認
    echo ""
    echo "📋 実行プラン:"
    $TF_CMD plan
    
    echo ""
    read -p "この内容で実行しますか？ (yes/no): " confirm
    if [ "$confirm" != "yes" ]; then
        echo "キャンセルしました"
        exit 0
    fi
    
    # 適用
    echo ""
    echo "🚀 インフラを構築中..."
    $TF_CMD apply -auto-approve
    
    # 出力を表示
    echo ""
    print_step "✅ インフラ構築完了！"
    $TF_CMD output
    
    # EC2の初期化完了を待つ
    echo ""
    echo "⏳ EC2の初期化完了を待っています（約2-3分）..."
    
    PUBLIC_IP=$($TF_CMD output -raw public_ip)
    KEY_PATH="${SCRIPT_DIR}/keys/umamonearch-key.pem"
    
    for i in {1..60}; do
        if ssh -i "${KEY_PATH}" -o StrictHostKeyChecking=no -o ConnectTimeout=5 ec2-user@${PUBLIC_IP} "test -f /home/ec2-user/.setup_complete" 2>/dev/null; then
            echo ""
            echo "✅ EC2の初期化が完了しました！"
            break
        fi
        echo -n "."
        sleep 5
    done
}

# アプリデプロイ
deploy_app() {
    print_step "📦 アプリケーションをデプロイ中..."
    
    cd "${SCRIPT_DIR}"
    
    # Terraform/OpenTofuの出力からIPを取得
    if ! $TF_CMD output public_ip &>/dev/null; then
        print_error "インフラが構築されていません。先に './deploy.sh infra' を実行してください"
        exit 1
    fi
    
    PUBLIC_IP=$($TF_CMD output -raw public_ip)
    KEY_PATH="${SCRIPT_DIR}/keys/umamonearch-key.pem"
    
    echo "📤 ファイルをアップロード中..."
    
    # rsyncでファイルを転送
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
        -e "ssh -i ${KEY_PATH} -o StrictHostKeyChecking=no" \
        "${PROJECT_ROOT}/" "ec2-user@${PUBLIC_IP}:~/umamonearch/"
    
    echo ""
    echo "🐳 Dockerコンテナを起動中..."
    
    ssh -i "${KEY_PATH}" -o StrictHostKeyChecking=no "ec2-user@${PUBLIC_IP}" << 'ENDSSH'
cd ~/umamonearch

# 既存コンテナを停止
docker-compose -f docker-compose.prod.yml down 2>/dev/null || true

# コンテナをビルドして起動
docker-compose -f docker-compose.prod.yml up -d --build

echo ""
echo "📊 コンテナの状態:"
docker-compose -f docker-compose.prod.yml ps
ENDSSH
    
    echo ""
    print_step "✅ デプロイ完了！"
    echo ""
    echo -e "🌐 アプリケーションURL: ${GREEN}http://${PUBLIC_IP}${NC}"
    echo -e "🔌 API URL:            ${GREEN}http://${PUBLIC_IP}:8080${NC}"
    echo ""
    echo "📝 ログ確認:"
    echo "   ssh -i ${KEY_PATH} ec2-user@${PUBLIC_IP}"
    echo "   cd ~/umamonearch && docker-compose -f docker-compose.prod.yml logs -f"
}

# インフラ削除
destroy_infra() {
    print_step "🗑️  インフラを削除中..."
    
    cd "${SCRIPT_DIR}"
    
    print_warning "この操作は取り消せません！"
    read -p "本当に削除しますか？ (yes/no): " confirm
    if [ "$confirm" != "yes" ]; then
        echo "キャンセルしました"
        exit 0
    fi
    
    $TF_CMD destroy -auto-approve
    
    # キーファイルも削除
    rm -rf keys/
    
    print_step "✅ インフラを削除しました"
}

# メイン処理
main() {
    check_terraform
    
    case "${1:-all}" in
        infra)
            deploy_infra
            ;;
        app)
            deploy_app
            ;;
        destroy)
            destroy_infra
            ;;
        all|"")
            deploy_infra
            deploy_app
            ;;
        *)
            echo "使用方法: $0 [infra|app|destroy]"
            echo ""
            echo "  infra   - インフラ構築のみ"
            echo "  app     - アプリデプロイのみ"
            echo "  destroy - インフラ削除"
            echo "  (引数なし) - インフラ構築 + アプリデプロイ"
            exit 1
            ;;
    esac
}

main "$@"
