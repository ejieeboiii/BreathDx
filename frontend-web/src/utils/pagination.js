export function paginationState(total, requestedPage, pageSize) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(requestedPage, pages));
  const offset = (page - 1) * pageSize;
  return {
    page, pages, offset,
    start: total ? offset + 1 : 0,
    end: Math.min(offset + pageSize, total),
  };
}

export function pageNumbers(page, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, index) => index + 1);
  const start = Math.max(2, Math.min(page - 1, pages - 3));
  const end = Math.min(pages - 1, Math.max(page + 1, 4));
  const numbers = [1];
  if (start > 2) numbers.push('before');
  for (let number = start; number <= end; number++) numbers.push(number);
  if (end < pages - 1) numbers.push('after');
  numbers.push(pages);
  return numbers;
}
