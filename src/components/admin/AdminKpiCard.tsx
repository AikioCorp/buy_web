import React from 'react'

export type AdminKpiTone = 'indigo' | 'emerald' | 'amber' | 'red' | 'blue' | 'violet' | 'slate'

export interface AdminKpiCardProps {
  label: string
  value: number | string
  subtitle?: string
  icon: React.ReactNode
  tone?: AdminKpiTone
  active?: boolean
  onClick?: () => void
  /** Proportion 0..100 for the mini bar at the bottom */
  proportion?: number
  /** Shows a pulsing dot when true and numeric value > 0 */
  pulse?: boolean
}

const TONE_STYLES: Record<
  AdminKpiTone,
  {
    iconBg: string
    iconText: string
    ring: string
    activeBg: string
    bar: string
    dot: string
    valueText: string
  }
> = {
  indigo: {
    iconBg: 'bg-indigo-50',
    iconText: 'text-indigo-600',
    ring: 'ring-2 ring-indigo-500 border-indigo-200',
    activeBg: 'bg-indigo-50/40',
    bar: 'bg-indigo-500',
    dot: 'bg-indigo-500',
    valueText: 'text-gray-900',
  },
  violet: {
    iconBg: 'bg-violet-50',
    iconText: 'text-violet-600',
    ring: 'ring-2 ring-violet-500 border-violet-200',
    activeBg: 'bg-violet-50/40',
    bar: 'bg-violet-500',
    dot: 'bg-violet-500',
    valueText: 'text-gray-900',
  },
  emerald: {
    iconBg: 'bg-emerald-50',
    iconText: 'text-emerald-600',
    ring: 'ring-2 ring-emerald-500 border-emerald-200',
    activeBg: 'bg-emerald-50/40',
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
    valueText: 'text-emerald-700',
  },
  amber: {
    iconBg: 'bg-amber-50',
    iconText: 'text-amber-600',
    ring: 'ring-2 ring-amber-500 border-amber-200',
    activeBg: 'bg-amber-50/40',
    bar: 'bg-amber-500',
    dot: 'bg-amber-500',
    valueText: 'text-amber-700',
  },
  red: {
    iconBg: 'bg-red-50',
    iconText: 'text-red-600',
    ring: 'ring-2 ring-red-500 border-red-200',
    activeBg: 'bg-red-50/40',
    bar: 'bg-red-500',
    dot: 'bg-red-500',
    valueText: 'text-red-700',
  },
  blue: {
    iconBg: 'bg-blue-50',
    iconText: 'text-blue-600',
    ring: 'ring-2 ring-blue-500 border-blue-200',
    activeBg: 'bg-blue-50/40',
    bar: 'bg-blue-500',
    dot: 'bg-blue-500',
    valueText: 'text-blue-700',
  },
  slate: {
    iconBg: 'bg-slate-100',
    iconText: 'text-slate-600',
    ring: 'ring-2 ring-slate-400 border-slate-300',
    activeBg: 'bg-slate-50',
    bar: 'bg-slate-500',
    dot: 'bg-slate-500',
    valueText: 'text-gray-900',
  },
}

export const AdminKpiCard: React.FC<AdminKpiCardProps> = ({
  label,
  value,
  subtitle,
  icon,
  tone = 'indigo',
  active = false,
  onClick,
  proportion,
  pulse = false,
}) => {
  const styles = TONE_STYLES[tone]
  const numericValue = typeof value === 'number' ? value : Number(String(value).replace(/[^\d.-]/g, ''))
  const showPulse = pulse && Number.isFinite(numericValue) && numericValue > 0
  const clampedProportion =
    typeof proportion === 'number' && Number.isFinite(proportion)
      ? Math.max(0, Math.min(100, Math.round(proportion)))
      : undefined

  const Tag = onClick ? 'button' : 'div'

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group relative w-full text-left rounded-2xl border bg-white p-4 transition-all duration-150 ${
        active
          ? `${styles.ring} ${styles.activeBg} shadow-sm`
          : 'border-gray-100 shadow-sm hover:border-gray-200 hover:shadow-md'
      } ${onClick ? 'cursor-pointer hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-xs font-medium text-gray-500 truncate">{label}</p>
            {showPulse && (
              <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${styles.dot}`}
                />
                <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${styles.dot}`} />
              </span>
            )}
          </div>
          <p className={`mt-1.5 text-2xl font-bold tracking-tight ${styles.valueText} truncate`}>
            {typeof value === 'number' ? value.toLocaleString('fr-FR') : value}
          </p>
          {subtitle && (
            <p className="mt-0.5 text-xs text-gray-500 truncate">{subtitle}</p>
          )}
        </div>
        <div
          className={`w-10 h-10 rounded-xl ${styles.iconBg} ${styles.iconText} flex items-center justify-center shrink-0 transition-transform duration-150 ${
            onClick ? 'group-hover:scale-105' : ''
          }`}
        >
          {icon}
        </div>
      </div>

      {clampedProportion !== undefined && (
        <div className="mt-3 flex items-center gap-2">
          <div className="h-1.5 flex-1 rounded-full bg-gray-100 overflow-hidden">
            <div
              className={`h-full rounded-full ${styles.bar} transition-all duration-300`}
              style={{ width: `${clampedProportion}%` }}
            />
          </div>
          <span className="text-[11px] font-medium text-gray-400 tabular-nums w-8 text-right">
            {clampedProportion}%
          </span>
        </div>
      )}
    </Tag>
  )
}
