import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { KeuanganJenis, Prisma } from '@prisma/client';
import type { AuthUser } from '@erp/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermissions } from '../common/decorators/permissions.decorator';

class CreateCashInDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @IsString()
  @IsNotEmpty()
  tanggal: string;

  @Type(() => Number)
  @IsInt()
  bankId: number;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  bankJenisId?: number;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  jumlah: number;

  @IsString()
  @IsOptional()
  keterangan?: string;
}

class CreateCashOutDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @IsString()
  @IsNotEmpty()
  tanggal: string;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  bankId?: number;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  bankJenisId?: number;

  @IsString()
  @IsNotEmpty()
  keterangan: string;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  jumlah: number;

  @IsString()
  @IsOptional()
  kategori?: string;
}

class CreatePemasukanDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @IsString()
  @IsNotEmpty()
  tanggal: string;

  @IsString()
  @IsNotEmpty()
  keterangan: string;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  jumlah: number;

  @IsString()
  @IsOptional()
  kategori?: string;
}

class MutasiRowDto {
  @IsString()
  @IsNotEmpty()
  tanggal: string;

  @IsString()
  @IsOptional()
  keterangan?: string;

  @IsString()
  @IsOptional()
  cabang?: string;

  @Type(() => Number)
  @IsNumber()
  nominal: number;

  @IsString()
  @IsOptional()
  jenis?: string;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  saldo?: number;

  @IsString()
  @IsOptional()
  namaPengirim?: string;

  @IsString()
  @IsOptional()
  noRef?: string;
}

class UploadMutasiDto {
  @IsString()
  @IsNotEmpty()
  bank: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MutasiRowDto)
  rows: MutasiRowDto[];
}

class CocokanMutasiDto {
  @Type(() => Number)
  @IsInt()
  mutasiId: number;

  @Type(() => Number)
  @IsInt()
  keuanganId: number;
}

class BatalkanCocokDto {
  @Type(() => Number)
  @IsInt()
  mutasiId: number;
}

class SetUangAwalDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @IsString()
  @IsNotEmpty()
  tanggal: string;

  @Type(() => Number)
  @IsNumber()
  uangAwal: number;
}

interface DailyAggRaw {
  tanggal: Date | string;
  total: bigint | number | string | null;
}

interface TrackingRowRaw {
  sumber: string;
  jumlah_transaksi: bigint | number;
  nilai_transaksi: bigint | number | string | null;
}

