import type { Alert, Severity } from '../../alerts/alert';

const COLOURS: Record<Severity, string> = {
  Extreme: '#b91c1c',
  Severe: '#c2410c',
  Moderate: '#a16207',
  Minor: '#475569',
  Unknown: '#475569',
};

/** Feed text must not become markup. */
function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** A plain email: what and where, what to do, then the facts. */
export function emailHtml(alert: Alert, link: string): string {
  const time = (date: Date | string) =>
    new Date(date).toLocaleString('en-CA', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  const missing = alert.qualityReport?.missing ?? [];
  const lines = [
    `<b style="color:${COLOURS[alert.severity]}">${alert.severity} alert: ${escape(alert.hazard)}</b>` +
      (alert.areaName ? `<br>${escape(alert.areaName)}` : ''),
    alert.guidance && `<b>${escape(alert.guidance)}</b>`,
    escape(alert.message),
    missing.length > 0 && `This alert is missing: ${missing.join(', ')}.`,
    [
      `Issued ${time(alert.issuedAt)}`,
      alert.expiresAt && `Ends ${time(alert.expiresAt)}`,
      alert.mandatory && 'Mandatory, sent to everyone in the area',
      `Source: ${escape(alert.source)}`,
    ]
      .filter(Boolean)
      .join('<br>'),
    `<a href="${escape(link)}">View on the map</a>`,
  ];
  const body = lines
    .filter(Boolean)
    .map((line) => `<p>${line as string}</p>`)
    .join('');
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">${body}</div>`;
}
