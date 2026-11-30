import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Database } from './database';

export const DATABASE = Symbol('DATABASE');

@Module({
  providers: [
    {
      // Null without DATABASE_URL, so data stays in memory.
      provide: DATABASE,
      useFactory: async (config: ConfigService) => {
        const url = config.get<string>('DATABASE_URL');
        if (!url) return null;
        const database = new Database(url);
        await database.setUp();
        return database;
      },
      inject: [ConfigService],
    },
  ],
  exports: [DATABASE],
})
export class DatabaseModule {}
