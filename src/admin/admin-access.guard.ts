import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

@Injectable()
export class AdminAccessGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const path = (request.path || '/').replace(/\/+$/, '') || '/';

    const isAdminPage = path === '/admin' || path.startsWith('/admin/');
    const isProtectedRagRoute =
      path === '/api/rag/documents' ||
      path.startsWith('/api/rag/documents/') ||
      path === '/api/rag/reindex';

    if (!isAdminPage && !isProtectedRagRoute) return true;

    const username = process.env.ADMIN_USERNAME;
    const password = process.env.ADMIN_PASSWORD;
    if (!username || !password) {
      throw new ServiceUnavailableException(
        'Private admin access is not configured. Set ADMIN_USERNAME and ADMIN_PASSWORD.',
      );
    }

    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
      const origin = request.headers.origin;
      if (origin) {
        try {
          const originHost = new URL(origin).host.toLowerCase();
          const requestHost = (request.headers.host || '').toLowerCase();
          if (!requestHost || originHost !== requestHost) {
            throw new UnauthorizedException('Cross-origin admin requests are not allowed.');
          }
        } catch (error) {
          if (error instanceof UnauthorizedException) throw error;
          throw new UnauthorizedException('Invalid request origin.');
        }
      }
    }

    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Basic ')) {
      throw this.unauthorized(request);
    }

    const credentials = Buffer.from(authorization.slice(6), 'base64').toString('utf8');
    const separator = credentials.indexOf(':');
    if (separator < 1) throw this.unauthorized(request);

    const suppliedUsername = credentials.slice(0, separator);
    const suppliedPassword = credentials.slice(separator + 1);
    if (
      !this.safeEqual(suppliedUsername, username) ||
      !this.safeEqual(suppliedPassword, password)
    ) {
      throw this.unauthorized(request);
    }

    return true;
  }

  private safeEqual(left: string, right: string): boolean {
    const a = Buffer.from(left);
    const b = Buffer.from(right);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  private unauthorized(request: Request): UnauthorizedException {
    request.res?.setHeader('WWW-Authenticate', 'Basic realm="Darklight Admin", charset="UTF-8"');
    return new UnauthorizedException('Admin credentials are required or invalid.');
  }
}
