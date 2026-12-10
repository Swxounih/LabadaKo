import { forwardRef } from 'react';

/**
 * Table Component
 * Responsive table with sorting and hover support
 */
const Table = forwardRef(({
  columns = [],
  data = [],
  keyField = 'id',
  onRowClick,
  emptyMessage = 'No data available.',
  className = '',
  stickyHeader = false,
  ...props
}, ref) => {
  return (
    <div className={`overflow-x-auto ${className}`} ref={ref} {...props}>
      <table className="w-full text-sm" role="grid">
        <thead className={`${stickyHeader ? 'sticky top-0' : ''} bg-slate-50 dark:bg-slate-800/50`}>
          <tr className="text-left text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
            {columns.map((column) => (
              <th
                key={column.key}
                className={`px-3 py-2.5 font-medium whitespace-nowrap ${column.className || ''} ${column.align ? `text-${column.align}` : ''}`}
                style={{ width: column.width }}
                scope="col"
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
          {data.length > 0 ? (
            data.map((row, rowIndex) => (
              <tr
                key={row[keyField] || rowIndex}
                className={`
                  hover:bg-slate-50 dark:hover:bg-slate-800/50
                  transition-colors duration-100
                  ${onRowClick ? 'cursor-pointer' : ''}
                  ${row._highlight ? 'bg-amber-50 dark:bg-amber-900/20' : ''}
                `}
                onClick={() => onRowClick?.(row)}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={`px-3 py-3 whitespace-nowrap ${column.className || ''} ${column.align ? `text-${column.align}` : ''}`}
                  >
                    {column.render ? column.render(row[column.key], row) : row[column.key]}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={columns.length} className="px-3 py-8 text-center text-slate-500 dark:text-slate-400">
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
});

Table.displayName = 'Table';

export default Table;