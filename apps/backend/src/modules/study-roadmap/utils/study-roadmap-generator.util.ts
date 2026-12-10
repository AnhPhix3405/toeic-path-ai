import { LearningFocusMode } from '../../learning-goals/enums/learning-focus-mode.enum';
import { RoadmapItem } from '../entities/roadmap-item.entity';
import { RoadmapItemStatus } from '../enums/roadmap-item-status.enum';
import { RoadmapItemType } from '../enums/roadmap-item-type.enum';

export interface GenerateRoadmapPlanInput {
  totalWeeks: number;
  weeklyStudyDays: number;
  dailyStudyMinutes: number;
  focusMode: LearningFocusMode;
  weakPartNumbers: number[];
  weakSkillIds: string[];
}

export interface GeneratedRoadmapItemSpec {
  weekNumber: number;
  orderIndex: number;
  title: string;
  description: string;
  itemType: RoadmapItemType;
  targetPartNumbers: number[];
  targetSkillIds: string[];
  estimatedMinutes: number;
}

const ALL_PARTS = [1, 2, 3, 4, 5, 6, 7];
const LISTENING_PARTS = [1, 2, 3, 4];
const READING_PARTS = [5, 6, 7];
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function diffDateDays(startDateStr: string, endDateStr: string): number {
  const [sy, sm, sd] = startDateStr.split('-').map(Number);
  const [ey, em, ed] = endDateStr.split('-').map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  return Math.floor((endMs - startMs) / MS_PER_DAY);
}

/**
 * Standardized F6 formula:
 * activeItems = totalItems - skippedItems;
 * if activeItems <= 0 -> 100 (when totalItems > 0) else 0;
 * otherwise round2(completedItems / activeItems * 100).
 */
export function calculateCompletionPercentage(
  totalItems: number,
  completedItems: number,
  skippedItems: number,
): number {
  if (totalItems <= 0) {
    return 0;
  }
  const activeItems = totalItems - skippedItems;
  if (activeItems <= 0) {
    return 100;
  }
  const raw = Math.round((completedItems / activeItems) * 10000) / 100;
  return Math.min(100, Math.max(0, raw));
}

export function resolveDurationWeeks(
  requestedWeeks: number | undefined,
  targetExamDate: string | null,
  todayVN: string,
): number {
  if (requestedWeeks !== undefined) {
    return Math.min(24, Math.max(1, requestedWeeks));
  }
  if (targetExamDate) {
    const days = diffDateDays(todayVN, targetExamDate);
    const weeks = Math.ceil(days / 7);
    return Math.min(16, Math.max(2, weeks));
  }
  return 4;
}

export function computeCurrentWeekNumber(
  startDate: string,
  totalWeeks: number,
  todayVN: string,
): number {
  const elapsedDays = diffDateDays(startDate, todayVN);
  const week = Math.floor(elapsedDays / 7) + 1;
  return Math.min(totalWeeks, Math.max(1, week));
}

export function prioritizePartsForFocus(
  focusMode: LearningFocusMode,
  weakPartNumbers: number[],
): number[] {
  const focusParts =
    focusMode === LearningFocusMode.LISTENING
      ? LISTENING_PARTS
      : focusMode === LearningFocusMode.READING
        ? READING_PARTS
        : ALL_PARTS;

  const prioritized: number[] = [];
  for (const part of [...weakPartNumbers, ...focusParts, ...ALL_PARTS]) {
    if (part >= 1 && part <= 7 && !prioritized.includes(part)) {
      prioritized.push(part);
    }
  }
  return prioritized;
}

