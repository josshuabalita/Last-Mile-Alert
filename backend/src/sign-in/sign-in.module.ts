import { Module } from '@nestjs/common';
import { DeliveryModule } from '../delivery/delivery.module';
import { UsersModule } from '../users/users.module';
import { SignInCodes } from './sign-in-codes';
import { SignInController } from './sign-in.controller';

@Module({
  imports: [UsersModule, DeliveryModule],
  controllers: [SignInController],
  providers: [SignInCodes],
})
export class SignInModule {}
