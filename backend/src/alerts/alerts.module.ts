import { Module } from '@nestjs/common';
import { DeliveryModule } from '../delivery/delivery.module';
import { RelevanceModule } from '../relevance/relevance.module';
import { QualityModule } from '../quality/quality.module';
import { SourcesModule } from '../sources/sources.module';
import { Database } from '../database/database';
import { DATABASE, DatabaseModule } from '../database/database.module';
import { AlertStore } from './alert-store';
import { InMemoryAlertStore } from './in-memory-alert-store';
import { Normalizer } from './normalizer.service';
import { PostgresAlertStore } from './postgres-alert-store';

@Module({
  imports: [
    DatabaseModule,
    SourcesModule,
    QualityModule,
    RelevanceModule,
    DeliveryModule,
  ],
  providers: [
    Normalizer,
    {
      provide: AlertStore,
      useFactory: (database: Database | null) =>
        database ? new PostgresAlertStore(database) : new InMemoryAlertStore(),
      inject: [DATABASE],
    },
  ],
  exports: [AlertStore],
})
export class AlertsModule {}
