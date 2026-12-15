import React from 'react'
import { RefreshCw } from 'lucide-react'

export interface AdminPageHeaderProps {
  icon: React.ReactNode
  title: string
  subtitle?: string
  count?: number | string
  countLabel?: string
  onRefresh?: () => void
  refreshing?: boolean
  actions?: React.ReactNode
  iconGradientClassName?: string
}

export const AdminPageHeader: React.FC<AdminPageHeaderProps> = ({
  icon,
  title,
  subtitle,
  count,
  countLabel,
  onRefresh,
  refreshing = false,
  actions,
  iconGradientClassName = 'from-indigo-600 to-violet-600 shadow-indigo-200',
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="flex items-start sm:items-center gap-3.5 min-w-0">
        <div
          className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${iconGradientClassName} text-white flex items-center justify-center shadow-sm shrink-0`}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight truncate">
              {title}
            </h1>
            {count !== undefined && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                <span>{typeof count === 'number' ? count.toLocaleString('fr-FR') : count}</span>
                {countLabel && <span className="font-medium text-indigo-500">{countLabel}</span>}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-sm text-gray-500 mt-0.5 line-clamp-2">{subtitle}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 hover:border-gray-300 transition-colors disabled:opacity-60"
            title="Actualiser"
          >
            <RefreshCw className={`w-4 h-4 text-gray-500 ${refreshing ? 'animate-spin text-indigo-600' : ''}`} />
            <span className="hidden sm:inline">Actualiser</span>
          </button>
        )}
        {actions}
      </div>
    </div>
  )
}
