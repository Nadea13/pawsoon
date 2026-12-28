import type { Booking, BookingPet } from '@/types/database'

export const MAX_BOARDING_PETS_LIMIT = 20

export function clampMaxPets(value: number): number {
  if (!Number.isFinite(value) || value < 1) return 1
  return Math.min(MAX_BOARDING_PETS_LIMIT, Math.floor(value))
}

export function resolveBoardingNightlyPrice(
  basePrice: number,
  petCountPrices?: Record<string, number>,
  petCount: number = 1
): number {
  const count = Math.max(1, Math.floor(petCount))
  const tier = petCountPrices?.[String(count)]
  if (typeof tier === 'number' && tier > 0) return tier
  return basePrice
}

export function syncPetCountPrices(
  maxPets: number,
  basePrice: number,
  existing?: Record<string, number>
): Record<string, number> {
  const max = clampMaxPets(maxPets)
  const out: Record<string, number> = {}
  const tier1 = existing?.['1'] && existing['1'] > 0 ? existing['1'] : basePrice
  if (tier1 > 0) out['1'] = tier1
  for (let i = 2; i <= max; i++) {
    const val = existing?.[String(i)]
    if (typeof val === 'number' && val > 0) {
      out[String(i)] = val
    }
  }
  return out
}

export function getBookingPets(
  booking: Pick<Booking, 'pets' | 'pet_name' | 'pet_type' | 'pet_size'>
): BookingPet[] {
  if (Array.isArray(booking.pets) && booking.pets.length > 0) {
    return booking.pets
  }
  if (booking.pet_name || booking.pet_type || booking.pet_size) {
    return [
      {
        name: booking.pet_name || '',
        type: booking.pet_type || 'dog',
        size: booking.pet_size || 'small',
      },
    ]
  }
  return []
}

export function petTypeLabel(type?: string | null, lang: string = 'th'): string {
  if (type === 'dog') return lang === 'th' ? 'สุนัข' : 'Dog'
  if (type === 'cat') return lang === 'th' ? 'แมว' : 'Cat'
  if (type === 'other') return lang === 'th' ? 'อื่นๆ' : 'Other'
  return ''
}

export function petSizeLabel(size?: string | null, lang: string = 'th'): string {
  if (size === 'small') return lang === 'th' ? 'เล็ก' : 'S'
  if (size === 'medium') return lang === 'th' ? 'กลาง' : 'M'
  if (size === 'large') return lang === 'th' ? 'ใหญ่' : 'L'
  return ''
}
