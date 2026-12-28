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
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import * as fs from 'fs';
import * as path from 'path';
import type { Response } from 'express';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { KeuanganJenis, LaporanKeuanganStatus, Prisma } from '@prisma/client';
import type { AuthUser } from '@erp/shared';
import { PrismaService } from '../prisma/prisma.service';
import { Public, RequirePermissions } from '../common/decorators/permissions.decorator';

const UPLOAD_BUKTI_DIR = path.resolve(process.cwd(), 'uploads/bukti_transfer');
const LEGACY_BUKTI_DIR = 'D:/ProjectApp/erp2/writable/uploads/bukti_transfer';

class StoreEdcTransferDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @IsString()
  @IsNotEmpty()
  tanggal: string;

  @IsEnum(KeuanganJenis)
  jenis: KeuanganJenis;

  @IsString()
  @IsNotEmpty()
  sumber: string;

  @IsString()
  @IsOptional()
  namaPengirim?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  subtotal: number;

  @IsString()
  @IsOptional()
  keterangan?: string;
}

class StorePengeluaranDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @IsString()
  @IsNotEmpty()
  tanggal: string;

  @IsString()
  @IsNotEmpty()
  sumber: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  subtotal: number;

  @IsString()
  @IsOptional()
  keterangan?: string;
}

class SubmitLaporanDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @IsString()
  @IsNotEmpty()
  tanggal: string;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  bankId?: number | null;

  @IsString()
  @IsOptional()
  linkBukti?: string;
}

class RejectLaporanDto {
  @IsString()
  @IsNotEmpty()
  keteranganRevisi: string;
}

interface SumRaw {
  total: bigint | number | string | null;
}

@Controller('keuangan')
export class KeuanganTokoController {
  constructor(private readonly prisma: PrismaService) {}

  private async hitungKeuangan(tanggal: string, branchId: number) {
    const [webRes, mktRes, edcRes, expRes, discRes, retRes] = await Promise.all([
      this.prisma.$queryRawUnsafe<SumRaw[]>(
        `SELECT COALESCE(SUM(total), 0) AS total FROM riwayat_penjualan
         WHERE branch_id = ? AND sumber = 'WooCommerce' AND verifikasi = 1 AND DATE(tanggal) = ?`,
        branchId,
        tanggal,
      ),
      this.prisma.$queryRawUnsafe<SumRaw[]>(
        `SELECT COALESCE(SUM(total), 0) AS total FROM riwayat_penjualan
         WHERE branch_id = ? AND sumber NOT IN ('WooCommerce', 'Manual') AND verifikasi = 1 AND DATE(tanggal) = ?`,
        branchId,
        tanggal,
      ),
      this.prisma.$queryRawUnsafe<SumRaw[]>(
        `SELECT COALESCE(SUM(subtotal), 0) AS total FROM keuangan
         WHERE branch_id = ? AND jenis IN ('EDC', 'Transfer') AND DATE(tanggal) = ?`,
        branchId,
        tanggal,
      ),
      this.prisma.$queryRawUnsafe<SumRaw[]>(
        `SELECT COALESCE(SUM(subtotal), 0) AS total FROM keuangan
         WHERE branch_id = ? AND jenis = 'Pengeluaran' AND DATE(tanggal) = ?`,
        branchId,
        tanggal,
      ),
      this.prisma.$queryRawUnsafe<SumRaw[]>(
        `SELECT COALESCE(SUM(dp.diskon), 0) AS total FROM detail_penjualan dp
         JOIN riwayat_penjualan rp ON dp.riwayat_id = rp.id
         WHERE dp.branch_id = ? AND DATE(rp.tanggal) = ? AND rp.verifikasi = 1`,
        branchId,
        tanggal,
      ),
      this.prisma.$queryRawUnsafe<SumRaw[]>(
        `SELECT COALESCE(SUM(rd.subtotal), 0) AS total FROM return_details rd
         JOIN returns r ON rd.return_id = r.id
         WHERE r.branch_id = ? AND DATE(r.tanggal) = ? AND r.status_verifikasi = 'disetujui'`,
        branchId,
        tanggal,
      ),
    ]);

    const penjualanWeb = Number(webRes[0]?.total ?? 0);
    const marketplace = Number(mktRes[0]?.total ?? 0);
    const edcTransfer = Number(edcRes[0]?.total ?? 0);
    const pengeluaran = Number(expRes[0]?.total ?? 0);
    const diskon = Number(discRes[0]?.total ?? 0);
    const returKonsumen = Number(retRes[0]?.total ?? 0);

    const totalPenjualan = penjualanWeb + marketplace;
    const totalPengeluaran = pengeluaran + returKonsumen;
    const uangFisik = totalPenjualan - edcTransfer - marketplace;
    const setoran = uangFisik - totalPengeluaran;
    const saldoAkhir = totalPenjualan - totalPengeluaran;

    return {
      tanggal,
      penjualanWeb,
      marketplace,
      edcTransfer,
      pengeluaran,
      diskon,
      returKonsumen,
      totalPenjualan,
      totalPengeluaran,
      uangFisik,
      setoran,
      saldoAkhir,
    };
  }

