import React, { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CompetencyProfileView } from "@/features/competency/components/competency-profile-view";

function CompetencyFallback() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-44 w-full rounded-2xl" />
      <Skeleton className="h-72 w-full rounded-2xl" />
    </div>
  );
}

export default function CompetencyPage() {
  return (
    <Suspense fallback={<CompetencyFallback />}>
      <CompetencyProfileView />
    </Suspense>
  );
}
