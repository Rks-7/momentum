package db

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/tracelog"
)

// dbLogger acts as a bridge between pgx tracelog and the standard Go logger
type dbLogger struct{}

func (l *dbLogger) Log(ctx context.Context, level tracelog.LogLevel, msg string, data map[string]any) {
	sql, hasSQL := data["sql"]
	args, hasArgs := data["args"]
	duration, hasDuration := data["time"]

	if hasSQL && hasDuration {
		// Log detailed query success/execution time
		log.Printf("[DB SUCCESS] %v | Query: %v | Args: %v", duration.(time.Duration), sql, args)
	} else if level == tracelog.LogLevelError {
		// Log detailed errors
		log.Printf("[DB ERROR] %s | Data: %v", msg, data)
	}
}

// Connect opens a pooled connection to Postgres with tracing enabled.
func Connect(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
	if databaseURL == "" {
		return nil, fmt.Errorf("DATABASE_URL is not set")
	}

	config, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("parse config: %w", err)
	}

	// Attach the query logger
	config.ConnConfig.Tracer = &tracelog.TraceLog{
		Logger:   &dbLogger{},
		LogLevel: tracelog.LogLevelInfo, // Info level logs executed queries
	}

	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		return nil, fmt.Errorf("connect to postgres: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		return nil, fmt.Errorf("ping postgres: %w", err)
	}
	return pool, nil
}
