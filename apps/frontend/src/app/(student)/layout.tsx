"use client";

import * as React from "react";
import { AppLayout } from "@/components/layout/app-layout";
import { PublicHeader } from "@/components/layout/public-header";
import { useAuthStore } from "@/stores/auth.store";
import { UserRole } from "@/types/navigation";

const emptySubscribe = () => () => {};

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const isClient = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);

  if (!isClient || !isAuthenticated || !user) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <PublicHeader />
        <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    );
  }

  const effectiveRole: UserRole =
    user.role === "teacher" || user.role === "admin" ? user.role : "student";

  return <AppLayout role={effectiveRole}>{children}</AppLayout>;
}
