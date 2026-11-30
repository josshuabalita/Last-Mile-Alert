import { Module } from '@nestjs/common';
import { InMemoryUserStore } from './in-memory-user-store';
import { UserStore } from './user-store';

@Module({
  providers: [{ provide: UserStore, useClass: InMemoryUserStore }],
  exports: [UserStore],
})
export class UsersModule {}
