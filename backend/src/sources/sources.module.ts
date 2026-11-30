import { Inject, Module, OnModuleDestroy } from '@nestjs/common';
import { AtomCapAdapter } from './atom-cap.adapter';
import { EcccAdapter } from './eccc.adapter';
import { ResilientAdapter } from './resilient.adapter';
import { SOURCE_ADAPTERS, SourceAdapter } from './source-adapter';
import { UsgsAdapter } from './usgs.adapter';

function createAdapters(): SourceAdapter[] {
  return [
    new UsgsAdapter(),
    new EcccAdapter(),
    new AtomCapAdapter(
      'NAAD',
      'https://rss.naad-adna.pelmorex.com/',
      'naad-adna.pelmorex.com',
    ),
    new AtomCapAdapter(
      'Alberta Emergency Alert',
      'https://emergencyalert.alberta.ca/aeapublic/feed.atom',
      'emergencyalert.alberta.ca',
    ),
  ];
}

@Module({
  providers: [
    {
      // Each feed gets its own retries and circuit breaker.
      provide: SOURCE_ADAPTERS,
      useFactory: () =>
        createAdapters().map((adapter) => new ResilientAdapter(adapter)),
    },
  ],
  exports: [SOURCE_ADAPTERS],
})
export class SourcesModule implements OnModuleDestroy {
  constructor(
    @Inject(SOURCE_ADAPTERS)
    private readonly adapters: { shutdown?: () => void }[],
  ) {}

  onModuleDestroy() {
    this.adapters.forEach((adapter) => adapter.shutdown?.());
  }
}
