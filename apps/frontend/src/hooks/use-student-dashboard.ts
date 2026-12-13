import { useQuery } from "@tanstack/react-query";
import { studentDashboardService } from "@/services/student-dashboard.service";

export const studentDashboardKeys = {
  all: ["student-dashboard"] as const,
  me: () => [...studentDashboardKeys.all, "me"] as const,
};

export function useStudentDashboard() {
  return useQuery({
    queryKey: studentDashboardKeys.me(),
    queryFn: () => studentDashboardService.getStudentDashboard(),
    staleTime: 20_000,
  });
}
