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
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { JenisBarang, JenisPembelian, PembelianStatusVerifikasi, Prisma } from '@prisma/client';
import type { AuthUser } from '@erp/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermissions } from '../common/decorators/permissions.decorator';

class PembelianItemDto {
  @Type(() => Number)
  @IsInt()
  barangId: number;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  supplierId?: number | null;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  hargaBeli: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @IsOptional()
  hargaJual?: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  qty: number;

  @IsEnum(JenisPembelian)
  @IsOptional()
  jenisPembelian?: JenisPembelian;

  @IsString()
  @IsOptional()
  skuSupplier?: string | null;
}

class CreatePembelianDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @IsString()
  @IsOptional()
  noFaktur?: string;

  @IsString()
  @IsNotEmpty()
  tanggal: string;

  @IsString()
  @IsOptional()
  catatan?: string;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  metodePembayaran?: number | null;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PembelianItemDto)
  items: PembelianItemDto[];
}

class BulkVerifikasiDto {
  @IsArray()
  @IsInt({ each: true })
  ids: number[];
}

class UpdateHeaderDto {
  @IsString()
  @IsOptional()
  tanggal?: string;

  @IsString()
  @IsOptional()
  catatan?: string;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  metodePembayaran?: number | null;
}

class UpdateDetailDto {
  @IsString()
  @IsOptional()
  skuSupplier?: string | null;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  qty?: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @IsOptional()
  hargaBeli?: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @IsOptional()
  hargaJual?: number;
}

class BulkUpdateDetailItemDto extends UpdateDetailDto {
  @Type(() => Number)
  @IsInt()
  id: number;
}

class BulkUpdateDetailsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BulkUpdateDetailItemDto)
  items: BulkUpdateDetailItemDto[];
}

function isAdminOrOwner(user?: AuthUser): boolean {
  const role = user?.roleName?.toLowerCase() ?? '';
  return role === 'admin' || role === 'owner' || role === 'superadmin';
}

function serializePembelianDetail(
  d: {
    id: number;
    pembelianId: number;
    barangId: number;
    supplierId: number | null;
    sku: string | null;
    skuSupplier: string | null;
    namaBarang: string | null;
    hargaBeli: bigint;
    hargaJual: bigint | null;
    qty: number;
    subtotal: bigint;
    jenisPembelian: JenisPembelian;
    msku: string | null;
  },
  canViewHargaBeli: boolean,
) {
  const hargaJual = d.hargaJual !== null ? Number(d.hargaJual) : 0;
  return {
    ...d,
    ...(canViewHargaBeli
      ? { hargaBeli: Number(d.hargaBeli), subtotal: Number(d.subtotal) }
      : {}),
    hargaJual,
    subtotalJual: hargaJual * d.qty,
  };
}

function serializePembelian<
  T extends {
    total: bigint;
    details?: Parameters<typeof serializePembelianDetail>[0][];
  },
>(p: T, canViewHargaBeli: boolean) {
  const details = p.details ?? [];
  const totalBeliCalc =
    details.length > 0
      ? details.reduce((acc, d) => acc + Number(d.hargaBeli) * d.qty, 0)
      : Number(p.total);
  const totalJualCalc = details.reduce(
    (acc, d) => acc + (d.hargaJual !== null ? Number(d.hargaJual) : 0) * d.qty,
    0,
  );
  const totalQty = details.reduce((acc, d) => acc + d.qty, 0);

  return {
    ...p,
    ...(canViewHargaBeli ? { total: Number(p.total), totalBeli: totalBeliCalc } : {}),
    totalJual: totalJualCalc,
    totalQty,
    details: p.details ? details.map((d) => serializePembelianDetail(d, canViewHargaBeli)) : undefined,
  };
}

@Controller('inventarisasi/pembelian')
export class PembelianController {
  constructor(private readonly prisma: PrismaService) {}

