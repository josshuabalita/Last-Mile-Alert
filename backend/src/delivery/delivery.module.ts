import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DELIVERY_CHANNELS } from './channels/delivery-channel';
import { EmailChannel } from './channels/email.channel';
import { FakeSmsChannel } from './channels/fake-sms.channel';
import { WebPushChannel } from './channels/web-push.channel';
import { DeliveryLog } from './delivery-log';
import { DELIVERY_OPTIONS, DeliveryOptions } from './delivery-options';
import { DeliveryService } from './delivery.service';
import { InMemoryDeliveryLog } from './in-memory-delivery-log';
import { BullDeliveryQueue } from './queue/bull-delivery-queue';
import { DeliveryQueue } from './queue/delivery-queue';
import { InMemoryDeliveryQueue } from './queue/in-memory-delivery-queue';

@Module({
  providers: [
    WebPushChannel,
    EmailChannel,
    FakeSmsChannel,
    {
      // Failover follows this order.
      provide: DELIVERY_CHANNELS,
      useFactory: (
        push: WebPushChannel,
        email: EmailChannel,
        sms: FakeSmsChannel,
      ) => [push, email, sms],
      inject: [WebPushChannel, EmailChannel, FakeSmsChannel],
    },
    { provide: DELIVERY_OPTIONS, useValue: {} },
    {
      // Redis if REDIS_URL is set, otherwise memory.
      provide: DeliveryQueue,
      useFactory: (config: ConfigService, options: DeliveryOptions) => {
        const url = config.get<string>('REDIS_URL');
        return url
          ? new BullDeliveryQueue(url, options)
          : new InMemoryDeliveryQueue(options);
      },
      inject: [ConfigService, DELIVERY_OPTIONS],
    },
    { provide: DeliveryLog, useClass: InMemoryDeliveryLog },
    DeliveryService,
  ],
  exports: [DeliveryService, DeliveryLog],
})
export class DeliveryModule {}
