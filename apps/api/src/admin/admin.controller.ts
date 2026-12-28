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
  Query,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermissions } from '../common/decorators/permissions.decorator';

class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  username: string;

  @IsString()
  @IsNotEmpty()
  password: string;

  @IsInt()
  roleId: number;

  @IsInt()
  @IsOptional()
  branchId?: number | null;

  @IsBoolean()
  @IsOptional()
  active?: boolean;
}

class UpdateUserDto {
  @IsString()
  @IsOptional()
  username?: string;

  @IsString()
  @IsOptional()
  password?: string;

  @IsInt()
  @IsOptional()
  roleId?: number;

  @IsInt()
  @IsOptional()
  branchId?: number | null;

  @IsBoolean()
  @IsOptional()
  active?: boolean;
}

class RoleDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;
}

class PermissionDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  displayName: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  category?: string;
}

class SyncRolePermissionsDto {
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  permissionIds: number[];
}

@Controller('admin')
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== USERS ====================
  @RequirePermissions('view_users')
  @Get('users')
  async listUsers() {
    const users = await this.prisma.user.findMany({
      include: { role: true, branch: true },
      orderBy: { id: 'asc' },
    });
    return users.map(({ passwordHash: _, ...rest }) => rest);
  }

  @RequirePermissions('create_user')
  @Post('users')
  async createUser(@Body() dto: CreateUserDto) {
    const existing = await this.prisma.user.findUnique({ where: { username: dto.username } });
    if (existing) {
      throw new BadRequestException('Username sudah digunakan');
    }
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const created = await this.prisma.user.create({
      data: {
        username: dto.username,
        passwordHash,
        roleId: dto.roleId,
        branchId: dto.branchId ?? null,
        active: dto.active ?? true,
      },
      include: { role: true, branch: true },
    });
    const { passwordHash: _, ...safe } = created;
    return safe;
  }

  @RequirePermissions('edit_user')
  @Patch('users/:id')
  async updateUser(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserDto) {
    const data: Record<string, unknown> = {};
    if (dto.username !== undefined) data.username = dto.username;
    if (dto.password) data.passwordHash = await bcrypt.hash(dto.password, 10);
    if (dto.roleId !== undefined) data.roleId = dto.roleId;
    if (dto.branchId !== undefined) data.branchId = dto.branchId;
    if (dto.active !== undefined) data.active = dto.active;

    const updated = await this.prisma.user.update({
      where: { id },
      data,
      include: { role: true, branch: true },
    });
    const { passwordHash: _, ...safe } = updated;
    return safe;
  }

  @RequirePermissions('delete_user')
  @Delete('users/:id')
  deleteUser(@Param('id', ParseIntPipe) id: number) {
    return this.prisma.user.delete({ where: { id } });
  }

  // ==================== ROLES ====================
  @RequirePermissions('manage_roles')
  @Get('roles')
  listRoles() {
    return this.prisma.role.findMany({
      include: {
        _count: { select: { users: true, rolePermissions: true } },
        rolePermissions: { select: { permissionId: true } },
      },
      orderBy: { id: 'asc' },
    });
  }

  @RequirePermissions('manage_roles')
  @Post('roles')
  createRole(@Body() dto: RoleDto) {
    return this.prisma.role.create({ data: dto });
  }

  @RequirePermissions('manage_roles')
  @Patch('roles/:id')
  updateRole(@Param('id', ParseIntPipe) id: number, @Body() dto: RoleDto) {
    return this.prisma.role.update({ where: { id }, data: dto });
  }

  @RequirePermissions('manage_roles')
  @Delete('roles/:id')
  async deleteRole(@Param('id', ParseIntPipe) id: number) {
    const userCount = await this.prisma.user.count({ where: { roleId: id } });
    if (userCount > 0) {
      throw new BadRequestException('Role masih digunakan oleh user aktif');
    }
    return this.prisma.role.delete({ where: { id } });
  }

  @RequirePermissions('manage_roles')
  @Patch('roles/:id/permissions')
  async syncRolePermissions(
    @Param('id', ParseIntPipe) roleId: number,
    @Body() dto: SyncRolePermissionsDto,
  ) {
    const uniqueIds = Array.from(new Set(dto.permissionIds ?? []));
    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId } }),
      ...(uniqueIds.length > 0
        ? [
            this.prisma.rolePermission.createMany({
              data: uniqueIds.map((permissionId) => ({
                roleId,
                permissionId,
                createdAt: new Date(),
              })),
              skipDuplicates: true,
            }),
          ]
        : []),
    ]);
    return { roleId, count: uniqueIds.length, permissionIds: uniqueIds };
  }

  // ==================== PERMISSIONS ====================
  @RequirePermissions('manage_permissions')
  @Get('permissions')
  listPermissions() {
    return this.prisma.permission.findMany({
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  @RequirePermissions('manage_permissions')
  @Post('permissions')
  createPermission(@Body() dto: PermissionDto) {
    return this.prisma.permission.create({
      data: { ...dto, createdAt: new Date() },
    });
  }

  @RequirePermissions('manage_permissions')
  @Patch('permissions/:id')
  updatePermission(@Param('id', ParseIntPipe) id: number, @Body() dto: PermissionDto) {
    return this.prisma.permission.update({ where: { id }, data: dto });
  }

  @RequirePermissions('manage_permissions')
  @Delete('permissions/:id')
  deletePermission(@Param('id', ParseIntPipe) id: number) {
    return this.prisma.permission.delete({ where: { id } });
  }

  // ==================== ACTIVITY LOGS ====================
  @RequirePermissions('view_activity_logs', 'view_activity_log')
  @Get('activity-logs')
  async listActivityLogs(@Query('limit') limit = '50', @Query('search') search?: string) {
    const take = Math.min(Number(limit) || 50, 200);
    const logs = await this.prisma.activityLog.findMany({
      where: search?.trim()
        ? {
            OR: [
              { username: { contains: search.trim() } },
              { action: { contains: search.trim() } },
            ],
          }
        : undefined,
      orderBy: { createdAt: 'desc' },
      take,
    });
    return logs.map((l) => ({ ...l, id: l.id.toString() }));
  }
}
