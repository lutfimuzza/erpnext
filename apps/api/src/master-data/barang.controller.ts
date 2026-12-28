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
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { JenisBarang, Prisma } from '@prisma/client';
import type { AuthUser } from '@erp/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermissions } from '../common/decorators/permissions.decorator';

class CreateBarangDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @IsEnum(JenisBarang)
  @IsOptional()
  jenisBarang?: JenisBarang;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  parentId?: number;

  @IsString()
  @IsOptional()
  msku?: string;

  @IsString()
  @IsOptional()
  sku?: string;

  @IsString()
  @IsNotEmpty()
  nama: string;

  @Type(() => Number)
  @IsInt()
  jenisId: number;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  supplierId?: number | null;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  warnaId?: number | null;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  ukuranId?: number | null;

  @IsString()
  @IsOptional()
  deskripsi?: string | null;

  @IsString()
  @IsOptional()
  skuSupplier?: string | null;

  @Type(() => Number)
  @IsNumber()
  hargaJual: number;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  hargaBeli?: number | null;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  stok?: number;

  @IsBoolean()
  @IsOptional()
  hidden?: boolean;

  @IsArray()
  @IsInt({ each: true })
  @IsOptional()
  kategoriIds?: number[];
}

class VariasiItemDto {
  @IsString()
  @IsNotEmpty()
  nama: string;

  @IsString()
  @IsOptional()
  sku?: string;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  warnaId?: number | null;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  ukuranId?: number | null;

  @Type(() => Number)
  @IsNumber()
  hargaJual: number;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  hargaBeli?: number | null;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  stok?: number;
}

class CreateMasterOrVariasiDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  parentId?: number;

  // Master fields (required when creating new master)
  @IsString()
  @IsOptional()
  nama?: string;

  @IsString()
  @IsOptional()
  msku?: string;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  jenisId?: number;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  supplierId?: number | null;

  @IsString()
  @IsOptional()
  skuSupplier?: string | null;

  @IsString()
  @IsOptional()
  deskripsi?: string | null;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  hargaJual?: number;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  hargaBeli?: number | null;

  @IsArray()
  @IsInt({ each: true })
  @IsOptional()
  kategoriIds?: number[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VariasiItemDto)
  variasi: VariasiItemDto[];
}

class UpdateBarangDto {
  @IsEnum(JenisBarang)
  @IsOptional()
  jenisBarang?: JenisBarang;

  @IsString()
  @IsOptional()
  msku?: string;

  @IsString()
  @IsOptional()
  sku?: string;

  @IsString()
  @IsOptional()
  nama?: string;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  jenisId?: number;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  supplierId?: number | null;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  warnaId?: number | null;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  ukuranId?: number | null;

  @IsString()
  @IsOptional()
  deskripsi?: string | null;

  @IsString()
  @IsOptional()
  skuSupplier?: string | null;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  hargaJual?: number;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  hargaBeli?: number | null;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  stok?: number;

  @IsBoolean()
  @IsOptional()
  hidden?: boolean;

  @IsArray()
  @IsInt({ each: true })
  @IsOptional()
  kategoriIds?: number[];
}

class BulkStockPreviewItemDto {
  @IsString()
  @IsNotEmpty()
  sku: string;

  @Type(() => Number)
  @IsInt()
  stokBaru: number;
}

class BulkStockPreviewDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BulkStockPreviewItemDto)
  items: BulkStockPreviewItemDto[];
}

class BulkStockApplyItemDto {
  @Type(() => Number)
  @IsInt()
  barangId: number;

  @Type(() => Number)
  @IsInt()
  stokBaru: number;
}

class BulkStockApplyDto {
  @Type(() => Number)
  @IsInt()
  branchId: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BulkStockApplyItemDto)
  items: BulkStockApplyItemDto[];
}

function isAdminOrOwner(user?: AuthUser): boolean {
  const role = user?.roleName?.toLowerCase() ?? '';
  return role === 'admin' || role === 'owner' || role === 'superadmin';
}

function serializeBarang<T extends { hargaBeli?: bigint | null; hargaJual?: Prisma.Decimal | number }>(
  item: T,
  canViewHargaBeli: boolean,
) {
  const { hargaBeli, hargaJual, ...rest } = item;
  return {
    ...rest,
    hargaJual: hargaJual !== undefined ? Number(hargaJual) : 0,
    ...(canViewHargaBeli
      ? { hargaBeli: hargaBeli !== null && hargaBeli !== undefined ? Number(hargaBeli) : null }
      : {}),
  };
}

