export const MEDIA_LIMITS = {
  AUDIO: {
    MAX_SIZE_BYTES: 15 * 1024 * 1024, // 15 MB
    ALLOWED_MIME_TYPES: ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav'],
    ALLOWED_EXTENSIONS: ['.mp3', '.wav'],
  },
  EXAM_FULL_AUDIO: {
    MAX_SIZE_BYTES: Number(process.env.EXAM_FULL_AUDIO_MAX_SIZE_BYTES ?? 45 * 1024 * 1024), // 45 MB (dev default)
    ALLOWED_MIME_TYPES: ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav'],
    ALLOWED_EXTENSIONS: ['.mp3', '.wav'],
  },
  IMAGE: {
    MAX_SIZE_BYTES: 5 * 1024 * 1024, // 5 MB
    ALLOWED_MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp'],
    ALLOWED_EXTENSIONS: ['.jpg', '.jpeg', '.png', '.webp'],
  },
  BATCH: {
    MIN_ITEMS: 1,
    MAX_ITEMS: 10,
  },
  PRESIGNED_URL_TTL_SECONDS: 900, // 15 minutes
} as const;

export interface PartMediaLimitRule {
  question: { maxImage: number; maxAudio: number };
  questionGroup: { maxImage: number; maxAudio: number };
}

export const PART_MEDIA_LIMITS: Record<number, PartMediaLimitRule> = {
  1: {
    question: { maxImage: 1, maxAudio: 1 },
    questionGroup: { maxImage: 0, maxAudio: 0 },
  },
  2: {
    question: { maxImage: 0, maxAudio: 1 },
    questionGroup: { maxImage: 0, maxAudio: 0 },
  },
  3: {
    question: { maxImage: 0, maxAudio: 0 },
    questionGroup: { maxImage: 0, maxAudio: 1 },
  },
  4: {
    question: { maxImage: 0, maxAudio: 0 },
    questionGroup: { maxImage: 0, maxAudio: 1 },
  },
  5: {
    question: { maxImage: 0, maxAudio: 0 },
    questionGroup: { maxImage: 0, maxAudio: 0 },
  },
  6: {
    question: { maxImage: 0, maxAudio: 0 },
    questionGroup: { maxImage: 5, maxAudio: 0 },
  },
  7: {
    question: { maxImage: 0, maxAudio: 0 },
    questionGroup: { maxImage: 5, maxAudio: 0 },
  },
};
