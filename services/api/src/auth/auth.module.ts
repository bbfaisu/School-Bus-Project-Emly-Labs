import {
  Module,
  Controller,
  Post,
  Get,
  Body,
  Req,
  UseGuards,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtService } from '@nestjs/jwt';
import * as crypto from 'crypto';
import { DbService } from '../common/db.service';
import { JwtAuthGuard, AuthUser } from '../common/jwt-auth.guard';

function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(8).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(pw: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  return crypto.scryptSync(pw, salt, 32).toString('hex') === hash;
}

interface RegisterDto {
  tenant_name: string;
  slug: string;
  admin_email: string;
  admin_password: string;
  admin_name?: string;
  max_speed_kmh?: number;
}
interface LoginDto {
  email: string;
  password: string;
  tenant_slug?: string;
}

@Injectable()
export class AuthService {
  constructor(private readonly db: DbService) {}

  async register(dto: RegisterDto) {
    return this.db.tx(async (q) => {
      const tenants = await q(
        `INSERT INTO tenants (name, slug, branding, settings)
         VALUES ($1,$2,'{}'::jsonb, $3::jsonb) RETURNING id, tenant_id, name`,
        [
          dto.tenant_name,
          dto.slug,
          JSON.stringify({ max_speed_kmh: dto.max_speed_kmh ?? 60, stop_radius_m: 50, deviation_m: 40 }),
        ],
      );
      const tenant = tenants[0];
      const users = await q(
        `INSERT INTO users (tenant_id, role, email, name, password_hash)
         VALUES ($1,'admin',$2,$3,$4) RETURNING id, role, email, name`,
        [tenant.id, dto.admin_email, dto.admin_name ?? null, hashPassword(dto.admin_password)],
      );
      return { tenant_id: tenant.id, user: users[0] };
    });
  }

  async login(dto: LoginDto) {
    const rows = await this.db.query<{
      id: string;
      tenant_id: string;
      role: 'admin' | 'driver' | 'parent';
      password_hash: string;
      name: string | null;
    }>(
      `SELECT u.id, u.tenant_id, u.role, u.password_hash, u.name
         FROM users u
         JOIN tenants t ON t.id = u.tenant_id
        WHERE u.email=$1 ${dto.tenant_slug ? 'AND t.slug=$2' : ''}`,
      dto.tenant_slug ? [dto.email, dto.tenant_slug] : [dto.email],
    );
    const user = rows[0];
    if (!user || !verifyPassword(dto.password, user.password_hash)) return null;
    return {
      sub: user.id,
      tenant_id: user.tenant_id,
      role: user.role,
      name: user.name ?? undefined,
    };
  }
}

@Controller('auth')
export class AuthController {
  constructor(private readonly svc: AuthService, private readonly jwt: JwtService) {}

  @Post('register')
  async register(@Body() dto: RegisterDto) {
    const r = await this.svc.register(dto);
    const claims: AuthUser = {
      sub: r.user.id,
      tenant_id: r.tenant_id,
      role: r.user.role,
      name: r.user.name ?? undefined,
    };
    return { tenant_id: r.tenant_id, user: r.user, token: this.jwt.sign(claims) };
  }

  @Post('login')
  async login(@Body() dto: LoginDto) {
    const claims = await this.svc.login(dto);
    if (!claims) return { error: 'invalid_credentials' };
    return { token: this.jwt.sign(claims), user: claims };
  }

  private sign(claims: AuthUser) {
    return this.jwt.sign(claims);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() req: Request) {
    return req.user;
  }
}

@Module({
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
