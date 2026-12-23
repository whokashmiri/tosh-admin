import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  CarFront,
  ChevronLeft,
  ChevronRight,
  CircleEllipsis,
  House,
  Play,
  Receipt,
  RefreshCw,
  TriangleAlert,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";

import { getMyDrivers } from "../api/driverApi";
import { getSupervisorIssues } from "../api/issueApi";
import { DashboardHeader } from "../components/dashboard/DashboardHeader";
import { DashboardSidebar } from "../components/dashboard/DashboardSidebar";
import { useLanguage } from "../context/LanguageContext";
import type { Driver } from "../types/driver";
import {
  ISSUE_CATEGORIES,
  type Issue,
  type IssueAttachment,
  type IssueCategory,
  type IssuePagination,
} from "../types/issue";
import { formatDateTime } from "../utils/date";
import { getErrorMessage } from "../utils/errors";

const PAGE_SIZE = 12;

const EMPTY_PAGINATION: IssuePagination = {
  page: 1,
  limit: PAGE_SIZE,
  total: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

const CATEGORY_META: Record<
  IssueCategory,
  { icon: LucideIcon; className: string }
> = {
  accident: { icon: CarFront, className: "bg-[#FDECEC] text-[#B91C1C]" },
  fine: { icon: Receipt, className: "bg-[#FEF3E2] text-[#B45309]" },
  home: { icon: House, className: "bg-[#E8EFFD] text-[#1D4ED8]" },
  other: { icon: CircleEllipsis, className: "bg-[#E6F0F0] text-[#2C666E]" },
};

type CategoryFilter = IssueCategory | "all";

export default function IssuesPage() {
  const { t } = useTranslation();
  const { language } = useLanguage();

  const [issues, setIssues] = useState<Issue[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [driverId, setDriverId] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<IssuePagination>(EMPTY_PAGINATION);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<IssueAttachment | null>(null);

  const categoryLabel = (value: IssueCategory) =>
    t(`issues.${value}`, value.charAt(0).toUpperCase() + value.slice(1));

  const loadIssues = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const data = await getSupervisorIssues({
        page,
        limit: PAGE_SIZE,
        ...(category !== "all" ? { category } : {}),
        ...(driverId ? { driverId } : {}),
      });

      setIssues(data.issues);
      setPagination(data.pagination);
    } catch (err) {
      setError(
        getErrorMessage(err, t("issues.loadFailed", "Unable to load issues")),
      );
    } finally {
      setLoading(false);
    }
  }, [page, category, driverId, t]);

  useEffect(() => {
    void loadIssues();
  }, [loadIssues]);

  useEffect(() => {
    getMyDrivers()
      .then((data) => setDrivers(data.drivers))
      .catch(() => setDrivers([]));
  }, []);

  const changeCategory = (value: CategoryFilter) => {
    setCategory(value);
    setPage(1);
  };

  const filters: CategoryFilter[] = ["all", ...ISSUE_CATEGORIES];

  return (
    <div className="min-h-screen bg-[#F4F6F6]">
      <DashboardSidebar />

      <div className="lg:pl-64">
        <DashboardHeader />

        <main className="mx-auto max-w-full lg:p-3 ">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-4">
            <div className=" grid-rows-2 gap-4 ">
              <h1 className="text-2xl font-black text-[#07393C]">
                {t("issues.title", "Issues")}
              </h1>

              <p className=" text-sm text-[#667577]">
                {t(
                  "issues.supervisorSubtitle",
                  "Issues reported by your drivers",
                )}
                {!loading && ` - ${pagination.total}`}
              </p>
            </div>

            {/* Filters */}
            <section className="flex flex-1 flex-wrap items-center gap-2 rounded-xl border border-[#D6DEDE] bg-white px-3 py-2 shadow-sm lg:max-w-3xl">
              <div className="flex flex-1 flex-wrap gap-1.5">
                {filters.map((item) => {
                  const active = category === item;

                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => changeCategory(item)}
                      className={[
                        "rounded-full border px-3 py-1 text-[11px] font-bold transition",
                        active
                          ? "border-[#07393C] bg-[#07393C] text-white"
                          : "border-[#D6DEDE] bg-white text-[#2C666E] hover:bg-[#F0EDEE]",
                      ].join(" ")}
                    >
                      {item === "all"
                        ? t("issues.all", "All")
                        : categoryLabel(item)}
                    </button>
                  );
                })}
              </div>

              <select
                value={driverId}
                onChange={(event) => {
                  setDriverId(event.target.value);
                  setPage(1);
                }}
                className="h-8 rounded-lg border border-[#D6DEDE] bg-white px-2 text-xs text-[#07393C] outline-none focus:border-[#2C666E]"
              >
                <option value="">{t("issues.allDrivers", "All drivers")}</option>

                {drivers.map((driver) => {
                  const id = driver._id ?? driver.id;

                  return id ? (
                    <option key={id} value={id}>
                      {driver.name}
                    </option>
                  ) : null;
                })}
              </select>
            </section>

            <button
              type="button"
              onClick={() => void loadIssues()}
              disabled={loading}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#D6DEDE] bg-white px-4 text-sm font-bold text-[#07393C] transition hover:bg-[#F0EDEE] disabled:opacity-60"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              {t("issues.refresh", "Refresh")}
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-[#F5C2C2] bg-[#FDECEC] px-4 py-3 text-sm font-semibold text-[#B91C1C]">
              {error}
            </div>
          )}

          {loading && issues.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#667577]">
              {t("common.loading", "Loading...")}
            </div>
          ) : issues.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[#D6DEDE] bg-white py-16 text-sm text-[#667577]">
              <TriangleAlert size={22} className="text-[#2C666E]" />
              {t("issues.supervisorEmpty", "No issues reported.")}
            </div>
          ) : (
            <section className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {issues.map((issue) => (
                <IssueCardWeb
                  key={issue._id}
                  issue={issue}
                  label={categoryLabel(issue.category)}
                  dateLabel={formatDateTime(issue.createdAt, language)}
                  onPreview={setPreview}
                />
              ))}
            </section>
          )}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={!pagination.hasPreviousPage || loading}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D6DEDE] bg-white text-[#07393C] disabled:opacity-40"
              >
                <ChevronLeft size={16} className="rtl:rotate-180" />
              </button>

              <span className="text-sm font-bold text-[#07393C]">
                {pagination.page} / {pagination.totalPages}
              </span>

              <button
                type="button"
                disabled={!pagination.hasNextPage || loading}
                onClick={() => setPage((value) => value + 1)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D6DEDE] bg-white text-[#07393C] disabled:opacity-40"
              >
                <ChevronRight size={16} className="rtl:rotate-180" />
              </button>
            </div>
          )}
        </main>
      </div>

      {preview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setPreview(null)}
        >
          <button
            type="button"
            onClick={() => setPreview(null)}
            className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#07393C]"
            aria-label="Close"
          >
            <X size={18} />
          </button>

          <div onClick={(event) => event.stopPropagation()}>
            {preview.resourceType === "video" ? (
              <video
                src={preview.url}
                controls
                autoPlay
                className="max-h-[85vh] max-w-[90vw] rounded-xl"
              />
            ) : (
              <img
                src={preview.url}
                alt=""
                className="max-h-[85vh] max-w-[90vw] rounded-xl object-contain"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function IssueCardWeb({
  issue,
  label,
  dateLabel,
  onPreview,
}: {
  issue: Issue;
  label: string;
  dateLabel: string;
  onPreview: (attachment: IssueAttachment) => void;
}) {
  const { t } = useTranslation();
  const meta = CATEGORY_META[issue.category] ?? CATEGORY_META.other;
  const Icon = meta.icon;
  const driver = typeof issue.reporter === "object" ? issue.reporter : null;

  return (
    <article className="flex flex-col gap-2 rounded-2xl border border-[#D6DEDE] bg-white p-4 shadow-sm">
      {/* Driver, issue status, and date stay aligned in one header row */}
      <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {driver?.profilePicture?.url ? (
            <img
              src={driver.profilePicture.url}
              alt=""
              className="h-9 w-9 shrink-0 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F0EDEE] text-[#07393C]">
              <UserRound size={16} />
            </div>
          )}

          <div className="min-w-0">
            <div className="truncate text-sm font-extrabold text-[#0A090C]">
              {driver?.name ?? "-"}
            </div>

            {driver?.iqamaId && (
              <div className="truncate text-xs text-[#667577]">
                {driver.iqamaId}
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-extrabold ${meta.className}`}
          >
            <Icon size={14} />
            {label}
          </span>

          <span className="whitespace-nowrap text-xs text-[#667577]">
            {dateLabel}
          </span>
        </div>
      </div>

      {issue.description && (
        <p className="text-sm leading-relaxed whitespace-pre-wrap text-[#0A090C]">
          {issue.description}
        </p>
      )}

      {issue.voiceNote && (
        <audio
          src={issue.voiceNote.url}
          controls
          preload="metadata"
          aria-label={t("issues.voiceNote", "Voice note")}
          className="h-10 w-full"
        />
      )}

      {issue.attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {issue.attachments.map((attachment) => (
            <button
              key={attachment.publicId}
              type="button"
              onClick={() => onPreview(attachment)}
              className="h-16 w-16 overflow-hidden rounded-lg border border-[#E7EBEB]"
            >
              {attachment.resourceType === "video" ? (
                <div className="flex h-full w-full items-center justify-center bg-[#2C666E] text-white">
                  <Play size={20} />
                </div>
              ) : (
                <img
                  src={attachment.url}
                  alt=""
                  className="h-full w-full object-cover"
                />
              )}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}
