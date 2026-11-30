import { Module } from '@nestjs/common';
import { DELIVERY_CHANNELS } from './channels/delivery-channel';
import { EmailChannel } from './channels/email.channel';
import { FakeSmsChannel } from './channels/fake-sms.channel';
import { WebPushChannel } from './channels/web-push.channel';
import { DeliveryLog } from './delivery-log';
import { DELIVERY_OPTIONS, DeliveryService } from './delivery.service';
import { InMemoryDeliveryLog } from './in-memory-delivery-log';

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
    { provide: DeliveryLog, useClass: InMemoryDeliveryLog },
    DeliveryService,
  ],
  exports: [DeliveryService, DeliveryLog],
})
export class DeliveryModule {}
