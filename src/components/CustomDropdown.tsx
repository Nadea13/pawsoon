'use client'

import React, { useState, useRef, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronDown, Check, Search } from 'lucide-react'

export interface DropdownOption<T = string> {
  value: T
  label: string
  sublabel?: string | null
  icon?: React.ReactNode
  avatarUrl?: string | null
  avatarFallback?: string
}

const NOTCH_BG: Record<'card' | 'tinted', string> = {
  card: 'bg-white dark:bg-[#1E1B18]',
  tinted:
    'bg-[linear-gradient(to_bottom,#FAF7F2_50%,#FFFFFF_50%)] dark:bg-[linear-gradient(to_bottom,#161412_50%,#1E1B18_50%)]',
}

interface CustomDropdownProps<T = string> {
  value: T
  onChange: (value: T) => void
  options: DropdownOption<T>[]
  placeholder?: string
  prefixIcon?: React.ReactNode
  className?: string
  dropdownWidth?: string
  align?: 'left' | 'right'
  disabled?: boolean
  searchable?: boolean
  searchPlaceholder?: string
  size?: 'sm' | 'md'
  label?: string
  required?: boolean
  surface?: 'card' | 'tinted'
}

export function CustomDropdown<T extends string = string>({
  value,
  onChange,
  options,
  placeholder = 'Select option...',
  prefixIcon,
  className = '',
  dropdownWidth = 'w-64',
  align = 'left',
  disabled = false,
  searchable = false,
  searchPlaceholder = 'ค้นหา...',
  size = 'sm',
  label,
  required = false,
  surface = 'card',
}: CustomDropdownProps<T>) {
  const [isOpen, setIsOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  // Find currently selected option
  const selectedOption = options.find((opt) => opt.value === value)

  // Filter options by search query
  const filteredOptions = useMemo(() => {
    if (!searchQuery.trim()) return options
    const q = searchQuery.toLowerCase().trim()
    return options.filter((opt) => {
      const matchLabel = opt.label.toLowerCase().includes(q)
      const matchSub = opt.sublabel ? opt.sublabel.toLowerCase().includes(q) : false
      return matchLabel || matchSub
    })
  }, [options, searchQuery])

  // Focus search input on open
  useEffect(() => {
    if (isOpen && searchable) {
      setTimeout(() => {
        searchInputRef.current?.focus()
      }, 50)
    } else {
      setSearchQuery('')
    }
  }, [isOpen, searchable])

  // Close on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const hasLabel = Boolean(label)
  const isFloating = Boolean(selectedOption) || isOpen

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        aria-label={hasLabel ? label : undefined}
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full inline-flex items-center justify-between gap-2 rounded-xl border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:outline-none ${
          hasLabel
            ? `h-12 px-3 bg-white dark:bg-[#1E1B18] text-sm text-stone-900 dark:text-stone-100 transition-[border-color,box-shadow,background-color] duration-150 ${
                isOpen
                  ? 'border-[#C2410C] dark:border-[#FB923C] shadow-[inset_0_0_0_0.5px_#C2410C] dark:shadow-[inset_0_0_0_0.5px_#FB923C]'
                  : 'border-stone-900/15 dark:border-stone-100/15 hover:border-stone-900/30 dark:hover:border-stone-100/30 focus-visible:border-[#C2410C] dark:focus-visible:border-[#FB923C]'
              }`
            : `transition-colors ${
                size === 'md'
                  ? 'h-11 px-3.5 bg-[#FAF7F2]/70 hover:bg-white dark:bg-[#161412] dark:hover:bg-[#1E1B18] border-stone-900/12 dark:border-stone-100/12 text-sm text-stone-900 dark:text-stone-100'
                  : 'h-9 px-3 bg-white dark:bg-[#1E1B18] hover:bg-stone-100 dark:hover:bg-[#26221E] border-stone-900/12 dark:border-stone-100/12 text-xs font-medium text-stone-800 dark:text-stone-200'
              } ${
                isOpen
                  ? 'border-[#C2410C] dark:border-[#FB923C] shadow-[inset_0_0_0_0.5px_#C2410C] dark:shadow-[inset_0_0_0_0.5px_#FB923C] bg-white dark:bg-[#1E1B18]'
                  : ''
              }`
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 truncate text-left">
          {selectedOption?.avatarUrl ? (
            <img
              src={selectedOption.avatarUrl}
              alt={selectedOption.label}
              className="w-5 h-5 rounded-lg object-cover shrink-0 border border-stone-200 dark:border-stone-700"
            />
          ) : selectedOption?.avatarFallback ? (
            <div className="w-5 h-5 rounded-lg bg-[#C2410C] text-white flex items-center justify-center font-semibold text-xs shrink-0">
              {selectedOption.avatarFallback}
            </div>
          ) : (
            prefixIcon || selectedOption?.icon
          )}

          <span
            className={`truncate ${
              hasLabel || size === 'md' ? 'font-normal' : 'font-semibold'
            } ${selectedOption ? 'text-stone-900 dark:text-stone-100' : 'text-stone-400 dark:text-stone-500 font-normal'}`}
          >
            {selectedOption ? selectedOption.label : hasLabel ? '\u00A0' : placeholder}
          </span>
        </div>

        <ChevronDown
          className={`w-4 h-4 text-stone-400 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-[#C2410C] dark:text-[#FB923C]' : ''
          }`}
          strokeWidth={1.5}
        />
      </button>

      {hasLabel && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute max-w-[calc(100%-3rem)] truncate transition-all duration-150 ${
            isFloating
              ? `top-0 -translate-y-1/2 left-3 text-[11px] font-medium leading-[1.2] py-0.5 px-1.5 rounded-sm ${NOTCH_BG[surface]} ${
                  isOpen
                    ? 'text-[#C2410C] dark:text-[#FB923C]'
                    : 'text-stone-500 dark:text-stone-400'
                }`
              : `top-1/2 -translate-y-1/2 ${
                  prefixIcon ? 'left-9' : 'left-3'
                } text-sm font-normal text-stone-400 dark:text-stone-500 bg-transparent px-0 py-0`
          }`}
        >
          {label}
          {required && <span className="text-rose-500 ml-0.5">*</span>}
        </span>
      )}

      {/* Popover Dropdown Menu */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 5, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.97 }}
            transition={{ duration: 0.12, ease: 'easeOut' }}
            className={`absolute ${
              align === 'right' ? 'right-0' : 'left-0'
            } top-full mt-1.5 ${dropdownWidth} max-w-[92vw] bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl shadow-xl z-50 p-1.5 space-y-1 overflow-hidden`}
          >
            {/* Optional Search Bar */}
            {searchable && (
              <div className="relative px-1 pt-1 pb-1">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    placeholder={searchPlaceholder}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full h-9 bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 rounded-xl pl-8 pr-3 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:outline-none focus:border-[#C2410C] dark:focus:border-[#FB923C]"
                  />
                </div>
              </div>
            )}

            {/* List */}
            <div className="max-h-60 overflow-y-auto space-y-0.5 pr-0.5 custom-scrollbar">
              {filteredOptions.length === 0 ? (
                <div className="p-3 text-center text-xs text-stone-400 dark:text-stone-500">
                  ไม่พบข้อมูลที่ค้นหา
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = opt.value === value
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      onClick={() => {
                        onChange(opt.value)
                        setIsOpen(false)
                      }}
                      className={`w-full flex items-center justify-between p-2 rounded-xl text-xs transition-colors cursor-pointer text-left border ${
                        isSelected
                          ? 'bg-[#FFF7ED] dark:bg-[#C2410C]/15 text-[#C2410C] dark:text-[#FB923C] font-medium border-[#C2410C]/20 dark:border-[#FB923C]/20'
                          : 'hover:bg-[#FAF7F2] dark:hover:bg-[#26221E] text-stone-800 dark:text-stone-200 font-medium border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {opt.avatarUrl ? (
                          <img
                            src={opt.avatarUrl}
                            alt={opt.label}
                            className="w-7 h-7 rounded-lg object-cover border border-stone-200 dark:border-stone-700 shrink-0"
                          />
                        ) : opt.avatarFallback ? (
                          <div className="w-7 h-7 rounded-lg bg-[#C2410C] text-white flex items-center justify-center font-semibold text-xs shrink-0">
                            {opt.avatarFallback}
                          </div>
                        ) : (
                          opt.icon && <div className="shrink-0">{opt.icon}</div>
                        )}

                        <div className="truncate">
                          <div className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                            {opt.label}
                          </div>
                          {opt.sublabel && (
                            <div className="text-xs text-stone-500 dark:text-stone-400 truncate">
                              {opt.sublabel}
                            </div>
                          )}
                        </div>
                      </div>

                      {isSelected && (
                        <Check className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 ml-2" />
                      )}
                    </button>
                  )
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
