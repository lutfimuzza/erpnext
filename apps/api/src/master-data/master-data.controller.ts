import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';

class NamaDto {
  @IsString()
  @IsNotEmpty()
  nama: string;
}

class WarnaDto {
  @IsString()
  @IsNotEmpty()
  nama: string;

  @IsString()
  @IsOptional()
  kodeHex?: string;
}

class UkuranDto {
  @IsInt()
  jenisId: number;

  @IsString()
  @IsNotEmpty()
  nama: string;
}

class SupplierDto {
  @IsString()
  @IsNotEmpty()
  nama: string;

  @IsString()
  @IsOptional()
  alamat?: string;

  @IsString()
  @IsOptional()
  telepon?: string;

  @IsString()
  @IsOptional()
  email?: string;
}

@Controller('master-data')
export class MasterDataController {
  constructor(private readonly prisma: PrismaService) {}

  // Kategori
  @Get('kategori')
  listKategori() {
    return this.prisma.kategori.findMany({ orderBy: { nama: 'asc' } });
  }

  @Post('kategori')
  createKategori(@Body() dto: NamaDto) {
    return this.prisma.kategori.create({ data: { nama: dto.nama, createdAt: new Date() } });
  }

  @Patch('kategori/:id')
  updateKategori(@Param('id', ParseIntPipe) id: number, @Body() dto: NamaDto) {
    return this.prisma.kategori.update({ where: { id }, data: { nama: dto.nama, updatedAt: new Date() } });
  }

  @Delete('kategori/:id')
  deleteKategori(@Param('id', ParseIntPipe) id: number) {
    return this.prisma.kategori.delete({ where: { id } });
  }

  // Jenis
  @Get('jenis')
  listJenis() {
    return this.prisma.jenis.findMany({ orderBy: { nama: 'asc' } });
  }

  @Post('jenis')
  createJenis(@Body() dto: NamaDto) {
    return this.prisma.jenis.create({ data: { nama: dto.nama } });
  }

  @Patch('jenis/:id')
  updateJenis(@Param('id', ParseIntPipe) id: number, @Body() dto: NamaDto) {
    return this.prisma.jenis.update({ where: { id }, data: { nama: dto.nama } });
  }

  @Delete('jenis/:id')
  deleteJenis(@Param('id', ParseIntPipe) id: number) {
    return this.prisma.jenis.delete({ where: { id } });
  }

  // Warna
  @Get('warna')
  listWarna() {
    return this.prisma.warna.findMany({ orderBy: { nama: 'asc' } });
  }

  @Post('warna')
  createWarna(@Body() dto: WarnaDto) {
    return this.prisma.warna.create({ data: dto });
  }

  @Patch('warna/:id')
  updateWarna(@Param('id', ParseIntPipe) id: number, @Body() dto: WarnaDto) {
    return this.prisma.warna.update({ where: { id }, data: dto });
  }

  @Delete('warna/:id')
  deleteWarna(@Param('id', ParseIntPipe) id: number) {
    return this.prisma.warna.delete({ where: { id } });
  }

  // Ukuran
  @Get('ukuran')
  listUkuran(@Query('jenisId') jenisId?: string) {
    return this.prisma.ukuran.findMany({
      where: jenisId ? { jenisId: Number(jenisId) } : undefined,
      include: { jenis: true },
      orderBy: { nama: 'asc' },
    });
  }

  @Post('ukuran')
  createUkuran(@Body() dto: UkuranDto) {
    return this.prisma.ukuran.create({ data: dto, include: { jenis: true } });
  }

  @Patch('ukuran/:id')
  updateUkuran(@Param('id', ParseIntPipe) id: number, @Body() dto: UkuranDto) {
    return this.prisma.ukuran.update({ where: { id }, data: dto, include: { jenis: true } });
  }

  @Delete('ukuran/:id')
  deleteUkuran(@Param('id', ParseIntPipe) id: number) {
    return this.prisma.ukuran.delete({ where: { id } });
  }

  // Supplier
  @Get('supplier')
  listSupplier() {
    return this.prisma.supplier.findMany({ orderBy: { nama: 'asc' } });
  }

  @Post('supplier')
  createSupplier(@Body() dto: SupplierDto) {
    return this.prisma.supplier.create({ data: dto });
  }

  @Patch('supplier/:id')
  updateSupplier(@Param('id', ParseIntPipe) id: number, @Body() dto: SupplierDto) {
    return this.prisma.supplier.update({ where: { id }, data: dto });
  }

  @Delete('supplier/:id')
  deleteSupplier(@Param('id', ParseIntPipe) id: number) {
    return this.prisma.supplier.delete({ where: { id } });
  }
}
