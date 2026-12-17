# Stage 1: Build static Go binary
FROM golang:1.26-alpine AS builder
WORKDIR /app

RUN apk add --no-cache ca-certificates tzdata

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /server ./cmd/server

# Stage 2: Minimal runtime image
FROM alpine:3.21
WORKDIR /app

RUN apk add --no-cache ca-certificates tzdata
COPY --from=builder /server ./server

ENV PORT=8080
ENV ENV=production
EXPOSE 8080

CMD ["./server"]
