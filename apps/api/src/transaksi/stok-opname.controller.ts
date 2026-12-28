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
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Prisma, StokOpnameInputStatus, StokOpnameStatus } from '@prisma/client';
import type { AuthUser } from '@erp/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermissions } from '../common/decorators/permissions.decorator';

class CreateOpnameDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @IsString()
  @IsNotEmpty()
  namaOpname: string;

  @IsString()
  @IsNotEmpty()
  tanggal: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

class ImportScanItemDto {
  @IsString()
  @IsNotEmpty()
  sku: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  qty: number;
}

class ImportScansDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImportScanItemDto)
  items: ImportScanItemDto[];
}

class ApplyAdjustmentItemDto {
  @Type(() => Number)
  @IsInt()
  detailId: number;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  delta?: number;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  targetStok?: number;
}

class ApplyAdjustmentsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApplyAdjustmentItemDto)
  items: ApplyAdjustmentItemDto[];
}

class AddTempScanDto {
  @IsString()
  @IsOptional()
  sku?: string;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  barangId?: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  stokFisik?: number;
}

class UpdateTempScanDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  stokFisik: number;
}

class UpdateDetailFisikDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  stokFisik: number;

  @IsString()
  @IsOptional()
  keterangan?: string;
}

function isAdminOrOwner(user?: AuthUser): boolean {
  const role = user?.roleName?.toLowerCase() ?? '';
  return role === 'admin' || role === 'owner' || role === 'superadmin';
}

const NON_ZERO_DETAIL_WHERE: Prisma.StokOpnameDetailWhereInput = {
  OR: [{ stokSistem: { not: 0 } }, { stokFisik: { not: 0 } }, { selisih: { not: 0 } }],
};

@Controller('inventarisasi/stok-opname')
export class StokOpnameController {
  constructor(private readonly prisma: PrismaService) {}

