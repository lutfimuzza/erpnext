import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsArray, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '@erp/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermissions } from '../common/decorators/permissions.decorator';

class AddKeranjangDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @IsString()
  @IsNotEmpty()
  sku: string;

  @IsString()
  @IsOptional()
  tanggal?: string;

  @IsString()
  @IsOptional()
  sumber?: string;

  @IsString()
  @IsOptional()
  orderId?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  qty: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @IsOptional()
  diskon?: number;
}

class SimpanKeranjangDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;
}

class BulkVerifikasiPenjualanDto {
  @IsArray()
  @IsInt({ each: true })
  ids: number[];
}

class UpdateKeranjangItemDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  qty?: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @IsOptional()
  hargaJual?: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @IsOptional()
  diskon?: number;
}

function serializeKeranjang<
  T extends {
    hargaJual: Prisma.Decimal;
    diskon: Prisma.Decimal;
    subtotal: Prisma.Decimal;
  },
>(k: T) {
  return {
    ...k,
    hargaJual: Number(k.hargaJual),
    diskon: Number(k.diskon),
    subtotal: Number(k.subtotal),
  };
}

function serializeDetailPenjualan<
  T extends {
    hargaJual: Prisma.Decimal;
    diskon: Prisma.Decimal;
    subtotal: Prisma.Decimal;
  },
>(d: T) {
  return {
    ...d,
    hargaJual: Number(d.hargaJual),
    diskon: Number(d.diskon),
    subtotal: Number(d.subtotal),
  };
}

function serializeRiwayat<
  T extends {
    total: Prisma.Decimal;
    details?: Parameters<typeof serializeDetailPenjualan>[0][];
  },
>(r: T) {
  return {
    ...r,
    total: Number(r.total),
    ...(r.details ? { details: r.details.map(serializeDetailPenjualan) } : {}),
  };
}

@Controller('inventarisasi/penjualan')
export class PenjualanController {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== KERANJANG PENJUALAN ====================
  @RequirePermissions('create_penjualan', 'view_penjualan')
  @Get('keranjang')
  async listKeranjang(@Query('branchId') branchId = '1') {
    const rows = await this.prisma.keranjangPenjualan.findMany({
      where: { branchId: Number(branchId) || 1 },
      orderBy: { id: 'desc' },
    });
    return rows.map(serializeKeranjang);
  }

