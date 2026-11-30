import { Module } from '@nestjs/common';
import { QualityModule } from '../quality/quality.module';
import { SourcesModule } from '../sources/sources.module';
import { AlertStore } from './alert-store';
import { InMemoryAlertStore } from './in-memory-alert-store';
import { Normalizer } from './normalizer.service';

@Module({
  imports: [SourcesModule, QualityModule],
  providers: [
    Normalizer,
    { provide: AlertStore, useClass: InMemoryAlertStore },
  ],
  exports: [AlertStore],
})
export class AlertsModule {}
