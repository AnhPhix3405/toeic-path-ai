"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { QueryClientContext } from "@tanstack/react-query";
import { Sparkles, LucideIcon } from "lucide-react";
import { getNavSectionsForRole } from "@/config/navigation";
import { useReviewQueue } from "@/hooks/use-question-reviews";
import { useAuthStore } from "@/stores/auth.store";
import { UserRole } from "@/types/navigation";
import { cn } from "@/lib/utils";

interface AppSidebarProps {
  role: UserRole;
  className?: string;
  onNavigate?: () => void;
}

function PendingReviewBadge() {
  const { data } = useReviewQueue({ page: 1, limit: 1 });
  const pendingCount = data?.total ?? 0;

  if (pendingCount <= 0) {
    return null;
  }

  return (
    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase bg-warning text-warning-foreground">
      {pendingCount > 99 ? "99+" : String(pendingCount)}
    </span>
  );
}

export function AppSidebar({ role, className, onNavigate }: AppSidebarProps) {
  const pathname = usePathname();
  const sections = getNavSectionsForRole(role);
  const queryClient = React.useContext(QueryClientContext);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const canShowReviewBadge =
    Boolean(queryClient) &&
    isAuthenticated &&
    (role === "teacher" || role === "admin");

  const roleTitle = {
    student: "Học viên",
    teacher: "Giảng viên",
    admin: "Quản trị viên",
    guest: "Khách",
  }[role];

  return (
    <aside
      className={cn(
        "flex h-full w-64 flex-col border-r border-border bg-card text-card-foreground",
        className
      )}
      aria-label="Sidebar Navigation"
    >
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between border-b border-border px-5">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 font-bold tracking-tight text-foreground transition-opacity hover:opacity-90"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-extrabold leading-tight">TOEIC Path AI</span>
            <span className="text-[10px] font-semibold text-primary uppercase tracking-wider">
              {roleTitle}
            </span>
          </div>
        </Link>
      </div>

      {/* Navigation Sections */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {sections.map((section, sIdx) => (
          <div key={section.title || sIdx} className="space-y-1">
            {section.title && (
              <h3 className="px-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {section.title}
              </h3>
            )}
            <div className="space-y-0.5 pt-1">
              {section.items.map((item) => {
                const isActive =
                  pathname === item.href ||
                  (item.href !== "/" && pathname.startsWith(item.href));
                const Icon: LucideIcon = item.icon;
                const isReviewQueueItem = item.href === "/content-reviews";

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "group flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-foreground/85 hover:bg-accent hover:text-foreground"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
                        )}
                      />
                      <span>{item.title}</span>
                    </div>

                    {isReviewQueueItem ? (
                      canShowReviewBadge ? <PendingReviewBadge /> : null
                    ) : (
                      item.badge && (
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                            item.badgeVariant === "primary" && "bg-primary text-primary-foreground",
                            item.badgeVariant === "warning" && "bg-warning text-warning-foreground",
                            (!item.badgeVariant || item.badgeVariant === "default") &&
                              "bg-muted text-muted-foreground"
                          )}
                        >
                          {item.badge}
                        </span>
                      )
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Footer Role / Mode Tag */}
      <div className="border-t border-border p-3">
        <div className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2 text-xs">
          <span className="text-muted-foreground">Không gian làm việc:</span>
          <span className="font-semibold text-foreground">{roleTitle}</span>
        </div>
      </div>
    </aside>
  );
}
