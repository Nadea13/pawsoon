'use client'

import React from 'react'

export interface TabItem<T extends string = string> {
  id: T
  label: string
  icon?: React.ReactNode
  count?: number
  badge?: string
}

export interface TabsProps<T extends string = string> {
  items: TabItem<T>[]
  value: T
  onChange: (id: T) => void
  size?: 'sm' | 'md'
  ariaLabel?: string
  className?: string
}

export function Tabs<T extends string = string>({
  items,
  value,
  onChange,
  size = 'md',
  ariaLabel,
  className = '',
}: TabsProps<T>) {
  const buttonSizeClass =
    size === 'sm'
      ? 'h-8 px-2.5 rounded-lg text-xs gap-1.5'
      : 'h-9 px-3.5 rounded-lg text-xs sm:text-sm gap-2'

  const isFullWidth = /\bw-full\b/.test(className)

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`${isFullWidth ? 'flex' : 'inline-flex'} items-center gap-1 p-1 rounded-xl bg-[#F2ECE2]/85 dark:bg-[#161412] border border-stone-900/8 dark:border-stone-100/10 max-w-full overflow-x-auto scrollbar-none ${className}`.trim()}
    >
      {items.map((item) => {
        const isActive = item.id === value
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={`inline-flex items-center justify-center ${isFullWidth ? 'flex-1' : 'shrink-0'} whitespace-nowrap font-medium border transition-[background-color,color,border-color,box-shadow] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C] ${buttonSizeClass} ${
              isActive
                ? 'bg-white dark:bg-[#26221E] text-[#C2410C] dark:text-[#FB923C] border-stone-900/8 dark:border-stone-100/10 shadow-[0_1px_2px_rgba(28,25,23,0.06)]'
                : 'bg-transparent border-transparent text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-white/50 dark:hover:bg-white/5'
            }`}
          >
            {item.icon && (
              <span
                className={`inline-flex items-center shrink-0 ${
                  isActive
                    ? 'text-[#C2410C] dark:text-[#FB923C]'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
                aria-hidden="true"
              >
                {item.icon}
              </span>
            )}
            <span>{item.label}</span>
            {item.count !== undefined && (
              <span
                className={`font-mono tabular-nums text-xs ${
                  isActive
                    ? 'text-[#C2410C]/80 dark:text-[#FB923C]/80'
                    : 'text-stone-400 dark:text-stone-500'
                }`}
              >
                {item.count}
              </span>
            )}
            {item.badge && (
              <span className="text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                {item.badge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
