import { DataSource } from 'typeorm';
import { ReviewScheduleMaintenanceService } from './review-schedule-maintenance.service';

describe('ReviewScheduleMaintenanceService', () => {
  it('runs a single bulk SQL UPDATE to suspend active schedules for non-published questions and skips overlapping runs', async () => {
    let release!: () => void;
    const gate = new Promise<[unknown[], number]>((resolve) => {
      release = () => resolve([[], 3]);
    });
    const mockDataSource = {
      query: jest.fn().mockReturnValueOnce(gate),
    };
    const service = new ReviewScheduleMaintenanceService(mockDataSource as unknown as DataSource);

    const run1 = service.suspendUnpublishedQuestions();
    const run2 = await service.suspendUnpublishedQuestions();
    expect(run2).toEqual({ suspendedCount: 0, skipped: true });
    expect(mockDataSource.query).toHaveBeenCalledTimes(1);

    release();
    const result1 = await run1;
    expect(result1).toEqual({ suspendedCount: 3, skipped: false });
  });
});
