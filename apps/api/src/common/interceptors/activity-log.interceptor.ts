import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthUser } from '@erp/shared';
import type { Request, Response } from 'express';

@Injectable()
export class ActivityLogInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request & { user?: AuthUser }>();
    const res = http.getResponse<Response>();

    // Only log mutating requests or auth actions
    const method = req.method.toUpperCase();
    if (method === 'GET' && !req.path.includes('/auth/')) {
      return next.handle();
    }

    return next.handle().pipe(
      tap({
        next: () => {
          void this.saveLog(req, res.statusCode);
        },
        error: (err: { status?: number }) => {
          void this.saveLog(req, err?.status ?? 500);
        },
      }),
    );
  }

  private async saveLog(req: Request & { user?: AuthUser }, statusCode: number) {
    try {
      const username = req.user?.username ?? 'guest';
      const role = req.user?.roleName ?? 'guest';
      await this.prisma.activityLog.create({
        data: {
          username,
          role,
          action: `${req.method} ${req.originalUrl}`.slice(0, 255),
          method: req.method.slice(0, 10),
          ipAddress: req.ip ?? null,
          userAgent: req.headers['user-agent'] ?? null,
          statusCode,
        },
      });
    } catch {
      // Never fail main request due to activity log write error
    }
  }
}
