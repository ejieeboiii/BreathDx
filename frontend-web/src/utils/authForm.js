export const authInputClass = 'mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100';
export const authLabelClass = 'block text-xs font-bold uppercase tracking-[0.14em] text-slate-500';
export const authButtonClass = 'w-full rounded-xl bg-sky-600 py-3 font-semibold text-white shadow-lg shadow-sky-600/30 transition-colors hover:bg-sky-700 disabled:opacity-50';

export function errorMessage(err, fallback = 'Something went wrong. Please try again.') {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) return detail.map((item) => item.msg).join(', ');
  if (err?.request && !err?.response) return 'Cannot reach the server. Check your connection and try again.';
  return fallback;
}

/** Mirrors the server rule: at least 8 characters with a letter and a number. */
export function passwordProblems(password) {
  const problems = [];
  if (password.length < 8) problems.push('at least 8 characters');
  if (!/[A-Za-z]/.test(password)) problems.push('a letter');
  if (!/\d/.test(password)) problems.push('a number');
  return problems;
}
