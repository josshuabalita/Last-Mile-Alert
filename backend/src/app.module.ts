import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DashboardModule } from './dashboard/dashboard.module';
import { SignInModule } from './sign-in/sign-in.module';

@Module({
  imports: [
    // Settings come from the .env file in the project root.
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '../.env' }),
    DashboardModule,
    SignInModule,
  ],
})
export class AppModule {}
