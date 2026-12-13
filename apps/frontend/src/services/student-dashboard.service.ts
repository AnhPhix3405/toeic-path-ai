import apiClient from "./api-client";
import { StudentDashboardResponse } from "@/types/student-dashboard";

function unwrap<T>(res: unknown): T {
  if (
    res &&
    typeof res === "object" &&
    "data" in res &&
    (res as { data: unknown }).data !== undefined &&
    !("goalProgress" in res)
  ) {
    return (res as { data: T }).data;
  }
  return res as T;
}

export const studentDashboardService = {
  async getStudentDashboard(): Promise<StudentDashboardResponse> {
    const res = await apiClient.get("/dashboard/student");
    return unwrap<StudentDashboardResponse>(res);
  },
};