@Controller('keuangan')
export class KeuanganLaporanController {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== CASH FLOW ====================
  @RequirePermissions('view_keuangan', 'manage_keuangan')
  @Get('cash-flow')
  async getCashFlow(
    @Query('branchId') branchId = '1',
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const bId = Number(branchId) || 1;
    const end = endDate || new Date().toISOString().slice(0, 10);
    const start =
      startDate ||
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const dateRange = {
      gte: new Date(`${start}T00:00:00.000Z`),
      lte: new Date(`${end}T23:59:59.999Z`),
    };

    const [cashIn, cashOut, pemasukan, banks, bankJenis] = await Promise.all([
      this.prisma.cashInTransaction.findMany({
        where: { branchId: bId, tanggal: dateRange },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.cashOutTransaction.findMany({
        where: { branchId: bId, tanggal: dateRange },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.pemasukan.findMany({
        where: { branchId: bId, tanggal: dateRange },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.bank.findMany({ where: { status: true }, orderBy: { namaBank: 'asc' } }),
      this.prisma.bankJenis.findMany({ where: { status: true }, orderBy: { namaJenis: 'asc' } }),
    ]);

    const bankMap = new Map(banks.map((b) => [b.id, `${b.namaBank} (${b.jenis})`]));
    const jenisMap = new Map(bankJenis.map((j) => [j.id, j.namaJenis]));

    const totalCashIn = cashIn.reduce((a, b) => a + Number(b.jumlah), 0);
    const totalCashOut = cashOut.reduce((a, b) => a + Number(b.jumlah), 0);
    const totalPemasukan = pemasukan.reduce((a, b) => a + Number(b.jumlah), 0);

    return {
      summary: {
        totalCashIn,
        totalCashOut,
        totalPemasukan,
        netCashFlow: totalCashIn - totalCashOut,
      },
      cashIn: cashIn.map((r) => ({
        ...r,
        jumlah: Number(r.jumlah),
        bankNama: bankMap.get(r.bankId) ?? `Bank #${r.bankId}`,
        kategoriNama: jenisMap.get(r.bankJenisId) ?? `Kategori #${r.bankJenisId}`,
      })),
      cashOut: cashOut.map((r) => ({
        ...r,
        jumlah: Number(r.jumlah),
        bankNama: r.bankId ? (bankMap.get(r.bankId) ?? `Bank #${r.bankId}`) : '-',
        kategoriNama: r.bankJenisId
          ? (jenisMap.get(r.bankJenisId) ?? r.kategori ?? 'Operasional')
          : (r.kategori ?? 'Operasional'),
      })),
      pemasukan: pemasukan.map((r) => ({ ...r, jumlah: Number(r.jumlah) })),
      banks,
      bankJenis,
    };
  }

  @RequirePermissions('input_keuangan', 'manage_keuangan')
  @Post('cash-flow/cash-in')
  createCashIn(@Req() req: { user: AuthUser }, @Body() dto: CreateCashInDto) {
    const now = new Date();
    return this.prisma.cashInTransaction.create({
      data: {
        branchId: dto.branchId,
        tanggal: new Date(`${dto.tanggal}T00:00:00.000Z`),
        bankId: dto.bankId,
        bankJenisId: dto.bankJenisId ?? dto.bankId,
        jumlah: dto.jumlah,
        keterangan: dto.keterangan?.trim() || null,
        createdBy: req.user.id,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  @RequirePermissions('input_keuangan', 'manage_keuangan')
  @Delete('cash-flow/cash-in/:id')
  deleteCashIn(@Param('id', ParseIntPipe) id: number) {
    return this.prisma.cashInTransaction.delete({ where: { id } });
  }

  @RequirePermissions('input_keuangan', 'manage_keuangan')
  @Post('cash-flow/cash-out')
  createCashOut(@Req() req: { user: AuthUser }, @Body() dto: CreateCashOutDto) {
    return this.prisma.cashOutTransaction.create({
      data: {
        branchId: dto.branchId,
        tanggal: new Date(`${dto.tanggal}T00:00:00.000Z`),
        bankId: dto.bankId ?? null,
        bankJenisId: dto.bankJenisId ?? null,
        keterangan: dto.keterangan.trim(),
        jumlah: dto.jumlah,
        kategori: dto.kategori?.trim() || 'Operasional',
        createdBy: req.user.id,
      },
    });
  }

  @RequirePermissions('input_keuangan', 'manage_keuangan')
  @Delete('cash-flow/cash-out/:id')
  deleteCashOut(@Param('id', ParseIntPipe) id: number) {
    return this.prisma.cashOutTransaction.delete({ where: { id } });
  }

  @RequirePermissions('input_keuangan', 'manage_keuangan', 'tambah_pemasukan')
  @Post('cash-flow/pemasukan')
  createPemasukan(@Req() req: { user: AuthUser }, @Body() dto: CreatePemasukanDto) {
    return this.prisma.pemasukan.create({
      data: {
        branchId: dto.branchId,
        tanggal: new Date(`${dto.tanggal}T00:00:00.000Z`),
        keterangan: dto.keterangan.trim(),
        jumlah: dto.jumlah,
        kategori: dto.kategori?.trim() || 'Lainnya',
        createdBy: req.user.id,
      },
    });
  }

  @RequirePermissions('input_keuangan', 'manage_keuangan', 'hapus_pemasukan')
  @Delete('cash-flow/pemasukan/:id')
  deletePemasukan(@Param('id', ParseIntPipe) id: number) {
    return this.prisma.pemasukan.delete({ where: { id } });
  }

  // ==================== MUTASI BANK & REKONSILIASI ====================
  @RequirePermissions('view_keuangan', 'manage_keuangan')
  @Get('mutasi-bank')
  async listMutasiBank(
    @Query('bank') bank?: string,
    @Query('matched') matched: 'all' | '0' | '1' = 'all',
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '30',
  ) {
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 30));

    const where: Prisma.MutasiBankWhereInput = { deletedAt: null };
    if (bank?.trim()) where.bank = { contains: bank.trim() };
    if (matched === '0') where.isMatched = false;
    if (matched === '1') where.isMatched = true;
    if (startDate || endDate) {
      where.tanggal = {
        ...(startDate ? { gte: new Date(`${startDate}T00:00:00.000Z`) } : {}),
        ...(endDate ? { lte: new Date(`${endDate}T00:00:00.000Z`) } : {}),
      };
    }
    if (search?.trim()) {
      const q = search.trim();
      where.OR = [
        { keterangan: { contains: q } },
        { namaPengirim: { contains: q } },
        { noRef: { contains: q } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.mutasiBank.findMany({
        where,
        include: {
          keuangans: {
            select: { id: true, tanggal: true, jenis: true, sumber: true, subtotal: true, namaPengirim: true },
          },
        },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      this.prisma.mutasiBank.count({ where }),
    ]);

    return {
      data: rows.map((r) => ({
        ...r,
        nominal: Number(r.nominal),
        saldo: r.saldo !== null ? Number(r.saldo) : null,
        keuangans: r.keuangans.map((k) => ({ ...k, subtotal: Number(k.subtotal) })),
      })),
      meta: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    };
  }

  @RequirePermissions('view_keuangan', 'manage_keuangan')
  @Get('mutasi-bank/unmatched-edc')
  async listUnmatchedEdc(
    @Query('branchId') branchId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const where: Prisma.KeuanganWhereInput = {
      jenis: { in: [KeuanganJenis.EDC, KeuanganJenis.Transfer] },
      mutasiBankId: null,
    };
    if (branchId) where.branchId = Number(branchId);
    if (startDate || endDate) {
      where.tanggal = {
        ...(startDate ? { gte: new Date(`${startDate}T00:00:00.000Z`) } : {}),
        ...(endDate ? { lte: new Date(`${endDate}T00:00:00.000Z`) } : {}),
      };
    }

    const rows = await this.prisma.keuangan.findMany({
      where,
      orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
      take: 100,
    });
    return rows.map((r) => ({ ...r, subtotal: Number(r.subtotal) }));
  }

  @RequirePermissions('manage_keuangan', 'verify_keuangan')
  @Post('mutasi-bank/upload')
  async uploadMutasi(@Body() dto: UploadMutasiDto) {
    if (!dto.rows || dto.rows.length === 0) {
      throw new BadRequestException('Minimal 1 baris mutasi harus diisi');
    }

    const created = await this.prisma.mutasiBank.createMany({
      data: dto.rows.map((r) => ({
        bank: dto.bank.trim(),
        tanggal: new Date(`${r.tanggal}T00:00:00.000Z`),
        keterangan: r.keterangan?.trim() || null,
        cabang: r.cabang?.trim() || null,
        nominal: r.nominal,
        jenis: r.jenis?.trim() || 'CR',
        saldo: r.saldo ?? null,
        namaPengirim: r.namaPengirim?.trim() || null,
        noRef: r.noRef?.trim() || null,
        isMatched: false,
      })),
    });

    return { uploadedCount: created.count };
  }

  @RequirePermissions('manage_keuangan', 'verify_keuangan')
  @Post('mutasi-bank/cocokan')
  async cocokanMutasi(@Body() dto: CocokanMutasiDto) {
    const mutasi = await this.prisma.mutasiBank.findUnique({ where: { id: dto.mutasiId } });
    const keu = await this.prisma.keuangan.findUnique({ where: { id: dto.keuanganId } });
    if (!mutasi || !keu) {
      throw new NotFoundException('Mutasi atau transaksi keuangan tidak ditemukan');
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.mutasiBank.update({
        where: { id: dto.mutasiId },
        data: { isMatched: true, matchedAt: now },
      }),
      this.prisma.keuangan.update({
        where: { id: dto.keuanganId },
        data: { mutasiBankId: dto.mutasiId, updatedAt: now },
      }),
    ]);

    return { matched: true };
  }

  @RequirePermissions('manage_keuangan', 'verify_keuangan')
  @Post('mutasi-bank/batalkan-cocok')
  async batalkanCocok(@Body() dto: BatalkanCocokDto) {
    await this.prisma.$transaction([
      this.prisma.mutasiBank.update({
        where: { id: dto.mutasiId },
        data: { isMatched: false, matchedAt: null },
      }),
      this.prisma.keuangan.updateMany({
        where: { mutasiBankId: dto.mutasiId },
        data: { mutasiBankId: null, updatedAt: new Date() },
      }),
    ]);
    return { unmatched: true };
  }

  @RequirePermissions('manage_keuangan')
  @Delete('mutasi-bank/:id')
  async deleteMutasi(@Param('id', ParseIntPipe) id: number) {
    await this.prisma.mutasiBank.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { deleted: true, id };
  }

  // ==================== LAPORAN PENGELUARAN ====================
  @RequirePermissions('view_keuangan', 'manage_keuangan')
  @Get('pengeluaran')
  async listPengeluaran(
    @Query('branchId') branchId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('sumber') sumber?: string,
    @Query('checked') checked: 'all' | '0' | '1' = 'all',
  ) {
    const where: Prisma.KeuanganWhereInput = { jenis: KeuanganJenis.Pengeluaran };
    if (branchId) where.branchId = Number(branchId);
    if (sumber?.trim()) where.sumber = sumber.trim();
    if (checked === '0') where.isChecked = false;
    if (checked === '1') where.isChecked = true;
    if (startDate || endDate) {
      where.tanggal = {
        ...(startDate ? { gte: new Date(`${startDate}T00:00:00.000Z`) } : {}),
        ...(endDate ? { lte: new Date(`${endDate}T00:00:00.000Z`) } : {}),
      };
    }

    const [rows, jenisList] = await Promise.all([
      this.prisma.keuangan.findMany({
        where,
        include: { creator: { select: { id: true, username: true } } },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        take: 200,
      }),
      this.prisma.pengeluaranJenis.findMany({ orderBy: { namaJenis: 'asc' } }),
    ]);

    return {
      total: rows.reduce((acc, r) => acc + Number(r.subtotal), 0),
      data: rows.map((r) => ({ ...r, subtotal: Number(r.subtotal) })),
      jenisList,
    };
  }

  @RequirePermissions('manage_keuangan', 'verify_keuangan')
  @Post('pengeluaran/:id/toggle-check')
  async toggleCheckPengeluaran(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
  ) {
    const existing = await this.prisma.keuangan.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Pengeluaran tidak ditemukan');
    const nextChecked = !existing.isChecked;
    return this.prisma.keuangan.update({
      where: { id },
      data: {
        isChecked: nextChecked,
        checkedAt: nextChecked ? new Date() : null,
        checkedBy: nextChecked ? req.user.id : null,
        updatedAt: new Date(),
      },
    });
  }

  // ==================== AKUMULASI KEUANGAN ====================
  @RequirePermissions('view_keuangan', 'manage_keuangan')
  @Get('akumulasi')
  async getAkumulasi(
    @Query('branchId') branchId = '1',
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const bId = Number(branchId) || 1;
    const end = endDate || new Date().toISOString().slice(0, 10);
    const start =
      startDate ||
      new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const [
      pembelianRows,
      penjualanMktRows,
      penjualanWebRows,
      edcRows,
      expRows,
      cashInRows,
      cashOutRows,
      pemasukanRows,
      returKonsumenRows,
      manualUangAwal,
    ] = await Promise.all([
      this.prisma.$queryRawUnsafe<DailyAggRaw[]>(
        `SELECT DATE(tanggal) AS tanggal, SUM(total) AS total FROM pembelian
         WHERE branch_id = ? AND status_verifikasi = 'disetujui' AND DATE(tanggal) BETWEEN ? AND ?
         GROUP BY DATE(tanggal)`,
        bId, start, end,
      ),
      this.prisma.$queryRawUnsafe<DailyAggRaw[]>(
        `SELECT DATE(tanggal) AS tanggal, SUM(total) AS total FROM riwayat_penjualan
         WHERE branch_id = ? AND verifikasi = 1 AND sumber NOT IN ('WooCommerce', 'Manual') AND DATE(tanggal) BETWEEN ? AND ?
         GROUP BY DATE(tanggal)`,
        bId, start, end,
      ),
      this.prisma.$queryRawUnsafe<DailyAggRaw[]>(
        `SELECT DATE(tanggal) AS tanggal, SUM(total) AS total FROM riwayat_penjualan
         WHERE branch_id = ? AND verifikasi = 1 AND sumber = 'WooCommerce' AND DATE(tanggal) BETWEEN ? AND ?
         GROUP BY DATE(tanggal)`,
        bId, start, end,
      ),
      this.prisma.$queryRawUnsafe<DailyAggRaw[]>(
        `SELECT DATE(tanggal) AS tanggal, SUM(subtotal) AS total FROM keuangan
         WHERE branch_id = ? AND jenis IN ('EDC', 'Transfer') AND DATE(tanggal) BETWEEN ? AND ?
         GROUP BY DATE(tanggal)`,
        bId, start, end,
      ),
      this.prisma.$queryRawUnsafe<DailyAggRaw[]>(
        `SELECT DATE(tanggal) AS tanggal, SUM(subtotal) AS total FROM keuangan
         WHERE branch_id = ? AND jenis = 'Pengeluaran' AND DATE(tanggal) BETWEEN ? AND ?
         GROUP BY DATE(tanggal)`,
        bId, start, end,
      ),
      this.prisma.$queryRawUnsafe<DailyAggRaw[]>(
        `SELECT DATE(tanggal) AS tanggal, SUM(jumlah) AS total FROM cash_in_transactions
         WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ?
         GROUP BY DATE(tanggal)`,
        bId, start, end,
      ),
      this.prisma.$queryRawUnsafe<DailyAggRaw[]>(
        `SELECT DATE(tanggal) AS tanggal, SUM(jumlah) AS total FROM cash_out_transactions
         WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ?
         GROUP BY DATE(tanggal)`,
        bId, start, end,
      ),
      this.prisma.$queryRawUnsafe<DailyAggRaw[]>(
        `SELECT DATE(tanggal) AS tanggal, SUM(jumlah) AS total FROM pemasukan
         WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ?
         GROUP BY DATE(tanggal)`,
        bId, start, end,
      ),
      this.prisma.$queryRawUnsafe<DailyAggRaw[]>(
        `SELECT DATE(r.tanggal) AS tanggal, SUM(rd.subtotal) AS total FROM return_details rd
         JOIN returns r ON rd.return_id = r.id
         WHERE r.branch_id = ? AND r.status_verifikasi = 'disetujui' AND DATE(r.tanggal) BETWEEN ? AND ?
         GROUP BY DATE(r.tanggal)`,
        bId, start, end,
      ),
      this.prisma.akumulasiKeuangan.findMany({
        where: {
          branchId: bId,
          tanggal: {
            gte: new Date(`${start}T00:00:00.000Z`),
            lte: new Date(`${end}T00:00:00.000Z`),
          },
        },
      }),
    ]);

    const toMap = (rows: DailyAggRaw[]) => {
      const m = new Map<string, number>();
      for (const r of rows) {
        const key = r.tanggal instanceof Date ? r.tanggal.toISOString().slice(0, 10) : String(r.tanggal).slice(0, 10);
        m.set(key, Number(r.total ?? 0));
      }
      return m;
    };

    const mBeli = toMap(pembelianRows);
    const mMkt = toMap(penjualanMktRows);
    const mWeb = toMap(penjualanWebRows);
    const mEdc = toMap(edcRows);
    const mExp = toMap(expRows);
    const mIn = toMap(cashInRows);
    const mOut = toMap(cashOutRows);
    const mPem = toMap(pemasukanRows);
    const mRet = toMap(returKonsumenRows);
    const mAwal = new Map<string, { uangAwal: number; manual: boolean }>();
    for (const a of manualUangAwal) {
      mAwal.set(a.tanggal.toISOString().slice(0, 10), {
        uangAwal: Number(a.uangAwal),
        manual: a.isUangAwalManual,
      });
    }

    const days: string[] = [];
    const cur = new Date(`${start}T00:00:00.000Z`);
    const last = new Date(`${end}T00:00:00.000Z`);
    while (cur <= last) {
      days.push(cur.toISOString().slice(0, 10));
      cur.setUTCDate(cur.getUTCDate() + 1);
    }

    let runningSaldo = 0;
    const data = days.map((tgl) => {
      const manual = mAwal.get(tgl);
      const uangAwal = manual?.manual ? manual.uangAwal : runningSaldo;
      const pembelian = mBeli.get(tgl) ?? 0;
      const penjualanMarketplace = mMkt.get(tgl) ?? 0;
      const penjualanWeb = mWeb.get(tgl) ?? 0;
      const penjualanEdcTransfer = mEdc.get(tgl) ?? 0;
      const pengeluaran = mExp.get(tgl) ?? 0;
      const cashIn = mIn.get(tgl) ?? 0;
      const cashOut = mOut.get(tgl) ?? 0;
      const pemasukan = mPem.get(tgl) ?? 0;
      const returKonsumen = mRet.get(tgl) ?? 0;

      const totalMasuk = penjualanWeb + penjualanMarketplace + cashIn + pemasukan;
      const totalKeluar = pembelian + pengeluaran + cashOut + returKonsumen;
      const uangAkhir = uangAwal + totalMasuk - totalKeluar;
      runningSaldo = uangAkhir;

      return {
        tanggal: tgl,
        uangAwal,
        isUangAwalManual: manual?.manual ?? false,
        pembelian,
        penjualanWeb,
        penjualanMarketplace,
        penjualanEdcTransfer,
        cashIn,
        cashOut,
        pengeluaran,
        returKonsumen,
        pemasukan,
        uangAkhir,
      };
    });

    return {
      branchId: bId,
      startDate: start,
      endDate: end,
      data: data.reverse(),
    };
  }

  @RequirePermissions('manage_keuangan', 'input_keuangan')
  @Post('akumulasi/uang-awal')
  async setUangAwal(@Body() dto: SetUangAwalDto) {
    const tglDate = new Date(`${dto.tanggal}T00:00:00.000Z`);
    const existing = await this.prisma.akumulasiKeuangan.findUnique({
      where: { tanggal_branchId: { tanggal: tglDate, branchId: dto.branchId } },
    });
    if (existing) {
      return this.prisma.akumulasiKeuangan.update({
        where: { id: existing.id },
        data: { uangAwal: dto.uangAwal, isUangAwalManual: true },
      });
    }
    return this.prisma.akumulasiKeuangan.create({
      data: {
        tanggal: tglDate,
        branchId: dto.branchId,
        uangAwal: dto.uangAwal,
        isUangAwalManual: true,
      },
    });
  }

  // ==================== TRACKING KEUANGAN ====================
  @RequirePermissions('view_keuangan', 'manage_keuangan')
  @Get('tracking')
  async getTracking(
    @Query('branchId') branchId = '1',
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const bId = Number(branchId) || 1;
    const end = endDate || new Date().toISOString().slice(0, 10);
    const start =
      startDate ||
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const [
      penjualanBySumber,
      keuanganRows,
      webManualTotal,
      edcTransferTotal,
      cashInTotal,
      cashOutTotal,
      pemasukanTotal,
    ] = await Promise.all([
      this.prisma.$queryRawUnsafe<TrackingRowRaw[]>(
        `SELECT sumber, COUNT(*) AS jumlah_transaksi, COALESCE(SUM(total), 0) AS nilai_transaksi
         FROM riwayat_penjualan
         WHERE branch_id = ? AND verifikasi = 1 AND DATE(tanggal) BETWEEN ? AND ?
         GROUP BY sumber
         ORDER BY nilai_transaksi DESC`,
        bId, start, end,
      ),
      this.prisma.$queryRawUnsafe<
        {
          jenis: string;
          sumber: string;
          jumlah_transaksi: bigint | number;
          nilai_transaksi: bigint | number | string | null;
        }[]
      >(
        `SELECT jenis, sumber, COUNT(*) AS jumlah_transaksi, COALESCE(SUM(subtotal), 0) AS nilai_transaksi
         FROM keuangan
         WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ?
         GROUP BY jenis, sumber
         ORDER BY jenis ASC, nilai_transaksi DESC`,
        bId, start, end,
      ),
      this.prisma.$queryRawUnsafe<{ total: bigint | number | string | null }[]>(
        `SELECT COALESCE(SUM(total), 0) AS total FROM riwayat_penjualan
         WHERE branch_id = ? AND verifikasi = 1 AND sumber IN ('WooCommerce', 'Manual') AND DATE(tanggal) BETWEEN ? AND ?`,
        bId, start, end,
      ),
      this.prisma.$queryRawUnsafe<{ total: bigint | number | string | null }[]>(
        `SELECT COALESCE(SUM(subtotal), 0) AS total FROM keuangan
         WHERE branch_id = ? AND jenis IN ('EDC', 'Transfer') AND DATE(tanggal) BETWEEN ? AND ?`,
        bId, start, end,
      ),
      this.prisma.$queryRawUnsafe<{ total: bigint | number | string | null; cnt: bigint | number }[]>(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(jumlah), 0) AS total FROM cash_in_transactions
         WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ?`,
        bId, start, end,
      ),
      this.prisma.$queryRawUnsafe<{ total: bigint | number | string | null; cnt: bigint | number }[]>(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(jumlah), 0) AS total FROM cash_out_transactions
         WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ?`,
        bId, start, end,
      ),
      this.prisma.$queryRawUnsafe<{ total: bigint | number | string | null; cnt: bigint | number }[]>(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(jumlah), 0) AS total FROM pemasukan
         WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ?`,
        bId, start, end,
      ),
    ]);

    const penjualanTunai =
      Number(webManualTotal[0]?.total ?? 0) - Number(edcTransferTotal[0]?.total ?? 0);

    return {
      penjualanBySumber: penjualanBySumber.map((r) => ({
        sumber: r.sumber,
        jumlahTransaksi: Number(r.jumlah_transaksi),
        nilaiTransaksi: Number(r.nilai_transaksi ?? 0),
      })),
      keuanganBySumber: keuanganRows.map((r) => ({
        jenis: r.jenis,
        sumber: r.sumber,
        label: `${r.jenis} - ${r.sumber}`,
        jumlahTransaksi: Number(r.jumlah_transaksi),
        nilaiTransaksi: Number(r.nilai_transaksi ?? 0),
      })),
      tunaiSummary: {
        penjualanTunai,
        cashIn: Number(cashInTotal[0]?.total ?? 0),
        cashInCount: Number(cashInTotal[0]?.cnt ?? 0),
        cashOut: Number(cashOutTotal[0]?.total ?? 0),
        cashOutCount: Number(cashOutTotal[0]?.cnt ?? 0),
        pemasukan: Number(pemasukanTotal[0]?.total ?? 0),
        pemasukanCount: Number(pemasukanTotal[0]?.cnt ?? 0),
      },
    };
  }

  @RequirePermissions('view_keuangan', 'manage_keuangan')
  @Get('tracking/detail')
  async getTrackingDetail(
    @Query('branchId') branchId = '1',
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('category') category: 'penjualan' | 'keuangan' | 'tunai' = 'keuangan',
    @Query('jenis') jenis?: string,
    @Query('sumber') sumber?: string,
  ) {
    const bId = Number(branchId) || 1;
    const end = endDate || new Date().toISOString().slice(0, 10);
    const start =
      startDate ||
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const dateRange = {
      gte: new Date(`${start}T00:00:00.000Z`),
      lte: new Date(`${end}T23:59:59.999Z`),
    };

    if (category === 'penjualan') {
      const rows = await this.prisma.riwayatPenjualan.findMany({
        where: {
          branchId: bId,
          verifikasi: 1,
          tanggal: dateRange,
          ...(sumber ? { sumber } : {}),
        },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        take: 200,
      });
      return {
        totalNilai: rows.reduce((a, r) => a + Number(r.total), 0),
        data: rows.map((r) => ({
          id: r.id,
          tanggal: r.tanggal,
          jenisTransaksi: `Penjualan (${r.sumber})`,
          sumber: r.sumber,
          keterangan: r.orderId ? `Order #${r.orderId}` : '-',
          namaPengirim: null,
          jumlah: Number(r.total),
        })),
      };
    }

    if (category === 'tunai') {
      const [
        pengeluaranRows,
        pembelianTunaiRows,
        penjualanTunaiRows,
        cashOutTunaiRows,
        cashInTunaiRows,
        pemasukanRows,
      ] = await Promise.all([
        this.prisma.$queryRawUnsafe<
          { id: number; tanggal: Date | string; keterangan: string | null; subtotal: bigint | number }[]
        >(
          `SELECT id, tanggal, keterangan, subtotal
           FROM keuangan
           WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ? AND jenis = 'Pengeluaran'
           ORDER BY tanggal DESC, id DESC`,
          bId,
          start,
          end,
        ),
        this.prisma.$queryRawUnsafe<
          { id: number; tanggal: Date | string; no_faktur: string | null; total: bigint | number }[]
        >(
          `SELECT id, tanggal, no_faktur, total
           FROM pembelian
           WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ?
             AND metode_pembayaran IS NULL AND status_verifikasi = 'disetujui'
           ORDER BY tanggal DESC, id DESC`,
          bId,
          start,
          end,
        ),
        this.prisma.$queryRawUnsafe<
          { id: number; tanggal: Date | string; order_id: string | null; total: bigint | number | string }[]
        >(
          `SELECT rp.id, rp.tanggal, rp.order_id, rp.total
           FROM riwayat_penjualan rp
           LEFT JOIN keuangan k
             ON k.branch_id = rp.branch_id
             AND k.woo_order_id = rp.order_id
             AND DATE(k.tanggal) BETWEEN ? AND ?
             AND k.jenis IN ('EDC', 'Transfer')
           WHERE rp.branch_id = ?
             AND DATE(rp.tanggal) BETWEEN ? AND ?
             AND rp.sumber IN ('WooCommerce', 'Manual')
             AND rp.verifikasi = 1
             AND k.id IS NULL
           ORDER BY rp.tanggal DESC, rp.id DESC`,
          start,
          end,
          bId,
          start,
          end,
        ),
        this.prisma.$queryRawUnsafe<
          { id: number; tanggal: Date | string; keterangan: string | null; jumlah: bigint | number }[]
        >(
          `SELECT id, tanggal, keterangan, jumlah
           FROM cash_out_transactions
           WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ? AND bank_id IS NULL
           ORDER BY tanggal DESC, id DESC`,
          bId,
          start,
          end,
        ),
        this.prisma.$queryRawUnsafe<
          { id: number; tanggal: Date | string; keterangan: string | null; jumlah: bigint | number }[]
        >(
          `SELECT id, tanggal, keterangan, jumlah
           FROM cash_in_transactions
           WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ? AND bank_id IS NULL
           ORDER BY tanggal DESC, id DESC`,
          bId,
          start,
          end,
        ),
        this.prisma.$queryRawUnsafe<
          { id: number; tanggal: Date | string; kategori: string | null; keterangan: string; jumlah: bigint | number }[]
        >(
          `SELECT id, tanggal, kategori, keterangan, jumlah
           FROM pemasukan
           WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ?
           ORDER BY tanggal DESC, id DESC`,
          bId,
          start,
          end,
        ),
      ]);

      const combined = [
        ...penjualanTunaiRows.map((r) => ({
          id: Number(r.id),
          tanggal: r.tanggal,
          jenisTransaksi: 'Penjualan',
          sumber: 'Tunai',
          keterangan: r.order_id ?? 'Penjualan Tunai',
          namaPengirim: null,
          jumlah: Number(r.total ?? 0),
        })),
        ...pengeluaranRows.map((r) => ({
          id: Number(r.id),
          tanggal: r.tanggal,
          jenisTransaksi: 'Pengeluaran',
          sumber: 'Tunai',
          keterangan: r.keterangan ?? '-',
          namaPengirim: null,
          jumlah: -Math.abs(Number(r.subtotal ?? 0)),
        })),
        ...pembelianTunaiRows.map((r) => ({
          id: Number(r.id),
          tanggal: r.tanggal,
          jenisTransaksi: 'Pembelian',
          sumber: 'Tunai',
          keterangan: r.no_faktur ?? '-',
          namaPengirim: null,
          jumlah: -Math.abs(Number(r.total ?? 0)),
        })),
        ...cashOutTunaiRows.map((r) => ({
          id: Number(r.id),
          tanggal: r.tanggal,
          jenisTransaksi: 'Cash Out',
          sumber: 'Tunai',
          keterangan: r.keterangan ?? '-',
          namaPengirim: null,
          jumlah: -Math.abs(Number(r.jumlah ?? 0)),
        })),
        ...cashInTunaiRows.map((r) => ({
          id: Number(r.id),
          tanggal: r.tanggal,
          jenisTransaksi: 'Cash In',
          sumber: 'Tunai',
          keterangan: r.keterangan ?? '-',
          namaPengirim: null,
          jumlah: Number(r.jumlah ?? 0),
        })),
        ...pemasukanRows.map((r) => ({
          id: Number(r.id),
          tanggal: r.tanggal,
          jenisTransaksi: 'Pemasukan',
          sumber: r.kategori ?? 'Tunai',
          keterangan: r.keterangan ?? '-',
          namaPengirim: null,
          jumlah: Number(r.jumlah ?? 0),
        })),
      ].sort((a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime());

      return {
        totalNilai: combined.reduce((a, r) => a + r.jumlah, 0),
        data: combined,
      };
    }

    // category === 'keuangan' (EDC, Transfer, Pengeluaran)
    const where: Prisma.KeuanganWhereInput = {
      branchId: bId,
      tanggal: dateRange,
    };
    if (jenis === 'EDC' || jenis === 'Transfer' || jenis === 'Pengeluaran') {
      where.jenis = jenis;
    }
    if (sumber) where.sumber = sumber;

    const rows = await this.prisma.keuangan.findMany({
      where,
      include: { creator: { select: { username: true } } },
      orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
      take: 250,
    });

    return {
      totalNilai: rows.reduce((a, r) => a + Number(r.subtotal), 0),
      data: rows.map((r) => ({
        id: r.id,
        tanggal: r.tanggal,
        jenisTransaksi: r.jenis,
        sumber: r.sumber,
        keterangan: r.keterangan ?? '-',
        namaPengirim: r.namaPengirim,
        jumlah: Number(r.subtotal),
      })),
    };
  }
}
