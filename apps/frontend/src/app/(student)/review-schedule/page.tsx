import React, { Suspense } from "react";
import { ReviewScheduleView } from "@/features/review-schedule/components/review-schedule-view";

function ReviewScheduleFallback() {
  return (
    <div className="space-y-4">
      <div className="h-28 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800"
          />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
    </div>
  );
}

export default function ReviewSchedulePage() {
  return (
    <Suspense fallback={<ReviewScheduleFallback />}>
      <ReviewScheduleView />
    </Suspense>
  );
}
