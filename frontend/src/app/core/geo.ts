import type { Area } from './models';

type Position = [number, number];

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

const KM_PER_DEGREE = 111.2;

/** Rough distance from a place to an area, or 0 inside it. */
export function distanceKm(from: Position, area: Area): number | null {
  const xScale = Math.cos((from[1] * Math.PI) / 180) * KM_PER_DEGREE;
  // Kilometres east and north of the user.
  const local = ([lon, lat]: Position): Position => [
    (lon - from[0]) * xScale,
    (lat - from[1]) * KM_PER_DEGREE,
  ];

  if (area.type === 'Point') {
    return isPosition(area.coordinates) ? Math.hypot(...local(area.coordinates)) : null;
  }
  if (area.type === 'GeometryCollection') {
    const found = (area.geometries ?? [])
      .map((part) => distanceKm(from, part))
      .filter((km) => km !== null);
    return found.length ? Math.min(...found) : null;
  }

  let nearest = Infinity;
  let inside = false;
  for (const ring of ringsOf(area)) {
    const points = ring.map(local);
    points.forEach(([x1, y1], i) => {
      const [x2, y2] = points[(i + 1) % points.length];
      // The user is at (0, 0).
      if (y1 > 0 !== y2 > 0 && x1 - (y1 * (x2 - x1)) / (y2 - y1) > 0) inside = !inside;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const t = Math.max(0, Math.min(1, -(x1 * dx + y1 * dy) / (dx * dx + dy * dy || 1)));
      nearest = Math.min(nearest, Math.hypot(x1 + t * dx, y1 + t * dy));
    });
  }
  if (inside) return 0;
  return nearest === Infinity ? null : nearest;
}
