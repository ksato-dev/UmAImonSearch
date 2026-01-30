# うまいもんサーチ データベース設計書

## 概要

本ドキュメントでは、うまいもんサーチの履歴・分析機能で使用するPostgreSQLデータベースの設計について説明します。

## ER図

```mermaid
erDiagram
    users ||--o{ search_histories : "1人のユーザーは複数の検索履歴を持つ"
    users ||--o| user_preferences : "1人のユーザーは1つの嗜好分析を持つ"
    search_histories ||--o{ search_result_places : "1つの検索履歴は複数の店舗結果を持つ"

    users {
        uuid id PK "ユーザーID（主キー）"
        varchar(255) email UK "メールアドレス（ユニーク）"
        varchar(255) name "表示名"
        timestamptz created_at "作成日時"
        timestamptz updated_at "更新日時"
    }

    search_histories {
        uuid id PK "検索履歴ID（主キー）"
        uuid user_id FK "ユーザーID（外部キー）"
        text[] mood_path "選択したワードパス"
        text[] freewords "追加フリーワード"
        double_precision location_lat "検索時の緯度"
        double_precision location_lng "検索時の経度"
        varchar(500) address "検索時の住所"
        integer result_count "結果の店舗数"
        timestamptz created_at "検索日時"
    }

    search_result_places {
        uuid id PK "結果ID（主キー）"
        uuid search_history_id FK "検索履歴ID（外部キー）"
        varchar(255) place_id "Google Places ID"
        varchar(500) place_name "店舗名"
        varchar(500) place_address "住所"
        double_precision place_rating "評価"
        integer place_review_count "レビュー数"
        varchar(100) place_type "店舗タイプ"
        double_precision place_lat "緯度"
        double_precision place_lng "経度"
        text ai_reason "AIが提案した理由"
        integer ai_confidence "AI自信度（0-100）"
        integer rank_order "表示順序"
        timestamptz created_at "作成日時"
    }

    user_preferences {
        uuid id PK "嗜好ID（主キー）"
        uuid user_id FK,UK "ユーザーID（外部キー、ユニーク）"
        integer analysis_count "分析に使用した履歴数"
        text preference_summary "嗜好サマリー（AI生成）"
        text[] favorite_cuisines "好きな料理ジャンル"
        text[] favorite_moods "よく選ぶ気分"
        double_precision average_rating_preference "好みの評価帯"
        jsonb search_time_patterns "検索時間帯パターン"
        jsonb location_patterns "よく検索するエリア"
        timestamptz last_analyzed_at "最終分析日時"
        timestamptz created_at "作成日時"
        timestamptz updated_at "更新日時"
    }
```

## テーブル詳細

### 1. users（ユーザーテーブル）

ユーザー情報を管理するテーブルです。現在はゲストユーザー（ID固定）で運用していますが、将来的なログイン機能実装に備えた設計となっています。

| カラム名 | データ型 | 制約 | 説明 |
|---------|---------|------|------|
| id | UUID | PRIMARY KEY | ユーザーID（自動生成） |
| email | VARCHAR(255) | UNIQUE | メールアドレス |
| name | VARCHAR(255) | - | ユーザー表示名 |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | アカウント作成日時 |
| updated_at | TIMESTAMPTZ | DEFAULT NOW() | 最終更新日時（自動更新） |

**デフォルトユーザー:**
- ID: `00000000-0000-0000-0000-000000000001`
- 名前: ゲストユーザー
- ログイン機能実装前の暫定利用

---

### 2. search_histories（検索履歴テーブル）

ユーザーが実行した検索の履歴を保存します。

| カラム名 | データ型 | 制約 | 説明 |
|---------|---------|------|------|
| id | UUID | PRIMARY KEY | 検索履歴ID（自動生成） |
| user_id | UUID | FOREIGN KEY → users(id), ON DELETE CASCADE | ユーザーID |
| mood_path | TEXT[] | NOT NULL | 選択したワードパス（配列） |
| freewords | TEXT[] | DEFAULT '{}' | 追加されたフリーワード（配列） |
| location_lat | DOUBLE PRECISION | - | 検索時の緯度 |
| location_lng | DOUBLE PRECISION | - | 検索時の経度 |
| address | VARCHAR(500) | - | 検索時の住所・エリア名 |
| result_count | INTEGER | DEFAULT 0 | 検索結果の店舗数 |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | 検索実行日時 |

**例：mood_path の格納形式**
```sql
-- PostgreSQL配列形式
'{がっつり,熱々,ラーメン}'
```

---

### 3. search_result_places（検索結果店舗テーブル）

各検索でおすすめされた店舗の詳細情報を保存します。

