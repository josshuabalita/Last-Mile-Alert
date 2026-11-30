import { Inject, Module, OnModuleDestroy } from '@nestjs/common';
import { ResilientAdapter } from './resilient.adapter';
import { SOURCE_ADAPTERS } from './source-adapter';
import { UsgsAdapter } from './usgs.adapter';

@Module({
  providers: [
    UsgsAdapter,
    {
      // Add new feed adapters to this list.
      provide: SOURCE_ADAPTERS,
      useFactory: (usgs: UsgsAdapter) => [new ResilientAdapter(usgs)],
      inject: [UsgsAdapter],
    },
  ],
  exports: [SOURCE_ADAPTERS],
})
export class SourcesModule implements OnModuleDestroy {
  constructor(
    @Inject(SOURCE_ADAPTERS) private readonly adapters: ResilientAdapter[],
  ) {}

  onModuleDestroy() {
    this.adapters.forEach((adapter) => adapter.shutdown());
  }
}
