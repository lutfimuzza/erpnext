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
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  AlasanReturKonsumen,
  Prisma,
  ReturnStatusBarang,
  ReturnStatusVerifikasi,
} from '@prisma/client';
import type { AuthUser } from '@erp/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermissions } from '../common/decorators/permissions.decorator';

class ReturnDetailItemDto {
  @Type(() => Number)
  @IsInt()
  barangId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  qtyReturn: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  hargaSatuan: number;

  @IsString()
  @IsOptional()
  keterangan?: string;

  @IsBoolean()
  @IsOptional()
  isExchange?: boolean;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  exchangeBarangId?: number | null;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @IsOptional()
  exchangeQty?: number;
}

class CreateReturnDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @IsString()
  @IsOptional()
  noRetur?: string;

  @IsString()
  @IsNotEmpty()
  tanggal: string;

  @IsString()
  @IsNotEmpty()
  customerName: string;

  @IsString()
  @IsOptional()
  customerPhone?: string;

  @IsEnum(AlasanReturKonsumen)
  alasanRetur: AlasanReturKonsumen;

  @IsString()
  @IsOptional()
  alasanLainnya?: string;

  @IsString()
  @IsOptional()
  catatan?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReturnDetailItemDto)
  details: ReturnDetailItemDto[];
}

class ApproveReturnDto {
  @IsEnum(ReturnStatusBarang)
  statusBarang: ReturnStatusBarang;

  @IsString()
  @IsOptional()
  catatan?: string;
}

class RejectReturnDto {
  @IsString()
  @IsOptional()
  catatan?: string;
}

function isAdminOrOwner(user?: AuthUser): boolean {
  const role = user?.roleName?.toLowerCase() ?? '';
  return role === 'admin' || role === 'owner' || role === 'superadmin';
}

function serializeDetail<T extends { hargaSatuan: Prisma.Decimal; subtotal: Prisma.Decimal }>(d: T) {
  return {
    ...d,
    hargaSatuan: Number(d.hargaSatuan),
    subtotal: Number(d.subtotal),
  };
}

@Controller('inventarisasi/return')
export class ReturKonsumenController {
  constructor(private readonly prisma: PrismaService) {}

