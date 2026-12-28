import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermissions } from '../common/decorators/permissions.decorator';

class BranchDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  address?: string;
}

@Controller('branches')
export class BranchesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  findAll() {
    return this.prisma.branch.findMany({
      include: {
        _count: { select: { users: true, barang: true, banks: true } },
      },
      orderBy: { id: 'asc' },
    });
  }

  @RequirePermissions('manage_cabang')
  @Post()
  create(@Body() dto: BranchDto) {
    return this.prisma.branch.create({ data: dto });
  }

  @RequirePermissions('manage_cabang')
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: BranchDto) {
    return this.prisma.branch.update({ where: { id }, data: dto });
  }

  @RequirePermissions('manage_cabang')
  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number) {
    const [users, barang] = await Promise.all([
      this.prisma.user.count({ where: { branchId: id } }),
      this.prisma.barang.count({ where: { branchId: id } }),
    ]);
    if (users > 0 || barang > 0) {
      throw new BadRequestException('Cabang masih memiliki data user atau barang');
    }
    return this.prisma.branch.delete({ where: { id } });
  }
}
