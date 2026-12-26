import { ArgumentsHost, BadRequestException, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { ZodType, ZodTypeDef } from 'zod';
import { TmsError } from '../tms/tms.client';
import { redact } from './pii';

export function parse<T>(schema: ZodType<T, ZodTypeDef, any>, v: unknown): T {
  const r = schema.safeParse(v ?? {});
  if (!r.success) throw new BadRequestException(r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));
  return r.data;
}
@Catch()
export class Errors implements ExceptionFilter {
  private readonly log = new Logger('HTTP');
  catch(e: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (e instanceof HttpException) {
      const r: any = e.getResponse();
      return void res.status(e.getStatus()).json({ error: { message: typeof r === 'string' ? r : [r.message].flat().join('; ') } });
    }
    if (e instanceof TmsError) {
      const status = [401, 403].includes(e.status) ? 401 : e.status === 404 ? 404 : 502;
      return void res.status(status).json({ error: { message: status === 401 ? 'The TMS rejected this API key' : status === 404 ? 'Not found in the TMS' : 'The TMS is not responding. Please try again.' } });
    }
    this.log.error(redact(String(e?.stack ?? e)));
    res.status(500).json({ error: { message: 'Something went wrong on our side' } });
  }
}
