import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { json } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.use(
    helmet({
      contentSecurityPolicy: process.env.NODE_ENV === 'production',
      crossOriginEmbedderPolicy: process.env.NODE_ENV === 'production',
    }),
  );

  app.enableCors({
    origin:
      process.env.CORS_ORIGIN && process.env.CORS_ORIGIN.trim()
        ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
        : true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'x-internal-api-key',
      'x-signature',
      'x-felexei-signature',
      'x-idempotency-key',
    ],
  });

  // Capture the raw request body so vendor callback signature verification
  // (HMAC over the exact bytes received) works regardless of JSON re-serialization.
  app.use(
    json({
      verify: (req, _res, buf) => {
        (req as { rawBody?: string }).rawBody = buf.toString();
      },
    }),
  );

  app.setGlobalPrefix('v1/api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
