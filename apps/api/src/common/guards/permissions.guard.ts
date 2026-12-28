import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import type { AuthUser } from '@erp/shared';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    const user = request.user;
    if (!user) {
      return false;
    }

    if (user.roleName.toLowerCase() === 'admin' || user.roleName.toLowerCase() === 'superadmin') {
      return true;
    }

    const hasAny = required.some((perm) => user.permissions.includes(perm));
    if (!hasAny) {
      throw new ForbiddenException('Anda tidak memiliki izin untuk mengakses fitur ini');
    }
    return true;
  }
}
