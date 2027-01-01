'use client'

import { useState, useMemo } from 'react'
import { Sun, CloudSun, Sunset, Moon, Check } from 'lucide-react'
import { Tabs, type TabItem } from '@/components/Tabs'
import type { TimeSlotOption } from '@/types/database'

interface SegmentedTimeSlotPickerProps {
  slots: TimeSlotOption[]
  selectedSlot: TimeSlotOption | null
  onSelectSlot: (slot: TimeSlotOption) => void
  durationMin?: number
  accentColor?: 'indigo' | 'emerald'
  lang?: 'th' | 'en'
  variant?: 'cards' | 'grid'
}

type TimePeriod = 'all' | 'morning' | 'afternoon' | 'evening' | 'night'

function cellCorners(i: number, n: number, cols: number) {
  const row = Math.floor(i / cols)
  const col = i % cols
  const lastRow = Math.floor((n - 1) / cols)
  return {
    tl: i === 0,
    tr: i === Math.min(n, cols) - 1,
    bl: row === lastRow && col === 0,
    br: i === n - 1 || (n % cols !== 0 && row === lastRow - 1 && col === cols - 1),
  }
}

function getSlotCellRadius(i: number, n: number): string {
  const c2 = cellCorners(i, n, 2)
  const c3 = cellCorners(i, n, 3)
  return [
    c2.tl ? 'rounded-tl-xl' : 'rounded-tl-none',
    c2.tr ? 'rounded-tr-xl' : 'rounded-tr-none',
    c2.bl ? 'rounded-bl-xl' : 'rounded-bl-none',
    c2.br ? 'rounded-br-xl' : 'rounded-br-none',
    c3.tl ? 'sm:rounded-tl-xl' : 'sm:rounded-tl-none',
    c3.tr ? 'sm:rounded-tr-xl' : 'sm:rounded-tr-none',
    c3.bl ? 'sm:rounded-bl-xl' : 'sm:rounded-bl-none',
    c3.br ? 'sm:rounded-br-xl' : 'sm:rounded-br-none',
  ].join(' ')
}

