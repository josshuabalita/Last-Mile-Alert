import { Component, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { severityStyle } from '../core/format';
import { MIN_SEVERITIES, MinSeverity } from '../core/models';
import {
  MAX_RADIUS_KM,
  MAX_TYPES,
  MIN_RADIUS_KM,
  PreferenceForm,
  RADIUS_PRESETS_KM,
  TOWNS,
  TYPE_LABELS,
  groupTypes,
  summarize,
} from '../core/preference-form';

/**
 * Location, radius, severity and alert types. Used by both the sign up and
 * the preferences page, so the two always ask for the same things.
 */
@Component({
  selector: 'app-preference-fields',
  imports: [ReactiveFormsModule],
  templateUrl: './preference-fields.html',
  host: { class: 'block' },
})
export class PreferenceFields {
  readonly form = input.required<PreferenceForm>();

  protected readonly severities = MIN_SEVERITIES;
  protected readonly labels = TYPE_LABELS;
  protected readonly towns = TOWNS;
  protected readonly minRadius = MIN_RADIUS_KM;
  protected readonly maxRadius = MAX_RADIUS_KM;
  protected readonly maxTypes = MAX_TYPES;
  protected readonly presets = RADIUS_PRESETS_KM;
  protected readonly choosing = signal(false);
  protected readonly locating = signal(false);
  protected readonly locationError = signal('');
  protected readonly customType = new FormControl('', { nonNullable: true });

  protected typeGroups() {
    return groupTypes(this.form().controls.alertTypes.value);
  }

  protected showTypes(): boolean {
    return this.choosing() || this.form().controls.alertTypes.value.length > 0;
  }

  protected allTypes(): void {
    this.choosing.set(false);
    const control = this.form().controls.alertTypes;
    if (control.value.length === 0) return;
    control.setValue([]);
    control.markAsDirty();
  }

  protected setRadius(km: number): void {
    const control = this.form().controls.radiusKm;
    control.setValue(km);
    control.markAsDirty();
  }

  protected severityColour(severity: MinSeverity): string {
    return severityStyle(severity).sign;
  }

  protected severityHelp(): string {
    const level = this.form().controls.minSeverity.value;
    if (level === 'Minor') return 'Everything, including minor advisories.';
    if (level === 'Moderate') return 'Moderate, severe and extreme alerts.';
    if (level === 'Severe') return 'Only severe and extreme alerts.';
    return 'Only extreme alerts.';
  }

  protected summary(): string {
    return summarize(this.form());
  }

  protected hasCoordinates(): boolean {
    const { longitude, latitude } = this.form().controls;
    return longitude.value !== null && latitude.value !== null;
  }

  protected isSelected(type: string): boolean {
    return this.form().controls.alertTypes.value.includes(type);
  }

  protected toggleType(type: string): void {
    const control = this.form().controls.alertTypes;
    const current = control.value;
    control.setValue(
      current.includes(type) ? current.filter((t) => t !== type) : [...current, type],
    );
    control.markAsDirty();
  }

  protected addCustomType(event?: Event): void {
    event?.preventDefault();
    const type = this.customType.value.trim().toLowerCase();
    if (!type) return;
    if (!this.isSelected(type)) this.toggleType(type);
    this.customType.setValue('');
  }

  protected showError(name: 'longitude' | 'latitude' | 'radiusKm'): boolean {
    const control = this.form().controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  /** The town matching the coordinates, if any. */
  protected town(): string {
    const { longitude, latitude } = this.form().controls;
    const match = TOWNS.find((t) => t.at[0] === longitude.value && t.at[1] === latitude.value);
    return match?.name ?? '';
  }

  protected chooseTown(name: string): void {
    const town = TOWNS.find((t) => t.name === name);
    if (!town) return;
    const form = this.form();
    form.controls.longitude.setValue(town.at[0]);
    form.controls.latitude.setValue(town.at[1]);
    form.markAsDirty();
  }

  protected useMyLocation(): void {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.locationError.set(
        'Your browser cannot share its location. Enter the coordinates instead.',
      );
      return;
    }
    this.locationError.set('');
    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const form = this.form();
        form.controls.longitude.setValue(round(position.coords.longitude));
        form.controls.latitude.setValue(round(position.coords.latitude));
        form.markAsDirty();
        this.locating.set(false);
      },
      () => {
        this.locationError.set('Could not get your location. Enter the coordinates instead.');
        this.locating.set(false);
      },
    );
  }
}

function round(value: number): number {
  return Math.round(value * 10000) / 10000;
}
