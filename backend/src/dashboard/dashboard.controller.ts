import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import type { Alert } from '../alerts/alert';
import { AlertStore } from '../alerts/alert-store';

const LATEST_LIMIT = 50;

@Controller('alerts')
export class DashboardController {
  constructor(private readonly store: AlertStore) {}

  @Get()
  getLatestAlerts(): Promise<Alert[]> {
    return this.store.findLatest(LATEST_LIMIT);
  }

  @Get(':id')
  async getAlert(@Param('id') id: string): Promise<Alert> {
    const alert = await this.store.findById(id);
    if (!alert) {
      throw new NotFoundException('Alert not found');
    }
    return alert;
  }
}
