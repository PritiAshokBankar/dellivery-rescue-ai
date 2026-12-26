import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

/** Separate worker process for when the API is scaled out. Set RUN_WORKERS=false on the API and true here. */
NestFactory.createApplicationContext(AppModule).then((app) => { app.enableShutdownHooks(); console.log('worker running'); }).catch((e) => { console.error(e.message); process.exit(1); });
