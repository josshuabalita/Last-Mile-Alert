import { circle } from '@turf/turf';
import { XMLParser } from 'fast-xml-parser';
import type { Geometry, Point, Polygon, Position } from 'geojson';
import type { Severity } from '../../alerts/alert';
import type { RawAlert } from '../source-adapter';

const LISTS = ['info', 'area', 'polygon', 'circle', 'eventCode', 'parameter'];
const SEVERITIES: Severity[] = ['Extreme', 'Severe', 'Moderate', 'Minor'];
/** Sides of the polygon that stands in for a circle. */
const CIRCLE_STEPS = 64;
/** Broadcast and wireless "immediate" flags, spelled as the feeds do. */
const MANDATORY =
  /^layer:SOREM:[\d.]+:(Broadcast_Immediately|WirelessImmediate)$/i;

const parser = new XMLParser({
  removeNSPrefix: true,
  parseTagValue: false,
  isArray: (name) => LISTS.includes(name),
});

interface CapArea {
  areaDesc?: string;
  polygon?: string[];
  circle?: string[];
}

interface CapInfo {
  language?: string;
  event?: string;
  responseType?: string | string[];
  severity?: Severity;
  eventCode?: { valueName?: string; value?: string }[];
  parameter?: { valueName?: string; value?: string }[];
  expires?: string;
  senderName?: string;
  headline?: string;
  description?: string;
  instruction?: string;
  area?: CapArea[];
}

interface CapAlert {
  identifier?: string;
  sent?: string;
  status?: string;
  msgType?: string;
  scope?: string;
  references?: string;
  info?: CapInfo[];
}

/**
 * Reads a CAP (Common Alerting Protocol) file.
 * Returns nothing for tests and private messages.
 */
export function parseCap(
  xml: string,
  feedName: string,
  now = Date.now(),
): RawAlert | undefined {
  const cap = (parser.parse(xml) as { alert?: CapAlert }).alert;
  if (!cap?.identifier || !cap.sent) {
    throw new Error('Not a CAP alert');
  }
  const { status, scope, msgType = '' } = cap;
  if (status !== 'Actual' || scope !== 'Public') return undefined;
  if (!['Alert', 'Update', 'Cancel'].includes(msgType)) return undefined;

  // English first, since translation is out of scope.
  const infos = cap.info ?? [];
  const english = infos.filter((i) => (i.language ?? 'en').startsWith('en'));
  const chosen = english.length > 0 ? english : infos;
  const active = chosen.filter(
    (i) =>
      ![i.responseType].flat().includes('AllClear') &&
      !(Date.parse(i.expires ?? '') <= now),
  );
  const info = active[0] ?? chosen[0];

  return {
    externalId: cap.identifier,
    source: info?.senderName || feedName,
    hazard: info?.event ?? '',
    type: eventType(info),
    severity: SEVERITIES.includes(info?.severity as Severity)
      ? (info.severity as Severity)
      : 'Unknown',
    area: toGeometry(active.flatMap((i) => i.area ?? [])),
    areaName: areaName(active.flatMap((i) => i.area ?? [])),
    message: [info?.headline, info?.description].filter(Boolean).join('\n'),
    guidance: info?.instruction ?? '',
    issuedAt: cap.sent,
    expiresAt: info?.expires,
    mandatory: active.some(isMandatory) || undefined,
    replaces: referencedIds(cap.references),
    cancelled: msgType === 'Cancel' || active.length === 0,
  };
}

function areaName(areas: CapArea[]): string | undefined {
  const names = areas.map((area) => area.areaDesc?.trim()).filter(Boolean);
  return [...new Set(names)].join(', ') || undefined;
}

function isMandatory(info: CapInfo): boolean {
  return (info.parameter ?? []).some(
    (p) => MANDATORY.test(p.valueName ?? '') && /^yes$/i.test(p.value ?? ''),
  );
}

/** The standard Canadian event code, such as "wildfire". */
function eventType(info: CapInfo | undefined): string {
  const code = info?.eventCode?.find((c) =>
    c.valueName?.startsWith('profile:CAP-CP:Event'),
  )?.value;
  // "other" says little, so the event name is used instead.
  const name = code && code !== 'other' ? code : info?.event;
  return (name || 'other').toLowerCase();
}

/** References look like "sender,identifier,sent sender,identifier,sent". */
function referencedIds(references = ''): string[] {
  return references
    .split(/\s+/)
    .map((reference) => reference.split(',')[1])
    .filter(Boolean);
}

function toGeometry(areas: CapArea[]): Geometry {
  const polygons: Position[][][] = areas
    .flatMap((area) => area.polygon ?? [])
    .map((text) => [text.trim().split(/\s+/).map(toPosition)])
    .filter(([ring]) => ring.length >= 4 && ring.every(isValid));
  const points: Point[] = [];

  // CAP writes a circle as "latitude,longitude radius", in kilometres.
  for (const text of areas.flatMap((area) => area.circle ?? [])) {
    const [pair, radius] = text.trim().split(/\s+/);
    const centre = toPosition(pair);
    if (!isValid(centre)) continue;
    if (Number(radius) > 0) {
      // GeoJSON has no circles.
      const shape = circle(centre, Number(radius), {
        units: 'kilometers',
        steps: CIRCLE_STEPS,
      });
      polygons.push(shape.geometry.coordinates);
    } else {
      points.push({ type: 'Point', coordinates: centre });
    }
  }

  if (polygons.length > 0 && points.length === 0) {
    return { type: 'MultiPolygon', coordinates: polygons };
  }
  const shapes: Polygon[] = polygons.map((coordinates) => ({
    type: 'Polygon',
    coordinates,
  }));
  return { type: 'GeometryCollection', geometries: [...shapes, ...points] };
}

/** CAP writes "latitude,longitude" but GeoJSON needs the reverse. */
function toPosition(pair: string): Position {
  const [latitude, longitude] = pair.split(',').map(Number);
  return [longitude, latitude];
}

function isValid([longitude, latitude]: Position): boolean {
  return Number.isFinite(longitude) && Number.isFinite(latitude);
}
