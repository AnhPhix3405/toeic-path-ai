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

export interface PartMediaPolicyInput {
  partNumber?: number | null;
  targetType: 'question' | 'questionGroup';
  existingImageCount?: number;
  existingAudioCount?: number;
}

export interface PartMediaPolicy {
  maxImage: number;
  maxAudio: number;
  remainingImage: number;
  remainingAudio: number;
  canUploadImage: boolean;
  canUploadAudio: boolean;
  canUploadAny: boolean;
  acceptType: 'audio' | 'image' | 'all' | 'none';
  disabledReason: string | null;
  summaryText: string;
}

export function getPartMediaPolicy({
  partNumber,
  targetType,
  existingImageCount = 0,
  existingAudioCount = 0,
}: PartMediaPolicyInput): PartMediaPolicy {
  if (!partNumber || !PART_MEDIA_LIMITS[partNumber]) {
    const disabledReason =
      targetType === 'questionGroup'
        ? 'Vui lòng thêm ít nhất 1 câu hỏi con (Part 3, 4, 6 hoặc 7) vào nhóm trước khi tải lên tài nguyên.'
        : 'Vui lòng chọn Part TOEIC cho câu hỏi trước khi tải lên tài nguyên.';
    return {
      maxImage: 0,
      maxAudio: 0,
      remainingImage: 0,
      remainingAudio: 0,
      canUploadImage: false,
      canUploadAudio: false,
      canUploadAny: false,
      acceptType: 'none',
      disabledReason,
      summaryText: disabledReason,
    };
  }

  const rule = PART_MEDIA_LIMITS[partNumber][targetType];
  const remainingImage = Math.max(0, rule.maxImage - existingImageCount);
  const remainingAudio = Math.max(0, rule.maxAudio - existingAudioCount);
  const canUploadImage = remainingImage > 0;
  const canUploadAudio = remainingAudio > 0;
  const canUploadAny = canUploadImage || canUploadAudio;

  let acceptType: 'audio' | 'image' | 'all' | 'none' = 'none';
  if (canUploadImage && canUploadAudio) {
    acceptType = 'all';
  } else if (canUploadImage) {
    acceptType = 'image';
  } else if (canUploadAudio) {
    acceptType = 'audio';
  }

  const partsText: string[] = [];
  if (rule.maxImage > 0) {
    partsText.push(`Ảnh: ${existingImageCount}/${rule.maxImage}`);
  }
  if (rule.maxAudio > 0) {
    partsText.push(`Audio: ${existingAudioCount}/${rule.maxAudio}`);
  }

  let disabledReason: string | null = null;
  if (rule.maxImage === 0 && rule.maxAudio === 0) {
    if (targetType === 'question' && [3, 4, 6, 7].includes(partNumber)) {
      disabledReason = `Câu hỏi con thuộc Part ${partNumber} không được phép tải lên ảnh hoặc audio. Vui lòng tải lên ở Nhóm câu hỏi.`;
    } else if (targetType === 'questionGroup') {
      disabledReason = `Nhóm câu hỏi Part ${partNumber} không cho phép tải lên ảnh hoặc audio.`;
    } else {
      disabledReason = `Part ${partNumber} không cho phép tải lên ảnh hoặc audio.`;
    }
  } else if (!canUploadAny) {
    disabledReason = `Đã đạt giới hạn tài nguyên tối đa cho Part ${partNumber} (${partsText.join(', ')}). Hãy xóa tệp cũ trước khi tải lên tệp mới.`;
  }

  const summaryText =
    partsText.length > 0
      ? `Quy định Part ${partNumber} (${targetType === 'questionGroup' ? 'Nhóm câu hỏi' : 'Câu hỏi'}): ${partsText.join(' • ')}.`
      : disabledReason ?? `Part ${partNumber} không cho phép tải lên tài nguyên.`;

  return {
    maxImage: rule.maxImage,
    maxAudio: rule.maxAudio,
    remainingImage,
    remainingAudio,
    canUploadImage,
    canUploadAudio,
    canUploadAny,
    acceptType,
    disabledReason,
    summaryText,
  };
}
