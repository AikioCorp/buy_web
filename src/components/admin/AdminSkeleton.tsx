import React from 'react'

export interface AdminSkeletonProps {
  variant?: 'cards' | 'table' | 'list' | 'kpi'
  count?: number
  columns?: number
}

export const AdminSkeleton: React.FC<AdminSkeletonProps> = ({
  variant = 'table',
  count = 6,
  columns = 5,
}) => {
  if (variant === 'kpi') {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm animate-pulse"
          >
            <div className="flex items-start justify-between">
              <div className="space-y-2 flex-1">
                <div className="h-3 w-20 bg-gray-200 rounded" />
                <div className="h-7 w-16 bg-gray-200 rounded-lg" />
              </div>
              <div className="w-10 h-10 bg-gray-100 rounded-xl" />
            </div>
            <div className="mt-3 h-1.5 w-full bg-gray-100 rounded-full" />
          </div>
        ))}
      </div>
    )
  }

  if (variant === 'cards') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm animate-pulse space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-gray-200 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-3/4 bg-gray-200 rounded" />
                <div className="h-3 w-1/2 bg-gray-100 rounded" />
              </div>
            </div>
            <div className="space-y-2">
              <div className="h-3 w-full bg-gray-100 rounded" />
              <div className="h-3 w-2/3 bg-gray-100 rounded" />
            </div>
            <div className="flex gap-2 pt-2 border-t border-gray-50">
              <div className="h-8 flex-1 bg-gray-100 rounded-lg" />
              <div className="h-8 flex-1 bg-gray-100 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    )
  }

  if (variant === 'list') {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-100">
        {Array.from({ length: count }).map((_, idx) => (
          <div key={idx} className="p-4 flex items-center gap-4 animate-pulse">
            <div className="w-10 h-10 rounded-xl bg-gray-200 shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-48 bg-gray-200 rounded" />
              <div className="h-3 w-32 bg-gray-100 rounded" />
            </div>
            <div className="h-6 w-20 bg-gray-100 rounded-full" />
            <div className="h-8 w-24 bg-gray-100 rounded-lg" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="p-4 border-b border-gray-100 bg-gray-50/70 flex gap-4 animate-pulse">
        {Array.from({ length: columns }).map((_, idx) => (
          <div key={idx} className="h-3 flex-1 bg-gray-200 rounded" />
        ))}
      </div>
      <div className="divide-y divide-gray-100">
        {Array.from({ length: count }).map((_, rowIdx) => (
          <div key={rowIdx} className="p-4 flex items-center gap-4 animate-pulse">
            {Array.from({ length: columns }).map((_, colIdx) => (
              <div
                key={colIdx}
                className={`h-4 flex-1 rounded ${colIdx === 0 ? 'bg-gray-200' : 'bg-gray-100'}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export interface AdminEmptyStateProps {
  icon: React.ReactNode
  title: string
  description?: string
  action?: React.ReactNode
}

export const AdminEmptyState: React.FC<AdminEmptyStateProps> = ({
  icon,
  title,
  description,
  action,
}) => {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-12 text-center">
      <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center mx-auto mb-4">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-gray-900">{title}</h3>
      {description && (
        <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">{description}</p>
      )}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  )
}
