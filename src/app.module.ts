import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { RagModule } from './rag/rag.module';
import { AdminModule } from './admin/admin.module';
import { AdminAccessGuard } from './admin/admin-access.guard';

@Controller('health')
class HealthController {
  @Get()
  check() {
    return {
      status: 'ok',
      service: 'darklight-backend',
      timestamp: new Date().toISOString(),
    };
  }
}

@Module({
  controllers: [HealthController],
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    RagModule,
    AdminModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: AdminAccessGuard,
    },
  ],
})
export class AppModule {}