  @RequirePermissions('create_penjualan')
  @Post('keranjang')
  async addToKeranjang(@Body() dto: AddKeranjangDto) {
    const barang = await this.prisma.barang.findFirst({
      where: {
        branchId: dto.branchId,
        sku: dto.sku.trim(),
        hidden: false,
        jenisBarang: { in: ['single', 'variasi'] },
      },
    });
    if (!barang) {
      throw new NotFoundException(`Barang dengan SKU "${dto.sku}" tidak ditemukan di cabang ini`);
    }

    const hargaJual = Number(barang.hargaJual);
    const diskon = dto.diskon ?? 0;
    const subtotal = Math.max(0, hargaJual * dto.qty - diskon);

    const created = await this.prisma.keranjangPenjualan.create({
      data: {
        branchId: dto.branchId,
        tanggal: dto.tanggal ? new Date(dto.tanggal) : new Date(),
        sumber: dto.sumber?.trim() || 'Manual',
        orderId: dto.orderId?.trim() || null,
        sku: barang.sku,
        namaBarang: barang.nama,
        hargaJual,
        qty: dto.qty,
        diskon,
        subtotal,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    return serializeKeranjang(created);
  }

  @RequirePermissions('create_penjualan')
  @Patch('keranjang/:id')
  async updateKeranjangItem(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateKeranjangItemDto,
  ) {
    const existing = await this.prisma.keranjangPenjualan.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Item keranjang tidak ditemukan');

    const qty = dto.qty ?? existing.qty;
    const hargaJual = dto.hargaJual ?? Number(existing.hargaJual);
    const diskon = dto.diskon ?? Number(existing.diskon);
    const subtotal = Math.max(0, hargaJual * qty - diskon);

    const updated = await this.prisma.keranjangPenjualan.update({
      where: { id },
      data: { qty, hargaJual, diskon, subtotal, updatedAt: new Date() },
    });
    return serializeKeranjang(updated);
  }

  @RequirePermissions('create_penjualan')
  @Delete('keranjang/:id')
  removeKeranjangItem(@Param('id', ParseIntPipe) id: number) {
    return this.prisma.keranjangPenjualan.delete({ where: { id } });
  }

  @RequirePermissions('create_penjualan')
  @Delete('keranjang')
  clearKeranjang(@Query('branchId') branchId = '1') {
    return this.prisma.keranjangPenjualan.deleteMany({
      where: { branchId: Number(branchId) || 1 },
    });
  }

  @RequirePermissions('create_penjualan')
  @Post('simpan')
  async simpanKeranjang(@Body() dto: SimpanKeranjangDto) {
    const items = await this.prisma.keranjangPenjualan.findMany({
      where: { branchId: dto.branchId },
      orderBy: { id: 'asc' },
    });
    if (items.length === 0) {
      throw new BadRequestException('Keranjang penjualan kosong');
    }

    // Group by orderId + sumber (items without orderId share one auto-generated orderId)
    const fallbackOrderId = `POS-${Date.now()}`;
    const groups = new Map<string, typeof items>();

    for (const item of items) {
      const orderId = item.orderId?.trim() || fallbackOrderId;
      const key = `${orderId}::${item.sumber}`;
      const list = groups.get(key) ?? [];
      list.push(item);
      groups.set(key, list);
    }

    const saved = await this.prisma.$transaction(async (tx) => {
      const createdIds: number[] = [];
      for (const [key, groupItems] of groups.entries()) {
        const [orderId, sumber] = key.split('::');
        const total = groupItems.reduce((acc, row) => acc + Number(row.subtotal), 0);
        const tanggal = groupItems[0].tanggal;

        const riwayat = await tx.riwayatPenjualan.create({
          data: {
            branchId: dto.branchId,
            tanggal,
            sumber,
            orderId,
            total,
            verifikasi: 0,
            createdAt: new Date(),
            updatedAt: new Date(),
            details: {
              create: groupItems.map((g) => ({
                branchId: dto.branchId,
                sku: g.sku,
                namaBarang: g.namaBarang,
                hargaJual: g.hargaJual,
                qty: g.qty,
                diskon: g.diskon,
                subtotal: g.subtotal,
                createdAt: new Date(),
                updatedAt: new Date(),
              })),
            },
          },
        });
        createdIds.push(riwayat.id);
      }

      await tx.keranjangPenjualan.deleteMany({ where: { branchId: dto.branchId } });
      return createdIds;
    });

    return { savedCount: saved.length, ids: saved };
  }

  @RequirePermissions('create_penjualan', 'view_penjualan')
  @Get('next-order-id')
  async nextOrderId(
    @Query('branchId') branchId = '1',
    @Query('sumber') sumber = 'Manual',
  ) {
    const bId = Number(branchId) || 1;
    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate(),
    ).padStart(2, '0')}`;
    const code = sumber.slice(0, 3).toUpperCase();
    const prefix = `${code}-${ymd}-`;

    const last = await this.prisma.riwayatPenjualan.findFirst({
      where: { branchId: bId, orderId: { startsWith: prefix } },
      orderBy: { id: 'desc' },
      select: { orderId: true },
    });

    let seq = 1;
    if (last?.orderId) {
      const parts = last.orderId.split('-');
      const lastSeq = Number(parts[parts.length - 1]);
      if (!Number.isNaN(lastSeq)) seq = lastSeq + 1;
    }

    return { orderId: `${prefix}${String(seq).padStart(4, '0')}` };
  }

  @RequirePermissions('view_penjualan', 'create_penjualan')
  @Get('sumber-options')
  async sumberOptions(@Query('branchId') branchId?: string) {
    const rows = await this.prisma.riwayatPenjualan.findMany({
      where: branchId ? { branchId: Number(branchId) } : undefined,
      distinct: ['sumber'],
      select: { sumber: true },
      orderBy: { sumber: 'asc' },
    });
    return rows.map((r) => r.sumber);
  }

  @RequirePermissions('approve_penjualan', 'verify_penjualan')
  @Post('verifikasi-semua-pending')
  async verifikasiSemuaPending(
    @Req() req: { user?: AuthUser },
    @Query('branchId') branchId = '1',
  ) {
    const pending = await this.prisma.riwayatPenjualan.findMany({
      where: { branchId: Number(branchId) || 1, verifikasi: 0 },
      select: { id: true },
      take: 200,
    });
    let success = 0;
    for (const p of pending) {
      try {
        await this.verifySingle(p.id, req.user);
        success++;
      } catch {
        // skip
      }
    }
    return { verifiedCount: success };
  }

  @RequirePermissions('approve_penjualan', 'verify_penjualan')
  @Post('batalkan-semua-verifikasi')
  async batalkanSemuaVerifikasi(
    @Req() req: { user?: AuthUser },
    @Query('branchId') branchId = '1',
  ) {
    const role = req.user?.roleName?.toLowerCase() ?? '';
    if (role !== 'admin' && role !== 'owner' && role !== 'superadmin') {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat membatalkan semua verifikasi');
    }

    const bId = Number(branchId) || 1;
    const verified = await this.prisma.riwayatPenjualan.findMany({
      where: { branchId: bId, verifikasi: 1 },
      include: { details: true },
      take: 200,
    });

    let cancelledCount = 0;
    for (const riwayat of verified) {
      await this.prisma.$transaction(async (tx) => {
        for (const d of riwayat.details) {
          const barang = await tx.barang.findFirst({
            where: { branchId: riwayat.branchId, sku: d.sku },
          });
          if (!barang) continue;

          const stokAwal = barang.stok;
          const stokAkhir = stokAwal + d.qty;
          await tx.barang.update({
            where: { id: barang.id },
            data: { stok: stokAkhir, updatedAt: new Date() },
          });
          await tx.barangLog.create({
            data: {
              barangId: barang.id,
              aksi: 'batal_penjualan',
              keterangan: `Batal Massal Penjualan #${riwayat.orderId ?? riwayat.id} (+${d.qty})`,
              stokAwal,
              stokAkhir,
              userId: req.user?.id ?? null,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          });
        }

        await tx.riwayatPenjualan.update({
          where: { id: riwayat.id },
          data: {
            verifikasi: 0,
            verifiedBy: null,
            verifiedAt: null,
            updatedAt: new Date(),
          },
        });
      });
      cancelledCount++;
    }

    return { cancelledCount };
  }

  // ==================== RIWAYAT PENJUALAN ====================
  @RequirePermissions('view_penjualan')
  @Get()
  async listRiwayat(
    @Query('branchId') branchId?: string,
    @Query('search') search?: string,
    @Query('verifikasi') verifikasi: 'all' | '0' | '1' = 'all',
    @Query('sumber') sumber?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));

    const where: Prisma.RiwayatPenjualanWhereInput = {};
    if (branchId) where.branchId = Number(branchId);
    if (verifikasi !== 'all') where.verifikasi = Number(verifikasi);
    if (sumber?.trim()) where.sumber = sumber.trim();
    if (startDate || endDate) {
      where.tanggal = {
        ...(startDate ? { gte: new Date(startDate) } : {}),
        ...(endDate ? { lte: new Date(endDate) } : {}),
      };
    }
    if (search?.trim()) {
      const q = search.trim();
      where.OR = [
        { orderId: { contains: q } },
        { sumber: { contains: q } },
        { details: { some: { OR: [{ sku: { contains: q } }, { namaBarang: { contains: q } }] } } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.riwayatPenjualan.findMany({
        where,
        include: {
          _count: { select: { details: true } },
        },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      this.prisma.riwayatPenjualan.count({ where }),
    ]);

    return {
      data: rows.map((r) => serializeRiwayat(r)),
      meta: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    };
  }

  @RequirePermissions('view_penjualan')
  @Get(':id')
  async detail(@Param('id', ParseIntPipe) id: number) {
    const row = await this.prisma.riwayatPenjualan.findUnique({
      where: { id },
      include: { details: true },
    });
    if (!row) throw new NotFoundException('Riwayat penjualan tidak ditemukan');
    return serializeRiwayat(row);
  }

  private async verifySingle(id: number, user?: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      const riwayat = await tx.riwayatPenjualan.findUnique({
        where: { id },
        include: { details: true },
      });
      if (!riwayat) throw new NotFoundException('Riwayat penjualan tidak ditemukan');
      if (riwayat.verifikasi === 1) {
        throw new BadRequestException('Transaksi sudah diverifikasi');
      }

      for (const d of riwayat.details) {
        const barang = await tx.barang.findFirst({
          where: { branchId: riwayat.branchId, sku: d.sku },
        });
        if (!barang) continue;

        const stokAwal = barang.stok;
        const stokAkhir = stokAwal - d.qty;

        await tx.barang.update({
          where: { id: barang.id },
          data: { stok: stokAkhir, updatedAt: new Date() },
        });

        await tx.barangLog.create({
          data: {
            barangId: barang.id,
            aksi: 'penjualan',
            keterangan: `Verifikasi Penjualan #${riwayat.orderId ?? riwayat.id} (${riwayat.sumber}) (-${d.qty})`,
            stokAwal,
            stokAkhir,
            userId: user?.id ?? null,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });
      }

      const updated = await tx.riwayatPenjualan.update({
        where: { id },
        data: {
          verifikasi: 1,
          verifiedBy: user?.username ?? 'system',
          verifiedAt: new Date(),
          updatedAt: new Date(),
        },
        include: { details: true },
      });

      return serializeRiwayat(updated);
    });
  }

  @RequirePermissions('approve_penjualan', 'verify_penjualan')
  @Post(':id/verifikasi')
  verifikasi(@Req() req: { user?: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    return this.verifySingle(id, req.user);
  }

  @RequirePermissions('approve_penjualan', 'verify_penjualan')
  @Post('bulk-verifikasi')
  async bulkVerifikasi(@Req() req: { user?: AuthUser }, @Body() dto: BulkVerifikasiPenjualanDto) {
    let success = 0;
    for (const id of dto.ids) {
      try {
        await this.verifySingle(id, req.user);
        success++;
      } catch {
        // skip already verified
      }
    }
    return { verifiedCount: success };
  }

  @RequirePermissions('approve_penjualan', 'verify_penjualan')
  @Post(':id/batal-verifikasi')
  async batalVerifikasi(@Req() req: { user?: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    return this.prisma.$transaction(async (tx) => {
      const riwayat = await tx.riwayatPenjualan.findUnique({
        where: { id },
        include: { details: true },
      });
      if (!riwayat) throw new NotFoundException('Riwayat penjualan tidak ditemukan');
      if (riwayat.verifikasi !== 1) {
        throw new BadRequestException('Transaksi belum diverifikasi');
      }

      for (const d of riwayat.details) {
        const barang = await tx.barang.findFirst({
          where: { branchId: riwayat.branchId, sku: d.sku },
        });
        if (!barang) continue;

        const stokAwal = barang.stok;
        const stokAkhir = stokAwal + d.qty;

        await tx.barang.update({
          where: { id: barang.id },
          data: { stok: stokAkhir, updatedAt: new Date() },
        });

        await tx.barangLog.create({
          data: {
            barangId: barang.id,
            aksi: 'batal_penjualan',
            keterangan: `Batal Verifikasi Penjualan #${riwayat.orderId ?? riwayat.id} (+${d.qty})`,
            stokAwal,
            stokAkhir,
            userId: req.user?.id ?? null,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });
      }

      const updated = await tx.riwayatPenjualan.update({
        where: { id },
        data: {
          verifikasi: 0,
          verifiedBy: null,
          verifiedAt: null,
          updatedAt: new Date(),
        },
        include: { details: true },
      });

      return serializeRiwayat(updated);
    });
  }

  @RequirePermissions('delete_penjualan')
  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number) {
    const existing = await this.prisma.riwayatPenjualan.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Riwayat penjualan tidak ditemukan');
    if (existing.verifikasi === 1) {
      throw new BadRequestException('Batalkan verifikasi terlebih dahulu sebelum menghapus');
    }
    return this.prisma.riwayatPenjualan.delete({ where: { id } });
  }
}
