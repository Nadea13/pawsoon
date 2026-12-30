package main

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo})))

	dbURL := strings.TrimSpace(os.Getenv("DATABASE_DIRECT_URL"))
	if dbURL == "" {
		dbURL = strings.TrimSpace(os.Getenv("DATABASE_URL"))
	}
	if dbURL == "" {
		slog.Error("missing DATABASE_DIRECT_URL (or DATABASE_URL)")
		os.Exit(1)
	}

	dir := "migrations"
	entries, err := os.ReadDir(dir)
	if err != nil {
		slog.Error("failed to read migrations directory", "dir", dir, "error", err)
		os.Exit(1)
	}

	var files []string
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".up.sql") {
			files = append(files, e.Name())
		}
	}
	sort.Strings(files)

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	conn, err := pgx.Connect(ctx, dbURL)
	if err != nil {
		slog.Error("database connection failed", "error", err)
		os.Exit(1)
	}
	defer conn.Close(ctx)

	if _, err := conn.Exec(ctx, `
		CREATE TABLE IF NOT EXISTS public.schema_migrations (
			version TEXT PRIMARY KEY,
			applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
		)
	`); err != nil {
		slog.Error("failed to ensure schema_migrations table", "error", err)
		os.Exit(1)
	}

	appliedCount := 0
	for _, name := range files {
		var exists bool
		if err := conn.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = $1)`, name).Scan(&exists); err != nil {
			slog.Error("failed to check migration status", "version", name, "error", err)
			os.Exit(1)
		}
		if exists {
			slog.Info("migration skipped (already applied)", "version", name)
			continue
		}

		sqlBytes, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			slog.Error("failed to read migration file", "version", name, "error", err)
			os.Exit(1)
		}

		if err := applyMigration(ctx, conn, name, string(sqlBytes)); err != nil {
			slog.Error("migration failed", "version", name, "error", err)
			os.Exit(1)
		}
		appliedCount++
		slog.Info("migration applied", "version", name)
	}

	slog.Info("migrations complete", "total_files", len(files), "applied", appliedCount)
}

func applyMigration(ctx context.Context, conn *pgx.Conn, version, sqlText string) error {
	tx, err := conn.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, sqlText); err != nil {
		return fmt.Errorf("exec %s: %w", version, err)
	}
	if _, err := tx.Exec(ctx, `INSERT INTO public.schema_migrations (version) VALUES ($1)`, version); err != nil {
		return fmt.Errorf("record %s: %w", version, err)
	}
	return tx.Commit(ctx)
}
