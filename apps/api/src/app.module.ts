import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import * as path from 'path';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { BranchesModule } from './branches/branches.module';
import { AdminModule } from './admin/admin.module';
import { MasterDataModule } from './master-data/master-data.module';
import { BanksModule } from './banks/banks.module';
import { TransaksiModule } from './transaksi/transaksi.module';
import { KeuanganModule } from './keuangan/keuangan.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { ActivityLogInterceptor } from './common/interceptors/activity-log.interceptor';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', path.resolve(__dirname, '../.env')],
    }),
    PrismaModule,
    AuthModule,
    BranchesModule,
    AdminModule,
    MasterDataModule,
    BanksModule,
    TransaksiModule,
    KeuanganModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_INTERCEPTOR, useClass: ActivityLogInterceptor },
  ],
})
export class AppModule {}
