import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // How many reverse proxies stand in front of this service (see Core)
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS) || 0);
  app.use(
    helmet({
      // The dev-only GraphQL Playground needs inline scripts and styles
      contentSecurityPolicy: process.env.NODE_ENV === 'production',
      crossOriginEmbedderPolicy: process.env.NODE_ENV === 'production',
    }),
  );
  // Validate at the edge (client-facing) rather than only relying on Core's
  // TCP-side validation — fails fast, no wasted round trip to Core.
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
  );
  app.enableCors({
    origin: true, // dev: any origin; lock down to a real domain in production
    credentials: true,
  });
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
