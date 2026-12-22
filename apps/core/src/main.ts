import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { getCorsOrigin } from './libs/config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // How many reverse proxies stand in front of this service. 0 (default)
  // ignores X-Forwarded-For completely; set it to the real number in
  // production, or every visitor shares the proxy's IP in the rate limits.
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS) || 0);
  app.use(
    helmet({
      // Apollo's GraphQL Playground (dev only) needs inline scripts/styles and
      // cross-origin assets, which the default CSP blocks — disable it outside
      // production instead of hand-tuning a policy just for the dev tool.
      contentSecurityPolicy: process.env.NODE_ENV === 'production',
      crossOriginEmbedderPolicy: process.env.NODE_ENV === 'production',
    }),
  );
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
  );
  app.enableCors({
    origin: getCorsOrigin(),
    credentials: true,
  });

  // TCP microservice listener (talks to the Gateway).
  // `inheritAppConfig: true` is required — global pipes/guards/interceptors
  // registered via useGlobalPipes() etc. do NOT apply to hybrid microservice
  // listeners by default, so without this the TCP surface would skip
  // ValidationPipe entirely (class-validator checks silently bypassed).
  app.connectMicroservice<MicroserviceOptions>(
    {
      transport: Transport.TCP,
      options: {
        // These messages carry no authentication — whoever can reach the port
        // is trusted. Loopback only by default; set TCP_HOST=0.0.0.0 only
        // inside a private network (docker-compose does).
        host: process.env.TCP_HOST || '127.0.0.1',
        port: Number(process.env.TCP_PORT) || 3002,
      },
    },
    { inheritAppConfig: true },
  );

  await app.startAllMicroservices();
  await app.listen(process.env.PORT ?? 3000);

  console.log(`Core GraphQL: http://localhost:${process.env.PORT ?? 3000}/graphql`);
  console.log(`Core TCP microservice: port ${process.env.TCP_PORT || 3002}`);
}
bootstrap();
