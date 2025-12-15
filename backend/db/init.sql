-- うまいもんサーチ データベース初期化スクリプト

-- ユーザーテーブル（将来のログイン機能用）
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE,
    name VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- デフォルトユーザー（ログイン機能実装前の暫定利用）
INSERT INTO users (id, email, name) 
VALUES ('00000000-0000-0000-0000-000000000001', 'guest@example.com', 'ゲストユーザー')
ON CONFLICT (id) DO NOTHING;

-- 検索履歴テーブル
CREATE TABLE IF NOT EXISTS search_histories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mood_path TEXT[] NOT NULL,                    -- 選択したワードパス（配列）
    freewords TEXT[] DEFAULT '{}',                -- 追加されたフリーワード（配列）
    location_lat DOUBLE PRECISION,                -- 検索時の緯度
    location_lng DOUBLE PRECISION,                -- 検索時の経度
    address VARCHAR(500),                         -- 検索時の住所
    result_count INTEGER DEFAULT 0,               -- 結果の店舗数
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 検索結果の店舗詳細テーブル
CREATE TABLE IF NOT EXISTS search_result_places (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    search_history_id UUID NOT NULL REFERENCES search_histories(id) ON DELETE CASCADE,
    place_id VARCHAR(255) NOT NULL,               -- Google Places ID
    place_name VARCHAR(500) NOT NULL,             -- 店舗名
    place_address VARCHAR(500),                   -- 住所
    place_rating DOUBLE PRECISION,                -- 評価
    place_review_count INTEGER,                   -- レビュー数
    place_type VARCHAR(100),                      -- 店舗タイプ
    place_lat DOUBLE PRECISION,                   -- 緯度
    place_lng DOUBLE PRECISION,                   -- 経度
    ai_reason TEXT,                               -- AIが提案した理由
    ai_confidence INTEGER,                        -- AIの自信度
    rank_order INTEGER NOT NULL,                  -- 表示順序
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ユーザーの嗜好分析テーブル
CREATE TABLE IF NOT EXISTS user_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE UNIQUE,
    analysis_count INTEGER DEFAULT 0,             -- 分析に使用した履歴数
    preference_summary TEXT,                      -- 嗜好サマリー（AI生成）
    favorite_cuisines TEXT[],                     -- 好きな料理ジャンル
    favorite_moods TEXT[],                        -- よく選ぶ気分・シチュエーション
    taste_scores JSONB,                           -- 味覚スコア（レーダーチャート用）
    insights TEXT[],                              -- 分析インサイト
    recommendations TEXT[],                       -- おすすめポイント
    average_rating_preference DOUBLE PRECISION,   -- 好みの評価帯
    search_time_patterns JSONB,                   -- 検索時間帯パターン
    location_patterns JSONB,                      -- よく検索するエリア
    last_analyzed_at TIMESTAMP WITH TIME ZONE,    -- 最終分析日時
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 既存テーブルへのカラム追加（マイグレーション用）
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_preferences' AND column_name = 'taste_scores') THEN
        ALTER TABLE user_preferences ADD COLUMN taste_scores JSONB;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_preferences' AND column_name = 'insights') THEN
        ALTER TABLE user_preferences ADD COLUMN insights TEXT[];
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_preferences' AND column_name = 'recommendations') THEN
        ALTER TABLE user_preferences ADD COLUMN recommendations TEXT[];
    END IF;
END $$;

-- インデックス作成
CREATE INDEX IF NOT EXISTS idx_search_histories_user_id ON search_histories(user_id);
CREATE INDEX IF NOT EXISTS idx_search_histories_created_at ON search_histories(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_search_result_places_history_id ON search_result_places(search_history_id);
CREATE INDEX IF NOT EXISTS idx_user_preferences_user_id ON user_preferences(user_id);

-- 更新日時自動更新用の関数
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- トリガー設定
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_user_preferences_updated_at ON user_preferences;
CREATE TRIGGER update_user_preferences_updated_at
    BEFORE UPDATE ON user_preferences
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

