import { Injectable, Logger } from '@nestjs/common';
import type { Geometry } from 'geojson';
import type { Alert } from '../alerts/alert';
import { ClarityModel, ClarityResult } from './clarity-model';
import type { QualityReport } from './quality-report';

/** Such as "will reach the town in 5 hours". */
const COUNTDOWN =
  /\b(reach|reaches|arrive|arrives|hit|hits)\b[^.!?]*?\bin (about )?(\d+|one|two|three|four|five|six|a few|several) (minutes?|hours?)\b/i;
const CLOCK_TIME =
  /\b\d{1,2}(:\d{2})? ?[ap]\.?m\b|\b\d{1,2}:\d{2}\b|\bnoon\b|\bmidnight\b/i;

@Injectable()
export class QualityChecker {
  private readonly logger = new Logger(QualityChecker.name);

  constructor(private readonly clarityModel: ClarityModel) {}

  /** Never fails: falls back to the rules if Gemini does. */
  async check(alert: Alert): Promise<QualityReport> {
    const missing = this.applyRules(alert);
    const confusing = findCountdowns(alert.message);
    const rulesOnly = { missing, confusing, usedGemini: false };
    try {
      const result = await this.checkClarity(alert);
      if (!result) return rulesOnly;
      return {
        // Advice is often in the description, not the guidance field.
        missing: result.hasGuidance
          ? missing.filter((element) => element !== 'guidance')
          : missing,
        confusing: [...confusing, ...result.problems],
        usedGemini: true,
      };
    } catch (error) {
      this.logger.warn(`Gemini failed, using rules only: ${String(error)}`);
      return rulesOnly;
    }
  }

  /** Warning Response Model: source, hazard, location, guidance, time. */
  private applyRules(alert: Alert): string[] {
    const present = {
      source: Boolean(alert.source),
      hazard: Boolean(alert.hazard),
      location: hasLocation(alert.area),
      guidance: Boolean(alert.guidance),
      time: !Number.isNaN(alert.issuedAt.getTime()),
    };
    return Object.entries(present)
      .filter(([, found]) => !found)
      .map(([name]) => name);
  }

  private checkClarity(alert: Alert): Promise<ClarityResult | undefined> {
    return this.clarityModel.review(alert);
  }
}

/** A countdown is unclear unless a clock time goes with it. */
function findCountdowns(message: string): string[] {
  return message
    .split(/(?<=[.!?])\s+/)
    .filter((part) => COUNTDOWN.test(part) && !CLOCK_TIME.test(part))
    .map((part) => `Countdown without a clock time: "${part.trim()}"`);
}

function hasLocation(area: Geometry): boolean {
  return area.type === 'GeometryCollection'
    ? area.geometries.length > 0
    : area.coordinates.length > 0;
}
