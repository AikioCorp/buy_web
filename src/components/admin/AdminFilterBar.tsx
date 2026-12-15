import React from 'react'
import { Search, X, RotateCcw } from 'lucide-react'

export interface AdminFilterPill {
  id: string
  label: string
  count?: number
  icon?: React.ReactNode
  activeClassName?: string
}

export interface AdminActiveFilterChip {
  id: string
  label: string
  onRemove: () => void
}

export interface AdminFilterBarProps {
  searchValue?: string
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string
  pills?: AdminFilterPill[]
  activePillId?: string
  onPillChange?: (id: string) => void
  chips?: AdminActiveFilterChip[]
  onResetAll?: () => void
  rightSlot?: React.ReactNode
  secondaryRow?: React.ReactNode
}

export const AdminFilterBar: React.FC<AdminFilterBarProps> = ({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Rechercher...',
  pills,
  activePillId,
  onPillChange,
  chips = [],
  onResetAll,
  rightSlot,
  secondaryRow,
}) => {
  const hasSearch = onSearchChange !== undefined
  const hasPills = Boolean(pills && pills.length > 0 && onPillChange)
  const hasChips = chips.length > 0

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3">
      {(hasSearch || rightSlot) && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {hasSearch && (
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchValue ?? ''}
                onChange={(e) => onSearchChange?.(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pl-10 pr-9 py-2.5 text-sm bg-gray-50/70 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-colors"
              />
              {searchValue && searchValue.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSearchChange?.('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                  aria-label="Effacer la recherche"
                  title="Effacer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
          {rightSlot && <div className="flex items-center gap-2 flex-wrap shrink-0">{rightSlot}</div>}
        </div>
      )}

      {hasPills && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {pills!.map((pill) => {
            const isActive = pill.id === activePillId
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => onPillChange?.(pill.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium transition-all ${
                  isActive
                    ? pill.activeClassName || 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-gray-50 text-gray-700 border border-gray-200/80 hover:bg-gray-100'
                }`}
              >
                {pill.icon}
                <span>{pill.label}</span>
                {pill.count !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                      isActive ? 'bg-white/20 text-white' : 'bg-white text-gray-600 border border-gray-200/70'
                    }`}
                  >
                    {pill.count.toLocaleString('fr-FR')}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      {secondaryRow}

      {hasChips && (
        <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-gray-100">
          <span className="text-xs font-medium text-gray-400">Filtres actifs :</span>
          {chips.map((chip) => (
            <span
              key={chip.id}
              className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-100"
            >
              <span>{chip.label}</span>
              <button
                type="button"
                onClick={chip.onRemove}
                className="p-0.5 rounded-full hover:bg-indigo-200/60 transition-colors"
                aria-label={`Retirer le filtre ${chip.label}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          {onResetAll && (
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-indigo-600 ml-auto transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Tout réinitialiser
            </button>
          )}
        </div>
      )}
    </div>
  )
}