function randomDigits10to11(): string {
  const is11 = Math.random() >= 0.5;
  const min = is11 ? 10_000_000_000 : 1_000_000_000;
  const max = is11 ? 99_999_999_999 : 9_999_999_999;
  return String(Math.floor(Math.random() * (max - min + 1)) + min);
}

@Controller('inventarisasi/barang')
export class BarangController {
  constructor(private readonly prisma: PrismaService) {}

  private async generateUniqueCode(
    branchId: number,
    baseMsku?: string,
    reserved: Set<string> = new Set(),
  ): Promise<string> {
    for (let attempt = 0; attempt < 50; attempt++) {
      const candidate = baseMsku
        ? String(Number(baseMsku) + Math.floor(Math.random() * 999) + 1)
        : randomDigits10to11();

      if (reserved.has(candidate)) continue;

      const exists = await this.prisma.barang.findFirst({
        where: {
          branchId,
          OR: [{ sku: candidate }, { msku: candidate }],
        },
        select: { id: true },
      });
      if (!exists) {
        reserved.add(candidate);
        return candidate;
      }
    }
    return String(Date.now());
  }

  @RequirePermissions('create_barang', 'view_barang')
  @Get('generate-codes')
  async generateCodes(
    @Query('branchId') branchId = '1',
    @Query('mode') mode: 'master' | 'single' | 'variasi' = 'single',
    @Query('msku') msku?: string,
    @Query('count') count = '1',
  ) {
    const bId = Number(branchId) || 1;
    const n = Math.min(30, Math.max(1, Number(count) || 1));
    const reserved = new Set<string>();

    if (mode === 'variasi') {
      if (!msku) {
        throw new BadRequestException('MSKU master diperlukan untuk generate SKU variasi');
      }
      const skus: string[] = [];
      for (let i = 0; i < n; i++) {
        skus.push(await this.generateUniqueCode(bId, msku, reserved));
      }
      return { msku, skus };
    }

    const code = await this.generateUniqueCode(bId, undefined, reserved);
    return { msku: code, sku: code };
  }

