package services

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"pawsoon/backend/internal/config"
)

var nonSafeFilenameRe = regexp.MustCompile(`[^a-zA-Z0-9.-]`)

type R2Service struct {
	client     *s3.Client
	bucketName string
	publicURL  string
}

func NewR2Service(ctx context.Context, cfg config.Config) *R2Service {
	if cfg.R2AccountID == "" || cfg.R2AccessKeyID == "" || cfg.R2SecretAccessKey == "" {
		return &R2Service{bucketName: cfg.R2BucketName, publicURL: cfg.R2PublicURL}
	}

	endpoint := fmt.Sprintf("https://%s.r2.cloudflarestorage.com", cfg.R2AccountID)
	awsCfg, err := awsconfig.LoadDefaultConfig(
		ctx,
		awsconfig.WithRegion("auto"),
		awsconfig.WithCredentialsProvider(credentials.NewStaticCredentialsProvider(cfg.R2AccessKeyID, cfg.R2SecretAccessKey, "")),
	)
	if err != nil {
		return &R2Service{bucketName: cfg.R2BucketName, publicURL: cfg.R2PublicURL}
	}

	client := s3.NewFromConfig(awsCfg, func(o *s3.Options) {
		o.BaseEndpoint = aws.String(endpoint)
		o.UsePathStyle = true
	})

	return &R2Service{
		client:     client,
		bucketName: cfg.R2BucketName,
		publicURL:  strings.TrimRight(cfg.R2PublicURL, "/"),
	}
}

func (r *R2Service) IsConfigured() bool {
	return r != nil && r.client != nil
}

func (r *R2Service) Upload(ctx context.Context, folder string, data []byte, fileName, contentType string) (string, string, error) {
	if !r.IsConfigured() {
		return "", "", fmt.Errorf("Cloudflare R2 is not configured")
	}
	if contentType == "" {
		contentType = "image/jpeg"
	}
	safeName := nonSafeFilenameRe.ReplaceAllString(fileName, "_")
	key := fmt.Sprintf("%s/%d-%s", strings.Trim(folder, "/"), time.Now().UnixMilli(), safeName)

	_, err := r.client.PutObject(ctx, &s3.PutObjectInput{
		Bucket:      aws.String(r.bucketName),
		Key:         aws.String(key),
		Body:        bytes.NewReader(data),
		ContentType: aws.String(contentType),
	})
	if err != nil {
		return "", "", err
	}

	var fileURL string
	if r.publicURL != "" && !strings.Contains(r.publicURL, ".r2.cloudflarestorage.com") {
		fileURL = fmt.Sprintf("%s/%s", r.publicURL, key)
	} else {
		fileURL = fmt.Sprintf("/api/v1/slips/view?key=%s", url.QueryEscape(key))
	}

	return fileURL, key, nil
}

func (r *R2Service) GetObject(ctx context.Context, key string) ([]byte, string, error) {
	if !r.IsConfigured() {
		return nil, "", fmt.Errorf("Cloudflare R2 is not configured")
	}
	out, err := r.client.GetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(r.bucketName),
		Key:    aws.String(key),
	})
	if err != nil {
		return nil, "", err
	}
	defer out.Body.Close()

	b, err := io.ReadAll(out.Body)
	if err != nil {
		return nil, "", err
	}
	ct := "image/jpeg"
	if out.ContentType != nil && *out.ContentType != "" {
		ct = *out.ContentType
	}
	return b, ct, nil
}