  @RequirePermissions('view_keuangan', 'manage_keuangan', 'input_keuangan')
  @Get('toko')
  async getToko(
    @Query('branchId') branchId = '1',
    @Query('tanggal') tanggal?: string,
  ) {
    const bId = Number(branchId) || 1;
    const tgl = tanggal || new Date().toISOString().slice(0, 10);
    const tglDate = new Date(`${tgl}T00:00:00.000Z`);

    const [summary, edcTransferList, pengeluaranList, pengeluaranJenis, banks, laporan] =
      await Promise.all([
        this.hitungKeuangan(tgl, bId),
        this.prisma.keuangan.findMany({
          where: {
            branchId: bId,
            tanggal: tglDate,
            jenis: { in: [KeuanganJenis.EDC, KeuanganJenis.Transfer] },
          },
          include: { creator: { select: { id: true, username: true } } },
          orderBy: { id: 'desc' },
        }),
        this.prisma.keuangan.findMany({
          where: {
            branchId: bId,
            tanggal: tglDate,
            jenis: KeuanganJenis.Pengeluaran,
          },
          include: { creator: { select: { id: true, username: true } } },
          orderBy: { id: 'desc' },
        }),
        this.prisma.pengeluaranJenis.findMany({
          where: { status: true },
          orderBy: { namaJenis: 'asc' },
        }),
        this.prisma.bank.findMany({
          where: { status: true },
          orderBy: { namaBank: 'asc' },
        }),
        this.prisma.laporanKeuangan.findUnique({
          where: { branchId_tanggal: { branchId: bId, tanggal: tglDate } },
          include: {
            bank: true,
            creator: { select: { id: true, username: true } },
            verifier: { select: { id: true, username: true } },
          },
        }),
      ]);

    return {
      summary,
      edcTransferList: edcTransferList.map((r) => ({ ...r, subtotal: Number(r.subtotal) })),
      pengeluaranList: pengeluaranList.map((r) => ({ ...r, subtotal: Number(r.subtotal) })),
      pengeluaranJenis,
      banks,
      laporan: laporan
        ? {
            ...laporan,
            penjualanWeb: Number(laporan.penjualanWeb),
            marketplace: Number(laporan.marketplace),
            edcTransfer: Number(laporan.edcTransfer),
            diskon: Number(laporan.diskon),
            returKonsumen: Number(laporan.returKonsumen ?? 0),
            uangFisik: Number(laporan.uangFisik),
            pengeluaran: Number(laporan.pengeluaran),
            setoran: Number(laporan.setoran),
          }
        : null,
    };
  }

