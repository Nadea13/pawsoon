import React from 'react'

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'accent' | 'solid'

interface BadgeProps {
  tone?: BadgeTone
  dot?: boolean
  className?: string
  children: React.ReactNode
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral:
    'bg-[#FAF7F2] dark:bg-[#161412] text-stone-700 dark:text-stone-300 border-stone-900/10 dark:border-stone-100/10',
  success:
    'bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-[#2DD4BF] border-teal-700/20 dark:border-teal-400/20',
  warning:
    'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-500/25 dark:border-amber-400/25',
  danger:
    'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-500/25 dark:border-rose-400/25',
  accent:
    'bg-[#FFF7ED] dark:bg-[#C2410C]/15 text-[#C2410C] dark:text-[#FB923C] border-[#C2410C]/20 dark:border-[#FB923C]/20',
  solid: 'bg-[#C2410C] dark:bg-[#EA580C] text-white border-transparent',
}

const DOT_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-stone-400',
  success: 'bg-[#0F766E] dark:bg-[#2DD4BF]',
  warning: 'bg-amber-500 dark:bg-amber-400',
  danger: 'bg-rose-600 dark:bg-rose-400',
  accent: 'bg-[#C2410C] dark:bg-[#FB923C]',
  solid: 'bg-white',
}

export function Badge({ tone = 'neutral', dot = false, className = '', children }: BadgeProps) {
  return (
    <span
      className={`h-6 px-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border whitespace-nowrap tabular-nums ${TONE_CLASSES[tone]} ${className}`}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_CLASSES[tone]}`}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  )
}
