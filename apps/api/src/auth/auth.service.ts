import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '@erp/shared';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  private async getRolePermissions(roleId: number): Promise<string[]> {
    try {
      const rows = await this.prisma.rolePermission.findMany({
        where: { roleId },
        include: { permission: true },
      });
      return rows.map((rp) => rp.permission.name);
    } catch (err) {
      this.logger.warn(
        `Tabel role_permissions/permissions belum tersedia di database (${err instanceof Error ? err.message : 'unknown'}). Fallback ke permissions kosong.`,
      );
      return [];
    }
  }

  async login(username: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { username },
      include: {
        role: true,
        branch: true,
      },
    });

    if (!user || !user.active) {
      throw new UnauthorizedException('Username atau password salah, atau akun tidak aktif');
    }

    const normalizedHash = user.passwordHash.replace(/^\$2y\$/, '$2a$');
    const isMatch = await bcrypt.compare(password, normalizedHash);
    if (!isMatch) {
      throw new UnauthorizedException('Username atau password salah');
    }

    const permissions = await this.getRolePermissions(user.roleId);
    const authUser: AuthUser = {
      id: user.id,
      username: user.username,
      roleId: user.roleId,
      roleName: user.role.name,
      branchId: user.branchId,
      branchName: user.branch?.name ?? null,
      active: user.active,
      permissions,
    };

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      username: user.username,
      roleId: user.roleId,
      branchId: user.branchId,
    });

    return { accessToken, user: authUser };
  }

  async getProfile(userId: number): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        role: true,
        branch: true,
      },
    });

    if (!user || !user.active) {
      throw new UnauthorizedException('Sesi tidak valid');
    }

    const permissions = await this.getRolePermissions(user.roleId);
    return {
      id: user.id,
      username: user.username,
      roleId: user.roleId,
      roleName: user.role.name,
      branchId: user.branchId,
      branchName: user.branch?.name ?? null,
      active: user.active,
      permissions,
    };
  }
}
