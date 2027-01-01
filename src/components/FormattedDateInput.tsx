'use client'

import React, { useState, useRef, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react'
import {
  format,
  parseISO,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  isToday,
} from 'date-fns'
import { th } from 'date-fns/locale'

const NOTCH_BG: Record<'card' | 'tinted', string> = {
  card: 'bg-white dark:bg-[#1E1B18]',
  tinted:
    'bg-[linear-gradient(to_bottom,#FAF7F2_50%,#FFFFFF_50%)] dark:bg-[linear-gradient(to_bottom,#161412_50%,#1E1B18_50%)]',
}

interface FormattedDateInputProps {
  value: string // 'YYYY-MM-DD'
  onChange: (dateStr: string) => void
  min?: string
  max?: string
  required?: boolean
  label?: string
  surface?: 'card' | 'tinted'
  className?: string
  align?: 'left' | 'right'
}

export function FormattedDateInput({
  value,
  onChange,
  required,
  label,
  surface = 'card',
  className = '',
  align = 'left',
}: FormattedDateInputProps) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  // Current selected date object
  const selectedDateObj = useMemo(() => {
    if (!value) return new Date()
    try {
      const parsed = parseISO(value)
      return isNaN(parsed.getTime()) ? new Date() : parsed
    } catch {
      return new Date()
    }
  }, [value])

  // Current view month in calendar
  const [viewMonth, setViewMonth] = useState<Date>(selectedDateObj)

  // Sync viewMonth when selected value changes
  useEffect(() => {
    if (value) {
      try {
        const parsed = parseISO(value)
        if (!isNaN(parsed.getTime())) {
          setViewMonth(parsed)
        }
      } catch {}
    }
  }, [value])

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Generate calendar days grid (Sunday - Saturday)
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(viewMonth)
    const monthEnd = endOfMonth(monthStart)
    const startDate = startOfWeek(monthStart, { weekStartsOn: 0 })
    const endDate = endOfWeek(monthEnd, { weekStartsOn: 0 })
    return eachDayOfInterval({ start: startDate, end: endDate })
  }, [viewMonth])

  // Day names: อา., จ., อ., พ., พฤ., ศ., ส.
  const weekDays = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']

  // Month navigation
  function handlePrevMonth() {
    setViewMonth((prev) => subMonths(prev, 1))
  }

  function handleNextMonth() {
    setViewMonth((prev) => addMonths(prev, 1))
  }

  function handleSelectDay(day: Date) {
    const formatted = format(day, 'yyyy-MM-dd')
    onChange(formatted)
    setIsOpen(false)
  }

  function handleJumpToday() {
    const todayObj = new Date()
    const formatted = format(todayObj, 'yyyy-MM-dd')
    onChange(formatted)
    setViewMonth(todayObj)
    setIsOpen(false)
  }

  // Display text formatted: "25/08/2026"
  const hasValue = Boolean(value)
  const displayFormatted = hasValue
    ? format(selectedDateObj, 'dd/MM/yyyy')
    : label
      ? ''
      : 'dd/mm/yyyy'

  // Thai Buddhist Year representation in header: "สิงหาคม 2569 (2026)"
  const monthTitle = format(viewMonth, 'MMMM yyyy', { locale: th })

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={label}
        className={`w-full h-12 flex items-center justify-between gap-2 px-3 bg-white dark:bg-[#1E1B18] border rounded-xl text-sm font-mono font-medium tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:outline-none transition-[border-color,box-shadow,background-color] duration-150 cursor-pointer ${
          isOpen
            ? 'border-[#C2410C] dark:border-[#FB923C] shadow-[inset_0_0_0_0.5px_#C2410C] dark:shadow-[inset_0_0_0_0.5px_#FB923C]'
            : 'border-stone-900/15 dark:border-stone-100/15 hover:border-stone-900/30 dark:hover:border-stone-100/30 focus-visible:border-[#C2410C] dark:focus-visible:border-[#FB923C]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <CalendarIcon
            className={`w-4 h-4 shrink-0 transition-colors duration-150 ${
              isOpen
                ? 'text-[#C2410C] dark:text-[#FB923C]'
                : 'text-stone-400 dark:text-stone-500'
            }`}
            strokeWidth={1.5}
          />
          <span className="truncate">{displayFormatted || '\u00A0'}</span>
        </div>
      </button>

      {label && (
        <span
          aria-hidden="true"
          className={`absolute pointer-events-none select-none truncate max-w-[calc(100%-24px)] transition-[top,left,transform,font-size,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            hasValue || isOpen
              ? `top-0 -translate-y-1/2 left-3 text-[11px] font-medium leading-[1.2] py-0.5 px-1.5 rounded-sm ${NOTCH_BG[surface]} ${
                  isOpen
                    ? 'text-[#C2410C] dark:text-[#FB923C]'
                    : 'text-stone-500 dark:text-stone-400'
                }`
              : 'top-1/2 -translate-y-1/2 left-10 text-sm font-normal text-stone-400 dark:text-stone-500 bg-transparent px-0 py-0'
          }`}
        >
          {label}
          {required && <span className="text-rose-500 ml-0.5">*</span>}
        </span>
      )}

      {/* Modern Popover Calendar */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.96 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className={`absolute ${
              align === 'right' ? 'right-0' : 'left-0'
            } top-full mt-1.5 w-72 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl shadow-2xl z-50 p-4 select-none overflow-hidden`}
          >
            {/* Header: Month / Year Title & Month Switchers */}
            <div className="flex items-center justify-between pb-3 mb-2 border-b border-stone-100 dark:border-stone-800">
              <div className="flex items-center gap-1.5">
                <CalendarIcon className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                <span className="text-xs font-bold text-stone-900 dark:text-white capitalize">
                  {monthTitle}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800 transition active:scale-95 cursor-pointer"
                  title="เดือนก่อนหน้า"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800 transition active:scale-95 cursor-pointer"
                  title="เดือนถัดไป"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Weekdays Header */}
            <div className="grid grid-cols-7 text-center mb-1">
              {weekDays.map((wd, i) => (
                <div
                  key={wd}
                  className={`text-[11px] font-bold py-1 ${
                    i === 0 ? 'text-rose-500' : 'text-stone-400 dark:text-stone-500'
                  }`}
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((day, idx) => {
                const isSelected = isSameDay(day, selectedDateObj)
                const isCurrentMonth = isSameMonth(day, viewMonth)
                const isTodayDate = isToday(day)

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectDay(day)}
                    className={`h-8 w-8 mx-auto rounded-xl text-xs font-mono font-semibold transition flex items-center justify-center cursor-pointer active:scale-95 relative ${
                      isSelected
                        ? 'bg-orange-600 text-white font-extrabold shadow-sm scale-105'
                        : isCurrentMonth
                        ? 'text-stone-800 dark:text-stone-200 hover:bg-orange-50 dark:hover:bg-orange-950/60 hover:text-orange-600 dark:hover:text-orange-400'
                        : 'text-stone-300 dark:text-stone-600 opacity-40 hover:opacity-80'
                    }`}
                  >
                    <span>{format(day, 'd')}</span>
                    {/* Small Dot indicator for Today if not selected */}
                    {isTodayDate && !isSelected && (
                      <span className="absolute bottom-1 w-1 h-1 rounded-full bg-orange-600 dark:bg-orange-400" />
                    )}
                  </button>
                )
              })}
            </div>

            {/* Footer Quick Action (Jump to Today) */}
            <div className="pt-3 mt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between">
              <button
                type="button"
                onClick={handleJumpToday}
                className="text-[11px] font-bold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>เลือกวันนี้ ({format(new Date(), 'dd/MM/yyyy')})</span>
              </button>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-white px-2 py-1 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition cursor-pointer"
              >
                ปิด
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

interface DateRangeInputProps {
  startValue: string // 'YYYY-MM-DD'
  endValue: string // 'YYYY-MM-DD'
  onChange: (start: string, end: string) => void
  min?: string
  required?: boolean
  label?: string
  surface?: 'card' | 'tinted'
  className?: string
  align?: 'left' | 'right'
}

export function DateRangeInput({
  startValue,
  endValue,
  onChange,
  min,
  required,
  label,
  surface = 'card',
  className = '',
  align = 'left',
}: DateRangeInputProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [draftStart, setDraftStart] = useState<string | null>(null)
  const [hoverStr, setHoverStr] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const parseSafe = (val: string): Date => {
    try {
      const parsed = parseISO(val)
      return isNaN(parsed.getTime()) ? new Date() : parsed
    } catch {
      return new Date()
    }
  }

  const startDateObj = useMemo(() => (startValue ? parseSafe(startValue) : new Date()), [startValue])
  const endDateObj = useMemo(() => (endValue ? parseSafe(endValue) : startDateObj), [endValue, startDateObj])
  const [viewMonth, setViewMonth] = useState<Date>(startDateObj)

  useEffect(() => {
    if (isOpen && startValue) {
      setViewMonth(parseSafe(startValue))
      setDraftStart(null)
      setHoverStr(null)
    }
  }, [isOpen, startValue])

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(viewMonth)
    const monthEnd = endOfMonth(monthStart)
    return eachDayOfInterval({
      start: startOfWeek(monthStart, { weekStartsOn: 0 }),
      end: endOfWeek(monthEnd, { weekStartsOn: 0 }),
    })
  }, [viewMonth])

  // Active preview range (uses pending draftStart + hoverStr while picking the second date)
  const [rangeStart, rangeEnd] = useMemo(() => {
    if (draftStart) {
      const other = hoverStr || draftStart
      return other < draftStart ? [other, draftStart] : [draftStart, other]
    }
    const s = startValue || format(new Date(), 'yyyy-MM-dd')
    const e = endValue && endValue >= s ? endValue : s
    return [s, e]
  }, [draftStart, hoverStr, startValue, endValue])

  function handleDayClick(dayStr: string) {
    if (min && dayStr < min) return
    if (!draftStart) {
      setDraftStart(dayStr)
      setHoverStr(dayStr)
      return
    }
    const [nextStart, nextEnd] = dayStr < draftStart ? [dayStr, draftStart] : [draftStart, dayStr]
    setDraftStart(null)
    setHoverStr(null)
    onChange(nextStart, nextEnd)
    setIsOpen(false)
  }

  function handleJumpToday() {
    const todayStr = format(new Date(), 'yyyy-MM-dd')
    if (min && todayStr < min) return
    setDraftStart(null)
    setHoverStr(null)
    onChange(todayStr, todayStr)
    setViewMonth(new Date())
    setIsOpen(false)
  }

  const hasValue = Boolean(startValue && endValue)
  const displayFormatted = hasValue
    ? `${format(startDateObj, 'dd/MM/yyyy')} – ${format(endDateObj, 'dd/MM/yyyy')}`
    : label
      ? ''
      : 'dd/mm/yyyy – dd/mm/yyyy'
  const weekDays = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']
  const monthTitle = format(viewMonth, 'MMMM yyyy', { locale: th })

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={label}
        className={`w-full h-12 flex items-center justify-between gap-2 px-3 bg-white dark:bg-[#1E1B18] border rounded-xl text-sm font-mono font-medium tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:outline-none transition-[border-color,box-shadow,background-color] duration-150 cursor-pointer ${
          isOpen
            ? 'border-[#C2410C] dark:border-[#FB923C] shadow-[inset_0_0_0_0.5px_#C2410C] dark:shadow-[inset_0_0_0_0.5px_#FB923C]'
            : 'border-stone-900/15 dark:border-stone-100/15 hover:border-stone-900/30 dark:hover:border-stone-100/30 focus-visible:border-[#C2410C] dark:focus-visible:border-[#FB923C]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <CalendarIcon
            className={`w-4 h-4 shrink-0 transition-colors duration-150 ${
              isOpen
                ? 'text-[#C2410C] dark:text-[#FB923C]'
                : 'text-stone-400 dark:text-stone-500'
            }`}
            strokeWidth={1.5}
          />
          <span className="truncate">{displayFormatted || '\u00A0'}</span>
        </div>
      </button>

      {label && (
        <span
          aria-hidden="true"
          className={`absolute pointer-events-none select-none truncate max-w-[calc(100%-24px)] transition-[top,left,transform,font-size,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            hasValue || isOpen
              ? `top-0 -translate-y-1/2 left-3 text-[11px] font-medium leading-[1.2] py-0.5 px-1.5 rounded-sm ${NOTCH_BG[surface]} ${
                  isOpen
                    ? 'text-[#C2410C] dark:text-[#FB923C]'
                    : 'text-stone-500 dark:text-stone-400'
                }`
              : 'top-1/2 -translate-y-1/2 left-10 text-sm font-normal text-stone-400 dark:text-stone-500 bg-transparent px-0 py-0'
          }`}
        >
          {label}
          {required && <span className="text-rose-500 ml-0.5">*</span>}
        </span>
      )}

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 2 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute ${
              align === 'right' ? 'right-0' : 'left-0'
            } top-full mt-1.5 w-[min(calc(100vw-2rem),19rem)] bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl shadow-xl z-50 p-4 select-none overflow-hidden`}
          >
            <div className="flex items-center justify-between pb-3 mb-2 border-b border-stone-900/8 dark:border-stone-100/8">
              <div className="flex items-center gap-1.5">
                <CalendarIcon className="w-4 h-4 text-[#C2410C] dark:text-[#FB923C]" strokeWidth={1.5} />
                <span className="text-xs font-semibold text-stone-900 dark:text-stone-100">{monthTitle}</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setViewMonth((p) => subMonths(p, 1))}
                  className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-[#FAF7F2] dark:hover:bg-[#161412] transition-colors cursor-pointer"
                  title="เดือนก่อนหน้า"
                >
                  <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMonth((p) => addMonths(p, 1))}
                  className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-[#FAF7F2] dark:hover:bg-[#161412] transition-colors cursor-pointer"
                  title="เดือนถัดไป"
                >
                  <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            {draftStart && (
              <div className="mb-2 px-2.5 py-1.5 rounded-lg bg-[#FFF7ED] dark:bg-[#C2410C]/15 text-[11px] font-medium text-[#C2410C] dark:text-[#FB923C]">
                เลือกวันสิ้นสุด (กดวันเดิมซ้ำได้สำหรับรายวัน)
              </div>
            )}

            <div className="grid grid-cols-7 text-center mb-1">
              {weekDays.map((wd, i) => (
                <div
                  key={wd}
                  className={`text-[11px] font-medium py-1 ${
                    i === 0 ? 'text-rose-500' : 'text-stone-400 dark:text-stone-500'
                  }`}
                >
                  {wd}
                </div>
              ))}
            </div>

            <div
              className="grid grid-cols-7 gap-y-1"
              onMouseLeave={() => {
                if (draftStart) setHoverStr(draftStart)
              }}
            >
              {calendarDays.map((day, idx) => {
                const dayStr = format(day, 'yyyy-MM-dd')
                const isDisabled = Boolean(min && dayStr < min)
                const isStart = dayStr === rangeStart
                const isEnd = dayStr === rangeEnd
                const isInRange = dayStr > rangeStart && dayStr < rangeEnd
                const isSingle = isStart && isEnd
                const isCurrentMonth = isSameMonth(day, viewMonth)
                const isTodayDate = isToday(day)

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleDayClick(dayStr)}
                    onMouseEnter={() => {
                      if (draftStart && !isDisabled) setHoverStr(dayStr)
                    }}
                    className={`h-8 w-full text-xs font-mono font-medium tabular-nums transition-colors flex items-center justify-center relative ${
                      isDisabled
                        ? 'text-stone-300 dark:text-stone-700 cursor-not-allowed opacity-50'
                        : 'cursor-pointer'
                    } ${
                      isStart || isEnd
                        ? `bg-[#C2410C] dark:bg-[#EA580C] text-white font-semibold ${
                            isSingle ? 'rounded-xl' : isStart ? 'rounded-l-xl' : 'rounded-r-xl'
                          }`
                        : isInRange
                        ? 'bg-[#C2410C]/12 dark:bg-[#FB923C]/18 text-[#9A3412] dark:text-[#FDBA74] rounded-none'
                        : isCurrentMonth
                        ? 'text-stone-800 dark:text-stone-200 hover:bg-[#FAF7F2] dark:hover:bg-[#161412] rounded-xl'
                        : 'text-stone-300 dark:text-stone-600 opacity-50 hover:opacity-80 rounded-xl'
                    }`}
                  >
                    <span>{format(day, 'd')}</span>
                    {isTodayDate && !isStart && !isEnd && (
                      <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-[#C2410C] dark:bg-[#FB923C]" />
                    )}
                  </button>
                )
              })}
            </div>

            <div className="pt-3 mt-3 border-t border-stone-900/8 dark:border-stone-100/8 flex items-center justify-between">
              <button
                type="button"
                onClick={handleJumpToday}
                className="text-[11px] font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" strokeWidth={1.75} />
                <span>วันนี้ ({format(new Date(), 'dd/MM/yyyy')})</span>
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-[11px] font-medium text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-100 px-2 py-1 rounded-lg hover:bg-[#FAF7F2] dark:hover:bg-[#161412] transition-colors cursor-pointer"
              >
                ปิด
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
