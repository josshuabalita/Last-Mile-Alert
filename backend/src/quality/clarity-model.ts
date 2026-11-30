import type { Alert } from '../alerts/alert';

/** Finds confusing wording. Returns undefined if not set up. */
export abstract class ClarityModel {
  abstract findUnclear(alert: Alert): Promise<string[] | undefined>;
}
