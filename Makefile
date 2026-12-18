.PHONY: dev-server dev-web build test sqlc release-pi

sqlc:
	sqlc generate

build:
	cd web && npm run build
	CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/facet ./cmd/facet

test:
	cd web && npm run typecheck && npm run lint
	go vet ./...
	go test -v -count=1 ./...

release-pi:
	cd web && npm run build
	mkdir -p dist
	CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -trimpath -ldflags="-s -w" -o dist/facet-linux-arm64 ./cmd/facet
	CGO_ENABLED=0 GOOS=linux GOARCH=arm GOARM=7 go build -trimpath -ldflags="-s -w" -o dist/facet-linux-armv7 ./cmd/facet
	CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o dist/facet-linux-amd64 ./cmd/facet
