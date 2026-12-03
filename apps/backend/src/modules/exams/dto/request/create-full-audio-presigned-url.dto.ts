import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';

export class CreateFullAudioPresignedUrlDto {
  @ApiProperty({
    description: 'Tên tệp âm thanh Full đề (.mp3 hoặc .wav)',
    example: 'ets-toeic-2026-test-01-full.mp3',
    maxLength: 255,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;

  @ApiProperty({
    description: 'MIME type của tệp âm thanh (audio/mpeg, audio/mp3, audio/wav, audio/x-wav)',
    example: 'audio/mpeg',
    maxLength: 100,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  mimeType!: string;

  @ApiProperty({
    description: 'Kích thước tệp tính bằng byte (giới hạn 45MB ở môi trường dev)',
    example: 38_000_000,
    minimum: 1,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  fileSize!: number;
}
