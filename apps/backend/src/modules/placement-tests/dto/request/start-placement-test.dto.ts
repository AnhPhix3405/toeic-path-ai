import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class StartPlacementTestDto {
  @ApiPropertyOptional({
    format: 'uuid',
    example: '33333333-3333-4333-8333-333333333331',
    description:
      'ID đề kiểm tra đầu vào cụ thể (UUID v4). Nếu bỏ trống, hệ thống chạy thuật toán Auto-Select 4 bước xác định.',
  })
  @IsOptional()
  @IsUUID('4', { message: 'examId phải là định dạng UUID v4 hợp lệ' })
  examId?: string;
}
