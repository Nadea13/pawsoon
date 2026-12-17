package services

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"math/rand"
	"mime/multipart"
	"net/http"
	"regexp"
	"strings"
	"time"
)

var nonDigitsRe = regexp.MustCompile(`\D`)

type SlipVerificationResult struct {
	Success         bool            `json:"success"`
	Message         string          `json:"message"`
	TransRef        string          `json:"transRef,omitempty"`
	Amount          float64         `json:"amount,omitempty"`
	ReceiverAccount string          `json:"receiverAccount,omitempty"`
	RawResponse     json.RawMessage `json:"rawResponse,omitempty"`
}

func VerifySlipWithSlipOK(ctx context.Context, apiKey, branchID string, fileBytes []byte, expectedAmount float64, expectedPromptPayID string) SlipVerificationResult {
	apiKey = strings.TrimSpace(apiKey)
	branchID = strings.TrimPrefix(strings.TrimSpace(branchID), "#")

	if apiKey == "" || branchID == "" {
		mockRef := fmt.Sprintf("SIM-%d-%d", time.Now().UnixMilli(), 1000+rand.Intn(9000))
		raw, _ := json.Marshal(map[string]any{
			"is_simulated":        true,
			"expectedAmount":      expectedAmount,
			"expectedPromptPayId": expectedPromptPayID,
			"transRef":            mockRef,
		})
		return SlipVerificationResult{
			Success:     true,
			Message:     "ตรวจสอบสลิปสำเร็จ (โหมดจำลอง Dev/Demo - ระบบจะเชื่อมต่อ SlipOK อัตโนมัติเมื่อใส่ SLIPOK_API_KEY)",
			TransRef:    mockRef,
			Amount:      expectedAmount,
			RawResponse: raw,
		}
	}

	var buf bytes.Buffer
	writer := multipart.NewWriter(&buf)
	part, err := writer.CreateFormFile("files", "slip.jpg")
	if err != nil {
		return SlipVerificationResult{Success: false, Message: fmt.Sprintf("เกิดข้อผิดพลาดในการสร้างข้อมูลสลิป: %v", err)}
	}
	if _, err := part.Write(fileBytes); err != nil {
		return SlipVerificationResult{Success: false, Message: fmt.Sprintf("เกิดข้อผิดพลาดในการอ่านไฟล์สลิป: %v", err)}
	}
	_ = writer.Close()

	endpoint := fmt.Sprintf("https://api.slipok.com/api/line/apikey/%s", branchID)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, &buf)
	if err != nil {
		return SlipVerificationResult{Success: false, Message: fmt.Sprintf("เกิดข้อผิดพลาดในการเชื่อมต่อ SlipOK API: %v", err)}
	}
	req.Header.Set("x-authorization", apiKey)
	req.Header.Set("Content-Type", writer.FormDataContentType())

	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return SlipVerificationResult{Success: false, Message: fmt.Sprintf("เกิดข้อผิดพลาดในการเชื่อมต่อ SlipOK API: %v", err)}
	}
	defer resp.Body.Close()

	rawBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return SlipVerificationResult{Success: false, Message: fmt.Sprintf("ไม่สามารถอ่านผลลัพธ์จาก SlipOK API: %v", err)}
	}

	var payload struct {
		Success bool   `json:"success"`
		Message string `json:"message"`
		Data    *struct {
			Amount   float64 `json:"amount"`
			TransRef string  `json:"transRef"`
			Receiver struct {
				Account struct {
					Value string `json:"value"`
					Proxy struct {
						Value string `json:"value"`
					} `json:"proxy"`
					Bank struct {
						Account string `json:"account"`
					} `json:"bank"`
				} `json:"account"`
			} `json:"receiver"`
		} `json:"data"`
	}

	if err := json.Unmarshal(rawBytes, &payload); err != nil || !payload.Success || payload.Data == nil {
		msg := payload.Message
		if msg == "" {
			msg = "ไม่สามารถตรวจสอบสลิปได้ หรือไม่ใช่รูปสลิปธนาคารที่ถูกต้อง"
		}
		return SlipVerificationResult{
			Success:     false,
			Message:     msg,
			RawResponse: rawBytes,
		}
	}

	amountPaid := payload.Data.Amount
	transRef := payload.Data.TransRef

	if math.Abs(amountPaid-expectedAmount) > 0.01 {
		return SlipVerificationResult{
			Success:     false,
			Message:     fmt.Sprintf("ยอดเงินในสลิป (%.0f บาท) ไม่ตรงกับยอดมัดจำที่ต้องชำระ (%.0f บาท)", amountPaid, expectedAmount),
			TransRef:    transRef,
			Amount:      amountPaid,
			RawResponse: rawBytes,
		}
	}

	receiverRaw := payload.Data.Receiver.Account.Value
	if receiverRaw == "" {
		receiverRaw = payload.Data.Receiver.Account.Proxy.Value
	}
	if receiverRaw == "" {
		receiverRaw = payload.Data.Receiver.Account.Bank.Account
	}

	cleanExpected := nonDigitsRe.ReplaceAllString(expectedPromptPayID, "")
	cleanReceiver := nonDigitsRe.ReplaceAllString(receiverRaw, "")
	if cleanExpected != "" && len(cleanReceiver) >= 4 {
		suffix := cleanReceiver[len(cleanReceiver)-4:]
		if cleanExpected != cleanReceiver && !strings.HasSuffix(cleanExpected, suffix) {
			return SlipVerificationResult{
				Success:         false,
				Message:         fmt.Sprintf("บัญชีผู้รับเงินในสลิป (%s) ไม่ตรงกับบัญชีพร้อมเพย์ของร้านค้านี้", receiverRaw),
				TransRef:        transRef,
				Amount:          amountPaid,
				ReceiverAccount: receiverRaw,
				RawResponse:     rawBytes,
			}
		}
	}

	return SlipVerificationResult{
		Success:         true,
		Message:         "ตรวจสอบสลิปถูกต้องเรียบร้อย",
		TransRef:        transRef,
		Amount:          amountPaid,
		ReceiverAccount: receiverRaw,
		RawResponse:     rawBytes,
	}
}
