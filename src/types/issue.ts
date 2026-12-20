export type IssueCategory = "accident" | "fine" | "home" | "other";

export const ISSUE_CATEGORIES: IssueCategory[] = [
  "accident",
  "fine",
  "home",
  "other",
];

export interface IssueAttachment {
  url: string;
  publicId: string;
  resourceType: "image" | "video";
}

export interface IssueVoiceNote {
  url: string;
  publicId: string;
  /** Seconds */
  duration: number | null;
}

export interface IssueReporter {
  _id: string;
  name?: string;
  shortName?: string | null;
  iqamaId?: string;
  phone?: string | null;
  profilePicture?: { url: string | null } | null;
  role?: string;
}

export interface Issue {
  _id: string;
  reporter: string | IssueReporter;
  supervisor?: string | null;
  category: IssueCategory;
  description: string;
  attachments: IssueAttachment[];
  voiceNote?: IssueVoiceNote | null;
  createdAt: string;
  updatedAt: string;
}

export interface IssuePagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface SupervisorIssuesQuery {
  category?: IssueCategory;
  driverId?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface SupervisorIssuesResponse {
  success: boolean;
  issues: Issue[];
  pagination: IssuePagination;
}
