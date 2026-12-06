package db

import (
	"context"
	"fmt"
	"log"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/tracelog"
)

// dbLogger acts as a bridge between pgx tracelog and the standard Go logger.
type dbLogger struct{}

func (l *dbLogger) Log(ctx context.Context, level tracelog.LogLevel, msg string, data map[string]any) {
	sql, hasSQL := data["sql"]
	duration, hasDuration := data["time"]

	if hasSQL && hasDuration {
		log.Printf("[DB] %v | Query: %v", duration.(time.Duration), sql)
	} else if level == tracelog.LogLevelError {
		log.Printf("[DB ERROR] %s | Data: %v", msg, data)
	}
}

// Connect opens a pooled connection to Postgres.
func Connect(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
	return ConnectWithOptions(ctx, databaseURL, false)
}

// ConnectWithOptions opens a pooled connection to Postgres with optional query tracing.
func ConnectWithOptions(ctx context.Context, databaseURL string, debug bool) (*pgxpool.Pool, error) {
	if databaseURL == "" {
		return nil, fmt.Errorf("DATABASE_URL is not set")
	}

	config, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("parse config: %w", err)
	}

	// PgBouncer transaction-pooling endpoints (e.g. Supabase port 6543) do not
	// support implicit prepared statements across transactions.
	if strings.Contains(databaseURL, ":6543") {
		config.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeExec
	}

	logLevel := tracelog.LogLevelError
	if debug {
		logLevel = tracelog.LogLevelInfo
	}
	config.ConnConfig.Tracer = &tracelog.TraceLog{
		Logger:   &dbLogger{},
		LogLevel: logLevel,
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
