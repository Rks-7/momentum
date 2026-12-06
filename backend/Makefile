# Requires the golang-migrate CLI:
#   go install -tags 'postgres' github.com/golang-migrate/migrate/v4/cmd/migrate@latest
#
# DATABASE_URL should be your Supabase connection string (non-pooled, port
# 5432, is safer for schema changes than the pgbouncer pooling port).

MIGRATIONS_DIR=internal/db/migrations

.PHONY: migrate-up migrate-down migrate-down-1 migrate-version migrate-new run test

test:
	go test ./... -v

MIGRATE_DATABASE_URL := $(or $(DATABASE_URL_UNPOOLED),$(DATABASE_URL))

migrate-up:
	migrate -path $(MIGRATIONS_DIR) -database "$(MIGRATE_DATABASE_URL)" up

migrate-down:
	migrate -path $(MIGRATIONS_DIR) -database "$(MIGRATE_DATABASE_URL)" down

migrate-down-1:
	migrate -path $(MIGRATIONS_DIR) -database "$(MIGRATE_DATABASE_URL)" down 1

migrate-version:
	migrate -path $(MIGRATIONS_DIR) -database "$(MIGRATE_DATABASE_URL)" version

# Usage: make migrate-new name=add_something
migrate-new:
	migrate create -ext sql -dir $(MIGRATIONS_DIR) -seq $(name)

run:
	go run ./cmd/server
