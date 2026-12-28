import { Module } from '@nestjs/common';
import { KeuanganTokoController } from './keuangan-toko.controller';
import { KeuanganLaporanController } from './keuangan-laporan.controller';

@Module({
  controllers: [KeuanganTokoController, KeuanganLaporanController],
})
export class KeuanganModule {}
