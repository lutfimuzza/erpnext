import {
  BadRequestException,
  Body,
  Controller,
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
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';
import { JenisBarang, Prisma } from '@prisma/client';
import type { AuthUser } from '@erp/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermissions } from '../common/decorators/permissions.decorator';

class TransferItemDto {
  @Type(() => Number)
  @IsInt()
  barangId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  jumlah: number;
}

class CreateTransferDto {
  @Type(() => Number)
  @IsInt()
  @IsOptional()
  branchAsal?: number;

  @Type(() => Number)
  @IsInt()
  branchTujuan: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TransferItemDto)
  items: TransferItemDto[];
}

@Controller('inventarisasi/transfer')
export class TransferController {
  constructor(private readonly prisma: PrismaService) {}

  @RequirePermissions('create_transfer', 'view_transfer')
  @Get('cari-barang')
  async cariBarang(
    @Query('branchId') branchId?: string,
    @Query('q') q?: string,
  ) {
    const keyword = q?.trim();
    if (!branchId || !keyword) return [];

    const rows = await this.prisma.barang.findMany({
      where: {
        branchId: Number(branchId),
        hidden: false,
        stok: { gt: 0 },
        jenisBarang: { in: [JenisBarang.single, JenisBarang.variasi] },
        OR: [
          { nama: { contains: keyword } },
          { sku: { contains: keyword } },
          { msku: { contains: keyword } },
        ],
      },
      select: {
        id: true,
        sku: true,
        msku: true,
        nama: true,
        stok: true,
        jenisBarang: true,
        warna: { select: { nama: true } },
        ukuran: { select: { nama: true } },
      },
      orderBy: { nama: 'asc' },
      take: 25,
    });

    return rows.map((r) => ({
      id: r.id,
      sku: r.sku,
      msku: r.msku,
      nama: r.nama,
      stok: r.stok,
      jenisBarang: r.jenisBarang,
      varian: [r.warna?.nama, r.ukuran?.nama].filter(Boolean).join(' · ') || null,
    }));
  }

