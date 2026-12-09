import { useId } from 'react';
import { paginationState, pageNumbers } from '../utils/pagination';

export default function TablePagination({ total, page, pageSize, onPageChange, onPageSizeChange, label, sizes = [10, 25, 50] }) {
  const sizeId = useId();
  const current = paginationState(total, page, pageSize);
  // Small lists and empty results keep their existing presentation.
  if (!total || (total <= sizes[0] && pageSize === sizes[0])) return null;
  const buttonClass = 'min-h-8 rounded-lg border border-slate-200 px-2 py-1.5 text-xs hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 disabled:cursor-not-allowed disabled:opacity-40';
  return <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p role="status">Showing {current.start}–{current.end} of {total} records</p>
      <label htmlFor={sizeId} className="flex items-center gap-2">Rows per page
        <select id={sizeId} value={pageSize} onChange={event => onPageSizeChange(Number(event.target.value))}
          className="min-h-8 rounded-lg border border-slate-200 bg-white px-2 py-1 focus:outline-none focus:ring-2 focus:ring-sky-500">
          {sizes.map(size => <option key={size} value={size}>{size}</option>)}
        </select>
      </label>
    </div>
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
      <span>Page {current.page} of {current.pages}</span>
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" disabled={current.page === 1} onClick={() => onPageChange(current.page - 1)} className={buttonClass}>Previous</button>
        {pageNumbers(current.page, current.pages).map(number => typeof number === 'number'
          ? <button type="button" key={number} aria-label={`Go to page ${number}`} aria-current={number === current.page ? 'page' : undefined}
            onClick={() => onPageChange(number)} className={`${buttonClass} min-w-8 ${number === current.page ? 'border-sky-600 bg-sky-600 font-medium text-white hover:bg-sky-700' : ''}`}>{number}</button>
          : <span key={number} aria-hidden="true" className="px-1">…</span>)}
        <button type="button" disabled={current.page === current.pages} onClick={() => onPageChange(current.page + 1)} className={buttonClass}>Next</button>
      </div>
    </div>
  </nav>;
}
