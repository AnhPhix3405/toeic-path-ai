import React from "react";
import { AdaptivePracticeRoom } from "@/features/adaptive-practice/components/adaptive-practice-room";

export default async function AdaptivePracticeSessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  return <AdaptivePracticeRoom sessionId={sessionId} />;
}
