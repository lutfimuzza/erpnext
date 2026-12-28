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
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';
import { KembaliBarang, Prisma, ReturSupplierStatus } from '@prisma/client';
import type { AuthUser } from '@erp/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermissions } from '../common/decorators/permissions.decorator';

class CreateReturSupplierDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @Type(() => Number)
  @IsInt()
  barangId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  jumlah: number;

  @IsString()
  @IsNotEmpty()
  alasan: string;

  @IsString()
  @IsNotEmpty()
  tanggal: string;
}

class ApproveReturSupplierDto {
  @IsEnum(KembaliBarang)
  kembaliBarang: KembaliBarang;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @IsOptional()
  qtyKembali?: number;
}

class ReasonDto {
  @IsString()
  @IsOptional()
  reason?: string;
}

function isAdminOrOwner(user?: AuthUser): boolean {
  const role = user?.roleName?.toLowerCase() ?? '';
  return role === 'admin' || role === 'owner' || role === 'superadmin';
}

@Controller('inventarisasi/return-supplier')
export class ReturSupplierController {
  constructor(private readonly prisma: PrismaService) {}

  @RequirePermissions('view_retur_supplier')
  @Get()
  async list(
    @Query('branchId') branchId?: string,
    @Query('status') status: 'all' | ReturSupplierStatus = 'all',
    @Query('search') search?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));

    const where: Prisma.ReturSupplierWhereInput = {};
    if (branchId) where.branchId = Number(branchId);
    if (status !== 'all') where.status = status;
    if (startDate || endDate) {
      where.tanggal = {
        ...(startDate ? { gte: new Date(startDate) } : {}),
        ...(endDate ? { lte: new Date(endDate) } : {}),
      };
    }
    if (search?.trim()) {
      const q = search.trim();
      where.OR = [
        { alasan: { contains: q } },
        { barang: { nama: { contains: q } } },
        { barang: { sku: { contains: q } } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.returSupplier.findMany({
        where,
        include: {
          barang: {
            select: {
              id: true,
              sku: true,
              nama: true,
              stok: true,
              supplier: { select: { id: true, nama: true } },
            },
          },
          user: { select: { id: true, username: true } },
        },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      this.prisma.returSupplier.count({ where }),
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

  @RequirePermissions('create_retur_supplier')
  @Post()
  async create(@Req() req: { user: AuthUser }, @Body() dto: CreateReturSupplierDto) {
    const barang = await this.prisma.barang.findUnique({ where: { id: dto.barangId } });
    if (!barang) throw new NotFoundException('Barang tidak ditemukan');

    return this.prisma.returSupplier.create({
      data: {
        branchId: dto.branchId,
        barangId: dto.barangId,
        jumlah: dto.jumlah,
        alasan: dto.alasan,
        tanggal: new Date(dto.tanggal),
        userId: req.user.id,
        status: ReturSupplierStatus.pending,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      include: {
        barang: { select: { id: true, sku: true, nama: true } },
        user: { select: { id: true, username: true } },
      },
    });
  }

  @RequirePermissions('approve_retur_supplier')
  @Post(':id/approve')
  async approve(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ApproveReturSupplierDto,
  ) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat menyetujui retur supplier');
    }

    const retur = await this.prisma.returSupplier.findUnique({ where: { id } });
    if (!retur) throw new NotFoundException('Data retur supplier tidak ditemukan');
    if (retur.status !== ReturSupplierStatus.pending) {
      throw new BadRequestException('Retur ini sudah diproses sebelumnya');
    }

    let qtyKembali = 0;
    let qtyDikurangi = retur.jumlah;
    let keterangan = `Retur ke supplier: ${retur.alasan} (Barang tidak kembali - rusak/hilang)`;
    let alasanBaru = `${retur.alasan} (tidak kembali - rusak/hilang)`;

    if (dto.kembaliBarang === KembaliBarang.ya) {
      const qk = dto.qtyKembali ?? 0;
      if (qk <= 0 || qk > retur.jumlah) {
        throw new BadRequestException(`Qty barang kembali harus antara 1 sampai ${retur.jumlah}`);
      }
      qtyKembali = qk;
      const qtyTidakKembali = retur.jumlah - qtyKembali;
      qtyDikurangi = qtyTidakKembali;
      keterangan = `Retur ke supplier: ${retur.alasan} (Dikembalikan: ${qtyKembali}, Tidak kembali: ${qtyTidakKembali})`;
      alasanBaru = `${retur.alasan} (dikembalikan ${qtyKembali}, tidak kembali ${qtyTidakKembali} dari ${retur.jumlah})`;
    }

    return this.prisma.$transaction(async (tx) => {
      const barang = await tx.barang.findUnique({ where: { id: retur.barangId } });
      if (!barang) throw new NotFoundException('Barang tidak ditemukan');

      const stokAwal = barang.stok;
      const stokAkhir = Math.max(0, stokAwal - qtyDikurangi);

      await tx.barang.update({
        where: { id: barang.id },
        data: { stok: stokAkhir, updatedAt: new Date() },
      });

      await tx.barangLog.create({
        data: {
          barangId: barang.id,
          aksi: 'retur_supplier',
          keterangan,
          stokAwal,
          stokAkhir,
          userId: req.user.id,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });

      return tx.returSupplier.update({
        where: { id },
        data: {
          status: ReturSupplierStatus.approved,
          approvedBy: req.user.id,
          approvedAt: new Date(),
          kembaliBarang: dto.kembaliBarang,
          qtyKembali,
          alasan: alasanBaru,
          updatedAt: new Date(),
        },
      });
    });
  }

  @RequirePermissions('approve_retur_supplier')
  @Post(':id/reject')
  async reject(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReasonDto,
  ) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat menolak retur supplier');
    }

    const retur = await this.prisma.returSupplier.findUnique({ where: { id } });
    if (!retur) throw new NotFoundException('Data retur supplier tidak ditemukan');
    if (retur.status !== ReturSupplierStatus.pending) {
      throw new BadRequestException('Retur ini sudah diproses');
    }

    return this.prisma.returSupplier.update({
      where: { id },
      data: {
        status: ReturSupplierStatus.rejected,
        rejectReason: dto.reason ?? null,
        approvedBy: req.user.id,
        approvedAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }

  @RequirePermissions('cancel_retur_supplier', 'approve_retur_supplier')
  @Post(':id/cancel')
  async cancel(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReasonDto,
  ) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat membatalkan retur supplier');
    }

    const retur = await this.prisma.returSupplier.findUnique({ where: { id } });
    if (!retur) throw new NotFoundException('Data retur supplier tidak ditemukan');
    if (retur.status !== ReturSupplierStatus.approved) {
      throw new BadRequestException('Hanya retur yang sudah disetujui yang dapat dibatalkan');
    }

    const qtyRestore =
      retur.kembaliBarang === KembaliBarang.ya
        ? Math.max(0, retur.jumlah - (retur.qtyKembali ?? 0))
        : retur.jumlah;

    return this.prisma.$transaction(async (tx) => {
      const barang = await tx.barang.findUnique({ where: { id: retur.barangId } });
      if (barang && qtyRestore > 0) {
        const stokAwal = barang.stok;
        const stokAkhir = stokAwal + qtyRestore;
        await tx.barang.update({
          where: { id: barang.id },
          data: { stok: stokAkhir, updatedAt: new Date() },
        });
        await tx.barangLog.create({
          data: {
            barangId: barang.id,
            aksi: 'batal_retur_supplier',
            keterangan: `Batal Retur Supplier #${retur.id} (+${qtyRestore})`,
            stokAwal,
            stokAkhir,
            userId: req.user.id,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });
      }

      return tx.returSupplier.update({
        where: { id },
        data: {
          status: ReturSupplierStatus.canceled,
          canceledBy: req.user.id,
          canceledAt: new Date(),
          cancelReason: dto.reason ?? null,
          updatedAt: new Date(),
        },
      });
    });
  }

  @RequirePermissions('delete_retur_supplier')
  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number) {
    const retur = await this.prisma.returSupplier.findUnique({ where: { id } });
    if (!retur) throw new NotFoundException('Data retur supplier tidak ditemukan');
    if (retur.status === ReturSupplierStatus.approved) {
      throw new BadRequestException('Retur yang sudah disetujui tidak dapat dihapus');
    }
    await this.prisma.returSupplier.delete({ where: { id } });
    return { deleted: true, id };
  }
}
