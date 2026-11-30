import { Module } from '@nestjs/common';
import { SOURCE_ADAPTERS } from './source-adapter';
import { UsgsAdapter } from './usgs.adapter';

@Module({
  providers: [
    UsgsAdapter,
    {
      // Add new feed adapters to this list.
      provide: SOURCE_ADAPTERS,
      useFactory: (usgs: UsgsAdapter) => [usgs],
      inject: [UsgsAdapter],
    },
  ],
  exports: [SOURCE_ADAPTERS],
})
export class SourcesModule {}
