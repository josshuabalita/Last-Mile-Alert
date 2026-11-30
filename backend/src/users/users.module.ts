import { Module } from '@nestjs/common';
import { Database } from '../database/database';
import { DATABASE, DatabaseModule } from '../database/database.module';
import { InMemoryUserStore } from './in-memory-user-store';
import { PostgresUserStore } from './postgres-user-store';
import { UserStore } from './user-store';

@Module({
  imports: [DatabaseModule],
  providers: [
    {
      provide: UserStore,
      useFactory: (database: Database | null) =>
        database ? new PostgresUserStore(database) : new InMemoryUserStore(),
      inject: [DATABASE],
    },
  ],
  exports: [UserStore],
})
export class UsersModule {}