  @RequirePermissions('view_barang', 'create_barang')
  @Get('masters')
  async listMasters(@Query('branchId') branchId?: string, @Query('search') search?: string) {
    const where: Prisma.BarangWhereInput = {
      jenisBarang: JenisBarang.master,
      hidden: false,
      ...(branchId ? { branchId: Number(branchId) } : {}),
      ...(search?.trim()
        ? {
            OR: [
              { nama: { contains: search.trim() } },
              { sku: { contains: search.trim() } },
              { msku: { contains: search.trim() } },
            ],
          }
        : {}),
    };

    return this.prisma.barang.findMany({
      where,
      select: {
        id: true,
        nama: true,
        sku: true,
        msku: true,
        jenisId: true,
        supplierId: true,
        hargaJual: true,
        hargaBeli: true,
        jenis: { select: { id: true, nama: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
    }).then((rows) =>
      rows.map((r) => ({
        ...r,
        hargaJual: Number(r.hargaJual),
        hargaBeli: r.hargaBeli !== null ? Number(r.hargaBeli) : null,
      })),
    );
  }

  @RequirePermissions('view_barang')
  @Get()
  async list(
    @Req() req: { user?: AuthUser },
    @Query('branchId') branchId?: string,
    @Query('search') search?: string,
    @Query('jenisId') jenisId?: string,
    @Query('warnaId') warnaId?: string,
    @Query('ukuranId') ukuranId?: string,
    @Query('stokFilter') stokFilter: 'all' | 'gt0' | 'eq0' = 'all',
    @Query('statusFilter') statusFilter: 'active' | 'hidden' | 'all' = 'active',
    @Query('hargaBeliFilter') hargaBeliFilter: 'all' | 'empty' | 'has' = 'all',
    @Query('jenisBarangFilter') jenisBarangFilter: 'all' | 'master' | 'single' = 'all',
    @Query('sort') sort: 'newest' | 'oldest' = 'newest',
    @Query('showHidden') showHidden?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '25',
  ) {
    const canViewHargaBeli = isAdminOrOwner(req.user);
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));

    const effectiveStatus = showHidden === 'true' && statusFilter === 'active' ? 'all' : statusFilter;

    // Build item-level filter conditions
    const buildItemConditions = (): Prisma.BarangWhereInput[] => {
      const conds: Prisma.BarangWhereInput[] = [];
      if (effectiveStatus === 'active') conds.push({ hidden: false });
      else if (effectiveStatus === 'hidden') conds.push({ hidden: true });

      if (jenisId) conds.push({ jenisId: Number(jenisId) });
      if (warnaId) conds.push({ warnaId: Number(warnaId) });
      if (ukuranId) conds.push({ ukuranId: Number(ukuranId) });

      if (stokFilter === 'gt0') conds.push({ stok: { gt: 0 } });
      else if (stokFilter === 'eq0') conds.push({ stok: { lte: 0 } });

      if (canViewHargaBeli) {
        if (hargaBeliFilter === 'empty') {
          conds.push({ OR: [{ hargaBeli: null }, { hargaBeli: BigInt(0) }] });
        } else if (hargaBeliFilter === 'has') {
          conds.push({ hargaBeli: { gt: BigInt(0) } });
        }
      }

      if (search?.trim()) {
        const q = search.trim();
        conds.push({
          OR: [{ nama: { contains: q } }, { sku: { contains: q } }, { msku: { contains: q } }],
        });
      }
      return conds;
    };

    const itemConds = buildItemConditions();
    const variasiWhere: Prisma.BarangWhereInput =
      itemConds.length > 0 ? { AND: itemConds } : {};

    const topLevelTypeFilter: Prisma.BarangWhereInput =
      jenisBarangFilter === 'master'
        ? { jenisBarang: JenisBarang.master }
        : jenisBarangFilter === 'single'
          ? { jenisBarang: JenisBarang.single }
          : { OR: [{ jenisBarang: { in: [JenisBarang.master, JenisBarang.single] } }, { parentId: null }] };

    const where: Prisma.BarangWhereInput = {
      AND: [
        topLevelTypeFilter,
        ...(branchId ? [{ branchId: Number(branchId) }] : []),
        ...(itemConds.length > 0
          ? [
              {
                OR: [
                  { AND: itemConds },
                  { variasi: { some: variasiWhere } },
                ],
              },
            ]
          : []),
      ],
    };

    const orderDir: Prisma.SortOrder = sort === 'oldest' ? 'asc' : 'desc';

    const [rows, total] = await Promise.all([
      this.prisma.barang.findMany({
        where,
        include: {
          jenis: true,
          warna: true,
          ukuran: true,
          supplier: true,
          barangKategori: { include: { kategori: true } },
          variasi: {
            where: effectiveStatus === 'active' ? { hidden: false } : effectiveStatus === 'hidden' ? { hidden: true } : undefined,
            include: {
              jenis: true,
              warna: true,
              ukuran: true,
              supplier: true,
              barangKategori: { include: { kategori: true } },
            },
            orderBy: [{ createdAt: orderDir }, { id: orderDir }],
          },
        },
        orderBy: [{ createdAt: orderDir }, { id: orderDir }],
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      this.prisma.barang.count({ where }),
    ]);

    return {
      data: rows.map((row) => ({
        ...serializeBarang(row, canViewHargaBeli),
        variasi: row.variasi.map((v) => serializeBarang(v, canViewHargaBeli)),
      })),
      meta: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    };
  }

  @RequirePermissions('view_barang')
  @Get('summary')
  async summary(@Query('branchId') branchId?: string) {
    const where: Prisma.BarangWhereInput = branchId ? { branchId: Number(branchId) } : {};
    const [totalBarang, stokHabis, totalSupplier, totalKategori, totalBranches] = await Promise.all([
      this.prisma.barang.count({ where: { ...where, hidden: false } }),
      this.prisma.barang.count({ where: { ...where, hidden: false, stok: { lte: 0 } } }),
      this.prisma.supplier.count(),
      this.prisma.kategori.count(),
      this.prisma.branch.count(),
    ]);

    return {
      totalBarang,
      stokHabis,
      totalSupplier,
      totalKategori,
      totalBranches,
    };
  }

  @RequirePermissions('view_barang')
  @Get(':id/logs')
  async logs(@Param('id', ParseIntPipe) id: number) {
    const exists = await this.prisma.barang.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Barang tidak ditemukan');

    return this.prisma.barangLog.findMany({
      where: { barangId: id },
      include: { user: { select: { id: true, username: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
    });
  }

  @RequirePermissions('view_barang')
  @Get(':id')
  async detail(@Req() req: { user?: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    const canViewHargaBeli = isAdminOrOwner(req.user);
    const item = await this.prisma.barang.findUnique({
      where: { id },
      include: {
        branch: true,
        jenis: true,
        warna: true,
        ukuran: true,
        supplier: true,
        variasi: {
          include: { warna: true, ukuran: true },
        },
        barangKategori: { include: { kategori: true } },
      },
    });
    if (!item) {
      throw new NotFoundException('Barang tidak ditemukan');
    }
    return {
      ...serializeBarang(item, canViewHargaBeli),
      variasi: item.variasi.map((v) => serializeBarang(v, canViewHargaBeli)),
    };
  }

  @RequirePermissions('create_barang')
  @Post()
  async create(@Req() req: { user?: AuthUser }, @Body() dto: CreateBarangDto) {
    const canEditHargaBeli = isAdminOrOwner(req.user);
    const initialStok = 0;

    if (!dto.skuSupplier?.trim()) {
      throw new BadRequestException('SKU Supplier wajib diisi');
    }

    // Auto-generate SKU & MSKU if omitted; for master/single, msku = sku
    const jenisBarang = dto.jenisBarang ?? JenisBarang.single;
    const sku = dto.sku?.trim() || (await this.generateUniqueCode(dto.branchId));
    const msku =
      jenisBarang === JenisBarang.master || jenisBarang === JenisBarang.single
        ? sku
        : dto.msku?.trim() || sku;

    const created = await this.prisma.barang.create({
      data: {
        branchId: dto.branchId,
        jenisBarang,
        parentId: dto.parentId ?? null,
        msku,
        sku,
        nama: dto.nama,
        jenisId: dto.jenisId,
        supplierId: dto.supplierId ?? null,
        warnaId: dto.warnaId ?? null,
        ukuranId: dto.ukuranId ?? null,
        deskripsi: dto.deskripsi ?? null,
        skuSupplier: dto.skuSupplier ?? null,
        hargaJual: dto.hargaJual,
        hargaBeli:
          canEditHargaBeli && dto.hargaBeli !== undefined && dto.hargaBeli !== null
            ? BigInt(Math.round(dto.hargaBeli))
            : null,
        stok: initialStok,
        hidden: dto.hidden ?? false,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...(dto.kategoriIds?.length
          ? {
              barangKategori: {
                create: dto.kategoriIds.map((kategoriId) => ({
                  kategoriId,
                  createdAt: new Date(),
                })),
              },
            }
          : {}),
      },
      include: {
        jenis: true,
        warna: true,
        ukuran: true,
        supplier: true,
        barangKategori: { include: { kategori: true } },
      },
    });

    await this.prisma.barangLog.create({
      data: {
        barangId: created.id,
        aksi: 'tambah_barang',
        keterangan: `Barang "${created.nama}" dibuat (${created.sku})`,
        stokAwal: 0,
        stokAkhir: initialStok,
        userId: req.user?.id ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    return serializeBarang(created, canEditHargaBeli);
  }

  @RequirePermissions('create_barang')
  @Post('bulk-variasi')
  async createMasterOrBulkVariasi(
    @Req() req: { user?: AuthUser },
    @Body() dto: CreateMasterOrVariasiDto,
  ) {
    const canEditHargaBeli = isAdminOrOwner(req.user);
    if (!dto.variasi || dto.variasi.length === 0) {
      throw new BadRequestException('Minimal 1 variasi harus ditambahkan');
    }

    const reserved = new Set<string>();

    return this.prisma.$transaction(async (tx) => {
      let masterId: number;
      let masterMsku: string;
      let masterJenisId: number;
      let masterSupplierId: number | null;
      let masterSkuSupplier: string | null = null;
      let kategoriIds = dto.kategoriIds ?? [];

      if (dto.parentId) {
        const existingMaster = await tx.barang.findUnique({
          where: { id: dto.parentId },
          include: { barangKategori: true },
        });
        if (!existingMaster || existingMaster.jenisBarang !== JenisBarang.master) {
          throw new NotFoundException('Barang master tidak ditemukan');
        }
        masterId = existingMaster.id;
        masterMsku = existingMaster.msku;
        masterJenisId = existingMaster.jenisId;
        masterSupplierId = existingMaster.supplierId;
        masterSkuSupplier = existingMaster.skuSupplier;
        if (kategoriIds.length === 0) {
          kategoriIds = existingMaster.barangKategori.map((bk) => bk.kategoriId);
        }
      } else {
        if (!dto.nama || !dto.jenisId) {
          throw new BadRequestException('Nama dan Jenis wajib diisi untuk barang master');
        }
        if (!dto.skuSupplier?.trim()) {
          throw new BadRequestException('SKU Supplier wajib diisi untuk barang master');
        }
        const masterCode = dto.msku?.trim() || (await this.generateUniqueCode(dto.branchId, undefined, reserved));
        const master = await tx.barang.create({
          data: {
            branchId: dto.branchId,
            jenisBarang: JenisBarang.master,
            parentId: null,
            msku: masterCode,
            sku: masterCode,
            nama: dto.nama,
            jenisId: dto.jenisId,
            supplierId: dto.supplierId ?? null,
            skuSupplier: dto.skuSupplier ?? null,
            deskripsi: dto.deskripsi ?? null,
            hargaJual: 0,
            hargaBeli: BigInt(0),
            stok: 0,
            hidden: false,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...(kategoriIds.length > 0
              ? {
                  barangKategori: {
                    create: kategoriIds.map((kategoriId) => ({
                      kategoriId,
                      createdAt: new Date(),
                    })),
                  },
                }
              : {}),
          },
        });

        await tx.barangLog.create({
          data: {
            barangId: master.id,
            aksi: 'tambah_master',
            keterangan: `Barang master "${master.nama}" dibuat (${master.sku})`,
            stokAwal: 0,
            stokAkhir: 0,
            userId: req.user?.id ?? null,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });

        masterId = master.id;
        masterMsku = master.msku;
        masterJenisId = master.jenisId;
        masterSupplierId = master.supplierId;
        masterSkuSupplier = master.skuSupplier;
      }

      const createdVariasi = [];
      for (const v of dto.variasi) {
        const varSku = v.sku?.trim() || (await this.generateUniqueCode(dto.branchId, masterMsku, reserved));
        const varStok = 0;
        const createdVar = await tx.barang.create({
          data: {
            branchId: dto.branchId,
            jenisBarang: JenisBarang.variasi,
            parentId: masterId,
            msku: masterMsku,
            sku: varSku,
            nama: v.nama,
            jenisId: masterJenisId,
            supplierId: masterSupplierId,
            skuSupplier: masterSkuSupplier,
            warnaId: v.warnaId ?? null,
            ukuranId: v.ukuranId ?? null,
            hargaJual: v.hargaJual,
            hargaBeli:
              canEditHargaBeli && v.hargaBeli !== undefined && v.hargaBeli !== null
                ? BigInt(Math.round(v.hargaBeli))
                : null,
            stok: varStok,
            hidden: false,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...(kategoriIds.length > 0
              ? {
                  barangKategori: {
                    create: kategoriIds.map((kategoriId) => ({
                      kategoriId,
                      createdAt: new Date(),
                    })),
                  },
                }
              : {}),
          },
        });

        await tx.barangLog.create({
          data: {
            barangId: createdVar.id,
            aksi: 'tambah_variasi',
            keterangan: `Variasi "${createdVar.nama}" dibuat (${createdVar.sku})`,
            stokAwal: 0,
            stokAkhir: varStok,
            userId: req.user?.id ?? null,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });

        createdVariasi.push(serializeBarang(createdVar, canEditHargaBeli));
      }

      return { masterId, msku: masterMsku, variasi: createdVariasi };
    });
  }

  @RequirePermissions('edit_barang')
  @Patch(':id')
  async update(
    @Req() req: { user?: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateBarangDto,
  ) {
    const canEditHargaBeli = isAdminOrOwner(req.user);
    const existing = await this.prisma.barang.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Barang tidak ditemukan');

    const data: Prisma.BarangUncheckedUpdateInput = {
      updatedAt: new Date(),
    };
    if (dto.jenisBarang !== undefined) data.jenisBarang = dto.jenisBarang;
    if (dto.msku !== undefined) data.msku = dto.msku;
    if (dto.sku !== undefined) data.sku = dto.sku;
    if (dto.nama !== undefined) data.nama = dto.nama;
    if (dto.jenisId !== undefined) data.jenisId = dto.jenisId;
    if (dto.supplierId !== undefined) data.supplierId = dto.supplierId;
    if (dto.warnaId !== undefined) data.warnaId = dto.warnaId;
    if (dto.ukuranId !== undefined) data.ukuranId = dto.ukuranId;
    if (dto.deskripsi !== undefined) data.deskripsi = dto.deskripsi;
    if (dto.skuSupplier !== undefined) data.skuSupplier = dto.skuSupplier;
    if (dto.hargaJual !== undefined) data.hargaJual = dto.hargaJual;
    if (dto.hidden !== undefined) data.hidden = dto.hidden;
    if (canEditHargaBeli && dto.hargaBeli !== undefined) {
      data.hargaBeli = dto.hargaBeli !== null ? BigInt(Math.round(dto.hargaBeli)) : null;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.kategoriIds !== undefined) {
        await tx.barangKategori.deleteMany({ where: { barangId: id } });
        if (dto.kategoriIds.length > 0) {
          await tx.barangKategori.createMany({
            data: dto.kategoriIds.map((kategoriId) => ({
              barangId: id,
              kategoriId,
              createdAt: new Date(),
            })),
          });
        }
      }

      const row = await tx.barang.update({
        where: { id },
        data,
        include: {
          jenis: true,
          warna: true,
          ukuran: true,
          supplier: true,
          barangKategori: { include: { kategori: true } },
        },
      });

      await tx.barangLog.create({
        data: {
          barangId: id,
          aksi: 'edit_barang',
          keterangan: `Data barang "${row.nama}" diperbarui`,
          stokAwal: existing.stok,
          stokAkhir: row.stok,
          userId: req.user?.id ?? null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });

      return row;
    });

    return serializeBarang(updated, canEditHargaBeli);
  }

  @RequirePermissions('edit_barang')
  @Post('bulk-stock/preview')
  async previewBulkStock(@Body() dto: BulkStockPreviewDto) {
    const skuList = Array.from(new Set(dto.items.map((i) => i.sku.trim()).filter(Boolean)));
    const barangs =
      skuList.length > 0
        ? await this.prisma.barang.findMany({
            where: { branchId: dto.branchId, sku: { in: skuList } },
            select: { id: true, sku: true, nama: true, stok: true },
          })
        : [];
    const bySku = new Map(barangs.map((b) => [b.sku.trim().toLowerCase(), b]));

    const matched: {
      barangId: number;
      sku: string;
      nama: string;
      stokSaatIni: number;
      stokBaru: number;
    }[] = [];
    const notFoundSkus: string[] = [];

    for (const item of dto.items) {
      const code = item.sku.trim();
      if (!code) continue;
      const found = bySku.get(code.toLowerCase());
      if (!found) {
        notFoundSkus.push(code);
        continue;
      }
      matched.push({
        barangId: found.id,
        sku: found.sku,
        nama: found.nama,
        stokSaatIni: found.stok,
        stokBaru: Math.trunc(item.stokBaru),
      });
    }

    return { matched, notFoundSkus };
  }

  @RequirePermissions('edit_barang')
  @Post('bulk-stock/apply')
  async applyBulkStock(@Req() req: { user?: AuthUser }, @Body() dto: BulkStockApplyDto) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Tidak ada item untuk diupdate');
    }

    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      let updatedCount = 0;

      for (const item of dto.items) {
        const barang = await tx.barang.findFirst({
          where: { id: item.barangId, branchId: dto.branchId },
          select: { id: true, nama: true, stok: true },
        });
        if (!barang) continue;

        const stokAwal = barang.stok;
        const stokAkhir = Math.trunc(item.stokBaru);

        await tx.barang.update({
          where: { id: barang.id },
          data: { stok: stokAkhir, updatedAt: now },
        });

        await tx.barangLog.create({
          data: {
            barangId: barang.id,
            aksi: 'edit_barang',
            keterangan: `Update stok "${barang.nama}" (${stokAwal} → ${stokAkhir})`,
            stokAwal,
            stokAkhir,
            userId: req.user?.id ?? null,
            createdAt: now,
            updatedAt: now,
          },
        });

        updatedCount += 1;
      }

      return { updatedCount };
    });
  }

  @RequirePermissions('edit_barang')
  @Patch(':id/toggle-hidden')
  async toggleHidden(@Req() req: { user?: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    const canViewHargaBeli = isAdminOrOwner(req.user);
    const existing = await this.prisma.barang.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Barang tidak ditemukan');
    const updated = await this.prisma.barang.update({
      where: { id },
      data: { hidden: !existing.hidden, updatedAt: new Date() },
    });
    return serializeBarang(updated, canViewHargaBeli);
  }

  @RequirePermissions('delete_barang')
  @Delete(':id')
  async remove(@Req() req: { user?: AuthUser }, @Param('id', ParseIntPipe) id: number) {
    if (!isAdminOrOwner(req.user)) {
      throw new ForbiddenException('Hanya Admin dan Owner yang dapat menghapus barang');
    }
    const existing = await this.prisma.barang.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Barang tidak ditemukan');

    await this.prisma.barang.delete({ where: { id } });
    return { deleted: true, id };
  }
}
