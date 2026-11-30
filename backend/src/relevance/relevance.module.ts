import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { RelevanceFilter } from './relevance-filter.service';

@Module({
  imports: [UsersModule],
  providers: [RelevanceFilter],
  exports: [RelevanceFilter],
})
export class RelevanceModule {}
