import type { Alert, Severity } from './models';

const formatter = new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeStyle: 'short' });

export function formatTime(value: string | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : formatter.format(date);
}

const clock = new Intl.DateTimeFormat('en-CA', { timeStyle: 'short' });
const monthDay = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric' });

/** "Today 1:21 p.m." for nearby days, otherwise "Dec 3, 1:21 p.m.". */
export function shortTime(value: string, now = new Date()): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(date) - day(now)) / 86_400_000);
  const names: Record<number, string> = { [-1]: 'Yesterday', 0: 'Today', 1: 'Tomorrow' };
  const name = names[days] ?? `${monthDay.format(date)},`;
  return `${name} ${clock.format(date)}`;
}

/** Earthquake messages start with the magnitude, like "M 2.3 - ...". */
export function alertTitle(alert: Pick<Alert, 'hazard' | 'type' | 'message'>): string {
  if (alert.type === 'weather') {
    const headline = /^(.{1,80}?)[\s-]+in effect\s*$/i.exec(alert.message.split('\n')[0]);
    if (headline) return headline[1];
  }
  const magnitude = alert.type === 'earthquake' && /^M ?(-?\d+(\.\d+)?)/.exec(alert.message);
  return magnitude ? `${alert.hazard} M ${magnitude[1]}` : alert.hazard;
}

/** Mandatory first, then extreme and severe. The rest keep their order. */
export function urgentFirst(alerts: Alert[]): Alert[] {
  const rank = (a: Alert) =>
    a.mandatory ? 0 : a.severity === 'Extreme' ? 1 : a.severity === 'Severe' ? 2 : 3;
  return [...alerts].sort((a, b) => rank(a) - rank(b));
}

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
  ok: 'border-transparent text-slate-500',
  warn: 'border-transparent text-slate-700',
  pending: 'border-transparent text-slate-500',
};

export function qualityFlag(alert: Pick<Alert, 'qualityReport'>): QualityFlag {
  const report = alert.qualityReport;
  if (!report) return { label: 'Quality check pending', tone: 'pending' };
  if (report.missing.length > 0) {
    return { label: `Missing ${report.missing.join(', ')}`, tone: 'warn' };
  }
  if (report.confusing.length > 0) return { label: 'Unclear wording', tone: 'warn' };
  return { label: 'Quality checked', tone: 'ok' };
}
