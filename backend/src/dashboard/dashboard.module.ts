import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module';
import { DashboardController } from './dashboard.controller';

@Module({
  imports: [AlertsModule],
  controllers: [DashboardController],
})
export class DashboardModule {}
