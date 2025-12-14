package db

import (
	"database/sql"
	"log"
	"os"
	"time"

	_ "github.com/lib/pq"
)

var DB *sql.DB

// InitDB initializes the database connection
func InitDB() error {
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		log.Println("⚠️ DATABASE_URL が設定されていません。履歴機能は無効です")
		return nil
	}

	var err error
	DB, err = sql.Open("postgres", databaseURL)
	if err != nil {
		return err
	}

	// 接続プールの設定
	DB.SetMaxOpenConns(25)
	DB.SetMaxIdleConns(5)
	DB.SetConnMaxLifetime(5 * time.Minute)

	// 接続テスト
	if err := DB.Ping(); err != nil {
		return err
	}

	log.Println("✅ PostgreSQL に接続しました")
	return nil
}

// Close closes the database connection
func Close() {
	if DB != nil {
		DB.Close()
	}
}

// IsAvailable returns true if the database is available
func IsAvailable() bool {
	return DB != nil
}

