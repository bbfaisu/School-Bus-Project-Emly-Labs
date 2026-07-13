import { Module, Controller, Get, Req, UseGuards, ForbiddenException } from '@nestjs/common';
import { Request } from 'express';
import { DbService } from '../common/db.service';
import { JwtAuthGuard, AuthUser } from '../common/jwt-auth.guard';

@Controller('driver')
@UseGuards(JwtAuthGuard)
export class DriverController {
  constructor(private readonly db: DbService) {}

  // Driver fetches the bus they are currently assigned to.
  @Get('vehicle')
  async myVehicle(@Req() req: Request) {
    const u = req.user as AuthUser | undefined;
    if (!u) throw new ForbiddenException();
    if (u.role !== 'driver' && u.role !== 'admin') throw new ForbiddenException('driver only');
    const rows = await this.db.query(
      `SELECT v.id, v.bus_number, v.school_id, v.rc_expiry, v.insurance_expiry
         FROM assignments a JOIN vehicles v ON v.id=a.vehicle_id
        WHERE a.driver_id=$1 AND a.active=true LIMIT 1`,
      [u.sub],
    );
    return rows[0] ?? null;
  }
}

@Module({ controllers: [DriverController] })
export class DriverModule {}
