import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module';
import { DeliveryModule } from '../delivery/delivery.module';
import { RelevanceModule } from '../relevance/relevance.module';
import { UsersModule } from '../users/users.module';
import { DashboardController } from './dashboard.controller';

@Module({
  imports: [AlertsModule, UsersModule, RelevanceModule, DeliveryModule],
  controllers: [DashboardController],
})
export class DashboardModule {}
