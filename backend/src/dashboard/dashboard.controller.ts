import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import type { Alert } from '../alerts/alert';
import { AlertStore } from '../alerts/alert-store';
import type { DeliveryAttempt } from '../delivery/delivery-attempt';
import { DeliveryLog } from '../delivery/delivery-log';
import { RelevanceFilter } from '../relevance/relevance-filter.service';
import type { Preference, User } from '../users/user';
import { parseContact, parsePreference } from '../users/user-input';
import { UserStore } from '../users/user-store';

const LATEST_LIMIT = 50;
/** Searched for a user's alerts, before limiting the result. */
const SEARCH_LIMIT = 1000;

@Controller()
export class DashboardController {
  constructor(
    private readonly alerts: AlertStore,
    private readonly users: UserStore,
    private readonly relevanceFilter: RelevanceFilter,
    private readonly deliveries: DeliveryLog,
    private readonly config: ConfigService,
  ) {}

  /** The browser needs this key to subscribe to web push. */
  @Get('push/public-key')
  getPushPublicKey(): { publicKey: string } {
    const publicKey = this.config.get<string>('VAPID_PUBLIC_KEY');
    if (!publicKey) {
      throw new NotFoundException('Web push is not set up');
    }
    return { publicKey };
  }

  @Get('alerts')
  getLatestAlerts(): Promise<Alert[]> {
    return this.alerts.findLatest(LATEST_LIMIT);
  }

  @Get('alerts/:id')
  async getAlert(@Param('id') id: string): Promise<Alert> {
    const alert = await this.alerts.findById(id);
    if (!alert) {
      throw new NotFoundException('Alert not found');
    }
    return alert;
  }

  @Post('users')
  async createUser(@Body() body: unknown): Promise<{ id: string }> {
    const contact = parseContact(body);
    const preference = parsePreference(
      (body as { preference?: unknown }).preference,
    );
    if (await this.users.findByContact(contact)) {
      throw new ConflictException(
        'An account already uses that email or phone number',
      );
    }
    const user: User = { ...contact, id: randomUUID(), preference };
    await this.users.save(user);
    return { id: user.id };
  }

  /** Removes the user, so nothing more is sent. */
  @Delete('users/:id')
  @HttpCode(204)
  async deleteUser(@Param('id') id: string): Promise<void> {
    await this.findUser(id);
    await this.users.delete(id);
  }

  @Get('users/:id/preference')
  async getPreference(@Param('id') id: string): Promise<Preference> {
    return (await this.findUser(id)).preference;
  }

  @Put('users/:id/preference')
  async savePreference(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<Preference> {
    const user = await this.findUser(id);
    const preference = parsePreference(body);
    await this.users.save({ ...user, preference });
    return preference;
  }

  @Put('users/:id/push-subscription')
  @HttpCode(204)
  async savePushSubscription(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<void> {
    const user = await this.findUser(id);
    const { pushSubscription } = parseContact({ pushSubscription: body });
    await this.users.save({ ...user, pushSubscription });
  }

  /** The latest alerts that match this user's preferences. */
  @Get('users/:id/alerts')
  async getRelevantAlerts(@Param('id') id: string): Promise<Alert[]> {
    const { preference } = await this.findUser(id);
    const stored = await this.alerts.findLatest(SEARCH_LIMIT);
    return stored
      .filter((alert) => this.relevanceFilter.isRelevant(alert, preference))
      .slice(0, LATEST_LIMIT);
  }

  @Get('users/:id/deliveries')
  async getDeliveries(@Param('id') id: string): Promise<DeliveryAttempt[]> {
    await this.findUser(id);
    return this.deliveries.findByUser(id);
  }

  private async findUser(id: string): Promise<User> {
    const user = await this.users.findById(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }
}