export function generateRoadmapItems(input: GenerateRoadmapPlanInput): GeneratedRoadmapItemSpec[] {
  const prioritizedParts = prioritizePartsForFocus(input.focusMode, input.weakPartNumbers);
  const itemsPerWeek = Math.min(7, Math.max(1, input.weeklyStudyDays));
  const estimatedMinutes = Math.min(360, Math.max(5, input.dailyStudyMinutes));
  const topSkills = input.weakSkillIds.slice(0, 3);
  const items: GeneratedRoadmapItemSpec[] = [];

  let practiceCursor = 0;

  for (let week = 1; week <= input.totalWeeks; week++) {
    const isFullTestWeek = week === input.totalWeeks || (input.totalWeeks >= 4 && week % 2 === 0);

    for (let slot = 1; slot <= itemsPerWeek; slot++) {
      // Last slot of week (when >= 2 days/week): full_test or mini_test
      if (itemsPerWeek >= 2 && slot === itemsPerWeek) {
        if (isFullTestWeek) {
          items.push({
            weekNumber: week,
            orderIndex: slot,
            title: `Tuần ${week}: Thi thử Full Test đánh giá tiến độ`,
            description:
              'Làm đề Full Test 200 câu để đo lại điểm TOEIC ước lượng và cập nhật hồ sơ năng lực.',
            itemType: RoadmapItemType.FULL_TEST,
            targetPartNumbers: [...ALL_PARTS],
            targetSkillIds: [],
            estimatedMinutes: Math.min(360, Math.max(estimatedMinutes, 120)),
          });
        } else {
          const miniParts = prioritizedParts.slice(0, 3);
          items.push({
            weekNumber: week,
            orderIndex: slot,
            title: `Tuần ${week}: Mini Test kiểm tra Part ${miniParts.join(', ')}`,
            description: 'Kiểm tra tổng hợp nhanh các Part trọng tâm trong tuần.',
            itemType: RoadmapItemType.MINI_TEST,
            targetPartNumbers: miniParts,
            targetSkillIds: topSkills,
            estimatedMinutes: Math.min(360, Math.max(estimatedMinutes, 30)),
          });
        }
        continue;
      }

      // Second-to-last slot (when >= 3 days/week): spaced repetition review
      if (itemsPerWeek >= 3 && slot === itemsPerWeek - 1) {
        const reviewParts = prioritizedParts.slice(0, 2);
        items.push({
          weekNumber: week,
          orderIndex: slot,
          title: `Tuần ${week}: Ôn tập ngắt quãng câu sai đến hạn`,
          description: 'Ôn lại các câu hỏi đến hạn trong lịch Leitner để củng cố trí nhớ dài hạn.',
          itemType: RoadmapItemType.REVIEW_SESSION,
          targetPartNumbers: reviewParts,
          targetSkillIds: topSkills,
          estimatedMinutes,
        });
        continue;
      }

      // Single-day final week fallback: full_test
      if (itemsPerWeek === 1 && week === input.totalWeeks) {
        items.push({
          weekNumber: week,
          orderIndex: slot,
          title: `Tuần ${week}: Thi thử Full Test tổng kết`,
          description: 'Đánh giá tổng thể trình độ sau giai đoạn ôn luyện.',
          itemType: RoadmapItemType.FULL_TEST,
          targetPartNumbers: [...ALL_PARTS],
          targetSkillIds: [],
          estimatedMinutes: Math.min(360, Math.max(estimatedMinutes, 120)),
        });
        continue;
      }

      // Core ~70% slots: adaptive_practice cycling through weakest parts
      const targetPart = prioritizedParts[practiceCursor % prioritizedParts.length];
      practiceCursor += 1;
      items.push({
        weekNumber: week,
        orderIndex: slot,
        title: `Luyện tập thích ứng Part ${targetPart}`,
        description: `Tập trung cải thiện độ chính xác và tốc độ xử lý câu hỏi Part ${targetPart}.`,
        itemType: RoadmapItemType.ADAPTIVE_PRACTICE,
        targetPartNumbers: [targetPart],
        targetSkillIds: topSkills,
        estimatedMinutes,
      });
    }
  }

  return items;
}

export function rebalancePendingItems(
  pendingItems: RoadmapItem[],
  prioritizedParts: number[],
  weakSkillIds: string[],
): RoadmapItem[] {
  const parts = prioritizedParts.length > 0 ? prioritizedParts : ALL_PARTS;
  const topSkills = weakSkillIds.slice(0, 3);
  const modified: RoadmapItem[] = [];
  let cursor = 0;

  for (const item of pendingItems) {
    if (item.status !== RoadmapItemStatus.PENDING) {
      continue;
    }

    if (item.itemType === RoadmapItemType.ADAPTIVE_PRACTICE) {
      const targetPart = parts[cursor % parts.length];
      cursor += 1;
      item.targetPartNumbers = [targetPart];
      item.targetSkillIds = topSkills;
      item.title = `Luyện tập thích ứng Part ${targetPart}`;
      item.description = `Tập trung cải thiện độ chính xác và tốc độ xử lý câu hỏi Part ${targetPart}.`;
      modified.push(item);
    } else if (item.itemType === RoadmapItemType.REVIEW_SESSION) {
      item.targetPartNumbers = parts.slice(0, 2);
      item.targetSkillIds = topSkills;
      modified.push(item);
    }
  }

  return modified;
}

export function buildWeekTheme(
  weekNumber: number,
  totalWeeks: number,
  items: Array<{ itemType: RoadmapItemType; targetPartNumbers: number[] }>,
): string {
  if (weekNumber === totalWeeks) {
    return `Tuần ${weekNumber}: Tổng ôn & Thi thử mục tiêu`;
  }
  const practiceParts: number[] = [];
  for (const item of items) {
    if (item.itemType === RoadmapItemType.ADAPTIVE_PRACTICE) {
      for (const p of item.targetPartNumbers) {
        if (!practiceParts.includes(p)) {
          practiceParts.push(p);
        }
      }
    }
  }
  if (practiceParts.length > 0) {
    return `Tuần ${weekNumber}: Trọng tâm Part ${practiceParts.slice(0, 3).join(', ')}`;
  }
  return `Tuần ${weekNumber}: Ôn luyện và củng cố kỹ năng`;
}
