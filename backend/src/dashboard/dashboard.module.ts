import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module';
import { RelevanceModule } from '../relevance/relevance.module';
import { UsersModule } from '../users/users.module';
import { DashboardController } from './dashboard.controller';

@Module({
  imports: [AlertsModule, UsersModule, RelevanceModule],
  controllers: [DashboardController],
})
export class DashboardModule {}
