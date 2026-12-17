'use client'

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Clock, Check } from 'lucide-react'

interface TimePicker24hProps {
  value: string // 'HH:mm' e.g. '10:00', '13:30'
  onChange: (timeStr: string) => void
  className?: string
  disabled?: boolean
  align?: 'left' | 'right'
}

const ITEM_HEIGHT = 40 // exactly 40px per item
const VISIBLE_ROWS = 5 // 5 items visible
const CONTAINER_HEIGHT = ITEM_HEIGHT * VISIBLE_ROWS // 200px
const PADDING_OFFSET = ITEM_HEIGHT * 2 // 80px (centers the 3rd row)

export function TimePicker24h({
  value,
  onChange,
  className = '',
  disabled = false,
  align = 'left',
}: TimePicker24hProps) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const hourScrollRef = useRef<HTMLDivElement>(null)
  const minuteScrollRef = useRef<HTMLDivElement>(null)

  // Normalize HH:mm from prop
  const normalizedValue = value ? value.slice(0, 5) : '10:00'
  const [propH, propM] = useMemo(() => {
    const parts = normalizedValue.split(':')
    const h = parts[0] ? parts[0].padStart(2, '0') : '10'
    const m = parts[1] ? parts[1].padStart(2, '0') : '00'
    return [h, m]
  }, [normalizedValue])

  // Draft state displayed in popover
  const [selectedH, setSelectedH] = useState(propH)
  const [selectedM, setSelectedM] = useState(propM)

  // Hours (00 - 23)
  const hours = useMemo(() => {
    const list: string[] = []
    for (let i = 0; i < 24; i++) {
      list.push(String(i).padStart(2, '0'))
    }
    return list
  }, [])

  // Minutes (00 - 59)
  const minutes = useMemo(() => {
    const list: string[] = []
    for (let i = 0; i < 60; i++) {
      list.push(String(i).padStart(2, '0'))
    }
    return list
  }, [])

  // Flag to avoid firing onChange while we programmatically jump to the initial position
  const isInitializingRef = useRef(false)
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null)

  // Instant scroll jump to exact hour and minute
  const jumpToTime = useCallback((h: string, m: string) => {
    isInitializingRef.current = true
    setSelectedH(h)
    setSelectedM(m)

    const hourIdx = Number(h)
    const minIdx = Number(m)

    if (hourScrollRef.current) {
      hourScrollRef.current.scrollTop = hourIdx * ITEM_HEIGHT
    }
    if (minuteScrollRef.current) {
      minuteScrollRef.current.scrollTop = minIdx * ITEM_HEIGHT
    }

    setTimeout(() => {
      isInitializingRef.current = false
    }, 50)
  }, [])

  // On open, immediately set and jump to the exact time currently in input
  useEffect(() => {
    if (isOpen) {
      jumpToTime(propH, propM)
      const frame = requestAnimationFrame(() => {
        jumpToTime(propH, propM)
      })
      return () => cancelAnimationFrame(frame)
    }
  }, [isOpen, propH, propM, jumpToTime])

  // Handle Hour Scroll
  const handleHourScroll = useCallback(() => {
    const el = hourScrollRef.current
    if (!el || isInitializingRef.current) return

    const rawIndex = Math.round(el.scrollTop / ITEM_HEIGHT)
    const clampedIndex = Math.max(0, Math.min(23, rawIndex))
    const currentHour = String(clampedIndex).padStart(2, '0')

    setSelectedH(currentHour)

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    debounceTimerRef.current = setTimeout(() => {
      onChange(`${currentHour}:${selectedM}`)
    }, 50)
  }, [onChange, selectedM])

  // Handle Minute Scroll
  const handleMinuteScroll = useCallback(() => {
    const el = minuteScrollRef.current
    if (!el || isInitializingRef.current) return

    const rawIndex = Math.round(el.scrollTop / ITEM_HEIGHT)
    const clampedIndex = Math.max(0, Math.min(59, rawIndex))
    const currentMinute = String(clampedIndex).padStart(2, '0')

    setSelectedM(currentMinute)

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    debounceTimerRef.current = setTimeout(() => {
      onChange(`${selectedH}:${currentMinute}`)
    }, 50)
  }, [onChange, selectedH])

  // Click on a specific hour item
  function handleSelectHourItem(h: string) {
    setSelectedH(h)
    onChange(`${h}:${selectedM}`)
    if (hourScrollRef.current) {
      hourScrollRef.current.scrollTo({
        top: Number(h) * ITEM_HEIGHT,
        behavior: 'smooth',
      })
    }
  }

  // Click on a specific minute item
  function handleSelectMinuteItem(m: string) {
    setSelectedM(m)
    onChange(`${selectedH}:${m}`)
    if (minuteScrollRef.current) {
      minuteScrollRef.current.scrollTo({
        top: Number(m) * ITEM_HEIGHT,
        behavior: 'smooth',
      })
    }
  }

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

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full h-11 flex items-center justify-between px-3.5 bg-[#FAF7F2]/70 hover:bg-white dark:bg-[#161412] dark:hover:bg-[#1E1B18] border rounded-xl text-sm font-mono font-medium tabular-nums text-stone-900 dark:text-stone-100 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed group ${
          isOpen
            ? 'border-[#C2410C] dark:border-[#FB923C] ring-2 ring-[#C2410C]/15 bg-white dark:bg-[#1E1B18]'
            : 'border-stone-900/12 dark:border-stone-100/12'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <Clock
            className="w-4 h-4 text-stone-400 group-hover:text-[#C2410C] dark:group-hover:text-[#FB923C] transition-colors"
            strokeWidth={1.5}
          />
          <span>{normalizedValue}</span>
        </div>
        <span className="text-xs font-sans text-stone-500 dark:text-stone-400 font-medium">
          น.
        </span>
      </button>

      {/* Dual Column Scroll Popover */}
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
            {/* Header / Current Time Preview */}
            <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-stone-900/8 dark:border-stone-100/8">
              <div className="text-xs font-medium text-stone-600 dark:text-stone-400 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                <span>เลือกเวลา (24 ชม.)</span>
              </div>
              <div className="px-2.5 py-1 bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/10 dark:border-stone-100/10 rounded-lg text-xs font-mono font-semibold tabular-nums text-[#C2410C] dark:text-[#FB923C]">
                {selectedH}:{selectedM} น.
              </div>
            </div>

            {/* Column Headers */}
            <div className="grid grid-cols-2 text-center text-xs font-medium text-stone-500 dark:text-stone-400 mb-1.5">
              <span>ชั่วโมง</span>
              <span>นาที</span>
            </div>

            {/* Dual Scroll Wheel Area */}
            <div
              className="relative grid grid-cols-2 gap-2 overflow-hidden rounded-xl bg-[#FAF7F2]/60 dark:bg-[#161412]/60"
              style={{ height: `${CONTAINER_HEIGHT}px` }}
            >
              {/* Highlight selection bar in center */}
              <div
                className="absolute left-1.5 right-1.5 pointer-events-none rounded-xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 z-0"
                style={{
                  top: `${PADDING_OFFSET}px`,
                  height: `${ITEM_HEIGHT}px`,
                }}
              />

              {/* Hours Column (00 - 23) */}
              <div
                ref={hourScrollRef}
                onScroll={handleHourScroll}
                className="relative z-10 overflow-y-auto pr-1 border-r border-stone-900/8 dark:border-stone-100/8 snap-y snap-mandatory"
                style={{
                  paddingTop: `${PADDING_OFFSET}px`,
                  paddingBottom: `${PADDING_OFFSET}px`,
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none',
                }}
              >
                {hours.map((h) => {
                  const isSelected = selectedH === h
                  return (
                    <button
                      key={h}
                      type="button"
                      onClick={() => handleSelectHourItem(h)}
                      style={{ height: `${ITEM_HEIGHT}px` }}
                      className={`w-full flex items-center justify-center font-mono tabular-nums transition-colors duration-150 snap-center cursor-pointer ${
                        isSelected
                          ? 'text-[#C2410C] dark:text-[#FB923C] font-semibold text-sm'
                          : 'text-stone-400 dark:text-stone-500 font-normal text-xs hover:text-stone-800 dark:hover:text-stone-200'
                      }`}
                    >
                      {h}
                    </button>
                  )
                })}
              </div>

              {/* Minutes Column (00 - 59) */}
              <div
                ref={minuteScrollRef}
                onScroll={handleMinuteScroll}
                className="relative z-10 overflow-y-auto pr-1 snap-y snap-mandatory"
                style={{
                  paddingTop: `${PADDING_OFFSET}px`,
                  paddingBottom: `${PADDING_OFFSET}px`,
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none',
                }}
              >
                {minutes.map((m) => {
                  const isSelected = selectedM === m
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleSelectMinuteItem(m)}
                      style={{ height: `${ITEM_HEIGHT}px` }}
                      className={`w-full flex items-center justify-center font-mono tabular-nums transition-colors duration-150 snap-center cursor-pointer ${
                        isSelected
                          ? 'text-[#C2410C] dark:text-[#FB923C] font-semibold text-sm'
                          : 'text-stone-400 dark:text-stone-500 font-normal text-xs hover:text-stone-800 dark:hover:text-stone-200'
                      }`}
                    >
                      {m}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Footer Confirm Action */}
            <div className="pt-2.5 mt-2 border-t border-stone-900/8 dark:border-stone-100/8 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onChange(`${selectedH}:${selectedM}`)
                  setIsOpen(false)
                }}
                className="w-full h-10 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" strokeWidth={1.5} />
                <span className="tabular-nums">ตกลง ({selectedH}:{selectedM} น.)</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
