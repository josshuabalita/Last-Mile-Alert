import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const DEFAULT_FRONTEND = 'http://localhost:4200';

export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  // Only the frontend's address may call the API from a browser.
  app.enableCors({
    origin: config.get<string>('FRONTEND_URL') || DEFAULT_FRONTEND,
    // Shows how old a saved copy is.
    exposedHeaders: ['Date'],
  });
}
