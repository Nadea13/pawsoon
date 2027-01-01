'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Clock, Check } from 'lucide-react'

const ITEM_HEIGHT = 40 // exactly 40px per item
const VISIBLE_ROWS = 5 // 5 items visible
const CONTAINER_HEIGHT = ITEM_HEIGHT * VISIBLE_ROWS // 200px
const PADDING_OFFSET = ITEM_HEIGHT * 2 // 80px (centers the 3rd row)

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))

function normalizeTime(value: string | undefined, fallback: string): string {
  const raw = (value || fallback).slice(0, 5)
  const [h = '10', m = '00'] = raw.split(':')
  const hh = Math.max(0, Math.min(23, Number(h) || 0))
  const mm = Math.max(0, Math.min(59, Number(m) || 0))
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

function splitTime(value: string): [string, string] {
  const [h = '10', m = '00'] = value.split(':')
  return [h.padStart(2, '0'), m.padStart(2, '0')]
}

interface TimeWheelProps {
  value: string
  isOpen: boolean
  onChange: (next: string) => void
  compact?: boolean
}

function TimeWheel({ value, isOpen, onChange, compact = false }: TimeWheelProps) {
  const hourScrollRef = useRef<HTMLDivElement>(null)
  const minuteScrollRef = useRef<HTMLDivElement>(null)
  const isInitializingRef = useRef(false)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [propH, propM] = splitTime(value)
  const [selectedH, setSelectedH] = useState(propH)
  const [selectedM, setSelectedM] = useState(propM)

  const jumpToTime = useCallback((h: string, m: string) => {
    isInitializingRef.current = true
    setSelectedH(h)
    setSelectedM(m)
    if (hourScrollRef.current) hourScrollRef.current.scrollTop = Number(h) * ITEM_HEIGHT
    if (minuteScrollRef.current) minuteScrollRef.current.scrollTop = Number(m) * ITEM_HEIGHT
    setTimeout(() => {
      isInitializingRef.current = false
    }, 50)
  }, [])

  useEffect(() => {
    if (!isOpen) return
    jumpToTime(propH, propM)
    const frame = requestAnimationFrame(() => jumpToTime(propH, propM))
    return () => cancelAnimationFrame(frame)
  }, [isOpen, propH, propM, jumpToTime])

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    }
  }, [])

  const handleHourScroll = useCallback(() => {
    const el = hourScrollRef.current
    if (!el || isInitializingRef.current) return
    const clamped = Math.max(0, Math.min(23, Math.round(el.scrollTop / ITEM_HEIGHT)))
    const h = String(clamped).padStart(2, '0')
    setSelectedH(h)
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    debounceTimerRef.current = setTimeout(() => onChange(`${h}:${selectedM}`), 50)
  }, [onChange, selectedM])

  const handleMinuteScroll = useCallback(() => {
    const el = minuteScrollRef.current
    if (!el || isInitializingRef.current) return
    const clamped = Math.max(0, Math.min(59, Math.round(el.scrollTop / ITEM_HEIGHT)))
    const m = String(clamped).padStart(2, '0')
    setSelectedM(m)
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    debounceTimerRef.current = setTimeout(() => onChange(`${selectedH}:${m}`), 50)
  }, [onChange, selectedH])

  function selectHour(h: string) {
    setSelectedH(h)
    onChange(`${h}:${selectedM}`)
    hourScrollRef.current?.scrollTo({ top: Number(h) * ITEM_HEIGHT, behavior: 'smooth' })
  }

  function selectMinute(m: string) {
    setSelectedM(m)
    onChange(`${selectedH}:${m}`)
    minuteScrollRef.current?.scrollTo({ top: Number(m) * ITEM_HEIGHT, behavior: 'smooth' })
  }

  return (
    <div>
      <div className="grid grid-cols-2 text-center text-[11px] font-medium text-stone-500 dark:text-stone-400 mb-1">
        <span>{compact ? 'ชม.' : 'ชั่วโมง'}</span>
        <span>นาที</span>
      </div>
      <div
        className="relative grid grid-cols-2 gap-1 overflow-hidden rounded-xl bg-[#FAF7F2]/60 dark:bg-[#161412]/60"
        style={{ height: `${CONTAINER_HEIGHT}px` }}
      >
        <div
          className="absolute left-1 right-1 pointer-events-none rounded-xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 z-0"
          style={{ top: `${PADDING_OFFSET}px`, height: `${ITEM_HEIGHT}px` }}
        />

        <div
          ref={hourScrollRef}
          onScroll={handleHourScroll}
          className="relative z-10 overflow-y-auto border-r border-stone-900/8 dark:border-stone-100/8 snap-y snap-mandatory"
          style={{
            paddingTop: `${PADDING_OFFSET}px`,
            paddingBottom: `${PADDING_OFFSET}px`,
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
          }}
        >
          {HOURS.map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => selectHour(h)}
              style={{ height: `${ITEM_HEIGHT}px` }}
              className={`w-full flex items-center justify-center font-mono tabular-nums transition-colors duration-150 snap-center cursor-pointer ${
                selectedH === h
                  ? 'text-[#C2410C] dark:text-[#FB923C] font-semibold text-sm'
                  : 'text-stone-400 dark:text-stone-500 font-normal text-xs hover:text-stone-800 dark:hover:text-stone-200'
              }`}
            >
              {h}
            </button>
          ))}
        </div>

        <div
          ref={minuteScrollRef}
          onScroll={handleMinuteScroll}
          className="relative z-10 overflow-y-auto snap-y snap-mandatory"
          style={{
            paddingTop: `${PADDING_OFFSET}px`,
            paddingBottom: `${PADDING_OFFSET}px`,
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
          }}
        >
          {MINUTES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => selectMinute(m)}
              style={{ height: `${ITEM_HEIGHT}px` }}
              className={`w-full flex items-center justify-center font-mono tabular-nums transition-colors duration-150 snap-center cursor-pointer ${
                selectedM === m
                  ? 'text-[#C2410C] dark:text-[#FB923C] font-semibold text-sm'
                  : 'text-stone-400 dark:text-stone-500 font-normal text-xs hover:text-stone-800 dark:hover:text-stone-200'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

const NOTCH_BG: Record<'card' | 'tinted', string> = {
  card: 'bg-white dark:bg-[#1E1B18]',
  tinted:
    'bg-[linear-gradient(to_bottom,#FAF7F2_50%,#FFFFFF_50%)] dark:bg-[linear-gradient(to_bottom,#161412_50%,#1E1B18_50%)]',
}

interface TimePicker24hProps {
  value: string // 'HH:mm' e.g. '10:00', '13:30'
  onChange: (timeStr: string) => void
  label?: string
  required?: boolean
  surface?: 'card' | 'tinted'
  className?: string
  disabled?: boolean
  align?: 'left' | 'right'
}

export function TimePicker24h({
  value,
  onChange,
  label,
  required,
  surface = 'card',
  className = '',
  disabled = false,
  align = 'left',
}: TimePicker24hProps) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const normalizedValue = normalizeTime(value, '10:00')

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

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        aria-label={label}
        className={`w-full h-11 flex items-center justify-between px-3 bg-white dark:bg-[#1E1B18] border rounded-xl text-sm font-mono font-medium tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:outline-none transition-[border-color,box-shadow,background-color] duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          isOpen
            ? 'border-[#C2410C] dark:border-[#FB923C] shadow-[inset_0_0_0_0.5px_#C2410C] dark:shadow-[inset_0_0_0_0.5px_#FB923C]'
            : 'border-stone-900/15 dark:border-stone-100/15 hover:border-stone-900/30 dark:hover:border-stone-100/30 focus-visible:border-[#C2410C] dark:focus-visible:border-[#FB923C]'
        }`}
      >
        <div className="flex items-center gap-3">
          <Clock
            className={`w-4 h-4 transition-colors duration-150 ${
              isOpen
                ? 'text-[#C2410C] dark:text-[#FB923C]'
                : 'text-stone-400 dark:text-stone-500'
            }`}
            strokeWidth={1.5}
          />
          <span>{normalizedValue}</span>
        </div>
        <span className="text-xs font-sans text-stone-500 dark:text-stone-400 font-medium">น.</span>
      </button>

      {label && (
        <span
          aria-hidden="true"
          className={`absolute top-0 -translate-y-1/2 left-3 text-[11px] font-medium leading-[1.2] py-0.5 px-1.5 rounded-sm ${NOTCH_BG[surface]} pointer-events-none select-none truncate max-w-[calc(100%-24px)] transition-colors duration-150 ${
            isOpen
              ? 'text-[#C2410C] dark:text-[#FB923C]'
              : 'text-stone-500 dark:text-stone-400'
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
            } top-full mt-1.5 w-64 bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl shadow-xl z-50 p-3 overflow-hidden select-none`}
          >
            <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-stone-900/8 dark:border-stone-100/8">
              <div className="text-xs font-medium text-stone-600 dark:text-stone-400 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                <span>เลือกเวลา (24 ชม.)</span>
              </div>
              <div className="px-2.5 py-1 bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/10 dark:border-stone-100/10 rounded-lg text-xs font-mono font-semibold tabular-nums text-[#C2410C] dark:text-[#FB923C]">
                {normalizedValue} น.
              </div>
            </div>

            <TimeWheel value={normalizedValue} isOpen={isOpen} onChange={onChange} />

            <div className="pt-2.5 mt-2 border-t border-stone-900/8 dark:border-stone-100/8 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onChange(normalizedValue)
                  setIsOpen(false)
                }}
                className="w-full h-11 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" strokeWidth={1.5} />
                <span className="tabular-nums">ตกลง ({normalizedValue} น.)</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

interface TimeRangePicker24hProps {
  startValue: string // 'HH:mm'
  endValue: string // 'HH:mm'
  onChange: (start: string, end: string) => void
  startLabel?: string
  endLabel?: string
  label?: string
  required?: boolean
  surface?: 'card' | 'tinted'
  className?: string
  disabled?: boolean
  align?: 'left' | 'right'
  placement?: 'bottom' | 'top'
}

export function TimeRangePicker24h({
  startValue,
  endValue,
  onChange,
  startLabel = 'เริ่ม',
  endLabel = 'สิ้นสุด',
  label,
  required,
  surface = 'card',
  className = '',
  disabled = false,
  align = 'left',
  placement = 'bottom',
}: TimeRangePicker24hProps) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const normStart = normalizeTime(startValue, '10:00')
  const normEnd = normalizeTime(endValue, '20:00')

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

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        aria-label={label}
        className={`w-full h-11 flex items-center justify-between px-3 bg-white dark:bg-[#1E1B18] border rounded-xl text-sm font-mono font-medium tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:outline-none transition-[border-color,box-shadow,background-color] duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          isOpen
            ? 'border-[#C2410C] dark:border-[#FB923C] shadow-[inset_0_0_0_0.5px_#C2410C] dark:shadow-[inset_0_0_0_0.5px_#FB923C]'
            : 'border-stone-900/15 dark:border-stone-100/15 hover:border-stone-900/30 dark:hover:border-stone-100/30 focus-visible:border-[#C2410C] dark:focus-visible:border-[#FB923C]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Clock
            className={`w-4 h-4 shrink-0 transition-colors duration-150 ${
              isOpen
                ? 'text-[#C2410C] dark:text-[#FB923C]'
                : 'text-stone-400 dark:text-stone-500'
            }`}
            strokeWidth={1.5}
          />
          <span className="truncate">
            {normStart} <span className="text-stone-400 dark:text-stone-500">–</span> {normEnd}
          </span>
        </div>
        <span className="text-xs font-sans text-stone-500 dark:text-stone-400 font-medium shrink-0 ml-2">
          น.
        </span>
      </button>

      {label && (
        <span
          aria-hidden="true"
          className={`absolute top-0 -translate-y-1/2 left-3 text-[11px] font-medium leading-[1.2] py-0.5 px-1.5 rounded-sm ${NOTCH_BG[surface]} pointer-events-none select-none truncate max-w-[calc(100%-24px)] transition-colors duration-150 ${
            isOpen
              ? 'text-[#C2410C] dark:text-[#FB923C]'
              : 'text-stone-500 dark:text-stone-400'
          }`}
        >
          {label}
          {required && <span className="text-rose-500 ml-0.5">*</span>}
        </span>
      )}

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: placement === 'top' ? -4 : 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: placement === 'top' ? -2 : 2 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} ${
              placement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
            } w-[min(calc(100vw-2rem),26rem)] bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl shadow-xl z-50 p-3.5 overflow-hidden select-none`}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-stone-900/8 dark:border-stone-100/8">
              <div className="text-xs font-medium text-stone-600 dark:text-stone-400 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                <span>เลือกช่วงเวลา (24 ชม.)</span>
              </div>
              <div className="px-2.5 py-1 bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/10 dark:border-stone-100/10 rounded-lg text-xs font-mono font-semibold tabular-nums text-[#C2410C] dark:text-[#FB923C] whitespace-nowrap">
                {normStart} – {normEnd} น.
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-medium text-stone-700 dark:text-stone-300">{startLabel}</span>
                  <span className="text-[11px] font-mono font-semibold tabular-nums text-stone-500 dark:text-stone-400">
                    {normStart}
                  </span>
                </div>
                <TimeWheel
                  value={normStart}
                  isOpen={isOpen}
                  compact
                  onChange={(nextStart) => onChange(nextStart, nextStart > normEnd ? nextStart : normEnd)}
                />
              </div>

              <div className="space-y-1.5 sm:pl-3 sm:border-l sm:border-stone-900/8 sm:dark:border-stone-100/8">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-medium text-stone-700 dark:text-stone-300">{endLabel}</span>
                  <span className="text-[11px] font-mono font-semibold tabular-nums text-stone-500 dark:text-stone-400">
                    {normEnd}
                  </span>
                </div>
                <TimeWheel
                  value={normEnd}
                  isOpen={isOpen}
                  compact
                  onChange={(nextEnd) => onChange(normStart, nextEnd < normStart ? normStart : nextEnd)}
                />
              </div>
            </div>

            <div className="pt-3 mt-3 border-t border-stone-900/8 dark:border-stone-100/8">
              <button
                type="button"
                onClick={() => {
                  onChange(normStart, normStart > normEnd ? normStart : normEnd)
                  setIsOpen(false)
                }}
                className="w-full h-11 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" strokeWidth={1.5} />
                <span className="tabular-nums">ตกลง ({normStart} – {normEnd} น.)</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