  private async generateNoRetur(branchId: number): Promise<string> {
    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate(),
    ).padStart(2, '0')}`;
    const prefix = `RT-${ymd}-`;

    const last = await this.prisma.returnOrder.findFirst({
      where: { branchId, noRetur: { startsWith: prefix } },
      orderBy: { id: 'desc' },
      select: { noRetur: true },
    });

    let seq = 1;
    if (last) {
      const lastSeq = Number(last.noRetur.slice(-4));
      if (!Number.isNaN(lastSeq)) seq = lastSeq + 1;
    }

    return `${prefix}${String(seq).padStart(4, '0')}`;
  }

  @RequirePermissions('create_retur', 'view_retur')
  @Get('next-no-retur')
  async nextNoRetur(@Query('branchId') branchId = '1') {
    return { noRetur: await this.generateNoRetur(Number(branchId) || 1) };
  }

  @RequirePermissions('view_retur')
  @Get()
  async list(
    @Query('branchId') branchId?: string,
    @Query('status') status: 'all' | ReturnStatusVerifikasi = 'all',
    @Query('search') search?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));

    const where: Prisma.ReturnOrderWhereInput = {};
    if (branchId) where.branchId = Number(branchId);
    if (status !== 'all') where.statusVerifikasi = status;
    if (startDate || endDate) {
      where.tanggal = {
        ...(startDate ? { gte: new Date(startDate) } : {}),
        ...(endDate ? { lte: new Date(endDate) } : {}),
      };
    }
    if (search?.trim()) {
      const q = search.trim();
      where.OR = [
        { noRetur: { contains: q } },
        { customerName: { contains: q } },
        { customerPhone: { contains: q } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.returnOrder.findMany({
        where,
        include: {
          details: true,
        },
        orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      this.prisma.returnOrder.count({ where }),
    ]);

    return {
      data: rows.map((r) => ({
        ...r,
        totalNilai: r.details.reduce((acc, d) => acc + Number(d.subtotal), 0),
        totalQty: r.details.reduce((acc, d) => acc + d.qtyReturn, 0),
        detailsCount: r.details.length,
        details: undefined,
      })),
      meta: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    };
  }

  @RequirePermissions('view_retur')
  @Get(':id')
  async detail(@Param('id', ParseIntPipe) id: number) {
    const row = await this.prisma.returnOrder.findUnique({
      where: { id },
      include: {
        details: {
          include: {
            barang: { select: { id: true, sku: true, nama: true } },
            exchangeBarang: { select: { id: true, sku: true, nama: true } },
          },
        },
      },
    });
    if (!row) throw new NotFoundException('Retur konsumen tidak ditemukan');

    return {
      ...row,
      totalNilai: row.details.reduce((acc, d) => acc + Number(d.subtotal), 0),
      details: row.details.map(serializeDetail),
    };
  }

  @RequirePermissions('create_retur')
  @Post()
  async create(@Req() req: { user: AuthUser }, @Body() dto: CreateReturnDto) {
    if (!dto.details || dto.details.length === 0) {
      throw new BadRequestException('Minimal 1 barang retur harus ditambahkan');
    }

    const noRetur = dto.noRetur?.trim() || (await this.generateNoRetur(dto.branchId));
    const now = new Date();

    const created = await this.prisma.returnOrder.create({
      data: {
        branchId: dto.branchId,
        noRetur,
        tanggal: new Date(dto.tanggal),
        customerName: dto.customerName,
        customerPhone: dto.customerPhone ?? null,
        alasanRetur: dto.alasanRetur,
        alasanLainnya: dto.alasanLainnya ?? null,
        statusVerifikasi: ReturnStatusVerifikasi.pending,
        statusBarang: ReturnStatusBarang.pending,
        catatan: dto.catatan ?? null,
        createdBy: req.user.id,
        createdAt: now,
        updatedAt: now,
        details: {
          create: dto.details.map((d) => ({
            barangId: d.barangId,
            qtyReturn: d.qtyReturn,
            hargaSatuan: d.hargaSatuan,
            subtotal: d.hargaSatuan * d.qtyReturn,
            keterangan: d.keterangan ?? null,
            isExchange: d.isExchange ?? false,
            exchangeBarangId: d.exchangeBarangId ?? null,
            exchangeQty: d.exchangeQty ?? 0,
            createdAt: now,
          })),
        },
      },
      include: { details: true },
    });

    return { ...created, details: created.details.map(serializeDetail) };
  }

  @RequirePermissions('approve_retur')
  @Post(':id/approve')
  async approve(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ApproveReturnDto,
  ) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat memverifikasi retur');
    }

    return this.prisma.$transaction(async (tx) => {
      const ret = await tx.returnOrder.findUnique({
        where: { id },
        include: { details: true },
      });
      if (!ret) throw new NotFoundException('Retur konsumen tidak ditemukan');
      if (ret.statusVerifikasi !== ReturnStatusVerifikasi.pending) {
        throw new BadRequestException('Retur sudah diproses sebelumnya');
      }

      const now = new Date();
      for (const d of ret.details) {
        const barang = await tx.barang.findUnique({ where: { id: d.barangId } });
        if (!barang) continue;

        const stokAwal = barang.stok;
        let stokAkhir = stokAwal;
        let aksi = `return_${dto.statusBarang}`;

        if (dto.statusBarang === ReturnStatusBarang.dijual_kembali) {
          stokAkhir = stokAwal + d.qtyReturn;
          aksi = 'return_dijual_kembali';
          await tx.barang.update({
            where: { id: barang.id },
            data: { stok: stokAkhir, updatedAt: now },
          });
        } else if (dto.statusBarang === ReturnStatusBarang.ditukar && d.isExchange && d.exchangeBarangId) {
          stokAkhir = Math.max(0, stokAwal - d.qtyReturn);
          aksi = 'return_exchange_out';
          await tx.barang.update({
            where: { id: barang.id },
            data: { stok: stokAkhir, updatedAt: now },
          });

          const exBarang = await tx.barang.findUnique({ where: { id: d.exchangeBarangId } });
          if (exBarang) {
            const exAkhir = exBarang.stok + d.exchangeQty;
            await tx.barang.update({
              where: { id: exBarang.id },
              data: { stok: exAkhir, updatedAt: now },
            });
            await tx.barangLog.create({
              data: {
                barangId: exBarang.id,
                aksi: 'return_exchange_in',
                stokAwal: exBarang.stok,
                stokAkhir: exAkhir,
                userId: req.user.id,
                keterangan: `Penukaran return #${ret.noRetur} (+${d.exchangeQty})`,
                createdAt: now,
                updatedAt: now,
              },
            });
          }
        }

        await tx.barangLog.create({
          data: {
            barangId: barang.id,
            aksi,
            stokAwal,
            stokAkhir,
            userId: req.user.id,
            keterangan: `Return #${ret.noRetur} - ${d.keterangan ?? dto.statusBarang}`,
            createdAt: now,
            updatedAt: now,
          },
        });
      }

      return tx.returnOrder.update({
        where: { id },
        data: {
          statusVerifikasi: ReturnStatusVerifikasi.disetujui,
          statusBarang: dto.statusBarang,
          verifiedBy: `${req.user.username} (${req.user.roleName})`,
          verifiedAt: now,
          catatan: dto.catatan ?? ret.catatan,
          updatedAt: now,
        },
      });
    });
  }

  @RequirePermissions('approve_retur')
  @Post(':id/reject')
  async reject(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectReturnDto,
  ) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat menolak retur');
    }

    const ret = await this.prisma.returnOrder.findUnique({ where: { id } });
    if (!ret) throw new NotFoundException('Retur tidak ditemukan');
    if (ret.statusVerifikasi !== ReturnStatusVerifikasi.pending) {
      throw new BadRequestException('Retur sudah diproses');
    }

    return this.prisma.returnOrder.update({
      where: { id },
      data: {
        statusVerifikasi: ReturnStatusVerifikasi.ditolak,
        verifiedBy: `${req.user.username} (${req.user.roleName})`,
        verifiedAt: new Date(),
        catatan: dto.catatan ?? ret.catatan,
        updatedAt: new Date(),
      },
    });
  }

  @RequirePermissions('approve_retur')
  @Post(':id/cancel')
  async cancel(@Req() req: { user: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin/Owner yang dapat membatalkan retur');
    }

    return this.prisma.$transaction(async (tx) => {
      const ret = await tx.returnOrder.findUnique({
        where: { id },
        include: { details: true },
      });
      if (!ret) throw new NotFoundException('Retur tidak ditemukan');
      if (ret.statusVerifikasi !== ReturnStatusVerifikasi.disetujui) {
        throw new BadRequestException('Hanya retur yang sudah disetujui yang bisa dibatalkan');
      }

      const now = new Date();
      for (const d of ret.details) {
        const barang = await tx.barang.findUnique({ where: { id: d.barangId } });
        if (!barang) continue;

        if (ret.statusBarang === ReturnStatusBarang.dijual_kembali) {
          const stokAwal = barang.stok;
          const stokAkhir = Math.max(0, stokAwal - d.qtyReturn);
          await tx.barang.update({
            where: { id: barang.id },
            data: { stok: stokAkhir, updatedAt: now },
          });
          await tx.barangLog.create({
            data: {
              barangId: barang.id,
              aksi: 'batal_return',
              stokAwal,
              stokAkhir,
              userId: req.user.id,
              keterangan: `Batal Return #${ret.noRetur} (-${d.qtyReturn})`,
              createdAt: now,
              updatedAt: now,
            },
          });
        } else if (
          ret.statusBarang === ReturnStatusBarang.ditukar &&
          d.isExchange &&
          d.exchangeBarangId
        ) {
          const stokAkhir = barang.stok + d.qtyReturn;
          await tx.barang.update({
            where: { id: barang.id },
            data: { stok: stokAkhir, updatedAt: now },
          });
          const exBarang = await tx.barang.findUnique({ where: { id: d.exchangeBarangId } });
          if (exBarang) {
            await tx.barang.update({
              where: { id: exBarang.id },
              data: { stok: Math.max(0, exBarang.stok - d.exchangeQty), updatedAt: now },
            });
          }
        }
      }

      return tx.returnOrder.update({
        where: { id },
        data: {
          statusVerifikasi: ReturnStatusVerifikasi.pending,
          statusBarang: ReturnStatusBarang.pending,
          verifiedBy: null,
          verifiedAt: null,
          updatedAt: now,
        },
      });
    });
  }

  @RequirePermissions('delete_retur')
  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number) {
    const ret = await this.prisma.returnOrder.findUnique({ where: { id } });
    if (!ret) throw new NotFoundException('Retur tidak ditemukan');
    if (ret.statusVerifikasi === ReturnStatusVerifikasi.disetujui) {
      throw new BadRequestException('Batalkan verifikasi terlebih dahulu sebelum menghapus');
    }
    await this.prisma.returnOrder.delete({ where: { id } });
    return { deleted: true, id };
  }
}
