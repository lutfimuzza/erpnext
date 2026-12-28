import { Module } from '@nestjs/common';
import { PembelianController } from './pembelian.controller';
import { PenjualanController } from './penjualan.controller';
import { StokOpnameController } from './stok-opname.controller';
import { ReturSupplierController } from './retur-supplier.controller';
import { ReturKonsumenController } from './retur-konsumen.controller';
import { TransferController } from './transfer.controller';

@Module({
  controllers: [
    PembelianController,
    PenjualanController,
    StokOpnameController,
    ReturSupplierController,
    ReturKonsumenController,
    TransferController,
  ],
})
export class TransaksiModule {}
