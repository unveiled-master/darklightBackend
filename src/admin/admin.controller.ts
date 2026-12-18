import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Render,
  Req,
  UploadedFile,
  UseInterceptors,
  Res,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { timingSafeEqual } from 'node:crypto';
import type { Response, Request } from 'express';
import { RagService } from '../rag/rag.service';
import {
  adminSessionCookie,
  clearAdminSessionCookie,
  createAdminSessionToken,
} from './admin-session';

const MAX_FILE_SIZE_BYTES = (() => {
  const value = Number(process.env.MAX_FILE_SIZE_MB || 25);
  return Number.isFinite(value) && value > 0
    ? Math.floor(value * 1024 * 1024)
    : 25 * 1024 * 1024;
})();

const notices: Record<string, { type: string; text: string }> = {
  uploaded: { type: 'success', text: 'Your PDF was uploaded and indexed successfully.' },
  deleted: { type: 'success', text: 'The document was removed from the knowledge base.' },
  reindexed: { type: 'success', text: 'Reindexing completed.' },
  'upload-failed': { type: 'error', text: 'Upload failed. Check that the file is a valid PDF and try again.' },
  'delete-failed': { type: 'error', text: 'The document could not be deleted.' },
  'reindex-failed': { type: 'error', text: 'Reindexing failed. Check the service logs.' },
};

@Controller('admin')
export class AdminController {
  constructor(private readonly ragService: RagService) {}

  @Get('login')
  @Render('login')
  loginPage(@Query('error') error?: string) {
    return { error: error === 'invalid' ? 'Incorrect username or password.' : null };
  }

  @Post('login')
  login(
    @Body('username') username: string,
    @Body('password') password: string,
    @Res() response: Response,
    @Req() request: Request,
  ) {
    const expectedUsername = process.env.ADMIN_USERNAME;
    const expectedPassword = process.env.ADMIN_PASSWORD;
    if (!expectedUsername || !expectedPassword) {
      return response.status(503).send('Admin access is not configured on the server.');
    }

    const usernameMatches = this.safeEqual(username || '', expectedUsername);
    const passwordMatches = this.safeEqual(password || '', expectedPassword);
    if (!usernameMatches || !passwordMatches) {
      return response.redirect('/admin/login?error=invalid');
    }

    const secure = request.secure || request.headers['x-forwarded-proto'] === 'https';
    response.setHeader('Set-Cookie', adminSessionCookie(createAdminSessionToken(), secure));
    return response.redirect('/admin');
  }

  @Post('logout')
  logout(@Res() response: Response, @Req() request: Request) {
    const secure = request.secure || request.headers['x-forwarded-proto'] === 'https';
    response.setHeader('Set-Cookie', clearAdminSessionCookie(secure));
    return response.redirect('/admin/login');
  }

  @Get()
  @Render('dashboard')
  async dashboard(@Query('notice') notice?: string) {
    let documents: Array<Record<string, any>> = [];
    let databaseUnavailable = false;

    try {
      documents = await this.ragService.findAll();
    } catch {
      databaseUnavailable = true;
    }

    const readyDocuments = documents.filter((document) => document.status === 'READY').length;
    const totalChunks = documents.reduce(
      (total, document) => total + Number(document.chunkCount || 0),
      0,
    );

    return {
      pageTitle: 'Knowledge base',
      documents: documents.map((document) => ({
        ...document,
        statusClass: String(document.status || 'unknown').toLowerCase(),
        formattedDate: document.createdAt
          ? new Date(document.createdAt).toLocaleString('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })
          : '—',
        formattedSize: this.formatBytes(Number(document.fileSize || 0)),
      })),
      totalDocuments: documents.length,
      readyDocuments,
      totalChunks,
      databaseUnavailable,
      notice: notice && notices[notice] ? notices[notice] : null,
    };
  }

  @Post('documents/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
    }),
  )
  async upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Res() response: Response,
  ) {
    try {
      await this.ragService.ingest(file);
      return response.redirect('/admin?notice=uploaded');
    } catch {
      return response.redirect('/admin?notice=upload-failed');
    }
  }

  @Post('documents/:id/delete')
  async deleteDocument(@Param('id') id: string, @Res() response: Response) {
    try {
      await this.ragService.remove(id);
      return response.redirect('/admin?notice=deleted');
    } catch {
      return response.redirect('/admin?notice=delete-failed');
    }
  }

  @Post('reindex')
  async reindex(@Res() response: Response) {
    try {
      await this.ragService.reindex();
      return response.redirect('/admin?notice=reindexed');
    } catch {
      return response.redirect('/admin?notice=reindex-failed');
    }
  }

  private safeEqual(left: string, right: string): boolean {
    const a = Buffer.from(left);
    const b = Buffer.from(right);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  private formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}
