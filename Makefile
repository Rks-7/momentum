.PHONY: dev dev-backend dev-frontend test build

dev:
	./dev.sh

dev-backend:
	cd backend && go run ./cmd/server

dev-frontend:
	cd frontend && npm run dev

test:
	cd backend && go test ./...
	cd frontend && npm run test

build:
	cd backend && go build -o /tmp/momentum-server ./cmd/server && rm -f /tmp/momentum-server
	cd frontend && npm run build
