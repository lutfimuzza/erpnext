import { Module } from '@nestjs/common';
import { MasterDataController } from './master-data.controller';
import { BarangController } from './barang.controller';
import { HistoriBarangController } from './histori-barang.controller';
import { DashboardController } from './dashboard.controller';

@Module({
  controllers: [MasterDataController, BarangController, HistoriBarangController, DashboardController],
})
export class MasterDataModule {}
