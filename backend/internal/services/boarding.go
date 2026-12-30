package services

import (
	"fmt"
	"strconv"
	"strings"
	"time"

	"pawsoon/backend/internal/models"
)

const boardingDateLayout = "2006-01-02"
const MaxBoardingPetsLimit = 20

// ComputeBoardingNights validates YYYY-MM-DD dates and returns 1 for same-day daycare or (checkOut - checkIn) nights.
func ComputeBoardingNights(checkIn, checkOut string) (int, error) {
	in, err := time.Parse(boardingDateLayout, checkIn)
	if err != nil {
		return 0, fmt.Errorf("รูปแบบวันที่เช็คอินไม่ถูกต้อง")
	}
	out, err := time.Parse(boardingDateLayout, checkOut)
	if err != nil {
		return 0, fmt.Errorf("รูปแบบวันที่เช็คเอาท์ไม่ถูกต้อง")
	}
	if out.Before(in) {
		return 0, fmt.Errorf("วันที่เช็คเอาท์ต้องไม่ก่อนวันที่เช็คอิน")
	}
	days := int(out.Sub(in).Hours() / 24)
	if days == 0 {
		return 1, nil
	}
	return days, nil
}

// BoardingDateRangesOverlap returns true when two stays compete for the same room.
// Multi-night stays use half-open [in, out) so morning check-out frees the room for same-day check-in.
// Same-day daycare (in == out) occupies that calendar day and overlaps any stay present on it.
func BoardingDateRangesOverlap(aIn, aOut, bIn, bOut string) bool {
	if aIn == "" || aOut == "" || bIn == "" || bOut == "" {
		return false
	}
	aDaycare := aIn == aOut
	bDaycare := bIn == bOut
	if aDaycare && bDaycare {
		return aIn == bIn
	}
	if aDaycare {
		return bIn <= aIn && aIn < bOut
	}
	if bDaycare {
		return aIn <= bIn && bIn < aOut
	}
	return aIn < bOut && aOut > bIn
}

// NormalizePetCountPrices clamps maxPets (1..20), syncs tier "1" with basePrice, and keeps valid keys "1".."maxPets".
func NormalizePetCountPrices(maxPets int, basePrice float64, raw map[string]float64) (int, float64, map[string]float64) {
	if maxPets < 1 {
		maxPets = 1
	} else if maxPets > MaxBoardingPetsLimit {
		maxPets = MaxBoardingPetsLimit
	}
	if basePrice < 0 {
		basePrice = 0
	}
	out := make(map[string]float64)
	if raw != nil {
		if v, ok := raw["1"]; ok && v > 0 {
			out["1"] = v
			basePrice = v
		}
	}
	if _, ok := out["1"]; !ok && basePrice > 0 {
		out["1"] = basePrice
	}
	for i := 2; i <= maxPets; i++ {
		k := strconv.Itoa(i)
		if raw != nil {
			if v, ok := raw[k]; ok && v > 0 {
				out[k] = v
			}
		}
	}
	return maxPets, basePrice, out
}

// ResolveBoardingNightlyPrice returns the configured tier price for petCount, falling back to basePrice.
func ResolveBoardingNightlyPrice(basePrice float64, petCountPrices map[string]float64, petCount int) float64 {
	if petCount < 1 {
		petCount = 1
	}
	if petCountPrices != nil {
		if v, ok := petCountPrices[strconv.Itoa(petCount)]; ok && v > 0 {
			return v
		}
	}
	return basePrice
}

// NormalizeBookingPets cleans multi-pet input and keeps legacy pet_name/pet_type/pet_size synced to the first pet.
func NormalizeBookingPets(pets []models.BookingPet, legacyName, legacyType, legacySize *string) ([]models.BookingPet, int, *string, *string, *string) {
	cleanOpt := func(p *string) string {
		if p == nil {
			return ""
		}
		return strings.TrimSpace(*p)
	}
	strPtrIfNonEmpty := func(s string) *string {
		if s == "" {
			return nil
		}
		v := s
		return &v
	}

	if len(pets) > 0 {
		cleaned := make([]models.BookingPet, 0, len(pets))
		for _, p := range pets {
			petType := strings.TrimSpace(p.Type)
			if petType == "" {
				petType = "dog"
			}
			petSize := strings.TrimSpace(p.Size)
			if petSize == "" {
				petSize = "small"
			}
			cleaned = append(cleaned, models.BookingPet{
				Name: strings.TrimSpace(p.Name),
				Type: petType,
				Size: petSize,
			})
		}
		first := cleaned[0]
		return cleaned, len(cleaned), strPtrIfNonEmpty(first.Name), strPtrIfNonEmpty(first.Type), strPtrIfNonEmpty(first.Size)
	}

	ln := cleanOpt(legacyName)
	lt := cleanOpt(legacyType)
	ls := cleanOpt(legacySize)
	if ln != "" || lt != "" || ls != "" {
		if lt == "" {
			lt = "dog"
		}
		if ls == "" {
			ls = "small"
		}
		single := []models.BookingPet{{Name: ln, Type: lt, Size: ls}}
		return single, 1, strPtrIfNonEmpty(ln), strPtrIfNonEmpty(lt), strPtrIfNonEmpty(ls)
	}

	return []models.BookingPet{}, 1, nil, nil, nil
}
