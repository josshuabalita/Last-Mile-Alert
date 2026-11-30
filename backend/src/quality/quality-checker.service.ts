import { Injectable, Logger } from '@nestjs/common';
import type { Geometry } from 'geojson';
import type { Alert } from '../alerts/alert';
import { ClarityModel } from './clarity-model';
import type { QualityReport } from './quality-report';

@Injectable()
export class QualityChecker {
  private readonly logger = new Logger(QualityChecker.name);

  constructor(private readonly clarityModel: ClarityModel) {}

  /** Never fails: falls back to the rules if Gemini does. */
  async check(alert: Alert): Promise<QualityReport> {
    const missing = this.applyRules(alert);
    try {
      const confusing = await this.checkClarity(alert);
      return {
        missing,
        confusing: confusing ?? [],
        usedGemini: confusing !== undefined,
      };
    } catch (error) {
      this.logger.warn(`Gemini failed, using rules only: ${String(error)}`);
      return { missing, confusing: [], usedGemini: false };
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

  private checkClarity(alert: Alert): Promise<string[] | undefined> {
    return this.clarityModel.findUnclear(alert);
  }
}

function hasLocation(area: Geometry): boolean {
  return area.type === 'GeometryCollection'
    ? area.geometries.length > 0
    : area.coordinates.length > 0;
}
