import { useSupervisorLiveRefresh } from "../hooks/useSupervisorLiveRefresh";
import { useCallback, useEffect, useState } from "react";

import {
  Activity,
  Bike,
  Car,
  Clock3,
  PackageCheck,
  Users,
  RefreshCw,
  Plus,
  ChevronDown,
} from "lucide-react";

import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { getMyDrivers } from "../api/driverApi";
import {
  getSupervisorDashboardStats,
  getSupervisorDriversDashboard,
} from "../api/statsApi";

import { DashboardSidebar } from "../components/dashboard/DashboardSidebar";
import { DashboardHeader } from "../components/dashboard/DashboardHeader";
import { DriverOrderHistory } from "../components/drivers/DriverOrderHistory";
import type { Driver } from "../types/driver";
import type {
  SupervisorDashboardStatsResponse,
  SupervisorDashboardDriverItem,
} from "../types/stats";

type DriverFilter = "all" | "working" | "break" | "notWorking";

type DashboardDriver = {
  driver: Driver;
  workingNow: boolean;
  orders: {
    deliveredToday: number;
    deliveredThisMonth: number;
  };
  todayWork: {
    firstShiftStartedAt: string | null;
    lastShiftEndedAt: string | null;
    totalSeconds: number;
    totalHours: number;
    workingNow: boolean;
    onBreak?: boolean;
  };
};

function formatTime(value?: string | null) {
  if (!value) return "--";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "--";

  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Riyadh",
  }).format(date);
}

