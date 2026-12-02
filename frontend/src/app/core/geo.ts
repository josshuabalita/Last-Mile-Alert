import type { Area } from './models';

type Position = [number, number];

/** Most points drawn per ring. Larger shapes are thinned out. */
const MAX_POINTS = 300;

function isPosition(value: unknown): value is Position {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    typeof value[0] === 'number' &&
    typeof value[1] === 'number'
  );
}

function ringsOf(area: Area): Position[][] {
  const coordinates = area.coordinates;
  if (!Array.isArray(coordinates)) return [];
  const polygons: unknown[] =
    area.type === 'Polygon' ? [coordinates] : area.type === 'MultiPolygon' ? coordinates : [];
  const rings: Position[][] = [];
  for (const polygon of polygons) {
    if (!Array.isArray(polygon)) continue;
    for (const ring of polygon) {
      if (Array.isArray(ring)) rings.push(ring.filter(isPosition));
    }
  }
  return rings.filter((ring) => ring.length >= 3);
}

/**
 * Turns an alert area into an SVG path that fits a box, so the details page
 * can show the shape without a map library. Returns null when there is
 * nothing drawable (for example a Point).
 */
export function areaPath(area: Area | undefined, width: number, height: number): string | null {
  if (!area) return null;
  const rings = ringsOf(area);
  if (rings.length === 0) return null;

  const points = rings.flat();
  const lons = points.map((p) => p[0]);
  const lats = points.map((p) => p[1]);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);

  // Squash longitude so the shape is not stretched away from the equator.
  const xScale = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const spanX = Math.max((maxLon - minLon) * xScale, 1e-9);
  const spanY = Math.max(maxLat - minLat, 1e-9);
  const pad = 6;
  const scale = Math.min((width - 2 * pad) / spanX, (height - 2 * pad) / spanY);
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;

  return rings
    .map((ring) => {
      const step = Math.max(1, Math.ceil(ring.length / MAX_POINTS));
      const kept = ring.filter((_, index) => index % step === 0);
      return (
        kept
          .map(([lon, lat], index) => {
            const x = offsetX + (lon - minLon) * xScale * scale;
            const y = offsetY + (maxLat - lat) * scale;
            return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(' ') + ' Z'
      );
    })
    .join(' ');
}