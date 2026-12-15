import { useEffect, useState, type ReactNode } from "react";

import {
  Bike,
  CalendarDays,
  Car,
  Download,
  FileSpreadsheet,
  Image as ImageIcon,
  ListOrdered,
  RefreshCw,
  X,
} from "lucide-react";

import { useTranslation } from "react-i18next";
import { getDriverStats, getSupervisorRangeStats } from "../../api/statsApi";
import { getSupervisorOrdersExport } from "../../api/orderApi";
import type { Driver } from "../../types/driver";

import {
  buildReport,
  exportReportExcel,
  exportOrdersExcel,
  exportReportImage,
  getPeriodDateRange,
  getRiyadhMonthStartISO,
  getRiyadhTodayISO,
  loadTargets,
  saveTargets,
  validateRange,
  type DailyTargets,
  type DateRange,
  type DateRangeError,
  type ExportFormat,
  type ExportPeriod,
  type ReportLang,
} from "../../utils/statsExport";

interface StatsExportModalProps {
  drivers: Driver[];
  onClose: () => void;
}

// Mount only while open so it always starts with the defaults (Today / Image).
export function StatsExportModal({ drivers, onClose }: StatsExportModalProps) {
  const { t, i18n } = useTranslation();

  const [period, setPeriod] = useState<ExportPeriod>("today");
  const [range, setRange] = useState<DateRange>(() => ({
    from: getRiyadhMonthStartISO(),
    to: getRiyadhTodayISO(),
  }));
  const [format, setFormat] = useState<ExportFormat>("image");
  const [targets, setTargets] = useState<DailyTargets>(loadTargets);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !exporting) onClose();
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [exporting, onClose]);

  const todayISO = getRiyadhTodayISO();
  const rangeError = period === "custom" ? validateRange(range) : null;

  const rangeErrorMessages: Record<DateRangeError, string> = {
    invalid: t(
      "statsExport.rangeInvalid",
      "Choose both a start and an end date.",
    ),
    reversed: t(
      "statsExport.rangeReversed",
      "The end date cannot be before the start date.",
    ),
    future: t(
      "statsExport.rangeFuture",
      "The end date cannot be in the future.",
    ),
  };

  async function handleExport() {
    if (rangeError) {
      setError(rangeErrorMessages[rangeError]);
      return;
    }

    const lang: ReportLang = i18n.language?.startsWith("en") ? "en" : "ar";

    if (format === "orders") {
      try {
        setExporting(true);
        setError(null);

        const customRange = period === "custom" ? range : undefined;
        const { from, to } = getPeriodDateRange(period, customRange);
        const response = await getSupervisorOrdersExport(from, to);

        await exportOrdersExcel({
          orders: response.orders,
          lang,
          period,
          range: customRange,
          truncated: response.truncated,
        });

        onClose();
      } catch (exportError) {
        setError(
          exportError instanceof Error && exportError.message
            ? exportError.message
            : t("statsExport.failed", "Unable to export the report."),
        );
      } finally {
        setExporting(false);
      }

      return;
    }

    const activeDrivers = drivers.filter(
      (driver) => driver.isActive && (driver._id ?? driver.id),
    );

    if (activeDrivers.length === 0) {
      setError(t("statsExport.noDrivers", "No active drivers to export."));
      return;
    }

    try {
      setExporting(true);
      setError(null);
      saveTargets(targets);

      const results = await Promise.all(
        activeDrivers.map(async (driver) => {
          const driverId = (driver._id ?? driver.id) as string;

          const delivered =
            period === "custom"
              ? (await getSupervisorRangeStats(range.from, range.to, driverId))
                  .orders.delivered
              : (await getDriverStats(driverId, period)).orders.delivered;

          return {
            name: driver.name || driver.shortName || "—",
            vehicleType: driver.vehicleType ?? null,
            delivered,
          };
        }),
      );

      const report = buildReport({
        drivers: results,
        period,
        targets,
        lang,
        range: period === "custom" ? range : undefined,
      });

      if (format === "excel") {
        await exportReportExcel(report);
      } else {
        await exportReportImage(report);
      }

      onClose();
    } catch (exportError) {
      setError(
        exportError instanceof Error && exportError.message
          ? exportError.message
          : t("statsExport.failed", "Unable to export the report."),
      );
    } finally {
      setExporting(false);
    }
  }

  const periodOptions: { value: ExportPeriod; label: string }[] = [
    { value: "today", label: t("statsPage.today", "Today") },
    { value: "week", label: t("statsPage.week", "Week") },
    { value: "month", label: t("statsPage.month", "Month") },
    { value: "custom", label: t("statsExport.custom", "Custom") },
  ];

  const formatOptions: {
    value: ExportFormat;
    label: string;
    icon: ReactNode;
  }[] = [
    {
      value: "image",
      label: t("statsExport.image", "Image"),
      icon: <ImageIcon size={16} />,
    },
    {
      value: "excel",
      label: t("statsExport.excel", "Excel"),
      icon: <FileSpreadsheet size={16} />,
    },
    {
      value: "orders",
      label: t("statsExport.ordersExcel", "Detailed Excel"),
      icon: <ListOrdered size={16} />,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !exporting) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#EDF0F0] p-5">
          <div className="flex items-center gap-2">
            <Download size={18} className="text-[#07393C]" />

            <h2 className="text-sm font-black text-[#07393C]">
              {t("statsExport.title", "Export Performance Report")}
            </h2>
          </div>

          <button
            type="button"
            disabled={exporting}
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#667577] transition hover:bg-[#F0EDEE] disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* PERIOD */}
          <div>
            <Label>{t("statsExport.period", "Period")}</Label>

            <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#F0EDEE] p-1">
              {periodOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setPeriod(option.value);
                    setError(null);
                  }}
                  className={`rounded-lg px-3 py-2 text-xs font-black transition ${
                    period === option.value
                      ? "bg-[#07393C] text-white shadow-sm"
                      : "text-[#667577] hover:text-[#07393C]"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {period === "custom" && (
              <div className="mt-3 space-y-2">
                <div className="grid grid-cols-2 gap-3">
                  <DateInput
                    label={t("statsExport.from", "From")}
                    value={range.from}
                    max={range.to || todayISO}
                    onChange={(from) => {
                      setRange((current) => ({ ...current, from }));
                      setError(null);
                    }}
                  />

                  <DateInput
                    label={t("statsExport.to", "To")}
                    value={range.to}
                    min={range.from || undefined}
                    max={todayISO}
                    onChange={(to) => {
                      setRange((current) => ({ ...current, to }));
                      setError(null);
                    }}
                  />
                </div>

                {rangeError && (
                  <p className="text-[10px] font-semibold text-red-600">
                    {rangeErrorMessages[rangeError]}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* FORMAT */}
          <div>
            <Label>{t("statsExport.format", "Format")}</Label>

            <div className="grid grid-cols-3 gap-2">
              {formatOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setFormat(option.value);
                    setError(null);
                  }}
                  className={`flex h-11 items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-black transition ${
                    format === option.value
                      ? "border-[#07393C] bg-[#EAF4F4] text-[#07393C]"
                      : "border-[#CAD4D4] bg-white text-[#667577] hover:bg-[#F4F8F8]"
                  }`}
                >
                  {option.icon}
                  {option.label}
                </button>
              ))}
            </div>

            {format === "orders" && (
              <p className="mt-2 text-[10px] text-[#8A989A]">
                {t(
                  "statsExport.ordersHint",
                  "One row per order: order ID, driver, pickup & delivery times, duration and photo links.",
                )}
              </p>
            )}
          </div>

          {/* DAILY TARGETS (performance report only) */}
          {format !== "orders" && (
            <div>
              <Label>
                {t("statsExport.dailyTargets", "Daily Target (orders)")}
              </Label>

              <div className="grid grid-cols-2 gap-3">
                <TargetInput
                  icon={<Bike size={14} />}
                  label={t("statsExport.bike", "Bike")}
                  value={targets.bike}
                  onChange={(bike) =>
                    setTargets((current) => ({ ...current, bike }))
                  }
                />

                <TargetInput
                  icon={<Car size={14} />}
                  label={t("statsExport.car", "Car")}
                  value={targets.car}
                  onChange={(car) =>
                    setTargets((current) => ({ ...current, car }))
                  }
                />
              </div>

              {period !== "today" && (
                <p className="mt-2 text-[10px] text-[#8A989A]">
                  {t(
                    "statsExport.targetHint",
                    "Target = daily target × number of days in the period.",
                  )}
                </p>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}
        </div>

        <div className="flex gap-3 border-t border-[#EDF0F0] p-5">
          <button
            type="button"
            disabled={exporting || Boolean(rangeError)}
            onClick={() => void handleExport()}
            className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[#07393C] px-5 text-xs font-black text-white transition hover:bg-[#2C666E] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {exporting ? (
              <RefreshCw size={14} className="animate-spin" />
            ) : (
              <Download size={14} />
            )}

            {exporting
              ? t("statsExport.exporting", "Exporting...")
              : t("statsExport.export", "Export")}
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={onClose}
            className="h-10 rounded-xl border border-[#CAD4D4] bg-white px-4 text-xs font-bold text-[#667577] transition hover:bg-[#F0EDEE] disabled:opacity-50"
          >
            {t("statsExport.cancel", "Cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}

function Label({ children }: { children: ReactNode }) {
  return (
    <div className="mb-2 text-[10px] font-black uppercase tracking-wide text-[#667577]">
      {children}
    </div>
  );
}

function DateInput({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: string;
  min?: string;
  max?: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center gap-1.5 text-[10px] font-bold text-[#667577]">
        <CalendarDays size={12} />
        {label}
      </span>

      <input
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-xl border border-[#CAD4D4] bg-white px-3 text-xs font-black text-[#07393C] outline-none focus:border-[#07393C] focus:ring-4 focus:ring-[#07393C]/10"
      />
    </label>
  );
}

function TargetInput({
  icon,
  label,
  value,
  onChange,
}: {
  icon: ReactNode;
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex h-10 items-center gap-2 rounded-xl border border-[#CAD4D4] bg-white px-3 focus-within:border-[#07393C] focus-within:ring-4 focus-within:ring-[#07393C]/10">
      <span className="flex items-center gap-1.5 text-xs font-bold text-[#667577]">
        {icon}
        {label}
      </span>

      <input
        type="number"
        min={0}
        value={value}
        onChange={(event) => {
          const next = Number(event.target.value);

          onChange(Number.isFinite(next) && next >= 0 ? Math.round(next) : 0);
        }}
        className="w-full min-w-0 bg-transparent text-end text-xs font-black text-[#07393C] outline-none"
      />
    </label>
  );
}