  private async generateNoFaktur(branchId: number): Promise<string> {
    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate(),
    ).padStart(2, '0')}`;
    const prefix = `PB${ymd}-${String(branchId).padStart(2, '0')}`;

    const last = await this.prisma.pembelian.findFirst({
      where: { noFaktur: { startsWith: prefix } },
      orderBy: { id: 'desc' },
      select: { noFaktur: true },
    });

    let seq = 1;
    if (last) {
      const parts = last.noFaktur.split('-');
      const lastSeq = Number(parts[parts.length - 1]);
      if (!Number.isNaN(lastSeq)) seq = lastSeq + 1;
    }

    return `${prefix}-${String(seq).padStart(4, '0')}`;
  }

  @RequirePermissions('create_pembelian', 'view_pembelian')
  @Get('next-faktur')
  async nextFaktur(@Query('branchId') branchId = '1') {
    const noFaktur = await this.generateNoFaktur(Number(branchId) || 1);
    return { noFaktur };
  }

  @Get('cari-barang')
  async cariBarang(@Query('branchId') branchId?: string, @Query('q') q = '') {
    const query = q.trim();
    const rows = await this.prisma.barang.findMany({
      where: {
        hidden: false,
        jenisBarang: { in: [JenisBarang.single, JenisBarang.variasi] },
        ...(branchId ? { branchId: Number(branchId) } : {}),
        ...(query
          ? {
              OR: [
                { sku: { contains: query } },
                { msku: { contains: query } },
                { skuSupplier: { contains: query } },
                { nama: { contains: query } },
              ],
            }
          : {}),
      },
      include: {
        warna: { select: { nama: true } },
        ukuran: { select: { nama: true } },
        supplier: { select: { id: true, nama: true } },
      },
      orderBy: { nama: 'asc' },
      take: 25,
    });

    return rows.map((r) => ({
      id: r.id,
      sku: r.sku,
      msku: r.msku,
      skuSupplier: r.skuSupplier,
      jenisBarang: r.jenisBarang,
      nama: r.nama,
      stok: r.stok,
      hargaBeli: r.hargaBeli !== null ? Number(r.hargaBeli) : 0,
      hargaJual: Number(r.hargaJual),
      supplierId: r.supplierId,
      supplierNama: r.supplier?.nama ?? null,
      varian: [r.warna?.nama, r.ukuran?.nama].filter(Boolean).join(' · ') || null,
    }));
  }

  @RequirePermissions('view_pembelian')
  @Get()
  async list(
    @Req() req: { user?: AuthUser },
    @Query('branchId') branchId?: string,
    @Query('search') search?: string,
    @Query('supplierId') supplierId?: string,
    @Query('status') status: 'all' | PembelianStatusVerifikasi = 'all',
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const canViewHargaBeli = isAdminOrOwner(req.user);
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));

    const where: Prisma.PembelianWhereInput = {};
    if (branchId) where.branchId = Number(branchId);
    if (status !== 'all') where.statusVerifikasi = status;
    if (supplierId) {
      where.details = { some: { supplierId: Number(supplierId) } };
    }
    if (startDate || endDate) {
      where.tanggal = {
        ...(startDate ? { gte: new Date(startDate) } : {}),
        ...(endDate ? { lte: new Date(endDate) } : {}),
      };
    }
    if (search?.trim()) {
      const q = search.trim();
      where.OR = [{ noFaktur: { contains: q } }, { catatan: { contains: q } }];
    }

    const [rows, total, banks] = await Promise.all([
      this.prisma.pembelian.findMany({
        where,
        include: {
          _count: { select: { details: true } },
          details: true,
        },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      this.prisma.pembelian.count({ where }),
      this.prisma.bank.findMany({ select: { id: true, namaBank: true, jenis: true } }),
    ]);

    const bankMap = new Map(banks.map((b) => [b.id, `${b.namaBank} (${b.jenis})`]));

    return {
      data: rows.map((r) => {
        const serialized = serializePembelian(r, canViewHargaBeli);
        return {
          ...serialized,
          details: undefined,
          metodePembayaranNama: r.metodePembayaran ? (bankMap.get(r.metodePembayaran) ?? null) : null,
        };
      }),
      meta: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    };
  }

  @RequirePermissions('view_pembelian')
  @Get(':id')
  async detail(@Req() req: { user?: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    const canViewHargaBeli = isAdminOrOwner(req.user);
    const item = await this.prisma.pembelian.findUnique({
      where: { id },
      include: { details: true },
    });
    if (!item) throw new NotFoundException('Data pembelian tidak ditemukan');

    const supplierIds = Array.from(
      new Set(item.details.map((d) => d.supplierId).filter((s): s is number => s !== null)),
    );
    const [bank, suppliers] = await Promise.all([
      item.metodePembayaran
        ? this.prisma.bank.findUnique({
            where: { id: item.metodePembayaran },
            select: { namaBank: true, jenis: true },
          })
        : null,
      supplierIds.length > 0
        ? this.prisma.supplier.findMany({
            where: { id: { in: supplierIds } },
            select: { id: true, nama: true },
          })
        : [],
    ]);
    const supplierMap = new Map(suppliers.map((s) => [s.id, s.nama]));
    const serialized = serializePembelian(item, canViewHargaBeli);

    return {
      ...serialized,
      metodePembayaranNama: bank ? `${bank.namaBank} (${bank.jenis})` : null,
      details: serialized.details?.map((d) => ({
        ...d,
        supplierNama: d.supplierId ? (supplierMap.get(d.supplierId) ?? null) : null,
      })),
    };
  }

  @RequirePermissions('edit_pembelian', 'edit_metode_pembayaran_pembelian')
  @Post(':id/header')
  async updateHeader(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateHeaderDto,
  ) {
    const existing = await this.prisma.pembelian.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Pembelian tidak ditemukan');

    return serializePembelian(
      await this.prisma.pembelian.update({
        where: { id },
        data: {
          ...(dto.tanggal ? { tanggal: new Date(dto.tanggal) } : {}),
          ...(dto.catatan !== undefined ? { catatan: dto.catatan } : {}),
          ...(dto.metodePembayaran !== undefined ? { metodePembayaran: dto.metodePembayaran } : {}),
          updatedAt: new Date(),
        },
      }),
      true,
    );
  }

  private async syncSkuSupplierAcrossFamily(
    tx: Prisma.TransactionClient,
    barangId: number,
    skuSupplier: string | null,
  ) {
    const barang = await tx.barang.findUnique({
      where: { id: barangId },
      select: { id: true, parentId: true, jenisBarang: true },
    });
    if (!barang) return;

    const masterId =
      barang.parentId ?? (barang.jenisBarang === JenisBarang.master ? barang.id : null);
    const now = new Date();

    if (masterId) {
      await tx.barang.updateMany({
        where: { OR: [{ id: masterId }, { parentId: masterId }] },
        data: { skuSupplier, updatedAt: now },
      });
    } else {
      await tx.barang.update({
        where: { id: barang.id },
        data: { skuSupplier, updatedAt: now },
      });
    }
  }

  private async applyDetailUpdate(
    tx: Prisma.TransactionClient,
    detailId: number,
    dto: UpdateDetailDto,
    user?: AuthUser,
  ) {
    const detail = await tx.pembelianDetail.findUnique({
      where: { id: detailId },
      include: { pembelian: true },
    });
    if (!detail) throw new NotFoundException('Detail pembelian tidak ditemukan');

    const nextQty = dto.qty ?? detail.qty;
    const nextBeli =
      dto.hargaBeli !== undefined ? Math.round(dto.hargaBeli) : Number(detail.hargaBeli);
    const nextJual =
      dto.hargaJual !== undefined ? Math.round(dto.hargaJual) : Number(detail.hargaJual ?? 0);
    const nextSubtotal = nextBeli * nextQty;

    await tx.pembelianDetail.update({
      where: { id: detailId },
      data: {
        ...(dto.skuSupplier !== undefined ? { skuSupplier: dto.skuSupplier?.trim() || null } : {}),
        qty: nextQty,
        hargaBeli: BigInt(nextBeli),
        hargaJual: BigInt(nextJual),
        subtotal: BigInt(nextSubtotal),
        updatedAt: new Date(),
      },
    });

    if (dto.skuSupplier !== undefined) {
      await this.syncSkuSupplierAcrossFamily(tx, detail.barangId, dto.skuSupplier?.trim() || null);
    }

    if (detail.pembelian.statusVerifikasi === PembelianStatusVerifikasi.disetujui) {
      const barang = await tx.barang.findUnique({ where: { id: detail.barangId } });
      if (barang) {
        const qtyDelta = nextQty - detail.qty;
        const stokAwal = barang.stok;
        const stokAkhir = stokAwal + qtyDelta;

        await tx.barang.update({
          where: { id: barang.id },
          data: {
            ...(qtyDelta !== 0 ? { stok: stokAkhir } : {}),
            ...(nextBeli > 0 ? { hargaBeli: BigInt(nextBeli) } : {}),
            ...(nextJual > 0 ? { hargaJual: nextJual } : {}),
            updatedAt: new Date(),
          },
        });

        if (qtyDelta !== 0) {
          await tx.barangLog.create({
            data: {
              barangId: barang.id,
              aksi: 'edit_pembelian',
              keterangan: `Edit Pembelian #${detail.pembelian.noFaktur} (${qtyDelta > 0 ? `+${qtyDelta}` : qtyDelta})`,
              stokAwal,
              stokAkhir,
              userId: user?.id ?? null,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          });
        }
      }
    }

    return detail.pembelianId;
  }

  @RequirePermissions('edit_pembelian')
  @Post('detail/:detailId')
  async updateDetail(
    @Req() req: { user?: AuthUser },
    @Param('detailId', ParseIntPipe) detailId: number,
    @Body() dto: UpdateDetailDto,
  ) {
    const pembelianId = await this.prisma.$transaction(async (tx) => {
      const pId = await this.applyDetailUpdate(tx, detailId, dto, req.user);
      const allDetails = await tx.pembelianDetail.findMany({ where: { pembelianId: pId } });
      const newTotal = allDetails.reduce((acc, d) => acc + Number(d.subtotal), 0);
      await tx.pembelian.update({
        where: { id: pId },
        data: { total: BigInt(newTotal), updatedAt: new Date() },
      });
      return pId;
    });

    return this.detail(req, pembelianId);
  }

  @RequirePermissions('edit_pembelian')
  @Post(':id/bulk-detail')
  async bulkUpdateDetails(
    @Req() req: { user?: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: BulkUpdateDetailsDto,
  ) {
    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.items) {
        await this.applyDetailUpdate(tx, item.id, item, req.user);
      }
      const allDetails = await tx.pembelianDetail.findMany({ where: { pembelianId: id } });
      const newTotal = allDetails.reduce((acc, d) => acc + Number(d.subtotal), 0);
      await tx.pembelian.update({
        where: { id },
        data: { total: BigInt(newTotal), updatedAt: new Date() },
      });
    });

    return this.detail(req, id);
  }

  @RequirePermissions('edit_pembelian', 'delete_pembelian')
  @Delete('detail/:detailId')
  async deleteDetail(
    @Req() req: { user?: AuthUser },
    @Param('detailId', ParseIntPipe) detailId: number,
  ) {
    const detail = await this.prisma.pembelianDetail.findUnique({
      where: { id: detailId },
      include: { pembelian: true },
    });
    if (!detail) throw new NotFoundException('Detail pembelian tidak ditemukan');

    await this.prisma.$transaction(async (tx) => {
      if (detail.pembelian.statusVerifikasi === PembelianStatusVerifikasi.disetujui && detail.qty > 0) {
        const barang = await tx.barang.findUnique({ where: { id: detail.barangId } });
        if (barang) {
          const stokAwal = barang.stok;
          const stokAkhir = stokAwal - detail.qty;
          await tx.barang.update({
            where: { id: barang.id },
            data: { stok: stokAkhir, updatedAt: new Date() },
          });
          await tx.barangLog.create({
            data: {
              barangId: barang.id,
              aksi: 'hapus_detail_pembelian',
              keterangan: `Hapus item dari Pembelian #${detail.pembelian.noFaktur} (-${detail.qty})`,
              stokAwal,
              stokAkhir,
              userId: req.user?.id ?? null,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          });
        }
      }

      await tx.pembelianDetail.delete({ where: { id: detailId } });
      const remaining = await tx.pembelianDetail.findMany({
        where: { pembelianId: detail.pembelianId },
      });
      const newTotal = remaining.reduce((acc, d) => acc + Number(d.subtotal), 0);
      await tx.pembelian.update({
        where: { id: detail.pembelianId },
        data: { total: BigInt(newTotal), updatedAt: new Date() },
      });
    });

    return this.detail(req, detail.pembelianId);
  }

  @RequirePermissions('create_pembelian')
  @Post()
  async create(@Req() req: { user?: AuthUser }, @Body() dto: CreatePembelianDto) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Minimal 1 barang harus ditambahkan');
    }

    const noFaktur = dto.noFaktur?.trim() || (await this.generateNoFaktur(dto.branchId));

    const barangIds = dto.items.map((i) => i.barangId);
    const barangs = await this.prisma.barang.findMany({
      where: { id: { in: barangIds } },
    });
    const barangMap = new Map(barangs.map((b) => [b.id, b]));

    let total = 0;
    const skuSupplierUpdates: { barangId: number; skuSupplier: string | null }[] = [];
    const detailRows = dto.items.map((item) => {
      const b = barangMap.get(item.barangId);
      if (!b) throw new NotFoundException(`Barang ID ${item.barangId} tidak ditemukan`);
      const subtotal = Math.round(item.hargaBeli) * item.qty;
      total += subtotal;
      const nextSkuSupplier =
        item.skuSupplier !== undefined ? item.skuSupplier?.trim() || null : b.skuSupplier ?? null;
      if (item.skuSupplier !== undefined && nextSkuSupplier !== (b.skuSupplier ?? null)) {
        skuSupplierUpdates.push({ barangId: b.id, skuSupplier: nextSkuSupplier });
      }
      return {
        barangId: b.id,
        supplierId: item.supplierId ?? b.supplierId ?? null,
        sku: b.sku,
        skuSupplier: nextSkuSupplier,
        namaBarang: b.nama,
        hargaBeli: BigInt(Math.round(item.hargaBeli)),
        hargaJual: BigInt(Math.round(item.hargaJual ?? Number(b.hargaJual))),
        qty: item.qty,
        subtotal: BigInt(subtotal),
        jenisPembelian: item.jenisPembelian ?? JenisPembelian.restok,
        msku: b.msku,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    });

    const created = await this.prisma.$transaction(async (tx) => {
      const createdPembelian = await tx.pembelian.create({
        data: {
          branchId: dto.branchId,
          noFaktur,
          tanggal: new Date(dto.tanggal),
          total: BigInt(total),
          statusVerifikasi: PembelianStatusVerifikasi.pending,
          catatan: dto.catatan ?? null,
          metodePembayaran: dto.metodePembayaran ?? null,
          createdBy: req.user?.id ?? null,
          createdAt: new Date(),
          updatedAt: new Date(),
          details: { create: detailRows },
        },
        include: { details: true },
      });

      for (const upd of skuSupplierUpdates) {
        await this.syncSkuSupplierAcrossFamily(tx, upd.barangId, upd.skuSupplier);
      }

      return createdPembelian;
    });

    return serializePembelian(created, isAdminOrOwner(req.user));
  }

  private async approveSingle(id: number, user?: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      const pembelian = await tx.pembelian.findUnique({
        where: { id },
        include: { details: true },
      });
      if (!pembelian) throw new NotFoundException('Pembelian tidak ditemukan');
      if (pembelian.statusVerifikasi !== PembelianStatusVerifikasi.pending) {
        throw new BadRequestException(`Faktur ${pembelian.noFaktur} sudah diverifikasi/ditolak`);
      }

      for (const d of pembelian.details) {
        const barang = await tx.barang.findUnique({ where: { id: d.barangId } });
        if (!barang) continue;

        const stokAwal = barang.stok;
        const stokAkhir = stokAwal + d.qty;

        await tx.barang.update({
          where: { id: barang.id },
          data: {
            stok: stokAkhir,
            ...(d.hargaBeli > BigInt(0) ? { hargaBeli: d.hargaBeli } : {}),
            ...(d.hargaJual && d.hargaJual > BigInt(0) ? { hargaJual: Number(d.hargaJual) } : {}),
            updatedAt: new Date(),
          },
        });

        if (d.skuSupplier !== null && d.skuSupplier !== undefined) {
          await this.syncSkuSupplierAcrossFamily(tx, barang.id, d.skuSupplier);
        }

        await tx.barangLog.create({
          data: {
            barangId: barang.id,
            aksi: 'pembelian',
            keterangan: `Verifikasi Pembelian #${pembelian.noFaktur} (+${d.qty})`,
            stokAwal,
            stokAkhir,
            userId: user?.id ?? null,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });
      }

      const updated = await tx.pembelian.update({
        where: { id },
        data: {
          statusVerifikasi: PembelianStatusVerifikasi.disetujui,
          verifiedBy: user?.username ?? 'system',
          verifiedAt: new Date(),
          updatedAt: new Date(),
        },
        include: { details: true },
      });

      return serializePembelian(updated, isAdminOrOwner(user));
    });
  }

  @RequirePermissions('approve_pembelian', 'verify_pembelian')
  @Post(':id/verifikasi')
  verifikasi(@Req() req: { user?: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    return this.approveSingle(id, req.user);
  }

  @RequirePermissions('approve_pembelian', 'verify_pembelian')
  @Post('verifikasi-bulk')
  async verifikasiBulk(@Req() req: { user?: AuthUser }, @Body() dto: BulkVerifikasiDto) {
    let success = 0;
    for (const id of dto.ids) {
      try {
        await this.approveSingle(id, req.user);
        success++;
      } catch {
        // skip already processed
      }
    }
    return { verifiedCount: success };
  }

  @RequirePermissions('approve_pembelian', 'verify_pembelian')
  @Post(':id/tolak')
  async tolak(@Req() req: { user?: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    const existing = await this.prisma.pembelian.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Pembelian tidak ditemukan');
    if (existing.statusVerifikasi !== PembelianStatusVerifikasi.pending) {
      throw new BadRequestException('Hanya faktur pending yang dapat ditolak');
    }

    const updated = await this.prisma.pembelian.update({
      where: { id },
      data: {
        statusVerifikasi: PembelianStatusVerifikasi.ditolak,
        verifiedBy: req.user?.username ?? 'system',
        verifiedAt: new Date(),
        updatedAt: new Date(),
      },
    });

    return serializePembelian(updated, isAdminOrOwner(req.user));
  }

  @RequirePermissions('delete_pembelian')
  @Delete(':id')
  async remove(@Req() req: { user?: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.pembelian.findUnique({
        where: { id },
        include: { details: true },
      });
      if (!existing) throw new NotFoundException('Pembelian tidak ditemukan');

      if (existing.statusVerifikasi === PembelianStatusVerifikasi.disetujui) {
        if (!isAdminOrOwner(req.user)) {
          throw new BadRequestException(
            'Hanya Admin/Owner yang dapat menghapus faktur yang sudah disetujui',
          );
        }

        for (const d of existing.details) {
          const barang = await tx.barang.findUnique({ where: { id: d.barangId } });
          if (!barang) continue;

          const stokAwal = barang.stok;
          const stokAkhir = stokAwal - d.qty;

          await tx.barang.update({
            where: { id: barang.id },
            data: {
              stok: stokAkhir,
              updatedAt: new Date(),
            },
          });

          await tx.barangLog.create({
            data: {
              barangId: barang.id,
              aksi: 'hapus_pembelian',
              keterangan: `Hapus Pembelian #${existing.noFaktur} (-${d.qty})`,
              stokAwal,
              stokAkhir,
              userId: req.user?.id ?? null,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          });
        }
      }

      await tx.pembelianDetail.deleteMany({ where: { pembelianId: id } });
      await tx.pembelian.delete({ where: { id } });
      return { deleted: true, id };
    });
  }
}