  @RequirePermissions('view_transfer')
  @Get()
  async list(
    @Query('branchId') branchId?: string,
    @Query('search') search?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));

    const where: Prisma.TransferWhereInput = {};
    if (branchId) {
      const bId = Number(branchId);
      where.OR = [{ branchAsal: bId }, { branchTujuan: bId }];
    }
    if (startDate || endDate) {
      where.createdAt = {
        ...(startDate ? { gte: new Date(`${startDate}T00:00:00`) } : {}),
        ...(endDate ? { lte: new Date(`${endDate}T23:59:59`) } : {}),
      };
    }
    if (search?.trim()) {
      const q = search.trim();
      where.AND = [
        {
          OR: [
            { asalBranch: { name: { contains: q } } },
            { tujuanBranch: { name: { contains: q } } },
            {
              details: {
                some: {
                  barang: { OR: [{ nama: { contains: q } }, { sku: { contains: q } }] },
                },
              },
            },
          ],
        },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.transfer.findMany({
        where,
        include: {
          asalBranch: { select: { id: true, name: true } },
          tujuanBranch: { select: { id: true, name: true } },
          user: { select: { id: true, username: true } },
          details: {
            include: {
              barang: { select: { id: true, sku: true, nama: true } },
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      this.prisma.transfer.count({ where }),
    ]);

    return {
      data: rows.map((r) => ({
        ...r,
        totalQty: r.details.reduce((acc, d) => acc + d.jumlah, 0),
        totalItems: r.details.length,
      })),
      meta: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    };
  }

  @RequirePermissions('view_transfer')
  @Get(':id')
  async detail(@Param('id', ParseIntPipe) id: number) {
    const row = await this.prisma.transfer.findUnique({
      where: { id },
      include: {
        asalBranch: { select: { id: true, name: true } },
        tujuanBranch: { select: { id: true, name: true } },
        user: { select: { id: true, username: true } },
        details: {
          include: {
            barang: { select: { id: true, sku: true, msku: true, nama: true } },
          },
        },
      },
    });
    if (!row) throw new NotFoundException('Data transfer tidak ditemukan');
    return row;
  }

  @RequirePermissions('create_transfer')
  @Post()
  async create(@Req() req: { user: AuthUser }, @Body() dto: CreateTransferDto) {
    const role = req.user.roleName.toLowerCase();
    const isSuper = role === 'admin' || role === 'owner' || role === 'superadmin';
    const asal = isSuper && dto.branchAsal ? dto.branchAsal : req.user.branchId;
    const tujuan = dto.branchTujuan;

    if (!asal || !tujuan) {
      throw new BadRequestException('Cabang asal dan cabang tujuan wajib dipilih');
    }
    if (asal === tujuan) {
      throw new BadRequestException('Cabang asal dan cabang tujuan tidak boleh sama');
    }
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Minimal 1 barang harus ditambahkan');
    }

    // Gabungkan item jika ada barangId yang sama
    const mergedMap = new Map<number, number>();
    for (const item of dto.items) {
      mergedMap.set(item.barangId, (mergedMap.get(item.barangId) ?? 0) + item.jumlah);
    }

    return this.prisma.$transaction(async (tx) => {
      const validated: { barang: NonNullable<Awaited<ReturnType<typeof tx.barang.findFirst>>>; jumlah: number }[] = [];

      for (const [barangId, jumlah] of mergedMap.entries()) {
        const barangAsal = await tx.barang.findFirst({
          where: { id: barangId, branchId: asal, hidden: false },
        });
        if (!barangAsal) {
          throw new BadRequestException(`Barang #${barangId} tidak tersedia di cabang asal`);
        }
        if (barangAsal.stok < jumlah) {
          throw new BadRequestException(
            `Stok "${barangAsal.nama}" tidak mencukupi (stok: ${barangAsal.stok}, diminta: ${jumlah})`,
          );
        }
        validated.push({ barang: barangAsal, jumlah });
      }

      const now = new Date();
      const transfer = await tx.transfer.create({
        data: {
          branchAsal: asal,
          branchTujuan: tujuan,
          userId: req.user.id,
          createdAt: now,
          updatedAt: now,
        },
      });

      for (const { barang: barangAsal, jumlah } of validated) {
        // 1. Catat detail transfer
        await tx.transferDetail.create({
          data: {
            transferId: transfer.id,
            barangId: barangAsal.id,
            jumlah,
            createdAt: now,
            updatedAt: now,
          },
        });

        // 2. Kurangi stok cabang asal + log keluar
        const stokAwalAsal = barangAsal.stok;
        const stokAkhirAsal = stokAwalAsal - jumlah;
        await tx.barang.update({
          where: { id: barangAsal.id },
          data: { stok: stokAkhirAsal, updatedAt: now },
        });
        await tx.barangLog.create({
          data: {
            barangId: barangAsal.id,
            aksi: 'transfer_keluar',
            keterangan: `Transfer keluar ke cabang ID ${tujuan}`,
            stokAwal: stokAwalAsal,
            stokAkhir: stokAkhirAsal,
            userId: req.user.id,
            createdAt: now,
            updatedAt: now,
          },
        });

        // 3. Jika variasi, pastikan master barang ada di cabang tujuan
        let masterTujuanId: number | null = null;
        if (barangAsal.jenisBarang === JenisBarang.variasi) {
          const masterAsal = await tx.barang.findFirst({
            where: {
              msku: barangAsal.msku,
              jenisBarang: JenisBarang.master,
              branchId: asal,
            },
          });
          if (masterAsal) {
            const existingMasterTujuan = await tx.barang.findFirst({
              where: {
                msku: barangAsal.msku,
                jenisBarang: JenisBarang.master,
                branchId: tujuan,
              },
            });
            if (existingMasterTujuan) {
              masterTujuanId = existingMasterTujuan.id;
            } else {
              const createdMaster = await tx.barang.create({
                data: {
                  branchId: tujuan,
                  jenisBarang: JenisBarang.master,
                  parentId: null,
                  msku: masterAsal.msku,
                  sku: masterAsal.sku,
                  nama: masterAsal.nama,
                  kategoriId: masterAsal.kategoriId,
                  jenisId: masterAsal.jenisId,
                  supplierId: masterAsal.supplierId,
                  skuSupplier: masterAsal.skuSupplier,
                  warnaId: masterAsal.warnaId,
                  ukuranId: masterAsal.ukuranId,
                  deskripsi: masterAsal.deskripsi,
                  berat: masterAsal.berat,
                  panjang: masterAsal.panjang,
                  lebar: masterAsal.lebar,
                  tinggi: masterAsal.tinggi,
                  tags: masterAsal.tags,
                  hargaJual: masterAsal.hargaJual,
                  hargaBeli: masterAsal.hargaBeli,
                  foto: masterAsal.foto,
                  stok: 0,
                  hidden: false,
                  photoLinks: masterAsal.photoLinks,
                  createdAt: now,
                  updatedAt: now,
                },
              });
              masterTujuanId = createdMaster.id;
            }
          }
        }

        // 4. Tambah ke stok cabang tujuan (atau buat item baru jika belum ada)
        const barangTujuan = await tx.barang.findFirst({
          where: {
            msku: barangAsal.msku,
            sku: barangAsal.sku,
            branchId: tujuan,
          },
        });

        if (barangTujuan) {
          const stokAwalTujuan = barangTujuan.stok;
          const stokAkhirTujuan = stokAwalTujuan + jumlah;
          await tx.barang.update({
            where: { id: barangTujuan.id },
            data: { stok: stokAkhirTujuan, updatedAt: now },
          });
          await tx.barangLog.create({
            data: {
              barangId: barangTujuan.id,
              aksi: 'transfer_masuk',
              keterangan: `Transfer masuk dari cabang ID ${asal}`,
              stokAwal: stokAwalTujuan,
              stokAkhir: stokAkhirTujuan,
              userId: req.user.id,
              createdAt: now,
              updatedAt: now,
            },
          });
        } else {
          const createdDest = await tx.barang.create({
            data: {
              branchId: tujuan,
              jenisBarang: barangAsal.jenisBarang,
              parentId: masterTujuanId,
              msku: barangAsal.msku,
              sku: barangAsal.sku,
              nama: barangAsal.nama,
              kategoriId: barangAsal.kategoriId,
              jenisId: barangAsal.jenisId,
              supplierId: barangAsal.supplierId,
              skuSupplier: barangAsal.skuSupplier,
              warnaId: barangAsal.warnaId,
              ukuranId: barangAsal.ukuranId,
              deskripsi: barangAsal.deskripsi,
              berat: barangAsal.berat,
              panjang: barangAsal.panjang,
              lebar: barangAsal.lebar,
              tinggi: barangAsal.tinggi,
              tags: barangAsal.tags,
              hargaJual: barangAsal.hargaJual,
              hargaBeli: barangAsal.hargaBeli,
              foto: barangAsal.foto,
              stok: jumlah,
              hidden: false,
              photoLinks: barangAsal.photoLinks,
              createdAt: now,
              updatedAt: now,
            },
          });
          await tx.barangLog.create({
            data: {
              barangId: createdDest.id,
              aksi: 'transfer_masuk',
              keterangan: `Transfer masuk dari cabang ID ${asal} (buat item baru)`,
              stokAwal: 0,
              stokAkhir: jumlah,
              userId: req.user.id,
              createdAt: now,
              updatedAt: now,
            },
          });
        }
      }

      return transfer;
    });
  }
}
