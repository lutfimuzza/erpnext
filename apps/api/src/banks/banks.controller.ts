import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { BankJenisKategori } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

class BankDto {
  @IsString()
  @IsNotEmpty()
  namaBank: string;

  @IsString()
  @IsNotEmpty()
  jenis: string;

  @IsString()
  @IsNotEmpty()
  noRekening: string;

  @IsString()
  @IsNotEmpty()
  atasNama: string;

  @IsBoolean()
  @IsOptional()
  status?: boolean;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  branchId?: number | null;
}

class BankJenisDto {
  @IsString()
  @IsNotEmpty()
  namaJenis: string;

  @IsEnum(BankJenisKategori)
  @IsOptional()
  kategori?: BankJenisKategori;

  @IsString()
  @IsOptional()
  deskripsi?: string;

  @IsString()
  @IsOptional()
  warnaBadge?: string;

  @IsBoolean()
  @IsOptional()
  status?: boolean;
}

@Controller('banks')
export class BanksController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  listBanks(@Query('branchId') branchId?: string) {
    return this.prisma.bank.findMany({
      where: branchId ? { OR: [{ branchId: Number(branchId) }, { branchId: null }] } : undefined,
      include: { branch: true },
      orderBy: [{ status: 'desc' }, { namaBank: 'asc' }],
    });
  }

  @Post()
  createBank(@Body() dto: BankDto) {
    return this.prisma.bank.create({
      data: {
        namaBank: dto.namaBank,
        jenis: dto.jenis,
        noRekening: dto.noRekening,
        atasNama: dto.atasNama,
        status: dto.status ?? true,
        branchId: dto.branchId ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      include: { branch: true },
    });
  }

  @Patch(':id')
  updateBank(@Param('id', ParseIntPipe) id: number, @Body() dto: BankDto) {
    return this.prisma.bank.update({
      where: { id },
      data: {
        namaBank: dto.namaBank,
        jenis: dto.jenis,
        noRekening: dto.noRekening,
        atasNama: dto.atasNama,
        status: dto.status ?? true,
        branchId: dto.branchId ?? null,
        updatedAt: new Date(),
      },
      include: { branch: true },
    });
  }

  @Patch(':id/toggle-status')
  async toggleBankStatus(@Param('id', ParseIntPipe) id: number) {
    const existing = await this.prisma.bank.findUniqueOrThrow({ where: { id } });
    return this.prisma.bank.update({
      where: { id },
      data: { status: !existing.status, updatedAt: new Date() },
    });
  }

  @Delete(':id')
  deleteBank(@Param('id', ParseIntPipe) id: number) {
    return this.prisma.bank.delete({ where: { id } });
  }

  // ==================== BANK JENIS ====================
  @Get('jenis')
  listBankJenis() {
    return this.prisma.bankJenis.findMany({
      orderBy: { id: 'asc' },
    });
  }

  @Post('jenis')
  createBankJenis(@Body() dto: BankJenisDto) {
    return this.prisma.bankJenis.create({
      data: {
        namaJenis: dto.namaJenis,
        kategori: dto.kategori ?? BankJenisKategori.bank,
        deskripsi: dto.deskripsi ?? null,
        warnaBadge: dto.warnaBadge ?? 'primary',
        status: dto.status ?? true,
      },
    });
  }

  @Patch('jenis/:id')
  updateBankJenis(@Param('id', ParseIntPipe) id: number, @Body() dto: BankJenisDto) {
    return this.prisma.bankJenis.update({
      where: { id },
      data: dto,
    });
  }

  @Delete('jenis/:id')
  deleteBankJenis(@Param('id', ParseIntPipe) id: number) {
    return this.prisma.bankJenis.delete({ where: { id } });
  }
}
