import type { Alert } from '../alerts/alert';

export interface ClarityResult {
  /** Wording that could mislead a reader. */
  problems: string[];
  /** True if the text tells the reader what to do. */
  hasGuidance: boolean;
}

/** Reviews the wording of an alert. Returns undefined if not set up. */
export abstract class ClarityModel {
  abstract review(alert: Alert): Promise<ClarityResult | undefined>;
}