export function SegmentedTimeSlotPicker({
  slots,
  selectedSlot,
  onSelectSlot,
  durationMin: _durationMin = 30,
  accentColor = 'emerald',
  lang = 'th',
  variant = 'cards',
}: SegmentedTimeSlotPickerProps) {
  const [activePeriod, setActivePeriod] = useState<TimePeriod>('all')

  // Categorize slots into 4 distinct day periods
  const { morningSlots, afternoonSlots, eveningSlots, nightSlots } = useMemo(() => {
    const morning: TimeSlotOption[] = []
    const afternoon: TimeSlotOption[] = []
    const evening: TimeSlotOption[] = []
    const night: TimeSlotOption[] = []

    slots.forEach((slot) => {
      // Parse hour directly from displayTime ("HH:mm - HH:mm") or fallback to startTime
      // This ensures displayed slot time and grouping category are always 100% matched and timezone-immune
      const hour = parseInt(slot.displayTime.slice(0, 2), 10) || new Date(slot.startTime).getHours()

      if (hour < 12) {
        morning.push(slot)
      } else if (hour < 16) {
        afternoon.push(slot)
      } else if (hour < 19) {
        evening.push(slot)
      } else {
        night.push(slot)
      }
    })

    return {
      morningSlots: morning,
      afternoonSlots: afternoon,
      eveningSlots: evening,
      nightSlots: night,
    }
  }, [slots])

  const morningAvail = morningSlots.filter((s) => s.isAvailable).length
  const afternoonAvail = afternoonSlots.filter((s) => s.isAvailable).length
  const eveningAvail = eveningSlots.filter((s) => s.isAvailable).length
  const nightAvail = nightSlots.filter((s) => s.isAvailable).length
  const totalAvail = slots.filter((s) => s.isAvailable).length

  // Build section list dynamically (only include periods that have slots)
  const filteredSections = useMemo(() => {
    const sections: {
      id: TimePeriod
      title: string
      timeRange: string
      icon: typeof Sun
      slots: TimeSlotOption[]
      availableCount: number
    }[] = []

    if (activePeriod === 'all' || activePeriod === 'morning') {
      if (morningSlots.length > 0) {
        sections.push({
          id: 'morning',
          title: lang === 'th' ? 'รอบเช้า' : 'Morning',
          timeRange: lang === 'th' ? 'ก่อน 12:00 น.' : 'Before 12:00',
          icon: Sun,
          slots: morningSlots,
          availableCount: morningAvail,
        })
      }
    }

    if (activePeriod === 'all' || activePeriod === 'afternoon') {
      if (afternoonSlots.length > 0) {
        sections.push({
          id: 'afternoon',
          title: lang === 'th' ? 'รอบบ่าย' : 'Afternoon',
          timeRange: '12:00–15:59 น.',
          icon: CloudSun,
          slots: afternoonSlots,
          availableCount: afternoonAvail,
        })
      }
    }

    if (activePeriod === 'all' || activePeriod === 'evening') {
      if (eveningSlots.length > 0) {
        sections.push({
          id: 'evening',
          title: lang === 'th' ? 'รอบเย็น' : 'Evening',
          timeRange: '16:00–18:59 น.',
          icon: Sunset,
          slots: eveningSlots,
          availableCount: eveningAvail,
        })
      }
    }

    if (activePeriod === 'all' || activePeriod === 'night') {
      if (nightSlots.length > 0) {
        sections.push({
          id: 'night',
          title: lang === 'th' ? 'รอบค่ำ' : 'Night',
          timeRange: lang === 'th' ? '19:00 น. เป็นต้นไป' : '19:00 onwards',
          icon: Moon,
          slots: nightSlots,
          availableCount: nightAvail,
        })
      }
    }

    return sections
  }, [activePeriod, morningSlots, afternoonSlots, eveningSlots, nightSlots, morningAvail, afternoonAvail, eveningAvail, nightAvail, lang])

  // Styling helpers based on accentColor
  const isEmerald = accentColor === 'emerald'
  const activeBtnClass = isEmerald
    ? 'border-[#0F766E] bg-[#0F766E] text-white'
    : 'border-[#C2410C] dark:border-[#EA580C] bg-[#C2410C] dark:bg-[#EA580C] text-white'

  const hoverBtnClass = isEmerald
    ? 'hover:border-[#0F766E]/60'
    : 'hover:border-[#C2410C]/50 dark:hover:border-[#FB923C]/50'

  const subtextSelectedClass = isEmerald
    ? 'text-teal-100'
    : 'text-orange-100'

  return (
    <div className="space-y-3.5">
      {/* 1. Quick Period Filter Tabs */}
      {slots.length > 0 && (() => {
        const periodItems: TabItem<TimePeriod>[] = [
          {
            id: 'all',
            label: lang === 'th' ? 'ทั้งหมด' : 'All',
            count: totalAvail,
          },
          ...(morningSlots.length > 0
            ? [{
                id: 'morning' as const,
                label: lang === 'th' ? 'รอบเช้า' : 'Morning',
                icon: <Sun className="w-3.5 h-3.5" strokeWidth={1.5} />,
                count: morningAvail,
              }]
            : []),
          ...(afternoonSlots.length > 0
            ? [{
                id: 'afternoon' as const,
                label: lang === 'th' ? 'รอบบ่าย' : 'Afternoon',
                icon: <CloudSun className="w-3.5 h-3.5" strokeWidth={1.5} />,
                count: afternoonAvail,
              }]
            : []),
          ...(eveningSlots.length > 0
            ? [{
                id: 'evening' as const,
                label: lang === 'th' ? 'รอบเย็น' : 'Evening',
                icon: <Sunset className="w-3.5 h-3.5" strokeWidth={1.5} />,
                count: eveningAvail,
              }]
            : []),
          ...(nightSlots.length > 0
            ? [{
                id: 'night' as const,
                label: lang === 'th' ? 'รอบค่ำ' : 'Night',
                icon: <Moon className="w-3.5 h-3.5" strokeWidth={1.5} />,
                count: nightAvail,
              }]
            : []),
        ]
        return (
          <Tabs
            ariaLabel={lang === 'th' ? 'เลือกช่วงเวลา' : 'Filter by time period'}
            size="sm"
            value={activePeriod}
            onChange={(period) => setActivePeriod(period)}
            items={periodItems}
          />
        )
      })()}

      {/* 2. Grouped Slot Sections */}
      <div className={variant === 'grid' ? 'space-y-4' : 'space-y-4 max-h-80 overflow-y-auto pr-1'}>
        {filteredSections.map((section) => {
          const SectionIcon = section.icon
          return (
            <div key={section.id} className="space-y-2">
              {/* Section Header */}
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5 text-xs font-medium text-stone-800 dark:text-stone-200">
                  <SectionIcon className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                  <span>{section.title}</span>
                  <span className="text-[11px] font-mono text-stone-400 dark:text-stone-500 tabular-nums">
                    {section.timeRange}
                  </span>
                </div>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    section.availableCount > 0
                      ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                      : 'text-stone-400 dark:text-stone-500'
                  }`}
                >
                  {section.availableCount > 0
                    ? lang === 'th'
                      ? `ว่าง ${section.availableCount}`
                      : `${section.availableCount} open`
                    : lang === 'th'
                    ? 'เต็ม'
                    : 'Full'}
                </span>
              </div>

              {/* Slot Cards Grid */}
              <div
                className={
                  variant === 'grid'
                    ? 'grid grid-cols-2 sm:grid-cols-3 pl-px pt-px'
                    : 'grid grid-cols-2 sm:grid-cols-3 gap-2'
                }
              >
                {section.slots.map((slot, idx) => {
                  const isSelected = selectedSlot?.startTime === slot.startTime
                  const parts = slot.displayTime.split(' - ')
                  const startTimeStr = parts[0] || slot.displayTime
                  const endTimeStr = parts[1] || ''
                  const cellRadius =
                    variant === 'grid'
                      ? `-ml-px -mt-px ${getSlotCellRadius(idx, section.slots.length)}`
                      : 'rounded-xl'

                  if (!slot.isAvailable) {
                    return (
                      <div
                        key={slot.startTime}
                        className={`px-3 py-2.5 border text-center select-none flex flex-col items-center justify-center min-h-[56px] ${cellRadius} ${
                          variant === 'grid'
                            ? 'border-stone-900/10 dark:border-stone-100/10 bg-[#FAF7F2]/70 dark:bg-[#161412]/70'
                            : 'border-stone-900/8 dark:border-stone-100/8 bg-[#FAF7F2]/50 dark:bg-[#161412]/50 opacity-45'
                        }`}
                      >
                        <span
                          className={`font-mono text-xs font-medium text-stone-400 dark:text-stone-500 line-through tabular-nums ${
                            variant === 'grid' ? 'opacity-55' : ''
                          }`}
                        >
                          {startTimeStr}
                        </span>
                        {slot.reason && (
                          <span
                            className={`text-[11px] text-stone-400 dark:text-stone-500 mt-0.5 truncate max-w-full ${
                              variant === 'grid' ? 'opacity-55' : ''
                            }`}
                          >
                            {slot.reason}
                          </span>
                        )}
                      </div>
                    )
                  }

                  return (
                    <button
                      key={slot.startTime}
                      type="button"
                      onClick={() => onSelectSlot(slot)}
                      className={`px-3 py-2.5 border text-center transition-colors flex flex-col items-center justify-center min-h-[56px] cursor-pointer focus:outline-none focus-visible:outline-none ${cellRadius} ${
                        isSelected
                          ? `${activeBtnClass} ${variant === 'grid' ? 'relative z-10' : ''}`
                          : `bg-white dark:bg-[#1E1B18] border-stone-900/10 dark:border-stone-100/10 text-stone-900 dark:text-stone-100 ${hoverBtnClass} ${
                              variant === 'grid'
                                ? 'hover:bg-[#FAF7F2] dark:hover:bg-[#24201C] hover:relative hover:z-10 focus-visible:relative focus-visible:z-10'
                                : ''
                            }`
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-sm font-semibold tabular-nums">{startTimeStr}</span>
                        {isSelected && <Check className="w-3.5 h-3.5" strokeWidth={2.25} />}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        {endTimeStr && (
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              isSelected
                                ? subtextSelectedClass
                                : 'text-stone-500 dark:text-stone-400'
                            }`}
                          >
                            ~{endTimeStr}
                          </span>
                        )}
                        {slot.capacity && slot.capacity > 1 && (
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              isSelected
                                ? subtextSelectedClass
                                : (slot.bookedCount || 0) > 0
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-stone-400 dark:text-stone-500'
                            }`}
                          >
                            {(slot.bookedCount || 0) > 0
                              ? `(${slot.remainingCapacity})`
                              : `(${slot.capacity})`}
                          </span>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
