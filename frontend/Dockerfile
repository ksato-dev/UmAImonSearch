# Node.js イメージを使用
FROM node:18-alpine

WORKDIR /app

# package.jsonをコピー
COPY package*.json ./

# 依存関係をインストール
RUN npm install

# アプリケーションのコードをコピー
COPY . .

# ポートを公開
EXPOSE 3000

# 開発モードで起動
CMD ["npm", "run", "dev"]

