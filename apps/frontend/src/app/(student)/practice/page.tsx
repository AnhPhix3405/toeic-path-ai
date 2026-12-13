import React, { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AdaptivePracticeHub } from "@/features/adaptive-practice/components/adaptive-practice-hub";

function PracticeFallback() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-64 w-full rounded-2xl" />
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}

export default function PracticePage() {
  return (
    <Suspense fallback={<PracticeFallback />}>
      <AdaptivePracticeHub />
    </Suspense>
  );
}
