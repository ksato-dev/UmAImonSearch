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

-- 保存した店舗テーブル（お気に入り機能）
CREATE TABLE IF NOT EXISTS saved_places (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    place_id VARCHAR(255) NOT NULL,               -- Google Places ID
    place_name VARCHAR(500) NOT NULL,             -- 店舗名
    place_address VARCHAR(500),                   -- 住所
    place_rating DOUBLE PRECISION,                -- 評価
    place_review_count INTEGER,                   -- レビュー数
    place_type VARCHAR(100),                      -- 店舗タイプ
    place_lat DOUBLE PRECISION,                   -- 緯度
    place_lng DOUBLE PRECISION,                   -- 経度
    place_phone VARCHAR(50),                      -- 電話番号
    place_website VARCHAR(500),                   -- ウェブサイト
    place_google_maps_uri VARCHAR(500),           -- GoogleマップURL
    photo_url VARCHAR(1000),                      -- 写真URL（最初の1枚）
    note TEXT,                                    -- ユーザーのメモ
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, place_id)                     -- 同じユーザーで同じ店舗は1つまで
);

-- ユーザーの嗜好分析テーブル（簡素化版）
CREATE TABLE IF NOT EXISTS user_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE UNIQUE,
    analysis_count INTEGER DEFAULT 0,             -- 分析に使用した店舗数
    preference_summary TEXT,                      -- 嗜好サマリー（AI生成）
    favorite_cuisines TEXT[],                     -- 好きな料理ジャンル
    taste_scores JSONB,                           -- 味覚スコア（レーダーチャート用）
    insights TEXT[],                              -- 分析インサイト
    recommendations TEXT[],                       -- おすすめポイント
    last_analyzed_at TIMESTAMP WITH TIME ZONE,    -- 最終分析日時
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- エリアマスターテーブル
CREATE TABLE IF NOT EXISTS areas (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    region VARCHAR(100) NOT NULL,           -- 地域グループ（東京23区、神奈川など）
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- エリア詳細マスターテーブル
CREATE TABLE IF NOT EXISTS area_details (
    id SERIAL PRIMARY KEY,
    area_id INTEGER NOT NULL REFERENCES areas(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- エリア初期データ投入
INSERT INTO areas (name, region, sort_order) VALUES
    -- 東京23区
    ('渋谷', '東京23区', 1),
    ('新宿', '東京23区', 2),
    ('池袋', '東京23区', 3),
    ('銀座', '東京23区', 4),
    ('東京駅周辺', '東京23区', 5),
    ('品川', '東京23区', 6),
    ('上野', '東京23区', 7),
    ('秋葉原', '東京23区', 8),
    ('六本木', '東京23区', 9),
    ('恵比寿', '東京23区', 10),
    ('中目黒', '東京23区', 11),
    ('下北沢', '東京23区', 12),
    ('浅草', '東京23区', 13),
    -- 東京その他
    ('吉祥寺', '東京その他', 14),
    ('立川', '東京その他', 15),
    ('町田', '東京その他', 16),
    ('八王子', '東京その他', 17),
    -- 神奈川
    ('横浜', '神奈川', 18),
    ('川崎', '神奈川', 19),
    ('鎌倉', '神奈川', 20),
    -- 埼玉
    ('大宮', '埼玉', 21),
    ('浦和', '埼玉', 22),
    ('川越', '埼玉', 23),
    -- 千葉
    ('千葉', '千葉', 24),
    ('船橋', '千葉', 25),
    ('柏', '千葉', 26)
ON CONFLICT DO NOTHING;

-- エリア詳細初期データ投入
INSERT INTO area_details (area_id, name, sort_order)
SELECT a.id, d.name, d.sort_order
FROM areas a
CROSS JOIN (VALUES
    -- 渋谷
    ('渋谷', '道玄坂', 1), ('渋谷', 'センター街', 2), ('渋谷', '宮益坂', 3),
    ('渋谷', '神南', 4), ('渋谷', '桜丘', 5), ('渋谷', '円山町', 6), ('渋谷', '松濤', 7),
    -- 新宿
    ('新宿', '歌舞伎町', 1), ('新宿', '西新宿', 2), ('新宿', '新宿三丁目', 3),
    ('新宿', '新宿御苑', 4), ('新宿', '高田馬場', 5), ('新宿', '大久保', 6),
    -- 池袋
    ('池袋', '東口', 1), ('池袋', '西口', 2), ('池袋', 'サンシャイン通り', 3),
    ('池袋', '南池袋', 4), ('池袋', '北池袋', 5),
    -- 銀座
    ('銀座', '銀座一丁目', 1), ('銀座', '銀座四丁目', 2), ('銀座', '有楽町', 3),
    ('銀座', '新橋', 4), ('銀座', '築地', 5),
    -- 東京駅周辺
    ('東京駅周辺', '丸の内', 1), ('東京駅周辺', '八重洲', 2), ('東京駅周辺', '日本橋', 3),
    ('東京駅周辺', '大手町', 4), ('東京駅周辺', '京橋', 5),
    -- 品川
    ('品川', '港南', 1), ('品川', '高輪', 2), ('品川', '大崎', 3),
    ('品川', '五反田', 4), ('品川', '目黒', 5),
    -- 上野
    ('上野', '御徒町', 1), ('上野', 'アメ横', 2), ('上野', '湯島', 3),
    ('上野', '本郷', 4), ('上野', '根津', 5),
    -- 秋葉原
    ('秋葉原', '電気街', 1), ('秋葉原', '末広町', 2), ('秋葉原', '神田', 3),
    ('秋葉原', '御茶ノ水', 4), ('秋葉原', '岩本町', 5),
    -- 六本木
    ('六本木', '六本木ヒルズ', 1), ('六本木', 'ミッドタウン', 2), ('六本木', '麻布十番', 3),
    ('六本木', '赤坂', 4), ('六本木', '乃木坂', 5),
    -- 恵比寿
    ('恵比寿', '恵比寿ガーデンプレイス', 1), ('恵比寿', '代官山', 2),
    ('恵比寿', '広尾', 3), ('恵比寿', '白金', 4),
    -- 中目黒
    ('中目黒', '目黒川沿い', 1), ('中目黒', '祐天寺', 2),
    ('中目黒', '学芸大学', 3), ('中目黒', '都立大学', 4),
    -- 下北沢
    ('下北沢', '本多劇場周辺', 1), ('下北沢', '南口', 2),
    ('下北沢', '北口', 3), ('下北沢', '代田', 4),
    -- 浅草
    ('浅草', '雷門', 1), ('浅草', '仲見世', 2), ('浅草', '田原町', 3),
    ('浅草', '蔵前', 4), ('浅草', '両国', 5),
    -- 吉祥寺
    ('吉祥寺', 'サンロード', 1), ('吉祥寺', '井の頭公園', 2),
    ('吉祥寺', 'ハモニカ横丁', 3), ('吉祥寺', '東急裏', 4),
    -- 立川
    ('立川', '北口', 1), ('立川', '南口', 2), ('立川', 'グランデュオ周辺', 3),
    -- 町田
    ('町田', '小田急線側', 1), ('町田', 'JR側', 2), ('町田', '原町田', 3),
    -- 八王子
    ('八王子', '駅周辺', 1), ('八王子', '南大沢', 2), ('八王子', '高尾', 3),
    -- 横浜
    ('横浜', 'みなとみらい', 1), ('横浜', '中華街', 2), ('横浜', '関内', 3),
    ('横浜', '元町', 4), ('横浜', '桜木町', 5), ('横浜', '横浜駅周辺', 6),
    -- 川崎
    ('川崎', '川崎駅周辺', 1), ('川崎', 'ラゾーナ', 2),
    ('川崎', '武蔵小杉', 3), ('川崎', '溝の口', 4),
    -- 鎌倉
    ('鎌倉', '鎌倉駅周辺', 1), ('鎌倉', '小町通り', 2),
    ('鎌倉', '由比ヶ浜', 3), ('鎌倉', '長谷', 4),
    -- 大宮
    ('大宮', '東口', 1), ('大宮', '西口', 2), ('大宮', '氷川参道', 3),
    -- 浦和
    ('浦和', '駅周辺', 1), ('浦和', '北浦和', 2), ('浦和', '南浦和', 3),
    -- 川越
    ('川越', '蔵造りの街並み', 1), ('川越', '駅周辺', 2), ('川越', '本川越', 3),
    -- 千葉
    ('千葉', '駅周辺', 1), ('千葉', '幕張', 2), ('千葉', '稲毛', 3),
    -- 船橋
    ('船橋', '駅周辺', 1), ('船橋', '西船橋', 2), ('船橋', '津田沼', 3),
    -- 柏
    ('柏', '駅周辺', 1), ('柏', '柏の葉', 2), ('柏', '南柏', 3)
) AS d(area_name, name, sort_order)
WHERE a.name = d.area_name
ON CONFLICT DO NOTHING;

-- 検索履歴テーブル
CREATE TABLE IF NOT EXISTS search_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mood_path TEXT[],                           -- 気分パス（例: ["日本食", "麺類", "ラーメン"]）
    freewords TEXT[],                           -- フリーワード
    ai_search_query VARCHAR(500),               -- AIが生成した検索クエリ
    search_address VARCHAR(500),                -- 検索した住所
    search_lat DOUBLE PRECISION,                -- 検索位置の緯度
    search_lng DOUBLE PRECISION,                -- 検索位置の経度
    result_count INTEGER,                       -- 検索結果数
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- カスタムジャンルテーブル
CREATE TABLE IF NOT EXISTS custom_genres (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,                 -- ジャンル名
    emoji VARCHAR(10),                          -- 絵文字
    color VARCHAR(20),                          -- カラーコード
    sort_order INTEGER DEFAULT 0,               -- 並び順
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, name)                       -- 同じユーザーで同じジャンル名は1つまで
);

-- インデックス作成
CREATE INDEX IF NOT EXISTS idx_saved_places_user_id ON saved_places(user_id);
CREATE INDEX IF NOT EXISTS idx_saved_places_place_id ON saved_places(place_id);
CREATE INDEX IF NOT EXISTS idx_saved_places_created_at ON saved_places(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_preferences_user_id ON user_preferences(user_id);
CREATE INDEX IF NOT EXISTS idx_areas_region ON areas(region);
CREATE INDEX IF NOT EXISTS idx_area_details_area_id ON area_details(area_id);
CREATE INDEX IF NOT EXISTS idx_search_history_user_id ON search_history(user_id);
CREATE INDEX IF NOT EXISTS idx_search_history_created_at ON search_history(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_custom_genres_user_id ON custom_genres(user_id);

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