| カラム名 | データ型 | 制約 | 説明 |
|---------|---------|------|------|
| id | UUID | PRIMARY KEY | 結果ID（自動生成） |
| search_history_id | UUID | FOREIGN KEY → search_histories(id), ON DELETE CASCADE | 検索履歴ID |
| place_id | VARCHAR(255) | NOT NULL | Google Places ID |
| place_name | VARCHAR(500) | NOT NULL | 店舗名 |
| place_address | VARCHAR(500) | - | 住所 |
| place_rating | DOUBLE PRECISION | - | Google評価（1.0-5.0） |
| place_review_count | INTEGER | - | レビュー数 |
| place_type | VARCHAR(100) | - | 店舗タイプ（restaurant, cafe等） |
| place_lat | DOUBLE PRECISION | - | 緯度 |
| place_lng | DOUBLE PRECISION | - | 経度 |
| ai_reason | TEXT | - | AIがおすすめした理由 |
| ai_confidence | INTEGER | - | AI自信度（0-100） |
| rank_order | INTEGER | NOT NULL | 表示順序（1から開始） |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | 作成日時 |

---

### 4. user_preferences（ユーザー嗜好テーブル）

AIによる履歴分析結果を保存します。ユーザーごとに1レコードのみ存在します（UPSERT方式）。

| カラム名 | データ型 | 制約 | 説明 |
|---------|---------|------|------|
| id | UUID | PRIMARY KEY | 嗜好ID（自動生成） |
| user_id | UUID | FOREIGN KEY → users(id), UNIQUE, ON DELETE CASCADE | ユーザーID |
| analysis_count | INTEGER | DEFAULT 0 | 分析に使用した履歴件数 |
| preference_summary | TEXT | - | 嗜好の総括（AI生成テキスト） |
| favorite_cuisines | TEXT[] | - | 好きな料理ジャンル（配列） |
| favorite_moods | TEXT[] | - | よく選ぶ気分・シチュエーション（配列） |
| average_rating_preference | DOUBLE PRECISION | - | 好みの評価帯 |
| search_time_patterns | JSONB | - | 検索時間帯のパターン |
| location_patterns | JSONB | - | よく検索するエリアのパターン |
| last_analyzed_at | TIMESTAMPTZ | - | 最終分析日時 |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | 作成日時 |
| updated_at | TIMESTAMPTZ | DEFAULT NOW() | 更新日時（自動更新） |

**例：preference_summary**
```
このユーザーはがっつり系の料理を好み、特にラーメンや焼肉を頻繁に検索しています。
週末の夜に検索する傾向があり、評価4.0以上の店舗を好む傾向があります。
```

---

## リレーションシップ

### 1対多（One-to-Many）

- **users → search_histories**
  - 1人のユーザーは複数の検索履歴を持つことができる
  - ユーザー削除時は検索履歴も連動削除（CASCADE）

- **search_histories → search_result_places**
  - 1つの検索履歴は複数の店舗結果を持つ
  - 検索履歴削除時は店舗結果も連動削除（CASCADE）

### 1対1（One-to-One）

- **users → user_preferences**
  - 1人のユーザーは1つの嗜好分析結果のみ持つ
  - user_id に UNIQUE 制約
  - ユーザー削除時は嗜好データも連動削除（CASCADE）

---

## インデックス

パフォーマンス向上のため、以下のインデックスを作成しています：

```sql
-- 検索履歴のユーザーID検索を高速化
CREATE INDEX idx_search_histories_user_id ON search_histories(user_id);

-- 検索履歴の日時ソートを高速化（新しい順）
CREATE INDEX idx_search_histories_created_at ON search_histories(created_at DESC);

-- 店舗結果の履歴ID検索を高速化
CREATE INDEX idx_search_result_places_history_id ON search_result_places(search_history_id);

-- 嗜好データのユーザーID検索を高速化
CREATE INDEX idx_user_preferences_user_id ON user_preferences(user_id);
```

---

## 将来の拡張予定

### 認証機能追加時

```sql
ALTER TABLE users ADD COLUMN password_hash VARCHAR(255);
ALTER TABLE users ADD COLUMN provider VARCHAR(50); -- 'email', 'google', 'line' など
ALTER TABLE users ADD COLUMN provider_id VARCHAR(255);
```

### お気に入り機能追加時

```sql
CREATE TABLE user_favorites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    place_id VARCHAR(255) NOT NULL,
    place_name VARCHAR(500) NOT NULL,
    note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, place_id)
);
```

---

## 初期化スクリプト

データベースの初期化は `backend/db/init.sql` で行われます。
Docker Compose起動時に自動的に実行されます。

```bash
# 初回起動（データベース初期化含む）
docker-compose up --build

# データベースをリセットする場合
docker-compose down -v  # ボリュームも削除
docker-compose up --build
```

---

## 接続情報

| 項目 | 値 |
|------|-----|
| ホスト | localhost (Docker外部) / postgres (Docker内部) |
| ポート | 5432 |
| データベース名 | umamonearch |
| ユーザー名 | umamonearch |
| パスワード | umamonearch_pass |
| 接続URL | `postgres://umamonearch:umamonearch_pass@postgres:5432/umamonearch?sslmode=disable` |

