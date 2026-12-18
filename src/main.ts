import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  const corsOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3001')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  app.enableCors({ origin: corsOrigins });

  // Render supplies PORT at runtime; 10000 is its default for web services.
  const port = Number.parseInt(process.env.PORT || '10000', 10);
  await app.listen(port, '0.0.0.0');
  console.log(`HTTP server listening on 0.0.0.0:${port}`);
}

void bootstrap().catch((error: unknown) => {
  console.error('Failed to start NestJS server:', error);
  process.exit(1);
});
