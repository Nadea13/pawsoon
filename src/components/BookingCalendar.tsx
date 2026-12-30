'use client'

import { useState } from 'react'
import { 
  format, 
  addMonths, 
  subMonths, 
  startOfMonth, 
  endOfMonth, 
  eachDayOfInterval, 
  getDay, 
  isBefore, 
  isSameDay, 
  startOfToday,
  isSameMonth
} from 'date-fns'
import { th, enUS } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from 'lucide-react'

interface BookingCalendarProps {
  selectedDate: string // "YYYY-MM-DD"
  onSelectDate: (dateStr: string) => void
  closedDays?: number[] // Array of closed day of week (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
  lang: 'th' | 'en'
}

export function BookingCalendar({
  selectedDate,
  onSelectDate,
  closedDays = [],
  lang,
}: BookingCalendarProps) {
  const today = startOfToday()
  const [viewDate, setViewDate] = useState<Date>(() => {
    const [y, m, d] = selectedDate.split('-').map(Number)
    return new Date(y, m - 1, d || 1)
  })

  const dateLocale = lang === 'th' ? th : enUS

  const monthStart = startOfMonth(viewDate)
  const monthEnd = endOfMonth(viewDate)
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd })

  const startDayOfWeek = getDay(monthStart)
  const emptyDays = Array.from({ length: startDayOfWeek })

  const isCurrentOrPastMonth = !isSameMonth(viewDate, today) && isBefore(viewDate, today)
  const canGoPrevious = !isSameMonth(viewDate, today) && !isCurrentOrPastMonth

  function handlePrevMonth() {
    if (canGoPrevious) {
      setViewDate((d) => subMonths(d, 1))
    }
  }

  function handleNextMonth() {
    setViewDate((d) => addMonths(d, 1))
  }

  const selectedDateObj = (() => {
    const [y, m, d] = selectedDate.split('-').map(Number)
    return new Date(y, m - 1, d)
  })()

  const weekDays = lang === 'th' 
    ? ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']
    : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  return (
    <div className="bg-[#FAF7F2]/60 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 space-y-3.5">
      {/* Month & Navigation Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarIcon className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
          <span className="font-semibold text-sm text-stone-900 dark:text-stone-100 capitalize">
            {format(viewDate, 'MMMM yyyy', { locale: dateLocale })}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!canGoPrevious}
            onClick={handlePrevMonth}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors border ${
              canGoPrevious
                ? 'bg-white dark:bg-[#1E1B18] border-stone-900/10 dark:border-stone-100/10 text-stone-700 dark:text-stone-200 hover:border-stone-900/25 dark:hover:border-stone-100/25 cursor-pointer'
                : 'bg-transparent border-transparent text-stone-300 dark:text-stone-700 cursor-not-allowed opacity-40'
            }`}
            aria-label="Previous Month"
          >
            <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
          </button>

          <button
            type="button"
            onClick={handleNextMonth}
            className="w-8 h-8 rounded-lg bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 text-stone-700 dark:text-stone-200 hover:border-stone-900/25 dark:hover:border-stone-100/25 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Next Month"
          >
            <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Weekday Labels */}
      <div className="grid grid-cols-7 gap-1 text-center">
        {weekDays.map((w, idx) => (
          <div
            key={idx}
            className={`text-[11px] font-medium py-1 ${
              closedDays.includes(idx)
                ? 'text-rose-500/80 dark:text-rose-400/80'
                : idx === 0
                ? 'text-rose-500/80 dark:text-rose-400/80'
                : 'text-stone-500 dark:text-stone-400'
            }`}
          >
            {w}
          </div>
        ))}
      </div>

      {/* Days Grid */}
      <div className="grid grid-cols-7 gap-1.5">
        {emptyDays.map((_, i) => (
          <div key={`empty-${i}`} className="h-10" />
        ))}

        {daysInMonth.map((dayDate) => {
          const isPast = isBefore(dayDate, today)
          const dayOfWeek = getDay(dayDate)
          const isClosedDay = closedDays.includes(dayOfWeek)
          const isDisabled = isPast || isClosedDay
          const isSelected = isSameDay(dayDate, selectedDateObj)
          const isCurrentDay = isSameDay(dayDate, today)
          const dayNum = format(dayDate, 'd')

          return (
            <button
              key={dayDate.toISOString()}
              type="button"
              disabled={isDisabled}
              onClick={() => onSelectDate(format(dayDate, 'yyyy-MM-dd'))}
              title={isClosedDay ? (lang === 'th' ? 'ร้านปิดทำการในวันนี้' : 'Shop closed on this day') : undefined}
              className={`h-10 rounded-lg text-xs font-mono font-medium tabular-nums flex flex-col items-center justify-center transition-colors relative ${
                isClosedDay
                  ? 'text-rose-500/60 dark:text-rose-400/50 bg-rose-50/40 dark:bg-rose-950/20 cursor-not-allowed border border-dashed border-rose-300/50 dark:border-rose-900/40 select-none'
                  : isPast
                  ? 'text-stone-300 dark:text-stone-700 cursor-not-allowed select-none'
                  : isSelected
                  ? 'bg-[#C2410C] dark:bg-[#EA580C] text-white font-semibold cursor-pointer'
                  : isCurrentDay
                  ? 'bg-white dark:bg-[#1E1B18] text-[#C2410C] dark:text-[#FB923C] border border-[#C2410C]/40 dark:border-[#FB923C]/40 hover:border-[#C2410C] cursor-pointer'
                  : 'text-stone-800 dark:text-stone-200 bg-white dark:bg-[#1E1B18] border border-stone-900/8 dark:border-stone-100/8 hover:border-[#C2410C]/50 dark:hover:border-[#FB923C]/50 cursor-pointer'
              }`}
            >
              <span>{dayNum}</span>
              {isClosedDay ? (
                <span className="text-[10px] font-sans text-rose-500/75 leading-none mt-0.5">
                  {lang === 'th' ? 'ปิด' : 'Off'}
                </span>
              ) : isCurrentDay && !isSelected ? (
                <span className="w-1 h-1 rounded-full bg-[#C2410C] dark:bg-[#FB923C] mt-0.5" aria-hidden="true" />
              ) : null}
            </button>
          )
        })}
      </div>

      {/* Selected Date Summary */}
      <div className="pt-3 border-t border-stone-900/8 dark:border-stone-100/8 flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
        <span>
          {lang === 'th' ? 'วันที่เลือก' : 'Selected'}{' '}
          <span className="font-mono font-semibold text-stone-900 dark:text-stone-100 tabular-nums ml-1">
            {format(selectedDateObj, 'dd/MM/yyyy')}
          </span>
        </span>
        <button
          type="button"
          onClick={() => {
            onSelectDate(format(today, 'yyyy-MM-dd'))
            setViewDate(today)
          }}
          className="text-xs text-[#C2410C] dark:text-[#FB923C] hover:underline font-medium cursor-pointer"
        >
          {lang === 'th' ? 'เลือกวันนี้' : 'Select today'}
        </button>
      </div>
    </div>
  )
}
