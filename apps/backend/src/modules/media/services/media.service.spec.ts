import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { MediaService } from './media.service';
import { MediaResourceRepository } from '../repositories/media-resource.repository';
import { StorageService } from '../../storage/interfaces/storage-service.interface';
import { Question } from '../../questions/entities/question.entity';
import { QuestionGroup } from '../../question-groups/entities/question-group.entity';
import { MediaResource } from '../../questions/entities/media-resource.entity';
import { MediaResourceType } from '../../questions/enums/media-resource-type.enum';
import { QuestionStatus } from '../../questions/enums/question-status.enum';

describe('MediaService', () => {
  let service: MediaService;
  let mediaRepo: jest.Mocked<Partial<MediaResourceRepository>>;
  let storageService: jest.Mocked<Partial<StorageService>>;
  let questionRepo: jest.Mocked<Partial<Repository<Question>>>;
  let questionGroupRepo: jest.Mocked<Partial<Repository<QuestionGroup>>>;

  const userId = '10000000-0000-4000-8000-000000000001';
  const questionId = '20000000-0000-4000-8000-000000000001';
  const questionGroupId = '30000000-0000-4000-8000-000000000001';
  const mediaId = '40000000-0000-4000-8000-000000000001';

  beforeEach(() => {
    mediaRepo = {
      create: jest.fn((entity) => entity as MediaResource),
      save: jest.fn(
        async (entity) =>
          ({
            id: mediaId,
            createdAt: new Date('2026-10-02T10:00:00Z'),
            updatedAt: new Date('2026-10-02T10:00:00Z'),
            ...entity,
          }) as MediaResource,
      ),
      findActiveById: jest.fn(),
      findActiveByQuestionId: jest.fn().mockResolvedValue([]),
      findActiveByQuestionGroupId: jest.fn().mockResolvedValue([]),
      markAsDeleted: jest.fn(),
    };

    storageService = {
      createPresignedUploadUrl: jest.fn().mockResolvedValue({
        uploadUrl: 'https://storage.example.com/upload/sign/...',
        publicUrl: 'https://storage.example.com/public/media/...',
        storageKey: `questions/audio/${userId}/uuid.mp3`,
        expiresInSeconds: 900,
        httpMethod: 'PUT',
      }),
      getFileMetadata: jest.fn(),
      deleteFile: jest.fn(),
    };

    questionRepo = {
      findOneBy: jest.fn(),
      findOne: jest.fn().mockResolvedValue({
        id: questionId,
        status: QuestionStatus.DRAFT,
        questionGroupId: null,
        part: { partNumber: 1 },
      }),
      find: jest.fn().mockResolvedValue([]),
      count: jest.fn(),
    };

    questionGroupRepo = {
      findOneBy: jest.fn(),
    };

    service = new MediaService(
      mediaRepo as unknown as MediaResourceRepository,
      storageService as unknown as StorageService,
      questionRepo as unknown as Repository<Question>,
      questionGroupRepo as unknown as Repository<QuestionGroup>,
    );
  });

  describe('createPresignedUrl', () => {
    it('creates presigned upload URL for valid audio file (<= 15MB)', async () => {
      const result = await service.createPresignedUrl(userId, {
        fileName: 'part3_audio.mp3',
        resourceType: MediaResourceType.AUDIO,
        mimeType: 'audio/mpeg',
        fileSize: 10 * 1024 * 1024,
      });

      expect(storageService.createPresignedUploadUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          mimeType: 'audio/mpeg',
          fileSizeBytes: 10 * 1024 * 1024,
          expiresInSeconds: 900,
        }),
      );
      expect(result.uploadUrl).toBe('https://storage.example.com/upload/sign/...');
      expect(result.httpMethod).toBe('PUT');
    });

    it('creates presigned upload URL for valid image file (<= 5MB)', async () => {
      const result = await service.createPresignedUrl(userId, {
        fileName: 'part1_image.png',
        resourceType: MediaResourceType.IMAGE,
        mimeType: 'image/png',
        fileSize: 3 * 1024 * 1024,
      });

      expect(result.uploadUrl).toBeDefined();
    });

    it('throws BadRequestException when audio file size exceeds 15MB', async () => {
      await expect(
        service.createPresignedUrl(userId, {
          fileName: 'large_audio.mp3',
          resourceType: MediaResourceType.AUDIO,
          mimeType: 'audio/mpeg',
          fileSize: 16 * 1024 * 1024,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when image file size exceeds 5MB', async () => {
      await expect(
        service.createPresignedUrl(userId, {
          fileName: 'large_image.png',
          resourceType: MediaResourceType.IMAGE,
          mimeType: 'image/png',
          fileSize: 6 * 1024 * 1024,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when mimeType is unsupported', async () => {
      await expect(
        service.createPresignedUrl(userId, {
          fileName: 'video.mp4',
          resourceType: MediaResourceType.AUDIO,
          mimeType: 'video/mp4',
          fileSize: 1024 * 1024,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('createBatchPresignedUrls', () => {
    it('creates multiple presigned URLs (batch)', async () => {
      const result = await service.createBatchPresignedUrls(userId, {
        files: [
          {
            fileName: 'audio.mp3',
            resourceType: MediaResourceType.AUDIO,
            mimeType: 'audio/mpeg',
            fileSize: 1024 * 1024,
          },
          {
            fileName: 'image.jpg',
            resourceType: MediaResourceType.IMAGE,
            mimeType: 'image/jpeg',
            fileSize: 1024 * 1024,
          },
        ],
      });

      expect(result.results).toHaveLength(2);
    });

    it('throws BadRequestException when batch size is 0 or > 10', async () => {
      await expect(service.createBatchPresignedUrls(userId, { files: [] })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('confirmUpload', () => {
    it('throws BadRequestException when both questionId and questionGroupId are provided', async () => {
      await expect(
        service.confirmUpload(userId, {
          fileName: 'audio.mp3',
          fileUrl: 'https://storage.example.com/audio.mp3',
          storageKey: `questions/audio/${userId}/uuid.mp3`,
          resourceType: MediaResourceType.AUDIO,
          questionId,
          questionGroupId,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when storageKey does not belong to user', async () => {
      await expect(
        service.confirmUpload(userId, {
          fileName: 'audio.mp3',
          fileUrl: 'https://storage.example.com/audio.mp3',
          storageKey: `questions/audio/another-user-id/uuid.mp3`,
          resourceType: MediaResourceType.AUDIO,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when file is not found on Cloud Storage', async () => {
      storageService.getFileMetadata!.mockResolvedValue(null);

      await expect(
        service.confirmUpload(userId, {
          fileName: 'audio.mp3',
          fileUrl: 'https://storage.example.com/audio.mp3',
          storageKey: `questions/audio/${userId}/uuid.mp3`,
          resourceType: MediaResourceType.AUDIO,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when real storage file size exceeds quota', async () => {
      storageService.getFileMetadata!.mockResolvedValue({
        sizeBytes: 20 * 1024 * 1024, // 20 MB > 15MB
        mimeType: 'audio/mpeg',
      });

      await expect(
        service.confirmUpload(userId, {
          fileName: 'audio.mp3',
          fileUrl: 'https://storage.example.com/audio.mp3',
          storageKey: `questions/audio/${userId}/uuid.mp3`,
          resourceType: MediaResourceType.AUDIO,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when attached question is pending_review', async () => {
      storageService.getFileMetadata!.mockResolvedValue({
        sizeBytes: 1024 * 1024,
        mimeType: 'audio/mpeg',
      });
      questionRepo.findOneBy!.mockResolvedValue({
        id: questionId,
        status: QuestionStatus.PENDING_REVIEW,
      });

      await expect(
        service.confirmUpload(userId, {
          fileName: 'audio.mp3',
          fileUrl: 'https://storage.example.com/audio.mp3',
          storageKey: `questions/audio/${userId}/uuid.mp3`,
          resourceType: MediaResourceType.AUDIO,
          questionId,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when attached question is published', async () => {
      storageService.getFileMetadata!.mockResolvedValue({
        sizeBytes: 1024 * 1024,
        mimeType: 'audio/mpeg',
      });
      questionRepo.findOneBy!.mockResolvedValue({
        id: questionId,
        status: QuestionStatus.PUBLISHED,
      });

      await expect(
        service.confirmUpload(userId, {
          fileName: 'audio.mp3',
          fileUrl: 'https://storage.example.com/audio.mp3',
          storageKey: `questions/audio/${userId}/uuid.mp3`,
          resourceType: MediaResourceType.AUDIO,
          questionId,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('successfully confirms upload when attached question is draft', async () => {
      storageService.getFileMetadata!.mockResolvedValue({
        sizeBytes: 2 * 1024 * 1024,
        mimeType: 'audio/mpeg',
      });
      questionRepo.findOneBy!.mockResolvedValue({
        id: questionId,
        status: QuestionStatus.DRAFT,
      });

      const result = await service.confirmUpload(userId, {
        fileName: 'audio.mp3',
        fileUrl: 'https://storage.example.com/public/media/questions/audio/1.mp3',
        storageKey: `questions/audio/${userId}/uuid.mp3`,
        resourceType: MediaResourceType.AUDIO,
        questionId,
      });

      expect(result.id).toBe(mediaId);
      expect(result.fileName).toBe('audio.mp3');
      expect(result.fileSize).toBe(2 * 1024 * 1024);
      expect(result.questionId).toBe(questionId);
    });

    it('successfully confirms upload when attached question is revision_requested', async () => {
      storageService.getFileMetadata!.mockResolvedValue({
        sizeBytes: 1024 * 1024,
        mimeType: 'audio/mpeg',
      });
      questionRepo.findOneBy!.mockResolvedValue({
        id: questionId,
        status: QuestionStatus.REVISION_REQUESTED,
      });

      const result = await service.confirmUpload(userId, {
        fileName: 'audio.mp3',
        fileUrl: 'https://storage.example.com/public/media/questions/audio/1.mp3',
        storageKey: `questions/audio/${userId}/uuid.mp3`,
        resourceType: MediaResourceType.AUDIO,
        questionId,
      });

      expect(result.id).toBe(mediaId);
    });
  });

  describe('getMediaById', () => {
    it('returns media details when found', async () => {
      mediaRepo.findActiveById!.mockResolvedValue({
        id: mediaId,
        fileName: 'audio.mp3',
        fileUrl: 'https://storage.example.com/audio.mp3',
        resourceType: MediaResourceType.AUDIO,
        mimeType: 'audio/mpeg',
        fileSize: 1024,
        questionId: null,
        questionGroupId: null,
        createdBy: userId,
        createdAt: new Date('2026-10-02T10:00:00Z'),
        updatedAt: new Date('2026-10-02T10:00:00Z'),
      });

      const result = await service.getMediaById(mediaId);
      expect(result.id).toBe(mediaId);
    });

    it('throws NotFoundException when media is not found', async () => {
      mediaRepo.findActiveById!.mockResolvedValue(null);

      await expect(service.getMediaById(mediaId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateTarget', () => {
    it('throws BadRequestException when setting target to a published question', async () => {
      mediaRepo.findActiveById!.mockResolvedValue({
        id: mediaId,
        questionId: null,
        questionGroupId: null,
      });

      questionRepo.findOneBy!.mockResolvedValue({
        id: questionId,
        status: QuestionStatus.PUBLISHED,
      });

      await expect(service.updateTarget(mediaId, { questionId })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('successfully updates target to a draft question', async () => {
      mediaRepo.findActiveById!.mockResolvedValue({
        id: mediaId,
        fileName: 'image.png',
        fileUrl: 'https://storage.example.com/image.png',
        resourceType: MediaResourceType.IMAGE,
        mimeType: 'image/png',
        fileSize: 1024,
        questionId: null,
        questionGroupId: null,
        createdBy: userId,
        createdAt: new Date('2026-10-02T10:00:00Z'),
        updatedAt: new Date('2026-10-02T10:00:00Z'),
      });

      questionRepo.findOneBy!.mockResolvedValue({
        id: questionId,
        status: QuestionStatus.DRAFT,
      });

      const result = await service.updateTarget(mediaId, { questionId });
      expect(result.questionId).toBe(questionId);
    });
  });

  describe('deleteMedia', () => {
    it('throws NotFoundException when media is not found', async () => {
      mediaRepo.findActiveById!.mockResolvedValue(null);

      await expect(service.deleteMedia(mediaId)).rejects.toThrow(NotFoundException);
    });

    it('throws BadRequestException when trying to delete media on a pending_review question', async () => {
      mediaRepo.findActiveById!.mockResolvedValue({
        id: mediaId,
        questionId,
        questionGroupId: null,
      });

      questionRepo.findOneBy!.mockResolvedValue({
        id: questionId,
        status: QuestionStatus.PENDING_REVIEW,
      });

      await expect(service.deleteMedia(mediaId)).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when trying to delete media on a published question', async () => {
      mediaRepo.findActiveById!.mockResolvedValue({
        id: mediaId,
        questionId,
        questionGroupId: null,
      });

      questionRepo.findOneBy!.mockResolvedValue({
        id: questionId,
        status: QuestionStatus.PUBLISHED,
      });

      await expect(service.deleteMedia(mediaId)).rejects.toThrow(BadRequestException);
    });

    it('successfully soft deletes media attached to a draft question', async () => {
      mediaRepo.findActiveById!.mockResolvedValue({
        id: mediaId,
        questionId,
        questionGroupId: null,
      });

      questionRepo.findOneBy!.mockResolvedValue({
        id: questionId,
        status: QuestionStatus.DRAFT,
      });

      await service.deleteMedia(mediaId);
      expect(mediaRepo.markAsDeleted).toHaveBeenCalledWith(mediaId);
    });
  });

  describe('Part upload limit rules (upload-limit-rules.csv)', () => {
    const audioPayload = {
      fileName: 'clip.mp3',
      fileUrl: 'https://storage.example.com/clip.mp3',
      storageKey: `questions/audio/${userId}/clip.mp3`,
      resourceType: MediaResourceType.AUDIO,
    };
    const imagePayload = {
      fileName: 'pic.jpg',
      fileUrl: 'https://storage.example.com/pic.jpg',
      storageKey: `questions/image/${userId}/pic.jpg`,
      resourceType: MediaResourceType.IMAGE,
    };

    beforeEach(() => {
      storageService.getFileMetadata!.mockImplementation(async (key: string) => ({
        sizeBytes: 500 * 1024,
        mimeType: key.includes('/audio/') ? 'audio/mpeg' : 'image/jpeg',
      }));
      questionRepo.findOneBy!.mockResolvedValue({
        id: questionId,
        status: QuestionStatus.DRAFT,
      });
      questionGroupRepo.findOneBy!.mockResolvedValue({
        id: questionGroupId,
      });
      questionRepo.count!.mockResolvedValue(0);
    });

    it('Part 1: rejects 2nd image when 1 image already exists', async () => {
      questionRepo.findOne!.mockResolvedValue({
        id: questionId,
        questionGroupId: null,
        part: { partNumber: 1 },
      });
      mediaRepo.findActiveByQuestionId!.mockResolvedValue([
        { id: 'img-1', resourceType: MediaResourceType.IMAGE } as MediaResource,
      ]);

      await expect(service.confirmUpload(userId, { ...imagePayload, questionId })).rejects.toThrow(
        /Part 1 chỉ cho phép tối đa 1 tệp hình ảnh/,
      );
    });

    it('Part 2: rejects image upload and allows 1 audio upload', async () => {
      questionRepo.findOne!.mockResolvedValue({
        id: questionId,
        questionGroupId: null,
        part: { partNumber: 2 },
      });

      await expect(service.confirmUpload(userId, { ...imagePayload, questionId })).rejects.toThrow(
        /Part 2 không cho phép tải lên hình ảnh/,
      );

      const res = await service.confirmUpload(userId, { ...audioPayload, questionId });
      expect(res.resourceType).toBe(MediaResourceType.AUDIO);
    });

    it('Part 3/4: rejects media on child question, allows up to 3 images and 1 audio on group, rejects 4th image or 2nd audio', async () => {
      questionRepo.findOne!.mockResolvedValue({
        id: questionId,
        questionGroupId,
        part: { partNumber: 3 },
      });

      await expect(service.confirmUpload(userId, { ...audioPayload, questionId })).rejects.toThrow(
        /Câu hỏi con thuộc Part 3 không được phép tải lên audio/,
      );
      await expect(service.confirmUpload(userId, { ...imagePayload, questionId })).rejects.toThrow(
        /Câu hỏi con thuộc Part 3 không được phép tải lên hình ảnh/,
      );

      questionRepo.find!.mockResolvedValue([
        { id: questionId, questionGroupId, part: { partNumber: 4 } } as Question,
      ]);

      mediaRepo.findActiveByQuestionGroupId!.mockResolvedValue([
        { id: 'img-1', resourceType: MediaResourceType.IMAGE },
        { id: 'img-2', resourceType: MediaResourceType.IMAGE },
      ]);
      const thirdImg = await service.confirmUpload(userId, { ...imagePayload, questionGroupId });
      expect(thirdImg.resourceType).toBe(MediaResourceType.IMAGE);

      mediaRepo.findActiveByQuestionGroupId!.mockResolvedValue([
        { id: 'img-1', resourceType: MediaResourceType.IMAGE },
        { id: 'img-2', resourceType: MediaResourceType.IMAGE },
        { id: 'img-3', resourceType: MediaResourceType.IMAGE },
      ]);
      await expect(
        service.confirmUpload(userId, { ...imagePayload, questionGroupId }),
      ).rejects.toThrow(/Nhóm câu hỏi Part 4 chỉ cho phép tối đa 3 tệp hình ảnh/);

      mediaRepo.findActiveByQuestionGroupId!.mockResolvedValue([]);
      const okAudio = await service.confirmUpload(userId, { ...audioPayload, questionGroupId });
      expect(okAudio.questionGroupId).toBe(questionGroupId);

      mediaRepo.findActiveByQuestionGroupId!.mockResolvedValue([
        { id: 'aud-1', resourceType: MediaResourceType.AUDIO } as MediaResource,
      ]);
      await expect(
        service.confirmUpload(userId, { ...audioPayload, questionGroupId }),
      ).rejects.toThrow(/Nhóm câu hỏi Part 4 chỉ cho phép tối đa 1 tệp audio/);
    });

    it('Part 5: rejects both image and audio uploads', async () => {
      questionRepo.findOne!.mockResolvedValue({
        id: questionId,
        questionGroupId: null,
        part: { partNumber: 5 },
      });

      await expect(service.confirmUpload(userId, { ...imagePayload, questionId })).rejects.toThrow(
        /Part 5 không cho phép tải lên hình ảnh/,
      );
      await expect(service.confirmUpload(userId, { ...audioPayload, questionId })).rejects.toThrow(
        /Part 5 không cho phép tải lên audio/,
      );
    });

    it('Part 6/7: rejects child question image, allows up to 5 images on group, rejects 6th image and audio', async () => {
      questionRepo.findOne!.mockResolvedValue({
        id: questionId,
        questionGroupId,
        part: { partNumber: 6 },
      });

      await expect(service.confirmUpload(userId, { ...imagePayload, questionId })).rejects.toThrow(
        /Câu hỏi con thuộc Part 6 không được phép tải lên hình ảnh/,
      );

      questionRepo.find!.mockResolvedValue([
        { id: questionId, questionGroupId, part: { partNumber: 7 } } as Question,
      ]);

      await expect(
        service.confirmUpload(userId, { ...audioPayload, questionGroupId }),
      ).rejects.toThrow(/Nhóm câu hỏi Part 7 không cho phép tải lên audio/);

      mediaRepo.findActiveByQuestionGroupId!.mockResolvedValue(
        Array.from({ length: 4 }, (_, i) => ({
          id: `img-${i}`,
          resourceType: MediaResourceType.IMAGE,
        })),
      );
      const fifth = await service.confirmUpload(userId, { ...imagePayload, questionGroupId });
      expect(fifth.resourceType).toBe(MediaResourceType.IMAGE);

      mediaRepo.findActiveByQuestionGroupId!.mockResolvedValue(
        Array.from({ length: 5 }, (_, i) => ({
          id: `img-${i}`,
          resourceType: MediaResourceType.IMAGE,
        })),
      );
      await expect(
        service.confirmUpload(userId, { ...imagePayload, questionGroupId }),
      ).rejects.toThrow(/Nhóm câu hỏi Part 7 chỉ cho phép tối đa 5 tệp hình ảnh/);
    });

    it('Rejects upload to empty QuestionGroup without child questions yet', async () => {
      questionRepo.find!.mockResolvedValue([]);

      await expect(
        service.confirmUpload(userId, { ...audioPayload, questionGroupId }),
      ).rejects.toThrow(/Vui lòng thêm ít nhất 1 câu hỏi con/);
    });
  });
});