  @RequirePermissions('view_keuangan', 'manage_keuangan', 'input_keuangan')
  @Get('toko/edc-transfer-history')
  async getEdcTransferHistory(
    @Query('branchId') branchId = '1',
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('jenis') jenis: 'all' | 'EDC' | 'Transfer' = 'all',
    @Query('bank') bank?: string,
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '15',
  ) {
    const bId = Number(branchId) || 1;
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 15));

    const where: Prisma.KeuanganWhereInput = {
      branchId: bId,
      jenis:
        jenis === 'EDC'
          ? KeuanganJenis.EDC
          : jenis === 'Transfer'
            ? KeuanganJenis.Transfer
            : { in: [KeuanganJenis.EDC, KeuanganJenis.Transfer] },
    };

    if (startDate || endDate) {
      where.tanggal = {
        ...(startDate ? { gte: new Date(`${startDate}T00:00:00.000Z`) } : {}),
        ...(endDate ? { lte: new Date(`${endDate}T00:00:00.000Z`) } : {}),
      };
    }
    if (bank?.trim()) {
      where.sumber = { contains: bank.trim() };
    }
    if (search?.trim()) {
      const q = search.trim();
      where.OR = [
        { namaPengirim: { contains: q } },
        { keterangan: { contains: q } },
        { sumber: { contains: q } },
      ];
    }

    const [rows, total, agg] = await Promise.all([
      this.prisma.keuangan.findMany({
        where,
        include: { creator: { select: { id: true, username: true } } },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      this.prisma.keuangan.count({ where }),
      this.prisma.keuangan.aggregate({ where, _sum: { subtotal: true } }),
    ]);

    return {
      totalNominal: Number(agg._sum.subtotal ?? 0),
      data: rows.map((r) => ({ ...r, subtotal: Number(r.subtotal) })),
      meta: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    };
  }

  @RequirePermissions('input_keuangan', 'manage_keuangan')
  @Post('toko/edc-transfer')
  async storeEdcTransfer(@Req() req: { user: AuthUser }, @Body() dto: StoreEdcTransferDto) {
    if (dto.jenis !== KeuanganJenis.EDC && dto.jenis !== KeuanganJenis.Transfer) {
      throw new BadRequestException('Jenis harus EDC atau Transfer');
    }
    const now = new Date();
    return this.prisma.keuangan.create({
      data: {
        branchId: dto.branchId,
        tanggal: new Date(`${dto.tanggal}T00:00:00.000Z`),
        jenis: dto.jenis,
        sumber: dto.sumber.trim(),
        namaPengirim: dto.namaPengirim?.trim() || null,
        subtotal: dto.subtotal,
        keterangan: dto.keterangan?.trim() || null,
        createdBy: req.user.id,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  @RequirePermissions('input_keuangan', 'manage_keuangan')
  @Post('toko/pengeluaran')
  async storePengeluaran(@Req() req: { user: AuthUser }, @Body() dto: StorePengeluaranDto) {
    const now = new Date();
    return this.prisma.keuangan.create({
      data: {
        branchId: dto.branchId,
        tanggal: new Date(`${dto.tanggal}T00:00:00.000Z`),
        jenis: KeuanganJenis.Pengeluaran,
        sumber: dto.sumber.trim(),
        subtotal: dto.subtotal,
        keterangan: dto.keterangan?.trim() || null,
        createdBy: req.user.id,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  @RequirePermissions('input_keuangan', 'manage_keuangan')
  @Delete('toko/transaksi/:id')
  async deleteTransaksi(@Param('id', ParseIntPipe) id: number) {
    const existing = await this.prisma.keuangan.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Transaksi keuangan tidak ditemukan');
    await this.prisma.keuangan.delete({ where: { id } });
    return { deleted: true, id };
  }

  @RequirePermissions('input_keuangan', 'manage_keuangan')
  @Post('toko/submit-laporan')
  @UseInterceptors(
    FileInterceptor('fotoBukti', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async submitLaporan(
    @Req() req: { user: AuthUser },
    @Body() dto: SubmitLaporanDto,
    @UploadedFile() file?: { originalname: string; buffer: Buffer },
  ) {
    const calc = await this.hitungKeuangan(dto.tanggal, dto.branchId);
    const tglDate = new Date(`${dto.tanggal}T00:00:00.000Z`);
    const now = new Date();

    const existing = await this.prisma.laporanKeuangan.findUnique({
      where: { branchId_tanggal: { branchId: dto.branchId, tanggal: tglDate } },
    });

    if (existing?.status === LaporanKeuanganStatus.approved) {
      throw new BadRequestException('Laporan tanggal ini sudah disetujui dan tidak dapat diubah');
    }

    let uploadedFilename: string | null = null;
    if (file?.buffer) {
      fs.mkdirSync(UPLOAD_BUKTI_DIR, { recursive: true });
      const ext = path.extname(file.originalname || '.jpg') || '.jpg';
      uploadedFilename = `bukti-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      fs.writeFileSync(path.join(UPLOAD_BUKTI_DIR, uploadedFilename), file.buffer);
    }

    const fotoBukti = uploadedFilename ?? existing?.fotoBukti ?? null;

    const payload = {
      penjualanWeb: calc.penjualanWeb,
      marketplace: calc.marketplace,
      edcTransfer: calc.edcTransfer,
      diskon: calc.diskon,
      returKonsumen: calc.returKonsumen,
      uangFisik: calc.uangFisik,
      pengeluaran: calc.pengeluaran,
      setoran: calc.setoran,
      bankId: dto.bankId ?? null,
      linkBukti: dto.linkBukti?.trim() || null,
      fotoBukti,
      status: LaporanKeuanganStatus.submitted,
      keteranganRevisi: null,
      createdBy: req.user.id,
      updatedAt: now,
    };

    if (existing) {
      return this.prisma.laporanKeuangan.update({
        where: { id: existing.id },
        data: payload,
      });
    }

    return this.prisma.laporanKeuangan.create({
      data: {
        branchId: dto.branchId,
        tanggal: tglDate,
        ...payload,
        createdAt: now,
      },
    });
  }

  @Public()
  @Get('bukti/:filename')
  viewBukti(@Param('filename') filename: string, @Res() res: Response) {
    const safeName = path.basename(filename);
    const localPath = path.join(UPLOAD_BUKTI_DIR, safeName);
    if (fs.existsSync(localPath)) {
      return res.sendFile(localPath);
    }
    const legacyPath = path.join(LEGACY_BUKTI_DIR, safeName);
    if (fs.existsSync(legacyPath)) {
      return res.sendFile(legacyPath);
    }
    throw new NotFoundException('File bukti tidak ditemukan');
  }

  @RequirePermissions('view_keuangan', 'manage_keuangan', 'verify_keuangan', 'approve_keuangan')
  @Get('laporan')
  async listLaporan(
    @Query('branchId') branchId?: string,
    @Query('status') status: 'all' | LaporanKeuanganStatus = 'all',
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));

    const where: Prisma.LaporanKeuanganWhereInput = {};
    if (branchId) where.branchId = Number(branchId);
    if (status !== 'all') where.status = status;
    if (startDate || endDate) {
      where.tanggal = {
        ...(startDate ? { gte: new Date(`${startDate}T00:00:00.000Z`) } : {}),
        ...(endDate ? { lte: new Date(`${endDate}T00:00:00.000Z`) } : {}),
      };
    }

    const [rows, total] = await Promise.all([
      this.prisma.laporanKeuangan.findMany({
        where,
        include: {
          branch: { select: { id: true, name: true } },
          bank: { select: { id: true, namaBank: true, noRekening: true } },
          creator: { select: { id: true, username: true } },
          verifier: { select: { id: true, username: true } },
        },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      this.prisma.laporanKeuangan.count({ where }),
    ]);

    return {
      data: rows.map((r) => ({
        ...r,
        penjualanWeb: Number(r.penjualanWeb),
        marketplace: Number(r.marketplace),
        edcTransfer: Number(r.edcTransfer),
        diskon: Number(r.diskon),
        returKonsumen: Number(r.returKonsumen ?? 0),
        uangFisik: Number(r.uangFisik),
        pengeluaran: Number(r.pengeluaran),
        setoran: Number(r.setoran),
      })),
      meta: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    };
  }

  @RequirePermissions('verify_keuangan', 'approve_keuangan')
  @Post('laporan/:id/approve')
  async approveLaporan(@Req() req: { user: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    const existing = await this.prisma.laporanKeuangan.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Laporan tidak ditemukan');

    return this.prisma.laporanKeuangan.update({
      where: { id },
      data: {
        status: LaporanKeuanganStatus.approved,
        verifiedBy: req.user.id,
        verifiedAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }

  @RequirePermissions('verify_keuangan', 'approve_keuangan')
  @Post('laporan/:id/reject')
  async rejectLaporan(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectLaporanDto,
  ) {
    const existing = await this.prisma.laporanKeuangan.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Laporan tidak ditemukan');

    return this.prisma.laporanKeuangan.update({
      where: { id },
      data: {
        status: LaporanKeuanganStatus.revision,
        keteranganRevisi: dto.keteranganRevisi.trim(),
        verifiedBy: req.user.id,
        verifiedAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }
}
