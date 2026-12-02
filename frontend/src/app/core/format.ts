import type { Alert, Severity } from './models';

const formatter = new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeStyle: 'short' });

/** Local date and time, or an empty string for a missing or invalid value. */
export function formatTime(value: string | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : formatter.format(date);
}

/** Tailwind classes for each severity. The label is always written out too. */
export const SEVERITY_STYLE: Record<Severity, { edge: string; pill: string }> = {
  Extreme: { edge: 'border-l-red-700', pill: 'bg-red-700 text-white border-red-700' },
  Severe: { edge: 'border-l-orange-600', pill: 'bg-orange-100 text-orange-900 border-orange-600' },
  Moderate: {
    edge: 'border-l-yellow-500',
    pill: 'bg-yellow-100 text-yellow-900 border-yellow-600',
  },
  Minor: { edge: 'border-l-blue-400', pill: 'bg-blue-50 text-blue-900 border-blue-400' },
  Unknown: { edge: 'border-l-slate-400', pill: 'bg-slate-100 text-slate-700 border-slate-400' },
};

export function severityStyle(severity: Severity) {
  return SEVERITY_STYLE[severity] ?? SEVERITY_STYLE.Unknown;
}

export interface QualityFlag {
  label: string;
  tone: 'ok' | 'warn' | 'pending';
}

export const FLAG_STYLE: Record<QualityFlag['tone'], string> = {
  ok: 'bg-green-50 text-green-800 border-green-300',
  warn: 'bg-amber-50 text-amber-900 border-amber-400',
  pending: 'bg-slate-100 text-slate-600 border-slate-300',
};

/**
 * One short quality label for the list. The report arrives shortly after the
 * alert, so it can be missing.
 */
export function qualityFlag(alert: Pick<Alert, 'qualityReport'>): QualityFlag {
  const report = alert.qualityReport;
  if (!report) return { label: 'Quality check pending', tone: 'pending' };
  if (report.missing.length > 0) {
    return { label: `Missing ${report.missing.join(', ')}`, tone: 'warn' };
  }
  if (report.confusing.length > 0) return { label: 'Unclear wording', tone: 'warn' };
  return { label: 'Quality checked', tone: 'ok' };
}