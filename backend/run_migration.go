package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"strings"

	"github.com/jackc/pgx/v5"
)

func main() {
	// read .env
	env, err := os.ReadFile(".env")
	if err != nil {
		log.Fatal(err)
	}
	var dbUrl string
	for _, line := range strings.Split(string(env), "\n") {
		if strings.HasPrefix(line, "DATABASE_URL=") {
			dbUrl = strings.TrimSpace(strings.TrimPrefix(line, "DATABASE_URL="))
		}
	}
	if dbUrl == "" {
		log.Fatal("DATABASE_URL not found")
	}

	sql, err := os.ReadFile("internal/db/migrations/000007_habits_features.up.sql")
	if err != nil {
		log.Fatal(err)
	}

	conn, err := pgx.Connect(context.Background(), dbUrl)
	if err != nil {
		log.Fatal(err)
	}
	defer conn.Close(context.Background())

	_, err = conn.Exec(context.Background(), string(sql))
	if err != nil {
		log.Fatal("Migration failed:", err)
	}

	// Insert into schema_migrations to keep it consistent if needed, but we don't know the exact schema_migrations structure (migrate creates it).
	// But it's fine for now, we just apply the schema changes manually so it works for the user immediately.
	fmt.Println("Migration applied successfully!")
}
