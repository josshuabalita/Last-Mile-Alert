import { Module } from '@nestjs/common';
import { DeliveryModule } from '../delivery/delivery.module';
import { RelevanceModule } from '../relevance/relevance.module';
import { QualityModule } from '../quality/quality.module';
import { SourcesModule } from '../sources/sources.module';
import { AlertStore } from './alert-store';
import { InMemoryAlertStore } from './in-memory-alert-store';
import { Normalizer } from './normalizer.service';

@Module({
  imports: [SourcesModule, QualityModule, RelevanceModule, DeliveryModule],
  providers: [
    Normalizer,
    { provide: AlertStore, useClass: InMemoryAlertStore },
  ],
  exports: [AlertStore],
})
export class AlertsModule {}
