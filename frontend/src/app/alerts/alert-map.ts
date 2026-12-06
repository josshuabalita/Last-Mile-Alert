import { Component, ElementRef, OnDestroy, effect, input, viewChild } from '@angular/core';
import * as L from 'leaflet';
import type { Area, Point } from '../core/models';

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const CREDIT = '&copy; OpenStreetMap contributors';

/** The alert area, and the user's place, on a street map. */
@Component({
  selector: 'app-alert-map',
  template: `<div
    #box
    class="isolate h-72 w-full rounded-md border border-slate-300"
    role="region"
    aria-label="Map of the area this alert covers"
  ></div>`,
  host: { class: 'block' },
})
export class AlertMap implements OnDestroy {
  readonly area = input.required<Area>();
  readonly home = input<Point | null>(null);

  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
  private map?: L.Map;

  constructor() {
    effect(() => this.draw(this.area(), this.home()));
  }

  ngOnDestroy(): void {
    this.map?.remove();
  }

  private draw(area: Area, home: Point | null): void {
    this.map?.remove();
    // The wheel scrolls the page, not the map.
    const map = (this.map = L.map(this.box().nativeElement, { scrollWheelZoom: false }));
    L.tileLayer(TILES, { maxZoom: 18, attribution: CREDIT }).addTo(map);

    const shape = L.geoJSON(area as unknown as GeoJSON.GeoJsonObject, {
      style: { color: '#1e40af', weight: 2, fillOpacity: 0.25 },
      pointToLayer: (_, at) => L.circleMarker(at, { radius: 10 }),
    }).addTo(map);
    // Fits the alert, not the user, who may be far away.
    map.fitBounds(shape.getBounds(), { padding: [16, 16], maxZoom: 9 });

    if (home) {
      const [lon, lat] = home.coordinates;
      L.circleMarker([lat, lon], { radius: 7, color: '#fff', fillColor: '#dc2626', fillOpacity: 1 })
        .bindTooltip('You', { permanent: true, direction: 'top' })
        .addTo(map);
    }
  }
}
