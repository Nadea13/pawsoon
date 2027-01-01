'use client'

import { useState } from 'react'
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  getDay,
  isBefore,
  isSameDay,
  startOfToday,
  isSameMonth,
} from 'date-fns'
import { th, enUS } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'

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
  const todayStr = format(today, 'yyyy-MM-dd')
  const [viewDate, setViewDate] = useState<Date>(() => {
    const [y, m, d] = selectedDate.split('-').map(Number)
    return startOfMonth(new Date(y, m - 1, d || 1))
  })

  const dateLocale = lang === 'th' ? th : enUS

  const monthStart = startOfMonth(viewDate)
  const monthEnd = endOfMonth(viewDate)
  const calendarDays = eachDayOfInterval({
    start: startOfWeek(monthStart, { weekStartsOn: 0 }),
    end: endOfWeek(monthEnd, { weekStartsOn: 0 }),
  })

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

  function handleToday() {
    setViewDate(startOfMonth(today))
    if (!closedDays.includes(getDay(today))) {
      onSelectDate(todayStr)
    }
  }

  const selectedDateObj = (() => {
    const [y, m, d] = selectedDate.split('-').map(Number)
    return new Date(y, m - 1, d)
  })()

  const weekDays =
    lang === 'th'
      ? ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  return (
    <div className="bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 space-y-3">
      {/* Calendar Header */}
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold font-heading text-stone-900 dark:text-stone-100 capitalize">
          {format(viewDate, 'MMMM yyyy', { locale: dateLocale })}
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!canGoPrevious}
            onClick={handlePrevMonth}
            aria-label={lang === 'th' ? 'เดือนก่อนหน้า' : 'Previous month'}
            className="w-8 h-8 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleToday}
            className="h-8 px-2.5 rounded-lg text-xs font-medium text-stone-700 dark:text-stone-200 bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/10 dark:border-stone-100/10 hover:border-stone-900/25 dark:hover:border-stone-100/25 transition-colors cursor-pointer"
          >
            {lang === 'th' ? 'วันนี้' : 'Today'}
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label={lang === 'th' ? 'เดือนถัดไป' : 'Next month'}
            className="w-8 h-8 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Weekday Header */}
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-stone-400 dark:text-stone-500 pt-1">
        {weekDays.map((wd, idx) => (
          <div
            key={wd}
            className={`py-1 ${
              closedDays.includes(idx) ? 'text-rose-500/80 dark:text-rose-400/80' : ''
            }`}
          >
            {wd}
          </div>
        ))}
      </div>

      {/* 7-Column Calendar Grid */}
      <div className="grid grid-cols-7 gap-1">
        {calendarDays.map((dayDate) => {
          const dayStr = format(dayDate, 'yyyy-MM-dd')
          const isPast = isBefore(dayDate, today)
          const dayOfWeek = getDay(dayDate)
          const isClosedDay = closedDays.includes(dayOfWeek)
          const isDisabled = isPast || isClosedDay
          const isSelected = isSameDay(dayDate, selectedDateObj)
          const isTodayDate = dayStr === todayStr
          const inMonth = isSameMonth(dayDate, viewDate)

          return (
            <button
              key={dayStr}
              type="button"
              disabled={isDisabled}
              onClick={() => {
                onSelectDate(dayStr)
                if (!inMonth) {
                  setViewDate(startOfMonth(dayDate))
                }
              }}
              title={
                isClosedDay
                  ? lang === 'th'
                    ? 'ร้านปิดทำการในวันนี้'
                    : 'Shop closed on this day'
                  : undefined
              }
              className={`h-9 rounded-lg text-xs font-mono tabular-nums flex flex-col items-center justify-center transition-colors ${
                isClosedDay
                  ? 'text-rose-400/70 dark:text-rose-400/50 bg-rose-50/50 dark:bg-rose-950/20 cursor-not-allowed select-none'
                  : isPast
                    ? 'text-stone-300 dark:text-stone-700 cursor-not-allowed select-none'
                    : isSelected
                      ? 'bg-[#C2410C] dark:bg-[#EA580C] text-white font-semibold cursor-pointer'
                      : isTodayDate
                        ? 'bg-[#FFF7ED] dark:bg-[#C2410C]/15 text-[#C2410C] dark:text-[#FB923C] font-semibold ring-1 ring-[#C2410C]/30 cursor-pointer'
                        : inMonth
                          ? 'text-stone-800 dark:text-stone-200 hover:bg-[#FAF7F2] dark:hover:bg-[#26221E] cursor-pointer'
                          : 'text-stone-400 dark:text-stone-600 hover:bg-[#FAF7F2]/60 dark:hover:bg-[#26221E]/60 cursor-pointer'
              }`}
            >
              <span className="leading-none">{dayDate.getDate()}</span>
              {isClosedDay && (
                <span className="text-[9px] font-sans leading-none mt-0.5">
                  {lang === 'th' ? 'ปิด' : 'Off'}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
