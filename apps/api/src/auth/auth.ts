import { Body, CanActivate, Controller, createParamDecorator, ExecutionContext, ForbiddenException, Get, HttpCode, Injectable, Post, Res, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Throttle } from '@nestjs/throttler';
import { compare, hash } from 'bcryptjs';
import type { Request, Response } from 'express';
import { sign, verify } from 'jsonwebtoken';
import { z } from 'zod';
import { Db } from '../common/db';
import { parse } from '../common/http';
import { config } from '../config';

export type RoleId = 'ADMIN' | 'SUPERVISOR' | 'AGENT';
export interface SessionUser { id: string; name: string; email: string; role: RoleId }
const COOKIE = 'rescue_session', HOURS = 12;
const RANK: Record<RoleId, number> = { AGENT: 1, SUPERVISOR: 2, ADMIN: 3 };

export const Public = () => SetMetadata('public', true);
/** Minimum role. Unmarked routes need any signed-in user. */
export const MinRole = (r: RoleId) => SetMetadata('minRole', r);
export const Me = createParamDecorator((_: unknown, ctx: ExecutionContext): SessionUser => ctx.switchToHttp().getRequest().user);

/** Global: every route is private unless it says @Public(). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly db: Db) {}
  async canActivate(ctx: ExecutionContext) {
    const at = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>('public', at)) return true;
    const req = ctx.switchToHttp().getRequest<Request & { user?: SessionUser }>();
    let sub: string;
    try { sub = (verify(req.cookies?.[COOKIE] ?? '', config().JWT_SECRET, { algorithms: ['HS256'] }) as any).sub; } catch { throw new UnauthorizedException('Please sign in'); }
    // CSRF: SameSite=Lax plus an origin check on anything that changes state.
    if (!['GET', 'HEAD'].includes(req.method) && req.headers.origin && !config().WEB_ORIGIN.split(',').map((s) => s.trim()).includes(req.headers.origin)) throw new ForbiddenException('Origin not allowed');
    const u = await this.db.user.findUnique({ where: { id: sub } }); // looked up each time, so deactivation is immediate
    if (!u?.active) throw new UnauthorizedException('Please sign in');
    req.user = { id: u.id, name: u.name, email: u.email, role: u.roleId as RoleId };
    const min = this.reflector.getAllAndOverride<RoleId>('minRole', at);
    if (min && RANK[req.user.role] < RANK[min]) throw new ForbiddenException('Your role cannot do this');
    return true;
  }
}
export const hashPassword = (p: string) => hash(p, 11);
const DUMMY = '$2b$11$C6UzMDM.H6dfI/f/IKcEeO1hB9Xo0ZHu3YHpvV3b8k0sQ1kDkY0Fe';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly db: Db) {}

  @Public() @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('login') @HttpCode(200)
  async login(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const { email, password } = parse(z.object({ email: z.string().email(), password: z.string().min(1).max(200) }), body);
    const u = await this.db.user.findUnique({ where: { email: email.toLowerCase() } });
    const ok = await compare(password, u?.passwordHash ?? DUMMY); // same work whether or not the user exists
    if (!u || !ok || !u.active) { await this.db.audit(u?.id ?? null, 'LOGIN_FAILED'); throw new UnauthorizedException('Email or password is incorrect'); }
    res.cookie(COOKIE, sign({}, config().JWT_SECRET, { subject: u.id, expiresIn: `${HOURS}h` }), { httpOnly: true, sameSite: 'lax', secure: config().NODE_ENV === 'production', maxAge: HOURS * 3600_000, path: '/' });
    await this.db.audit(u.id, 'LOGIN');
    return { id: u.id, name: u.name, email: u.email, role: u.roleId };
  }
  @Public() @Post('logout') @HttpCode(204) logout(@Res({ passthrough: true }) res: Response) { res.clearCookie(COOKIE, { path: '/' }); }
  @Get('me') me(@Me() u: SessionUser) { return u; }
}
