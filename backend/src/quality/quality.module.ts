import { Module } from '@nestjs/common';
import { ClarityModel } from './clarity-model';
import { GeminiModel } from './gemini-model';
import { QualityChecker } from './quality-checker.service';

@Module({
  providers: [QualityChecker, { provide: ClarityModel, useClass: GeminiModel }],
  exports: [QualityChecker],
})
export class QualityModule {}
