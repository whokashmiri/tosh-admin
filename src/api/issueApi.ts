import { api } from "./client";

import type {
  SupervisorIssuesQuery,
  SupervisorIssuesResponse,
} from "../types/issue";

export async function getSupervisorIssues(query: SupervisorIssuesQuery = {}) {
  const response = await api.get<SupervisorIssuesResponse>(
    "/issues/supervisor",
    { params: query },
  );
  return response.data;
}
