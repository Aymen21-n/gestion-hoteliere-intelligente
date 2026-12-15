import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Skeleton } from './Skeleton'

export type DataTableColumn<T> = {
  key: keyof T
  header: ReactNode
  render?: (value: T[keyof T], row: T) => ReactNode
  sortable?: boolean
  align?: 'left' | 'center' | 'right'
  sortValue?: (row: T) => string | number | Date | null | undefined
}

type DataTableProps<T> = {
  columns: DataTableColumn<T>[]
  data: T[]
  loading?: boolean
  emptyMessage?: string
  emptyState?: ReactNode
  pageSize?: number
  rowKey?: (row: T, index: number) => string | number
  caption?: string
}

function compareValues(
  left: string | number | Date | null | undefined,
  right: string | number | Date | null | undefined,
) {
  if (left == null) return right == null ? 0 : -1
  if (right == null) return 1
  if (left instanceof Date || right instanceof Date) {
    const leftTime = left instanceof Date ? left.getTime() : new Date(left).getTime()
    const rightTime = right instanceof Date ? right.getTime() : new Date(right).getTime()
    return leftTime - rightTime
  }
  if (typeof left === 'number' && typeof right === 'number') return left - right
  return String(left).localeCompare(String(right), 'fr', {
    numeric: true,
    sensitivity: 'base',
  })
}

function toSortableValue(value: unknown): string | number | Date | null | undefined {
  if (value == null || typeof value === 'string' || typeof value === 'number' || value instanceof Date) {
    return value
  }
  return String(value)
}

/**
 * Affiche des données triables et paginées dans un tableau accessible.
 * Indique l'alignement numérique avec `align: 'right'` sur la colonne concernée.
 */
export function DataTable<T>({
  columns,
  data,
  loading = false,
  emptyMessage = 'Aucun résultat à afficher.',
  emptyState,
  pageSize = 10,
  rowKey,
  caption,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<keyof T | null>(null)
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(0)
  const safePageSize = Math.max(1, pageSize)

  const sortedData = useMemo(() => {
    if (sortKey === null) return data
    const column = columns.find((item) => item.key === sortKey)
    if (!column) return data
    return [...data].sort((left, right) => {
      const leftValue = column.sortValue
        ? column.sortValue(left)
        : toSortableValue(left[sortKey])
      const rightValue = column.sortValue
        ? column.sortValue(right)
        : toSortableValue(right[sortKey])
      const comparison = compareValues(leftValue, rightValue)
      return sortDirection === 'asc' ? comparison : -comparison
    })
  }, [columns, data, sortDirection, sortKey])

  const pageCount = Math.max(1, Math.ceil(sortedData.length / safePageSize))
  const currentPage = Math.min(page, pageCount - 1)
  const visibleData = sortedData.slice(
    currentPage * safePageSize,
    (currentPage + 1) * safePageSize,
  )

  function toggleSort(key: keyof T) {
    if (sortKey === key) {
      setSortDirection((direction) => (direction === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDirection('asc')
    }
    setPage(0)
  }

  return (
    <div className="ui-data-table">
      <div className="ui-data-table__scroll">
        <table>
          {caption && <caption className="ui-sr-only">{caption}</caption>}
          <thead className="sticky top-0 z-10 bg-[var(--color-surface)]">
            <tr>
              {columns.map((column) => {
                const isSorted = sortKey === column.key
                return (
                  <th
                    key={String(column.key)}
                    scope="col"
                    style={{ textAlign: column.align ?? 'left' }}
                    aria-sort={
                      column.sortable && isSorted
                        ? sortDirection === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : undefined
                    }
                  >
                    {column.sortable ? (
                      <button
                        className="ui-data-table__sort"
                        type="button"
                        aria-label={`Trier par ${String(column.header)}`}
                        onClick={() => toggleSort(column.key)}
                      >
                        {column.header}
                        {isSorted ? (
                          sortDirection === 'asc'
                            ? <ArrowUp size={14} />
                            : <ArrowDown size={14} />
                        ) : (
                          <ArrowUpDown size={14} />
                        )}
                      </button>
                    ) : column.header}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: Math.min(safePageSize, 5) }, (_, rowIndex) => (
                <tr key={`skeleton-${rowIndex}`} className="border-b border-[var(--color-border)]" aria-hidden="true">
                  {columns.map((column, columnIndex) => (
                    <td className="px-4 py-4" key={`${String(column.key)}-${columnIndex}`}>
                      <Skeleton className="ui-data-table__skeleton" />
                    </td>
                  ))}
                </tr>
              ))
            ) : data.length === 0 ? (
              <tr>
                <td className="ui-data-table__empty px-4 py-6" colSpan={columns.length || 1}>
                  {emptyState ?? emptyMessage}
                </td>
              </tr>
            ) : (
              visibleData.map((row, rowIndex) => (
                <tr
                  className="border-b border-[var(--color-border)] transition-colors hover:bg-[var(--color-border)]/20"
                  key={rowKey ? rowKey(row, rowIndex) : rowIndex}
                >
                  {columns.map((column) => (
                    <td className="px-4 py-4" key={String(column.key)} style={{ textAlign: column.align ?? 'left' }}>
                      {column.render
                        ? column.render(row[column.key], row)
                        : String(row[column.key] ?? '—')}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {!loading && data.length > 0 && (
        <p className="px-4 py-3 text-sm text-[var(--color-text-muted)]">
          {visibleData.length} résultat{visibleData.length > 1 ? 's' : ''} affiché{visibleData.length > 1 ? 's' : ''} sur {data.length}
        </p>
      )}
      {!loading && data.length > safePageSize && (
        <nav className="ui-data-table__pagination" aria-label="Pagination du tableau">
          <span>
            Page {currentPage + 1} sur {pageCount}
          </span>
          <div>
            <button
              type="button"
              aria-label="Page précédente"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft size={17} />
            </button>
            <button
              type="button"
              aria-label="Page suivante"
              disabled={currentPage >= pageCount - 1}
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </nav>
      )}
    </div>
  )
}
