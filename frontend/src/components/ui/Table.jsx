import { forwardRef } from 'react';
import { cn } from '../../utils';

/**
 * Table — readable by default, aligned numbers, quiet rules.
 */
const Table = forwardRef(({
  columns = [],
  data = [],
  keyField = 'id',
  onRowClick,
  emptyMessage = 'No data yet.',
  className = '',
  stickyHeader = false,
  caption,
  ...props
}, ref) => {
  return (
    <div className={cn('overflow-x-auto', className)} ref={ref} {...props}>
      <table className="w-full text-left text-[13.5px]">
        {caption && <caption className="pb-3 text-left text-[12.5px] text-muted">{caption}</caption>}
        <thead className={cn(stickyHeader && 'sticky top-0 z-10', 'bg-cloth')}>
          <tr className="border-b border-line text-[12px] text-muted">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  'whitespace-nowrap px-3 py-2.5 font-medium first:pl-4 last:pr-4',
                  column.align === 'right' && 'text-right',
                  column.align === 'center' && 'text-center',
                  column.className
                )}
                style={{ width: column.width }}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.length > 0 ? (
            data.map((row, rowIndex) => (
              <tr
                key={row[keyField] ?? rowIndex}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  'border-b border-line/80 last:border-0',
                  onRowClick && 'cursor-pointer',
                  'transition-colors duration-100 hover:bg-cloth-2/60',
                  row._muted && 'text-muted'
                )}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cn(
                      'px-3 py-3 align-middle first:pl-4 last:pr-4',
                      column.align === 'right' && 'text-right',
                      column.align === 'center' && 'text-center',
                      column.nowrap !== false && 'whitespace-nowrap',
                      column.className
                    )}
                  >
                    {column.render ? column.render(row[column.key], row) : row[column.key]}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={columns.length || 1} className="px-4 py-10 text-center text-[13.5px] text-muted">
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
