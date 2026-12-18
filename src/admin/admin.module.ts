import { Module } from '@nestjs/common';
import { RagModule } from '../rag/rag.module';
import { AdminController } from './admin.controller';

@Module({
  imports: [RagModule],
  controllers: [AdminController],
})
export class AdminModule {}
