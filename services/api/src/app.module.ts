import { Module } from '@nestjs/common';
import { CommonModule } from './common/common.module';
import { AuthModule } from './auth/auth.module';
import { AdminModule } from './admin/admin.module';
import { DriverModule } from './driver/driver.module';
import { RideModule } from './ride/ride.module';
import { ReportsModule } from './reports/reports.module';
import { ParentModule } from './parent/parent.module';

@Module({
  imports: [CommonModule, AuthModule, AdminModule, DriverModule, RideModule, ReportsModule, ParentModule],
})
export class AppModule {}
