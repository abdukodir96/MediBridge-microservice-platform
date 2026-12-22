import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
	const app = await NestFactory.create(AppModule);

	app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

	app.connectMicroservice<MicroserviceOptions>(
		{
			transport: Transport.TCP,
			options: {
				// These messages move money and carry no authentication — whoever
				// can reach the port is trusted. Loopback only by default; set
				// TCP_HOST=0.0.0.0 only inside a private network
				// (docker-compose does).
				host: process.env.TCP_HOST || '127.0.0.1',
				port: Number(process.env.TCP_PORT) || 3004,
			},
		},
		{ inheritAppConfig: true },
	);

	await app.startAllMicroservices();
	await app.listen(process.env.PORT ?? 3003);

	console.log(`Payment HTTP: http://localhost:${process.env.PORT ?? 3003}`);
	console.log(`Payment TCP microservice: port ${process.env.TCP_PORT || 3004}`);
}
bootstrap();