  @RequirePermissions('view_opname', 'view_stok_opname', 'input_opname')
  @Get()
  async list(
    @Query('branchId') branchId?: string,
    @Query('status') status: 'all' | StokOpnameStatus = 'all',
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));

    const where: Prisma.StokOpnameWhereInput = {};
    if (branchId) where.branchId = Number(branchId);
    if (status !== 'all') where.status = status;
    if (search?.trim()) {
      where.OR = [
        { namaOpname: { contains: search.trim() } },
        { notes: { contains: search.trim() } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.stokOpname.findMany({
        where,
        include: {
          branch: { select: { id: true, name: true } },
          creator: { select: { id: true, username: true } },
          verifier: { select: { id: true, username: true } },
          _count: {
            select: {
              details: { where: NON_ZERO_DETAIL_WHERE },
              tempScans: true,
              userInputs: true,
            },
          },
        },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      this.prisma.stokOpname.count({ where }),
    ]);

    return {
      data: rows,
      meta: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    };
  }

  @RequirePermissions('create_opname', 'create_stok_opname')
  @Post()
  async create(@Req() req: { user: AuthUser }, @Body() dto: CreateOpnameDto) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat membuat sesi stok opname');
    }
    return this.prisma.stokOpname.create({
      data: {
        branchId: dto.branchId,
        namaOpname: dto.namaOpname,
        tanggal: new Date(dto.tanggal),
        status: StokOpnameStatus.draft,
        createdBy: req.user.id,
        notes: dto.notes ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      include: {
        branch: { select: { id: true, name: true } },
        creator: { select: { id: true, username: true } },
      },
    });
  }

  private async computeAnalisisMaps(branchId: number, barangIds: number[], skus: string[]) {
    const [beliAgg, jualAgg, returKonsAgg, returSupAgg, lastAdjLogs] =
      barangIds.length > 0
        ? await Promise.all([
            this.prisma.pembelianDetail.groupBy({
              by: ['barangId'],
              where: {
                barangId: { in: barangIds },
                pembelian: { branchId, statusVerifikasi: 'disetujui' },
              },
              _sum: { qty: true },
            }),
            skus.length > 0
              ? this.prisma.detailPenjualan.groupBy({
                  by: ['sku'],
                  where: {
                    branchId,
                    sku: { in: skus },
                    riwayat: { branchId, verifikasi: 1 },
                  },
                  _sum: { qty: true },
                })
              : Promise.resolve([]),
            this.prisma.returnDetail.groupBy({
              by: ['barangId'],
              where: {
                barangId: { in: barangIds },
                returnOrder: { branchId, statusVerifikasi: 'disetujui' },
              },
              _sum: { qtyReturn: true },
            }),
            this.prisma.returSupplier.groupBy({
              by: ['barangId'],
              where: { barangId: { in: barangIds }, branchId, status: 'approved' },
              _sum: { jumlah: true },
            }),
            this.prisma.barangLog.findMany({
              where: {
                barangId: { in: barangIds },
                aksi: { in: ['adjustment', 'stok_opname'] },
              },
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              select: { barangId: true, stokAkhir: true },
            }),
          ])
        : [[], [], [], [], []];

    const beliMap = new Map(beliAgg.map((r) => [r.barangId, Number(r._sum?.qty ?? 0)]));
    const jualMap = new Map(jualAgg.map((r) => [r.sku, Number(r._sum?.qty ?? 0)]));
    const returKonsMap = new Map(
      returKonsAgg.map((r) => [r.barangId, Number(r._sum?.qtyReturn ?? 0)]),
    );
    const returSupMap = new Map(
      returSupAgg.map((r) => [r.barangId, Number(r._sum?.jumlah ?? 0)]),
    );
    const adjMap = new Map<number, number>();
    for (const log of lastAdjLogs) {
      if (!adjMap.has(log.barangId)) {
        adjMap.set(log.barangId, log.stokAkhir);
      }
    }

    return { beliMap, jualMap, returKonsMap, returSupMap, adjMap };
  }

  @RequirePermissions('view_opname', 'view_stok_opname', 'input_opname')
  @Get(':id')
  async detail(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Query('search') search?: string,
    @Query('selisihOnly') selisihOnly?: string,
    @Query('diffFilter') diffFilter?: 'all' | 'selisih' | 'plus' | 'minus',
    @Query('includeDetails') includeDetails = 'true',
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    const canViewHargaBeli = isAdminOrOwner(req.user);
    const opname = await this.prisma.stokOpname.findUnique({
      where: { id },
      include: {
        branch: { select: { id: true, name: true } },
        creator: { select: { id: true, username: true } },
        verifier: { select: { id: true, username: true } },
      },
    });
    if (!opname) throw new NotFoundException('Sesi stok opname tidak ditemukan');

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(200, Math.max(1, Number(limit) || 50));

    const skipDetails = includeDetails === 'false';
    const detailWhere: Prisma.StokOpnameDetailWhereInput = {
      stokOpnameId: id,
      ...NON_ZERO_DETAIL_WHERE,
    };
    if (!skipDetails) {
      if (diffFilter === 'selisih' || (!diffFilter && selisihOnly === 'true')) {
        detailWhere.selisih = { not: 0 };
      } else if (diffFilter === 'plus') {
        detailWhere.selisih = { gt: 0 };
      } else if (diffFilter === 'minus') {
        detailWhere.selisih = { lt: 0 };
      }
      if (search?.trim()) {
        const q = search.trim();
        detailWhere.barang = {
          OR: [{ nama: { contains: q } }, { sku: { contains: q } }, { msku: { contains: q } }],
        };
      }
    }

    const [details, totalDetails, tempScans, pendingInputs, allStats] = await Promise.all([
      skipDetails
        ? Promise.resolve([])
        : this.prisma.stokOpnameDetail.findMany({
            where: detailWhere,
            include: {
              barang: {
                select: {
                  id: true,
                  sku: true,
                  msku: true,
                  nama: true,
                  stok: true,
                  warna: { select: { nama: true } },
                  ukuran: { select: { nama: true } },
                },
              },
            },
            orderBy: [{ selisih: 'asc' }, { id: 'asc' }],
            skip: (pageNum - 1) * limitNum,
            take: limitNum,
          }),
      skipDetails ? Promise.resolve(0) : this.prisma.stokOpnameDetail.count({ where: detailWhere }),
      this.prisma.stokOpnameTempScan.findMany({
        where: { stokOpnameId: id, userId: req.user.id },
        include: {
          barang: {
            select: {
              id: true,
              sku: true,
              nama: true,
              warna: { select: { nama: true } },
              ukuran: { select: { nama: true } },
            },
          },
        },
        orderBy: { id: 'desc' },
      }),
      this.prisma.stokOpnameUserInput.findMany({
        where: { stokOpnameId: id, status: StokOpnameInputStatus.pending },
        include: {
          user: { select: { id: true, username: true } },
          barang: { select: { id: true, sku: true, nama: true } },
        },
        orderBy: { id: 'desc' },
      }),
      skipDetails
        ? Promise.resolve([])
        : this.prisma.stokOpnameDetail.findMany({
            where: { stokOpnameId: id, ...NON_ZERO_DETAIL_WHERE },
            select: { selisih: true, hargaJual: true },
          }),
    ]);

    let matchedCount = 0;
    let plusCount = 0;
    let minusCount = 0;
    let plusQty = 0;
    let minusQty = 0;
    let plusValue = 0;
    let minusValue = 0;
    for (const row of allStats) {
      const price = Number(row.hargaJual) || 0;
      if (row.selisih === 0) matchedCount += 1;
      else if (row.selisih > 0) {
        plusCount += 1;
        plusQty += row.selisih;
        plusValue += row.selisih * price;
      } else {
        minusCount += 1;
        minusQty += Math.abs(row.selisih);
        minusValue += Math.abs(row.selisih) * price;
      }
    }

    // Analisis pergerakan barang sesuai seluruh data transaksi yang ada (sama seperti erp2)
    const barangIds = skipDetails ? [] : details.map((d) => d.barangId);
    const skus = skipDetails
      ? []
      : Array.from(new Set(details.map((d) => d.barang.sku).filter(Boolean)));
    const { beliMap, jualMap, returKonsMap, returSupMap, adjMap } = skipDetails
      ? {
          beliMap: new Map<number, number>(),
          jualMap: new Map<string, number>(),
          returKonsMap: new Map<number, number>(),
          returSupMap: new Map<number, number>(),
          adjMap: new Map<number, number>(),
        }
      : await this.computeAnalisisMaps(opname.branchId, barangIds, skus);

    return {
      opname,
      summary: {
        totalDetails: allStats.length,
        totalSelisihItems: plusCount + minusCount,
        matchedCount,
        plusCount,
        minusCount,
        plusQty,
        minusQty,
        totalSelisihQty: plusQty + minusQty,
        plusValue,
        minusValue,
        totalSelisihValue: plusValue + minusValue,
        tempScansCount: tempScans.length,
        totalTempScanQty: tempScans.reduce((acc, s) => acc + s.stokFisik, 0),
        pendingInputsCount: pendingInputs.length,
      },
      details: details.map((d) => {
        const pembelian = beliMap.get(d.barangId) ?? 0;
        const penjualan = jualMap.get(d.barang.sku) ?? 0;
        const returKonsumen = returKonsMap.get(d.barangId) ?? 0;
        const returSupplier = returSupMap.get(d.barangId) ?? 0;
        const penyesuaianTerakhir = adjMap.has(d.barangId) ? adjMap.get(d.barangId)! : null;
        const sisaSeharusnya = pembelian - penjualan + returKonsumen - returSupplier;

        return {
          ...d,
          ...(canViewHargaBeli ? { hargaBeli: Number(d.hargaBeli) } : { hargaBeli: undefined }),
          hargaJual: Number(d.hargaJual),
          analisis: {
            pembelian,
            penjualan,
            returKonsumen,
            returSupplier,
            penyesuaianTerakhir,
            sisaSeharusnya,
          },
        };
      }),
      detailsMeta: {
        total: totalDetails,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(totalDetails / limitNum) || 1,
      },
      tempScans,
      pendingInputs,
    };
  }

  @RequirePermissions('view_opname', 'view_stok_opname', 'approve_opname', 'approve_stok_opname')
  @Get(':id/export-review')
  async exportReview(
    @Param('id', ParseIntPipe) id: number,
    @Query('search') search?: string,
    @Query('diffFilter') diffFilter?: 'all' | 'selisih' | 'plus' | 'minus',
  ) {
    const opname = await this.prisma.stokOpname.findUnique({
      where: { id },
      select: { id: true, branchId: true, namaOpname: true },
    });
    if (!opname) throw new NotFoundException('Sesi stok opname tidak ditemukan');

    const detailWhere: Prisma.StokOpnameDetailWhereInput = {
      stokOpnameId: id,
      ...NON_ZERO_DETAIL_WHERE,
    };
    if (diffFilter === 'selisih') detailWhere.selisih = { not: 0 };
    else if (diffFilter === 'plus') detailWhere.selisih = { gt: 0 };
    else if (diffFilter === 'minus') detailWhere.selisih = { lt: 0 };
    if (search?.trim()) {
      const q = search.trim();
      detailWhere.barang = {
        OR: [{ nama: { contains: q } }, { sku: { contains: q } }, { msku: { contains: q } }],
      };
    }

    const details = await this.prisma.stokOpnameDetail.findMany({
      where: detailWhere,
      include: {
        barang: { select: { id: true, sku: true, nama: true, stok: true } },
      },
      orderBy: [{ selisih: 'asc' }, { id: 'asc' }],
    });

    const barangIds = details.map((d) => d.barangId);
    const skus = Array.from(new Set(details.map((d) => d.barang.sku).filter(Boolean)));
    const { beliMap, jualMap, returKonsMap, returSupMap, adjMap } =
      await this.computeAnalisisMaps(opname.branchId, barangIds, skus);

    return {
      opname,
      rows: details.map((d) => {
        const pembelian = beliMap.get(d.barangId) ?? 0;
        const penjualan = jualMap.get(d.barang.sku) ?? 0;
        const returKonsumen = returKonsMap.get(d.barangId) ?? 0;
        const returSupplier = returSupMap.get(d.barangId) ?? 0;
        const penyesuaianTerakhir = adjMap.has(d.barangId) ? adjMap.get(d.barangId)! : null;
        const sisaSeharusnya = pembelian - penjualan + returKonsumen - returSupplier;
        return {
          detailId: d.id,
          sku: d.barang.sku,
          nama: d.barang.nama,
          stokSistem: d.stokSistem,
          stokKini: d.barang.stok,
          stokFisik: d.stokFisik,
          selisih: d.selisih,
          pembelian,
          penjualan,
          returKonsumen,
          returSupplier,
          penyesuaianTerakhir,
          sisaSeharusnya,
        };
      }),
    };
  }

  @RequirePermissions('view_opname', 'view_stok_opname', 'input_opname')
  @Get(':id/item-history')
  async getItemHistory(
    @Param('id', ParseIntPipe) id: number,
    @Query('barangId', ParseIntPipe) barangId: number,
    @Query('type')
    type:
      | 'log'
      | 'pembelian'
      | 'penjualan'
      | 'retur_konsumen'
      | 'retur_supplier'
      | 'opname_terakhir' = 'log',
  ) {
    const [opname, barang] = await Promise.all([
      this.prisma.stokOpname.findUnique({
        where: { id },
        select: { id: true, branchId: true },
      }),
      this.prisma.barang.findUnique({
        where: { id: barangId },
        select: { id: true, sku: true, nama: true },
      }),
    ]);
    if (!opname) throw new NotFoundException('Sesi stok opname tidak ditemukan');
    if (!barang) throw new NotFoundException('Barang tidak ditemukan');

    const prevOpname = await this.prisma.stokOpname.findFirst({
      where: { branchId: opname.branchId, status: StokOpnameStatus.approved, id: { lt: id } },
      orderBy: [{ id: 'desc' }],
      select: { id: true, namaOpname: true, tanggal: true, verifiedAt: true, updatedAt: true },
    });
    const sinceDate =
      prevOpname?.verifiedAt ?? prevOpname?.updatedAt ?? prevOpname?.tanggal ?? new Date(0);

    if (type === 'log') {
      const logs = await this.prisma.barangLog.findMany({
        where: { barangId },
        include: { user: { select: { username: true } } },
        orderBy: [{ id: 'desc' }],
        take: 100,
      });
      return {
        barang,
        rows: logs.map((l) => ({
          id: l.id,
          tanggal: l.createdAt,
          ref: l.aksi,
          keterangan: l.keterangan ?? '-',
          qtyLabel: `${l.stokAwal} → ${l.stokAkhir}`,
          extra: l.user?.username ?? '-',
        })),
      };
    }

    if (type === 'pembelian') {
      const rows = await this.prisma.pembelianDetail.findMany({
        where: {
          barangId,
          pembelian: {
            branchId: opname.branchId,
            statusVerifikasi: 'disetujui',
          },
        },
        include: {
          pembelian: { select: { noFaktur: true, tanggal: true, catatan: true } },
        },
        orderBy: { id: 'desc' },
        take: 100,
      });
      return {
        barang,
        rows: rows.map((d) => ({
          id: d.id,
          tanggal: d.pembelian.tanggal,
          ref: d.pembelian.noFaktur,
          keterangan: d.pembelian.catatan ?? '-',
          qtyLabel: `+${d.qty}`,
          extra: `Rp ${Number(d.hargaBeli).toLocaleString('id-ID')}`,
        })),
      };
    }

    if (type === 'penjualan') {
      const rows = await this.prisma.detailPenjualan.findMany({
        where: {
          branchId: opname.branchId,
          sku: barang.sku,
          riwayat: {
            branchId: opname.branchId,
            verifikasi: 1,
          },
        },
        include: {
          riwayat: { select: { orderId: true, tanggal: true, sumber: true } },
        },
        orderBy: { id: 'desc' },
        take: 100,
      });
      return {
        barang,
        rows: rows.map((d) => ({
          id: d.id,
          tanggal: d.riwayat.tanggal,
          ref: d.riwayat.orderId ?? `#${d.riwayatId}`,
          keterangan: d.riwayat.sumber,
          qtyLabel: `-${d.qty}`,
          extra: `Rp ${Number(d.hargaJual).toLocaleString('id-ID')}`,
        })),
      };
    }

    if (type === 'retur_konsumen') {
      const rows = await this.prisma.returnDetail.findMany({
        where: {
          barangId,
          returnOrder: {
            branchId: opname.branchId,
            statusVerifikasi: 'disetujui',
          },
        },
        include: {
          returnOrder: { select: { noRetur: true, tanggal: true, alasanRetur: true } },
        },
        orderBy: { id: 'desc' },
        take: 100,
      });
      return {
        barang,
        rows: rows.map((d) => ({
          id: d.id,
          tanggal: d.returnOrder.tanggal,
          ref: d.returnOrder.noRetur,
          keterangan: d.keterangan ?? String(d.returnOrder.alasanRetur),
          qtyLabel: `+${d.qtyReturn}`,
          extra: 'Disetujui',
        })),
      };
    }

    if (type === 'retur_supplier') {
      const rows = await this.prisma.returSupplier.findMany({
        where: {
          barangId,
          branchId: opname.branchId,
          status: 'approved',
        },
        orderBy: { id: 'desc' },
        take: 100,
      });
      return {
        barang,
        rows: rows.map((r) => ({
          id: r.id,
          tanggal: r.tanggal,
          ref: `Retur #${r.id}`,
          keterangan: r.alasan,
          qtyLabel: `-${r.jumlah}`,
          extra: r.status,
        })),
      };
    }

    // opname_terakhir (dari log adjustment / stok_opname)
    const adjLogs = await this.prisma.barangLog.findMany({
      where: { barangId, aksi: { in: ['adjustment', 'stok_opname'] } },
      include: { user: { select: { username: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 20,
    });
    return {
      barang,
      rows: adjLogs.map((l) => ({
        id: l.id,
        tanggal: l.createdAt,
        ref: l.aksi,
        keterangan: l.keterangan ?? '-',
        qtyLabel: `${l.stokAwal} → ${l.stokAkhir}`,
        extra: l.user?.username ?? '-',
      })),
    };
  }

  @RequirePermissions('create_opname', 'create_stok_opname')
  @Post(':id/start-collecting')
  async startCollecting(@Req() req: { user: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat memulai sesi stok opname');
    }
    return this.prisma.$transaction(async (tx) => {
      const opname = await tx.stokOpname.findUnique({ where: { id } });
      if (!opname) throw new NotFoundException('Sesi stok opname tidak ditemukan');
      if (opname.status !== StokOpnameStatus.draft) {
        throw new BadRequestException('Hanya sesi berstatus draft yang dapat dimulai');
      }

      const existingCount = await tx.stokOpnameDetail.count({ where: { stokOpnameId: id } });
      if (existingCount === 0) {
        const barangs = await tx.barang.findMany({
          where: {
            branchId: opname.branchId,
            hidden: false,
            stok: { not: 0 },
          },
          select: { id: true, stok: true, hargaBeli: true, hargaJual: true },
        });

        if (barangs.length > 0) {
          const now = new Date();
          await tx.stokOpnameDetail.createMany({
            data: barangs.map((b) => ({
              stokOpnameId: id,
              barangId: b.id,
              stokSistem: b.stok,
              stokFisik: 0,
              selisih: -b.stok,
              hargaBeli: b.hargaBeli !== null ? Number(b.hargaBeli) : 0,
              hargaJual: Number(b.hargaJual),
              createdAt: now,
              updatedAt: now,
            })),
          });
        }
      }

      return tx.stokOpname.update({
        where: { id },
        data: { status: StokOpnameStatus.collecting, updatedAt: new Date() },
      });
    });
  }

  @RequirePermissions('input_opname', 'view_opname', 'view_stok_opname')
  @Get(':id/scan-catalog')
  async getScanCatalog(@Param('id', ParseIntPipe) id: number) {
    const opname = await this.prisma.stokOpname.findUnique({
      where: { id },
      select: { branchId: true },
    });
    if (!opname) throw new NotFoundException('Sesi stok opname tidak ditemukan');

    return this.prisma.barang.findMany({
      where: {
        branchId: opname.branchId,
        hidden: false,
      },
      select: { id: true, sku: true, msku: true, nama: true },
      orderBy: { id: 'asc' },
    });
  }

  @RequirePermissions('input_opname', 'view_opname', 'view_stok_opname')
  @Post(':id/temp-scans')
  async addTempScan(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AddTempScanDto,
  ) {
    const opname = await this.prisma.stokOpname.findUnique({ where: { id } });
    if (!opname) throw new NotFoundException('Sesi stok opname tidak ditemukan');
    if (opname.status !== StokOpnameStatus.collecting) {
      throw new BadRequestException('Sesi opname harus berstatus collecting untuk scan');
    }

    const skuOrMsku = dto.sku?.trim();
    const barang = dto.barangId
      ? await this.prisma.barang.findUnique({ where: { id: dto.barangId } })
      : await this.prisma.barang.findFirst({
          where: {
            branchId: opname.branchId,
            hidden: false,
            OR: [{ sku: skuOrMsku }, { msku: skuOrMsku }],
          },
        });

    if (!barang) {
      throw new NotFoundException(`Barang "${dto.sku ?? dto.barangId}" tidak ditemukan`);
    }

    const qty = dto.stokFisik ?? 1;

    const created = await this.prisma.stokOpnameTempScan.create({
      data: {
        stokOpnameId: id,
        userId: req.user.id,
        barangId: barang.id,
        stokFisik: qty,
        scanTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    return { ...created, barang: { id: barang.id, sku: barang.sku, nama: barang.nama } };
  }

  @RequirePermissions('input_opname', 'view_opname', 'view_stok_opname')
  @Post(':id/import-scans')
  async importScans(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ImportScansDto,
  ) {
    const opname = await this.prisma.stokOpname.findUnique({ where: { id } });
    if (!opname) throw new NotFoundException('Sesi stok opname tidak ditemukan');
    if (opname.status !== StokOpnameStatus.collecting) {
      throw new BadRequestException('Sesi opname harus berstatus collecting untuk import scan');
    }

    const skus = Array.from(new Set(dto.items.map((i) => i.sku.trim()).filter(Boolean)));
    const barangs = await this.prisma.barang.findMany({
      where: {
        branchId: opname.branchId,
        hidden: false,
        OR: [{ sku: { in: skus } }, { msku: { in: skus } }],
      },
      select: { id: true, sku: true, msku: true },
    });

    const barangByCode = new Map<string, number>();
    // Prioritaskan exact SKU dulu agar SKU master tidak tertimpa oleh msku milik variasinya
    for (const b of barangs) {
      barangByCode.set(b.sku.toLowerCase(), b.id);
    }
    for (const b of barangs) {
      if (b.msku) {
        const mskuLower = b.msku.toLowerCase();
        if (!barangByCode.has(mskuLower)) {
          barangByCode.set(mskuLower, b.id);
        }
      }
    }

    const qtyByBarang = new Map<number, number>();
    let importedCount = 0;
    const skippedSkus: string[] = [];
    const now = new Date();

    for (const item of dto.items) {
      const code = item.sku.trim();
      const barangId = barangByCode.get(code.toLowerCase());
      if (!barangId) {
        skippedSkus.push(code);
        continue;
      }
      qtyByBarang.set(barangId, (qtyByBarang.get(barangId) ?? 0) + item.qty);
      importedCount += 1;
    }

    if (qtyByBarang.size > 0) {
      const targetBarangIds = Array.from(qtyByBarang.keys());
      await this.prisma.$transaction(
        async (tx) => {
          const existingScans = await tx.stokOpnameTempScan.findMany({
            where: { stokOpnameId: id, userId: req.user.id, barangId: { in: targetBarangIds } },
            select: { id: true, barangId: true, stokFisik: true },
          });

          const existingByBarang = new Map<number, { id: number; stokFisik: number }>();
          for (const s of existingScans) {
            if (!existingByBarang.has(s.barangId)) {
              existingByBarang.set(s.barangId, { id: s.id, stokFisik: s.stokFisik });
            }
          }

          const updates: Array<{ id: number; stokFisik: number }> = [];
          const creates: Array<{
            stokOpnameId: number;
            userId: number;
            barangId: number;
            stokFisik: number;
            scanTimestamp: Date;
            createdAt: Date;
            updatedAt: Date;
          }> = [];

          for (const [barangId, qty] of qtyByBarang.entries()) {
            const existing = existingByBarang.get(barangId);
            if (existing) {
              updates.push({ id: existing.id, stokFisik: existing.stokFisik + qty });
            } else {
              creates.push({
                stokOpnameId: id,
                userId: req.user.id,
                barangId,
                stokFisik: qty,
                scanTimestamp: now,
                createdAt: now,
                updatedAt: now,
              });
            }
          }

          const CHUNK_SIZE = 400;
          for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
            const chunk = updates.slice(i, i + CHUNK_SIZE);
            const ids = chunk.map((u) => u.id);
            const stokFisikCases = Prisma.join(
              chunk.map((u) => Prisma.sql`WHEN ${u.id} THEN ${u.stokFisik}`),
              ' ',
            );
            await tx.$executeRaw`
              UPDATE stok_opname_temp_scans
              SET
                stok_fisik = CASE id ${stokFisikCases} END,
                scan_timestamp = ${now},
                updated_at = ${now}
              WHERE id IN (${Prisma.join(ids)})
            `;
          }

          if (creates.length > 0) {
            await tx.stokOpnameTempScan.createMany({ data: creates });
          }
        },
        { timeout: 30000 },
      );
    }

    return { importedCount, skippedSkus };
  }

  @RequirePermissions('input_opname', 'view_opname', 'view_stok_opname')
  @Patch('temp-scans/:scanId')
  updateTempScan(@Param('scanId', ParseIntPipe) scanId: number, @Body() dto: UpdateTempScanDto) {
    return this.prisma.stokOpnameTempScan.update({
      where: { id: scanId },
      data: { stokFisik: dto.stokFisik, updatedAt: new Date() },
    });
  }

  @RequirePermissions('input_opname', 'view_opname', 'view_stok_opname')
  @Delete('temp-scans/:scanId')
  deleteTempScan(@Param('scanId', ParseIntPipe) scanId: number) {
    return this.prisma.stokOpnameTempScan.delete({ where: { id: scanId } });
  }

  @RequirePermissions('input_opname', 'view_opname', 'view_stok_opname')
  @Post(':id/submit-input')
  async submitInput(@Req() req: { user: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    return this.prisma.$transaction(async (tx) => {
      const scans = await tx.stokOpnameTempScan.findMany({
        where: { stokOpnameId: id, userId: req.user.id },
      });
      if (scans.length === 0) {
        throw new BadRequestException('Tidak ada data scan untuk disubmit');
      }

      // Akumulasi qty per barangId agar di Review Input langsung tampil total qty (mis. 3, bukan 1, 1, 1)
      const qtyByBarang = new Map<number, number>();
      for (const s of scans) {
        qtyByBarang.set(s.barangId, (qtyByBarang.get(s.barangId) ?? 0) + s.stokFisik);
      }

      const now = new Date();
      await tx.stokOpnameUserInput.createMany({
        data: Array.from(qtyByBarang.entries()).map(([barangId, stokFisik]) => ({
          stokOpnameId: id,
          userId: req.user.id,
          barangId,
          stokFisik,
          status: StokOpnameInputStatus.pending,
          createdAt: now,
          updatedAt: now,
        })),
      });

      await tx.stokOpnameTempScan.deleteMany({
        where: { stokOpnameId: id, userId: req.user.id },
      });

      return { submittedCount: qtyByBarang.size };
    });
  }

  private async applyPendingInputsBatch(
    tx: Prisma.TransactionClient,
    stokOpnameId: number,
    pending: Array<{ id: number; barangId: number; stokFisik: number; userId: number }>,
    reviewerId: number,
    now: Date,
  ) {
    if (pending.length === 0) return;

    // Agregasi input per barangId (jika ada beberapa staf scan barang yang sama)
    const aggregated = new Map<number, { stokFisik: number; lastUserId: number }>();
    for (const inp of pending) {
      const prev = aggregated.get(inp.barangId);
      if (prev) {
        prev.stokFisik += inp.stokFisik;
        prev.lastUserId = inp.userId;
      } else {
        aggregated.set(inp.barangId, { stokFisik: inp.stokFisik, lastUserId: inp.userId });
      }
    }

    const barangIds = Array.from(aggregated.keys());
    const existingDetails = await tx.stokOpnameDetail.findMany({
      where: { stokOpnameId, barangId: { in: barangIds } },
      select: { id: true, barangId: true, stokSistem: true, stokFisik: true },
    });

    const detailByBarang = new Map<
      number,
      { id: number; stokSistem: number; stokFisik: number }
    >();
    for (const d of existingDetails) {
      if (!detailByBarang.has(d.barangId)) {
        detailByBarang.set(d.barangId, {
          id: d.id,
          stokSistem: d.stokSistem,
          stokFisik: d.stokFisik,
        });
      }
    }

    const updates: Array<{ id: number; stokFisik: number; selisih: number; scannedBy: number }> = [];
    const missingBarangIds: number[] = [];

    for (const [barangId, agg] of aggregated.entries()) {
      const existing = detailByBarang.get(barangId);
      if (existing) {
        const nextFisik = existing.stokFisik + agg.stokFisik;
        updates.push({
          id: existing.id,
          stokFisik: nextFisik,
          selisih: nextFisik - existing.stokSistem,
          scannedBy: agg.lastUserId,
        });
      } else {
        missingBarangIds.push(barangId);
      }
    }

    const CHUNK_SIZE = 400;
    for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
      const chunk = updates.slice(i, i + CHUNK_SIZE);
      const ids = chunk.map((u) => u.id);
      const stokFisikCases = Prisma.join(
        chunk.map((u) => Prisma.sql`WHEN ${u.id} THEN ${u.stokFisik}`),
        ' ',
      );
      const selisihCases = Prisma.join(
        chunk.map((u) => Prisma.sql`WHEN ${u.id} THEN ${u.selisih}`),
        ' ',
      );
      const scannedByCases = Prisma.join(
        chunk.map((u) => Prisma.sql`WHEN ${u.id} THEN ${u.scannedBy}`),
        ' ',
      );

      await tx.$executeRaw`
        UPDATE stok_opname_detail
        SET
          stok_fisik = CASE id ${stokFisikCases} END,
          selisih = CASE id ${selisihCases} END,
          scanned_by = CASE id ${scannedByCases} END,
          scanned_at = ${now},
          updated_at = ${now}
        WHERE id IN (${Prisma.join(ids)})
      `;
    }

    if (missingBarangIds.length > 0) {
      const barangs = await tx.barang.findMany({
        where: { id: { in: missingBarangIds } },
        select: { id: true, stok: true, hargaBeli: true, hargaJual: true },
      });

      const createRows = barangs
        .map((barang) => {
          const agg = aggregated.get(barang.id);
          if (!agg) return null;
          return {
            stokOpnameId,
            barangId: barang.id,
            stokSistem: barang.stok,
            stokFisik: agg.stokFisik,
            selisih: agg.stokFisik - barang.stok,
            hargaBeli: barang.hargaBeli !== null ? Number(barang.hargaBeli) : 0,
            hargaJual: Number(barang.hargaJual),
            scannedBy: agg.lastUserId,
            scannedAt: now,
            createdAt: now,
            updatedAt: now,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null);

      if (createRows.length > 0) {
        await tx.stokOpnameDetail.createMany({ data: createRows });
      }
    }

    await tx.stokOpnameUserInput.updateMany({
      where: { id: { in: pending.map((p) => p.id) } },
      data: {
        status: StokOpnameInputStatus.approved,
        reviewedBy: reviewerId,
        reviewedAt: now,
        updatedAt: now,
      },
    });
  }

  @RequirePermissions('approve_opname', 'approve_stok_opname')
  @Post(':id/approve-all-inputs')
  async approveAllInputs(@Req() req: { user: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat menyetujui input staf');
    }
    return this.prisma.$transaction(
      async (tx) => {
        const pending = await tx.stokOpnameUserInput.findMany({
          where: { stokOpnameId: id, status: StokOpnameInputStatus.pending },
          select: { id: true, barangId: true, stokFisik: true, userId: true },
        });
        if (pending.length === 0) return { approvedCount: 0 };

        await this.applyPendingInputsBatch(tx, id, pending, req.user.id, new Date());

        return { approvedCount: pending.length };
      },
      { timeout: 30000 },
    );
  }

  @RequirePermissions('approve_opname', 'approve_stok_opname')
  @Post('user-input/:inputId/reject')
  rejectUserInput(@Req() req: { user: AuthUser }, @Param('inputId', ParseIntPipe) inputId: number) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat menolak input staf');
    }
    return this.prisma.stokOpnameUserInput.update({
      where: { id: inputId },
      data: {
        status: StokOpnameInputStatus.rejected,
        reviewedBy: req.user.id,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }

  @RequirePermissions('approve_opname', 'approve_stok_opname')
  @Patch('detail/:detailId')
  async updateDetailFisik(
    @Req() req: { user: AuthUser },
    @Param('detailId', ParseIntPipe) detailId: number,
    @Body() dto: UpdateDetailFisikDto,
  ) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat mengubah stok fisik detail');
    }
    const detail = await this.prisma.stokOpnameDetail.findUnique({ where: { id: detailId } });
    if (!detail) throw new NotFoundException('Detail stok opname tidak ditemukan');

    return this.prisma.stokOpnameDetail.update({
      where: { id: detailId },
      data: {
        stokFisik: dto.stokFisik,
        selisih: dto.stokFisik - detail.stokSistem,
        keterangan: dto.keterangan ?? detail.keterangan,
        scannedBy: req.user.id,
        scannedAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }

  @RequirePermissions('approve_opname', 'approve_stok_opname')
  @Post(':id/finalize')
  async finalize(@Req() req: { user: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat memfinalisasi sesi');
    }
    const opname = await this.prisma.stokOpname.findUnique({ where: { id } });
    if (!opname) throw new NotFoundException('Sesi stok opname tidak ditemukan');
    if (opname.status !== StokOpnameStatus.collecting) {
      throw new BadRequestException('Hanya sesi berstatus collecting yang bisa difinalisasi');
    }

    return this.prisma.stokOpname.update({
      where: { id },
      data: { status: StokOpnameStatus.pending_approval, updatedAt: new Date() },
    });
  }

  @RequirePermissions('approve_opname', 'approve_stok_opname')
  @Post(':id/approve-and-finalize')
  async approveAndFinalize(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
  ) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat melakukan aksi ini');
    }

    return this.prisma.$transaction(
      async (tx) => {
        const opname = await tx.stokOpname.findUnique({ where: { id } });
        if (!opname) throw new NotFoundException('Sesi stok opname tidak ditemukan');
        if (opname.status !== StokOpnameStatus.collecting) {
          throw new BadRequestException('Sesi harus berstatus collecting');
        }

        const pending = await tx.stokOpnameUserInput.findMany({
          where: { stokOpnameId: id, status: StokOpnameInputStatus.pending },
          select: { id: true, barangId: true, stokFisik: true, userId: true },
        });

        const now = new Date();
        await this.applyPendingInputsBatch(tx, id, pending, req.user.id, now);

        const updatedOpname = await tx.stokOpname.update({
          where: { id },
          data: { status: StokOpnameStatus.pending_approval, updatedAt: now },
        });

        return { approvedCount: pending.length, opname: updatedOpname };
      },
      { timeout: 30000 },
    );
  }

  @RequirePermissions('approve_opname', 'approve_stok_opname')
  @Post(':id/approve')
  async approve(@Req() req: { user: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat menyetujui stok opname');
    }

    const opname = await this.prisma.stokOpname.findUnique({ where: { id } });
    if (!opname) throw new NotFoundException('Sesi stok opname tidak ditemukan');
    if (opname.status === StokOpnameStatus.approved) {
      throw new BadRequestException('Stok opname sudah disetujui');
    }

    const now = new Date();
    const updated = await this.prisma.stokOpname.update({
      where: { id },
      data: {
        status: StokOpnameStatus.approved,
        verifiedBy: req.user.id,
        verifiedAt: now,
        updatedAt: now,
      },
    });

    return { opname: updated };
  }

  @RequirePermissions('approve_opname', 'approve_stok_opname')
  @Post(':id/apply-adjustments')
  async applyAdjustments(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ApplyAdjustmentsDto,
  ) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat menyesuaikan stok');
    }
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Pilih minimal 1 barang untuk disesuaikan');
    }

    return this.prisma.$transaction(async (tx) => {
      const opname = await tx.stokOpname.findUnique({ where: { id } });
      if (!opname) throw new NotFoundException('Sesi stok opname tidak ditemukan');
      if (
        opname.status !== StokOpnameStatus.pending_approval &&
        opname.status !== StokOpnameStatus.approved
      ) {
        throw new BadRequestException(
          'Penyesuaian stok hanya dapat dilakukan pada sesi pending approval atau approved',
        );
      }

      const now = new Date();
      let adjustedCount = 0;

      for (const item of dto.items) {
        const detail = await tx.stokOpnameDetail.findFirst({
          where: { id: item.detailId, stokOpnameId: id },
        });
        if (!detail) continue;

        const barang = await tx.barang.findUnique({ where: { id: detail.barangId } });
        if (!barang) continue;

        const stokAwal = barang.stok;
        const stokAkhir =
          item.delta !== undefined
            ? stokAwal + item.delta
            : item.targetStok !== undefined
              ? item.targetStok
              : stokAwal;

        await tx.barang.update({
          where: { id: barang.id },
          data: { stok: stokAkhir, updatedAt: now },
        });

        await tx.stokOpnameDetail.update({
          where: { id: detail.id },
          data: {
            stokSistemAkhir: stokAwal,
            stokFisikAkhir: stokAkhir,
            selisihAkhir: stokAkhir - stokAwal,
            adjustedAt: now,
            adjustedBy: req.user.id,
            updatedAt: now,
          },
        });

        if (stokAwal !== stokAkhir) {
          await tx.barangLog.create({
            data: {
              barangId: barang.id,
              aksi: 'stok_opname',
              keterangan: `Penyesuaian Stok Opname "${opname.namaOpname}" (${stokAwal} → ${stokAkhir})`,
              stokAwal,
              stokAkhir,
              userId: req.user.id,
              createdAt: now,
              updatedAt: now,
            },
          });
        }

        adjustedCount += 1;
      }

      return { adjustedCount };
    });
  }

  @RequirePermissions('approve_opname', 'approve_stok_opname')
  @Post(':id/reject')
  async reject(@Req() req: { user: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat menolak stok opname');
    }

    return this.prisma.stokOpname.update({
      where: { id },
      data: {
        status: StokOpnameStatus.rejected,
        verifiedBy: req.user.id,
        verifiedAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }

  @RequirePermissions('delete_stok_opname', 'delete_opname')
  @Delete(':id')
  async remove(@Req() req: { user: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat menghapus sesi stok opname');
    }
    const existing = await this.prisma.stokOpname.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Sesi stok opname tidak ditemukan');

    return this.prisma.$transaction(async (tx) => {
      await tx.stokOpnameTempScan.deleteMany({ where: { stokOpnameId: id } });
      await tx.stokOpnameUserInput.deleteMany({ where: { stokOpnameId: id } });
      await tx.stokOpnameDetail.deleteMany({ where: { stokOpnameId: id } });
      return tx.stokOpname.delete({ where: { id } });
    });
  }
}