function formatDuration(seconds?: number | null) {
  const totalMinutes = Math.floor(Math.max(0, Number(seconds) || 0) / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (!hours && !minutes) return "0m";
  if (!hours) return `${minutes}m`;
  if (!minutes) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export default function DashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [dashboardDrivers, setDashboardDrivers] = useState<
    SupervisorDashboardDriverItem[]
  >([]);
  const [stats, setStats] = useState<SupervisorDashboardStatsResponse | null>(
    null,
  );
  const [filter, setFilter] = useState<DriverFilter>("all");
  const [expandedDriverId, setExpandedDriverId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (refresh = false) => {
      try {
        if (refresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
        setError(null);
        const [driversResponse, statsResponse, dashboardResponse] =
          await Promise.all([
            getMyDrivers(),
            getSupervisorDashboardStats(),
            getSupervisorDriversDashboard(),
          ]);

        setDrivers(driversResponse.drivers ?? []);
        setStats(statsResponse);
        setDashboardDrivers(dashboardResponse.drivers ?? []);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : t("supervisor.dashboardLoadFailed", "Unable to load dashboard"),
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [t],
  );

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);
  useSupervisorLiveRefresh(() => loadDashboard(true));
  const detailedDrivers: DashboardDriver[] = dashboardDrivers.map((item) => {
    const matchingDriver = drivers.find(
      (driver) => (driver._id ?? driver.id) === item.driver._id,
    );

    return {
      driver: {
        ...item.driver,
        ...matchingDriver,
        profilePicture:
          matchingDriver?.profilePicture ?? item.driver.profilePicture,
      } as Driver,
      workingNow: item.todayWork.workingNow,
      orders: item.orders,
      todayWork: item.todayWork,
    };
  });

  // A driver on break is still in their shift but shown under "Break".
  const isOnBreak = (item: DashboardDriver) =>
    item.workingNow && item.todayWork.onBreak === true;

  const breakCount = detailedDrivers.filter(isOnBreak).length;
  const workingCount = detailedDrivers.filter(
    (item) => item.workingNow && !isOnBreak(item),
  ).length;
  const notWorkingCount = detailedDrivers.length - workingCount - breakCount;
  const inactiveCount = detailedDrivers.filter(
    (item) => !item.driver.isActive,
  ).length;

  const visibleDrivers = detailedDrivers.filter((item) => {
    if (filter === "working") return item.workingNow && !isOnBreak(item);
    if (filter === "break") return isOnBreak(item);
    if (filter === "notWorking") {
      return !item.workingNow;
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-[#F4F6F6]">
      <DashboardSidebar />

      <div className="lg:pl-64">
        <DashboardHeader />

        <main className="mx-auto max-w-full p-2 lg:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-black text-[#07393C]">
                {t("supervisor.dashboard", "Dashboard")}
              </h2>
              <p className="mt-1 text-sm text-[#667577]">
                {t(
                  "supervisor.dashboardDescription",
                  "Overview of drivers and delivery operations.",
                )}
              </p>
            </div>

            {/* Operation summary */}
            {!loading && !error && (
              <section className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-4 lg:max-w-3xl">
                <CompactStat
                  label={t("supervisor.totalDrivers", "Total Drivers")}
                  value={detailedDrivers.length}
                  icon={<Users size={16} />}
                />

                <CompactStat
                  label={t("supervisor.workingNow", "Working Now")}
                  value={workingCount}
                  icon={<Activity size={16} />}
                />

                <CompactStat
                  label={t("supervisor.deliveredToday", "Delivered Today")}
                  value={stats?.stats.today.orders.delivered ?? 0}
                  icon={<PackageCheck size={16} />}
                />

                <CompactStat
                  label={t("supervisor.hoursToday", "Hours Today")}
                  value={
                    stats?.stats.today.work.totalHours?.toFixed(1) ?? "0.0"
                  }
                  icon={<Clock3 size={16} />}
                />
              </section>
            )}

            <button
              type="button"
              disabled={refreshing || loading}
              onClick={() => void loadDashboard(true)}
              className="flex h-10 items-center gap-2 rounded-xl border border-[#D6DEDE] bg-white px-4 text-xs font-bold text-[#07393C] transition hover:bg-[#F0EDEE] disabled:opacity-50"
            >
              <RefreshCw
                size={15}
                className={refreshing ? "animate-spin" : ""}
              />

              {t("common.refresh", "Refresh")}
            </button>
          </div>

          {loading ? (
            <DashboardLoading />
          ) : error ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm font-semibold text-red-700">
              {error}
              <button
                type="button"
                onClick={() => void loadDashboard()}
                className="ms-3 underline"
              >
                {t("common.retry", "Retry")}
              </button>
            </div>
          ) : (
            <>
              {/* Driver statistics */}
              <section className="overflow-hidden rounded-2xl border border-[#D6DEDE] bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5EAEA] p-3">
                  <h3 className="text-base font-black text-[#07393C]">
                    {t("supervisor.drivers", "Drivers")}
                  </h3>

                  {/* Clickable filters */}
                  <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-4 lg:max-w-2xl">
                    <FilterCard
                      label={t("supervisor.totalDrivers", "All Drivers")}
                      value={detailedDrivers.length}
                      active={filter === "all"}
                      onClick={() => setFilter("all")}
                    />

                    <FilterCard
                      label={t("supervisor.workingNow", "Working")}
                      value={workingCount}
                      active={filter === "working"}
                      onClick={() => setFilter("working")}
                    />

                    <FilterCard
                      label={t("supervisor.break", "Break")}
                      value={breakCount}
                      active={filter === "break"}
                      onClick={() => setFilter("break")}
                    />

                    <FilterCard
                      label={t("supervisor.notWorking", "Not Working")}
                      value={notWorkingCount}
                      active={filter === "notWorking"}
                      onClick={() => setFilter("notWorking")}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate("/dashboard/drivers")}
                    className="flex items-center gap-2 rounded-xl bg-[#07393C] px-2 py-2 text-xs font-bold text-white transition hover:bg-[#2C666E]"
                  >
                    <Plus size={15} />
                    {t("drivers.createDriver", "Create Driver")}
                  </button>
                </div>

                {/* <div className="flex items-center justify-between border-b border-[#EDF0F0] px-5 py-3"> */}
                {/* <span className="text-xs font-bold text-[#07393C]">
                    {filter === "working"
                      ? t("supervisor.workingNow", "Working")
                      : filter === "break"
                        ? t("supervisor.break", "Break")
                        : filter === "notWorking"
                          ? t("supervisor.notWorking", "Not Working")
                          : t("supervisor.drivers", "Drivers")}
                  </span> */}

                {/* <span className="rounded-full bg-[#F0EDEE] px-3 py-1 text-xs font-bold text-[#2C666E]">
                    {visibleDrivers.length}
                  </span> */}
                {/* </div> */}

                <div className="max-h-150 divide-y divide-[#EDF0F0] overflow-y-auto">
                  {visibleDrivers.length ? (
                    visibleDrivers.map((item) => {
                      const id = item.driver._id ?? item.driver.id;
                      const expanded = !!id && expandedDriverId === id;

                      return (
                        <div key={id}>
                          <DriverRow
                            item={item}
                            expanded={expanded}
                            onClick={() => {
                              if (!id) return;
                              setExpandedDriverId((current) =>
                                current === id ? null : id,
                              );
                            }}
                          />

                          {expanded && id && (
                            <div className="bg-[#F8FAFA] px-5 pb-4">
                              <DriverOrderHistory driverId={id} />
                            </div>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-10 text-center text-sm text-[#667577]">
                      {t("supervisor.noDrivers", "No drivers found")}
                    </div>
                  )}
                </div>
              </section>

              {/* Bottom summary */}
              <section className="mt-6 grid gap-5 lg:grid-cols-2">
                <div className="rounded-2xl border border-[#D6DEDE] bg-white p-5 shadow-sm">
                  <h3 className="text-sm font-black text-[#07393C]">
                    {t("supervisor.driverStatus", "Driver Status")}
                  </h3>

                  <div className="mt-5 grid  space-y-4">
                    <StatusRow
                      label={t("supervisor.workingNow", "Working")}
                      value={workingCount}
                      dotClass="bg-emerald-500"
                    />

                    <StatusRow
                      label={t("supervisor.break", "Break")}
                      value={breakCount}
                      dotClass="bg-amber-500"
                    />

                    <StatusRow
                      label={t("supervisor.notWorking", "Not Working")}
                      value={notWorkingCount}
                      dotClass="bg-slate-400"
                    />

                    <StatusRow
                      label={t("common.inactive", "Inactive Accounts")}
                      value={inactiveCount}
                      dotClass="bg-red-500"
                    />
                  </div>
                </div>

                <div className="rounded-2xl bg-[#07393C] p-5 text-white shadow-sm">
                  <p className="text-xs font-bold text-white/60">
                    {t("common.today", "Today")}
                  </p>

                  <p className="mt-2 text-3xl font-black">
                    {stats?.stats.today.orders.total ?? 0}
                  </p>

                  <p className="mt-1 text-sm text-white/65">
                    {t("orders.total", "Total orders")}
                  </p>

                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-white/10 p-3">
                      <div className="text-lg font-black">
                        {stats?.stats.today.orders.delivered ?? 0}
                      </div>

                      <div className="mt-1 text-[10px] text-white/60">
                        {t("orders.delivered", "Delivered")}
                      </div>
                    </div>

                    <div className="rounded-xl bg-white/10 p-3">
                      <div className="text-lg font-black">
                        {stats?.stats.today.orders.cancelled ?? 0}
                      </div>

                      <div className="mt-1 text-[10px] text-white/60">
                        {t("orders.cancelled", "Cancelled")}
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function FilterCard({
  label,
  value,
  active,
  onClick,
}: {
  label: string;
  value: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={[
        "flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 transition",
        active
          ? "border-[#07393C] bg-[#07393C] text-white"
          : "border-[#D6DEDE] bg-[#F8FAFA] text-[#07393C] hover:border-[#2C666E]",
      ].join(" ")}
    >
      <span className="text-sm font-black">{value}</span>
      <span className="truncate text-[11px] font-bold">{label}</span>
    </button>
  );
}

function CompactStat({
  label,
  value,
  icon,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-[#D6DEDE] bg-white px-3 py-2 shadow-sm">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF4F4] text-[#07393C]">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-lg font-black leading-tight text-[#07393C]">
          {value}
        </p>
        <p className="truncate text-[11px] font-semibold text-[#667577]">
          {label}
        </p>
      </div>
    </div>
  );
}

function DriverRow({
  item,
  expanded,
  onClick,
}: {
  item: DashboardDriver;
  expanded: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const { driver, orders, todayWork, workingNow } = item;
  const onBreak = workingNow && todayWork.onBreak === true;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      className={[
        "block w-full px-5 py-3 text-start transition hover:bg-[#F8FAFA]",
        expanded ? "bg-[#F8FAFA]" : "",
      ].join(" ")}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 lg:flex-nowrap">
        {/* Left: identity */}
        <div className="flex min-w-0 flex-1 items-center gap-3 lg:w-64 lg:flex-none lg:shrink-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#D6DEDE] bg-[#F0EDEE]">
            {driver.profilePicture?.url ? (
              <img
                src={driver.profilePicture.url}
                alt={driver.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="font-black text-[#07393C]">
                {driver.name?.charAt(0).toUpperCase() || "D"}
              </span>
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-extrabold text-[#0A090C]">
                {driver.shortName || driver.name}
              </span>
              <ChevronDown
                size={14}
                className={[
                  "shrink-0 text-[#8A989A] transition-transform",
                  expanded ? "rotate-180" : "",
                ].join(" ")}
              />
            </div>

            <div className="mt-0.5 flex items-center gap-2 text-xs text-[#667577]">
              <span>{driver.iqamaId}</span>

              {driver.vehicleType && (
                <span className="flex items-center gap-1 capitalize">
                  {driver.vehicleType === "car" ? (
                    <Car size={13} />
                  ) : driver.vehicleType === "bike" ? (
                    <Bike size={13} />
                  ) : null}
                  {driver.vehicleType}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Middle: status */}
        <div className="flex shrink-0 flex-col items-center gap-1 lg:w-32">
          <span
            className={[
              "rounded-full px-3 py-1 text-[10px] font-extrabold",
              onBreak
                ? "bg-amber-50 text-amber-700"
                : workingNow
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-500",
            ].join(" ")}
          >
            {onBreak
              ? t("supervisor.break", "Break")
              : workingNow
                ? t("supervisor.workingNow", "Working")
                : t("supervisor.notWorking", "Not Working")}
          </span>

          {!driver.isActive && (
            <span className="rounded-full bg-red-50 px-3 py-1 text-[10px] font-bold text-red-600">
              {t("common.inactive", "Inactive")}
            </span>
          )}
        </div>

        {/* Right: stats */}
        <div className="grid w-full grid-cols-3 gap-2 sm:grid-cols-5 lg:w-auto lg:flex-1">
          <DriverMetric
            label={t("supervisor.deliveredToday", "Today")}
            value={orders.deliveredToday}
          />
          <DriverMetric
            label={t("supervisor.deliveredMonth", "Month")}
            value={orders.deliveredThisMonth}
          />
          <DriverMetric
            label={t("supervisor.firstShift", "Start")}
            value={formatTime(todayWork.firstShiftStartedAt)}
          />
          <DriverMetric
            label={t("supervisor.lastShift", "Finish")}
            value={formatTime(todayWork.lastShiftEndedAt)}
          />
          <DriverMetric
            label={t("supervisor.totalTime", "Total")}
            value={formatDuration(todayWork.totalSeconds)}
          />
        </div>
      </div>
    </button>
  );
}

function DriverMetric({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="min-w-0 rounded-lg bg-[#F8FAFA] px-2 py-1.5 text-center">
      <div className="truncate text-[10px] font-semibold text-[#667577]">
        {label}
      </div>
      <div className="truncate text-sm font-black text-[#07393C]">{value}</div>
    </div>
  );
}

function StatusRow({
  label,
  value,
  dotClass,
}: {
  label: string;
  value: number;
  dotClass: string;
}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-full ${dotClass}`} />
        <span className="text-xs font-semibold text-[#667577]">{label}</span>
      </div>
      <span className="text-sm font-black text-[#07393C]">{value}</span>
    </div>
  );
}

function DashboardLoading() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <div
          key={index}
          className="h-32 animate-pulse rounded-2xl border border-[#D6DEDE] bg-white"
        />
      ))}
    </div>
  );
}
