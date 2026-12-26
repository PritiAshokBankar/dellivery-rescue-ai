import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { config } from './config';

export async function createApp(logger?: false) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, logger === false ? { logger: false } : {});
  app.set('trust proxy', 1);
  app.useBodyParser('json', { limit: '100kb' });
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({ origin: config().WEB_ORIGIN.split(',').map((s) => s.trim()), credentials: true });
  app.enableShutdownHooks();
  return app;
}
if (require.main === module) {
  createApp().then(async (app) => { await app.listen(config().PORT, '0.0.0.0'); console.log(`API on :${config().PORT}`); }).catch((e) => { console.error(e.message); process.exit(1); });
}
