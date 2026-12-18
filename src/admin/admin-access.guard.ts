import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { isValidAdminSessionToken, readAdminSessionCookie } from './admin-session';

@Injectable()
export class AdminAccessGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const path = (request.path || '/').replace(/\/+$/, '') || '/';

    // The login form must remain public so an administrator can establish a session.
    if (path === '/admin/login') return true;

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

    const token = readAdminSessionCookie(request.headers.cookie);
    if (isValidAdminSessionToken(token)) return true;

    if (isAdminPage && request.method === 'GET') {
      response.redirect('/admin/login');
      return false;
    }
    throw new UnauthorizedException('A valid administrator session is required.');
  }
}
