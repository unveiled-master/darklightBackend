import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  MaxFileSizeValidator,
  ParseFilePipe,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { RagService } from './rag.service';
import { QueryRagDto } from './dto/query-rag.dto';

const MAX_FILE_SIZE_BYTES = (() => {
  const value = Number(process.env.MAX_FILE_SIZE_MB || 25);
  return Number.isFinite(value) && value > 0 ? Math.floor(value * 1024 * 1024) : 25 * 1024 * 1024;
})();

@Controller('rag')
export class RagController {
  constructor(private readonly ragService: RagService) {}

  @Post('documents')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
    }),
  )
  ingest(
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: MAX_FILE_SIZE_BYTES })],
        fileIsRequired: false,
      }),
    )
    file?: Express.Multer.File,
  ) {
    return this.ragService.ingest(file);
  }

  @Get('documents')
  findAll() {
    return this.ragService.findAll();
  }

  @Get('documents/:id')
  findOne(@Param('id') id: string) {
    return this.ragService.findOne(id);
  }

  @Delete('documents/:id')
  remove(@Param('id') id: string) {
    return this.ragService.remove(id);
  }

  @Post('query')
  @HttpCode(HttpStatus.OK)
  query(@Body() dto: QueryRagDto) {
    return this.ragService.query(dto);
  }

  @Post('reindex')
  @HttpCode(HttpStatus.OK)
  reindex() {
    return this.ragService.reindex();
  }
}
