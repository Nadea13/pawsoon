'use client'

import { Check } from 'lucide-react'

export interface StageStep {
  num: number
  title: string
}

interface StageStepperProps {
  steps: StageStep[]
  currentStep: number // 1-based; > steps.length marks all steps done
  lang: string
  ariaLabel?: string
  activeLabel?: string
  onStepClick?: (stepNum: number) => void
}

export function StageStepper({
  steps,
  currentStep,
  lang,
  ariaLabel,
  activeLabel,
  onStepClick,
}: StageStepperProps) {
  return (
    <nav aria-label={ariaLabel || (lang === 'th' ? 'ขั้นตอนการดำเนินการ' : 'Progress steps')} className="pt-2 pb-1">
      <ol className="flex items-start">
        {steps.map((s, idx) => {
          const isActive = currentStep === s.num
          const isDone = currentStep > s.num
          const canClick = isDone && Boolean(onStepClick)
          const statusLabel = isDone
            ? lang === 'th'
              ? 'เสร็จแล้ว'
              : 'Done'
            : isActive
              ? activeLabel || (lang === 'th' ? 'กำลังกรอก' : 'Current')
              : lang === 'th'
                ? 'ถัดไป'
                : 'Next'

          return (
            <li key={s.num} className="relative flex-1 flex flex-col items-center text-center px-1">
              {idx > 0 && (
                <div
                  aria-hidden="true"
                  className={`absolute top-4 left-0 right-1/2 h-[2px] -translate-y-1/2 transition-colors duration-200 ${
                    currentStep >= s.num
                      ? 'bg-[#0F766E] dark:bg-[#14B8A6]'
                      : 'bg-stone-900/12 dark:bg-stone-100/12'
                  }`}
                />
              )}
              {idx < steps.length - 1 && (
                <div
                  aria-hidden="true"
                  className={`absolute top-4 left-1/2 right-0 h-[2px] -translate-y-1/2 transition-colors duration-200 ${
                    isDone
                      ? 'bg-[#0F766E] dark:bg-[#14B8A6]'
                      : 'bg-stone-900/12 dark:bg-stone-100/12'
                  }`}
                />
              )}

              <button
                type="button"
                disabled={!canClick}
                aria-current={isActive ? 'step' : undefined}
                onClick={() => {
                  if (canClick) onStepClick?.(s.num)
                }}
                className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold tabular-nums transition-colors duration-150 ${
                  isDone
                    ? `bg-[#0F766E] dark:bg-[#14B8A6] text-white ${
                        canClick ? 'hover:bg-[#115E59] dark:hover:bg-[#0D9488] cursor-pointer' : 'cursor-default'
                      }`
                    : isActive
                      ? 'bg-[#C2410C] dark:bg-[#EA580C] text-white outline outline-2 outline-offset-2 outline-[#C2410C]/30 dark:outline-[#FB923C]/35 cursor-default'
                      : 'bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/15 dark:border-stone-100/15 text-stone-500 dark:text-stone-400 cursor-default'
                }`}
              >
                {isDone ? <Check className="w-4 h-4" strokeWidth={2} /> : s.num}
              </button>

              <div className="mt-2.5 space-y-0.5">
                <div
                  className={`text-xs sm:text-sm leading-tight ${
                    isActive
                      ? 'font-semibold text-stone-900 dark:text-stone-100'
                      : isDone
                        ? 'font-medium text-stone-800 dark:text-stone-200'
                        : 'font-medium text-stone-500 dark:text-stone-400'
                  }`}
                >
                  {s.title}
                </div>
                <div
                  className={`text-xs leading-tight ${
                    isDone
                      ? 'text-[#0F766E] dark:text-[#2DD4BF] font-medium'
                      : isActive
                        ? 'text-[#C2410C] dark:text-[#FB923C] font-medium'
                        : 'text-stone-400 dark:text-stone-500'
                  }`}
                >
                  {statusLabel}
                </div>
              </div>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
