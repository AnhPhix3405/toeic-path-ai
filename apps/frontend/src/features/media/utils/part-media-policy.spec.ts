import { describe, expect, it } from 'vitest';
import { getPartMediaPolicy } from './part-media-policy';

describe('getPartMediaPolicy (upload-limit-rules.csv)', () => {
  it('Part 1 question: max 1 image, max 1 audio, narrows acceptType as slots fill', () => {
    const empty = getPartMediaPolicy({ partNumber: 1, targetType: 'question' });
    expect(empty.acceptType).toBe('all');
    expect(empty.remainingImage).toBe(1);
    expect(empty.remainingAudio).toBe(1);
    expect(empty.canUploadAny).toBe(true);

    const hasImage = getPartMediaPolicy({
      partNumber: 1,
      targetType: 'question',
      existingImageCount: 1,
    });
    expect(hasImage.acceptType).toBe('audio');
    expect(hasImage.remainingImage).toBe(0);
    expect(hasImage.remainingAudio).toBe(1);

    const full = getPartMediaPolicy({
      partNumber: 1,
      targetType: 'question',
      existingImageCount: 1,
      existingAudioCount: 1,
    });
    expect(full.canUploadAny).toBe(false);
    expect(full.disabledReason).toContain('Đã đạt giới hạn');
  });

  it('Part 2 question: audio only (max 1), no image', () => {
    const p2 = getPartMediaPolicy({ partNumber: 2, targetType: 'question' });
    expect(p2.acceptType).toBe('audio');
    expect(p2.maxImage).toBe(0);
    expect(p2.maxAudio).toBe(1);
  });

  it('Part 3 & 4: disabled on child question, max 3 images and 1 audio on questionGroup', () => {
    const p3Child = getPartMediaPolicy({ partNumber: 3, targetType: 'question' });
    expect(p3Child.canUploadAny).toBe(false);
    expect(p3Child.disabledReason).toContain('Câu hỏi con thuộc Part 3');

    const p4Group = getPartMediaPolicy({ partNumber: 4, targetType: 'questionGroup' });
    expect(p4Group.acceptType).toBe('all');
    expect(p4Group.maxImage).toBe(3);
    expect(p4Group.maxAudio).toBe(1);

    const p3GroupFullImg = getPartMediaPolicy({
      partNumber: 3,
      targetType: 'questionGroup',
      existingImageCount: 3,
    });
    expect(p3GroupFullImg.acceptType).toBe('audio');
    expect(p3GroupFullImg.remainingImage).toBe(0);
    expect(p3GroupFullImg.remainingAudio).toBe(1);
  });

  it('Part 5: disabled for both image and audio', () => {
    const p5 = getPartMediaPolicy({ partNumber: 5, targetType: 'question' });
    expect(p5.canUploadAny).toBe(false);
    expect(p5.acceptType).toBe('none');
    expect(p5.disabledReason).toContain('Part 5 không cho phép');
  });

  it('Part 6 & 7: disabled on child question, max 5 images only on questionGroup', () => {
    const p6Child = getPartMediaPolicy({ partNumber: 6, targetType: 'question' });
    expect(p6Child.canUploadAny).toBe(false);
    expect(p6Child.disabledReason).toContain('Câu hỏi con thuộc Part 6');

    const p7Group = getPartMediaPolicy({
      partNumber: 7,
      targetType: 'questionGroup',
      existingImageCount: 3,
    });
    expect(p7Group.acceptType).toBe('image');
    expect(p7Group.maxAudio).toBe(0);
    expect(p7Group.remainingImage).toBe(2);
  });

  it('Empty questionGroup (no partNumber yet): disabled with guidance to add child question', () => {
    const emptyGroup = getPartMediaPolicy({
      partNumber: null,
      targetType: 'questionGroup',
    });
    expect(emptyGroup.canUploadAny).toBe(false);
    expect(emptyGroup.disabledReason).toContain('thêm ít nhất 1 câu hỏi con');
  });
});
