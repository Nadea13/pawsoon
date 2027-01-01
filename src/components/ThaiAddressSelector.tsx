'use client'

import { useState, useEffect } from 'react'
import { MapPin, Check, X } from 'lucide-react'
import {
  getProvinces,
  getDistricts,
  getSubdistricts,
  getZipcode,
  lookupByZipcode,
  formatThaiAddress,
  parseThaiAddress,
  type ThaiAddress,
  type ZipcodeLocation
} from '@/lib/thai-geo'
import { CustomDropdown } from '@/components/CustomDropdown'
import { FloatingInput, FloatingTextarea } from '@/components/FloatingInput'

interface ThaiAddressSelectorProps {
  initialAddress?: string
  onChange: (fullAddress: string, structured: ThaiAddress) => void
  lang?: 'th' | 'en'
}

export function ThaiAddressSelector({
  initialAddress = '',
  onChange,
  lang = 'th',
}: ThaiAddressSelectorProps) {
  const [addressState, setAddressState] = useState<ThaiAddress>(() => {
    return parseThaiAddress(initialAddress)
  })

  const [mode, setMode] = useState<'structured' | 'freeform'>('structured')
  const [freeformText, setFreeformText] = useState(initialAddress)
  const [zipcodeMatches, setZipcodeMatches] = useState<ZipcodeLocation[]>([])

  const provinces = getProvinces()
  const districts = addressState.province ? getDistricts(addressState.province) : []

  // If we have matching subdistricts from zipcode, we can highlight them
  const rawSubdistricts = addressState.province && addressState.district
    ? getSubdistricts(addressState.province, addressState.district)
    : []

  // Filter subdistricts by zipcode if a 5-digit zipcode is present
  const subdistricts = addressState.zipcode?.length === 5 && zipcodeMatches.length > 0
    ? rawSubdistricts.filter(s => s.zipcode === addressState.zipcode)
    : rawSubdistricts

  // When initialAddress changes externally, parse it
  useEffect(() => {
    if (initialAddress) {
      setFreeformText(initialAddress)
      const parsed = parseThaiAddress(initialAddress)
      if (parsed.province) {
        setAddressState(parsed)
      }
    }
  }, [initialAddress])

  // Handle Zipcode Typing & Reverse Auto-Lookup
  function handleZipcodeChange(zip: string) {
    const cleanZip = zip.replace(/\D/g, '').slice(0, 5)

    let nextState: ThaiAddress = {
      ...addressState,
      zipcode: cleanZip,
    }

    if (cleanZip.length === 5) {
      const matches = lookupByZipcode(cleanZip)
      setZipcodeMatches(matches)

      if (matches.length > 0) {
        const first = matches[0]

        // Check if all matches belong to the same province / district
        const allSameProvince = matches.every(m => m.province === first.province)
        const allSameDistrict = matches.every(m => m.district === first.district)

        nextState = {
          ...nextState,
          province: allSameProvince ? first.province : nextState.province,
          district: allSameDistrict ? first.district : nextState.district,
          subdistrict: matches.length === 1 ? first.subdistrict : (
            matches.some(m => m.subdistrict === nextState.subdistrict) ? nextState.subdistrict : ''
          ),
        }
      }
    } else {
      setZipcodeMatches([])
    }

    setAddressState(nextState)
    const formatted = formatThaiAddress(nextState)
    setFreeformText(formatted)
    onChange(formatted, nextState)
  }

  function handleResetLocation() {
    const emptyState: ThaiAddress = {
      province: '',
      district: '',
      subdistrict: '',
      zipcode: '',
      addressDetail: addressState.addressDetail || '',
    }
    setAddressState(emptyState)
    setZipcodeMatches([])
    const formatted = formatThaiAddress(emptyState)
    setFreeformText(formatted)
    onChange(formatted, emptyState)
  }

  function handleSelectZipcodeMatch(match: ZipcodeLocation) {
    const nextState: ThaiAddress = {
      ...addressState,
      province: match.province,
      district: match.district,
      subdistrict: match.subdistrict,
      zipcode: match.zipcode,
    }
    setAddressState(nextState)
    const formatted = formatThaiAddress(nextState)
    setFreeformText(formatted)
    onChange(formatted, nextState)
  }

  function handleProvinceChange(p: string) {
    const nextState: ThaiAddress = {
      ...addressState,
      province: p,
      district: '',
      subdistrict: '',
      zipcode: '',
    }
    setZipcodeMatches([])
    setAddressState(nextState)
    const formatted = formatThaiAddress(nextState)
    setFreeformText(formatted)
    onChange(formatted, nextState)
  }

  function handleDistrictChange(d: string) {
    const nextState: ThaiAddress = {
      ...addressState,
      district: d,
      subdistrict: '',
      zipcode: '',
    }
    setZipcodeMatches([])
    setAddressState(nextState)
    const formatted = formatThaiAddress(nextState)
    setFreeformText(formatted)
    onChange(formatted, nextState)
  }

  function handleSubdistrictChange(s: string) {
    const zip = getZipcode(addressState.province, addressState.district, s)
    const nextState: ThaiAddress = {
      ...addressState,
      subdistrict: s,
      zipcode: zip || addressState.zipcode,
    }
    setAddressState(nextState)
    const formatted = formatThaiAddress(nextState)
    setFreeformText(formatted)
    onChange(formatted, nextState)
  }

  function handleDetailChange(detail: string) {
    const nextState: ThaiAddress = {
      ...addressState,
      addressDetail: detail,
    }
    setAddressState(nextState)
    const formatted = formatThaiAddress(nextState)
    setFreeformText(formatted)
    onChange(formatted, nextState)
  }

  function handleFreeformChange(text: string) {
    setFreeformText(text)
    const parsed = parseThaiAddress(text)
    onChange(text, parsed)
  }

  const isBKK = addressState.province === 'กรุงเทพมหานคร'

  return (
    <div className="space-y-4 rounded-xl bg-[#FAF7F2]/70 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 p-4 sm:p-5">
      {/* Header with Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-stone-800 dark:text-stone-200">
          <MapPin className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
          <h3 className="text-sm font-semibold font-heading">
            {lang === 'th' ? 'เลือกที่อยู่ / พิกัดสาขา' : 'Branch Address'}
          </h3>
        </div>

        <div className="inline-flex items-center p-0.5 rounded-lg bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10">
          <button
            type="button"
            onClick={() => setMode('structured')}
            className={`h-7 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              mode === 'structured'
                ? 'bg-[#C2410C] text-white'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            {lang === 'th' ? 'เลือกตามลำดับ' : 'Structured'}
          </button>
          <button
            type="button"
            onClick={() => setMode('freeform')}
            className={`h-7 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              mode === 'freeform'
                ? 'bg-[#C2410C] text-white'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            {lang === 'th' ? 'พิมพ์อิสระ' : 'Freeform'}
          </button>
        </div>
      </div>

      {mode === 'structured' ? (
        <div className="space-y-4">
          {/* Detail: House number, Street, Building */}
          <FloatingInput
            id="branch-address-detail"
            type="text"
            surface="tinted"
            label={lang === 'th' ? 'บ้านเลขที่ / อาคาร / ซอย / ถนน' : 'House No., Building, Street, Soi'}
            value={addressState.addressDetail}
            onChange={(e) => handleDetailChange(e.target.value)}
          />

          {/* Quick Zipcode Search */}
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="w-full sm:w-56 relative flex items-center">
                <FloatingInput
                  id="branch-zipcode"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={5}
                  surface="tinted"
                  className="w-full"
                  label={lang === 'th' ? 'รหัสไปรษณีย์ (5 หลัก)' : '5-digit Zipcode'}
                  value={addressState.zipcode || ''}
                  onChange={(e) => handleZipcodeChange(e.target.value)}
                  inputClassName="pr-9 font-mono tabular-nums tracking-wider"
                />
                {addressState.zipcode && (
                  <button
                    type="button"
                    onClick={handleResetLocation}
                    aria-label={lang === 'th' ? 'ล้างรหัสไปรษณีย์' : 'Clear zipcode'}
                    className="absolute right-2.5 p-1 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </button>
                )}
              </div>
            </div>

            {zipcodeMatches.length > 0 && (
              <div className="pt-2 border-t border-stone-900/8 dark:border-stone-100/8 space-y-2">
                <div className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                  {lang === 'th'
                    ? `เลือกพื้นที่ของรหัส ${addressState.zipcode} (${zipcodeMatches.length} รายการ)`
                    : `Select area for ${addressState.zipcode} (${zipcodeMatches.length})`}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {zipcodeMatches.map((m, idx) => {
                    const isSelected = addressState.subdistrict === m.subdistrict && addressState.district === m.district
                    const prefixSub = m.province === 'กรุงเทพมหานคร' ? 'แขวง' : 'ต.'
                    const prefixDist = m.province === 'กรุงเทพมหานคร' ? 'เขต' : 'อ.'
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectZipcodeMatch(m)}
                        className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 border cursor-pointer ${
                          isSelected
                            ? 'bg-[#C2410C] text-white border-[#C2410C]'
                            : 'bg-white dark:bg-[#1E1B18] text-stone-700 dark:text-stone-200 border-stone-900/12 dark:border-stone-100/12 hover:border-stone-900/25'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" strokeWidth={2} />}
                        <span>{prefixSub}{m.subdistrict} ({prefixDist}{m.district})</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 3 Cascading Dropdowns: Province -> District -> Subdistrict */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                {lang === 'th' ? 'จังหวัด' : 'Province'}
              </label>
              <CustomDropdown
                size="md"
                value={addressState.province}
                onChange={handleProvinceChange}
                placeholder={lang === 'th' ? 'เลือกจังหวัด' : 'Select Province'}
                searchable={true}
                searchPlaceholder="พิมพ์ค้นหาจังหวัด..."
                dropdownWidth="w-full sm:w-60"
                className="w-full"
                options={provinces.map((p) => ({
                  value: p,
                  label: p,
                }))}
              />
            </div>

            <div>
              <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                {isBKK ? (lang === 'th' ? 'เขต' : 'District (Khet)') : (lang === 'th' ? 'อำเภอ' : 'District (Amphoe)')}
              </label>
              <CustomDropdown
                size="md"
                value={addressState.district}
                onChange={handleDistrictChange}
                disabled={!addressState.province}
                searchable={true}
                searchPlaceholder={isBKK ? "พิมพ์ค้นหาเขต..." : "พิมพ์ค้นหาอำเภอ..."}
                placeholder={
                  addressState.province
                    ? (isBKK ? (lang === 'th' ? 'เลือกเขต' : 'Select Khet') : (lang === 'th' ? 'เลือกอำเภอ' : 'Select Amphoe'))
                    : (lang === 'th' ? 'เลือกจังหวัดก่อน' : 'Select Province First')
                }
                dropdownWidth="w-full sm:w-60"
                className="w-full"
                options={districts.map((d) => ({
                  value: d,
                  label: d,
                }))}
              />
            </div>

            <div>
              <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                {isBKK ? (lang === 'th' ? 'แขวง' : 'Subdistrict (Khwaeng)') : (lang === 'th' ? 'ตำบล' : 'Subdistrict (Tambon)')}
              </label>
              <CustomDropdown
                size="md"
                value={addressState.subdistrict}
                onChange={handleSubdistrictChange}
                disabled={!addressState.district}
                searchable={true}
                searchPlaceholder={isBKK ? "พิมพ์ค้นหาแขวง..." : "พิมพ์ค้นหาตำบล..."}
                placeholder={
                  addressState.district
                    ? (isBKK ? (lang === 'th' ? 'เลือกแขวง' : 'Select Khwaeng') : (lang === 'th' ? 'เลือกตำบล' : 'Select Tambon'))
                    : (lang === 'th' ? 'เลือกอำเภอ/เขตก่อน' : 'Select District First')
                }
                dropdownWidth="w-full sm:w-60"
                className="w-full"
                options={subdistricts.map((s) => ({
                  value: s.subdistrict,
                  label: s.subdistrict,
                  sublabel: s.zipcode ? `รหัส ${s.zipcode}` : undefined,
                }))}
              />
            </div>
          </div>
        </div>
      ) : (
        <FloatingTextarea
          id="branch-address-freeform"
          rows={3}
          surface="tinted"
          label={lang === 'th' ? 'ที่อยู่สาขาแบบเต็ม' : 'Full Address Text'}
          value={freeformText}
          onChange={(e) => handleFreeformChange(e.target.value)}
        />
      )}

      {/* Formatted Address Preview */}
      {(addressState.province || freeformText) && (
        <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#1E1B18] border border-stone-900/8 dark:border-stone-100/8 text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
          <span className="font-semibold text-stone-900 dark:text-stone-100 mr-1.5">
            {lang === 'th' ? 'ที่อยู่ที่แสดงบนหน้าร้าน:' : 'Formatted Address:'}
          </span>
          <span>{mode === 'structured' ? formatThaiAddress(addressState) : freeformText}</span>
        </div>
      )}
    </div>
  )
}
