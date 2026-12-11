import type { StatsPeriod } from "../types/stats";
import type { VehicleType } from "../types/driver";

/* =========================================================
   TYPES
========================================================= */

export type ExportFormat = "image" | "excel";

export type ReportLang = "ar" | "en";

export type RowStatus =
  | "superior"
  | "met"
  | "low"
  | "absent";

export interface ReportDriverInput {
  name: string;
  vehicleType?: VehicleType | null;
  delivered: number;
}

export interface ReportRow {
  name: string;
  vehicleType: VehicleType | null;
  target: number;
  achieved: number;
  diff: number;
  status: RowStatus;
}

export interface ReportData {
  lang: ReportLang;
  period: StatsPeriod;
  bikeTarget: number;
  carTarget: number;
  dateLabel: string;
  rows: ReportRow[];
}

export interface DailyTargets {
  bike: number;
  car: number;
}

/* =========================================================
   CONSTANTS
========================================================= */

const TIME_ZONE = "Asia/Riyadh";

const TARGETS_STORAGE_KEY = "statsExportTargets";

export const DEFAULT_TARGETS: DailyTargets = {
  bike: 15,
  car: 17,
};

const COLORS = {
  titleBg: "#222D3B",
  titleText: "#FFFFFF",
  infoBg: "#DCE3EC",
  infoText: "#1F2A37",
  headerBg: "#3A4A5E",
  headerText: "#FFFFFF",
  grid: "#B7C2CE",
  rowText: "#000000",
  rows: {
    superior: { bg: "#00FF00", status: "#2F6B1F", achieved: "#2F6B1F" },
    met: { bg: "#00FF00", status: "#2F6B1F", achieved: "#2F6B1F" },
    low: { bg: "#FF9900", status: "#4A3000", achieved: "#7A3E00" },
    absent: { bg: "#FF0000", status: "#5C0000", achieved: "#5C0000" },
  } satisfies Record<RowStatus, { bg: string; status: string; achieved: string }>,
};

const TEXT = {
  ar: {
    title: {
      today: "تقرير الأداء اليومي للمناديب",
      week: "تقرير الأداء الأسبوعي للمناديب",
      month: "تقرير الأداء الشهري للمناديب",
    },
    bikeTarget: "تارقت الدباب",
    carTarget: "تارقت السيارة",
    orders: "طلب",
    date: "التاريخ",
    perDay: "يومياً",
    headers: ["#", "اسم المندوب", "المركبة", "التارقت", "المنجز", "التقييم والحالة"],
    bike: "دباب",
    car: "سيارة",
    superior: "أداء متفوق",
    met: "تم تحقيق الهدف",
    low: "الهدف منخفض",
    absent: "غياب / غير نشط",
    sheet: "تقرير الأداء",
  },
  en: {
    title: {
      today: "Daily Driver Performance Report",
      week: "Weekly Driver Performance Report",
      month: "Monthly Driver Performance Report",
    },
    bikeTarget: "Bike Target",
    carTarget: "Car Target",
    orders: "orders",
    date: "Date",
    perDay: "per day",
    headers: ["#", "Driver Name", "Vehicle", "Target", "Achieved", "Evaluation & Status"],
    bike: "Bike",
    car: "Car",
    superior: "Outstanding",
    met: "Target Met",
    low: "Below Target",
    absent: "Absent / Inactive",
    sheet: "Performance Report",
  },
} as const;

const STATUS_ICON: Record<RowStatus, string> = {
  superior: "🏆",
  met: "✅",
  low: "⚠️",
  absent: "⛔",
};

/* =========================================================
   TARGETS (persisted)
========================================================= */

export function loadTargets(): DailyTargets {
  try {
    const raw = localStorage.getItem(TARGETS_STORAGE_KEY);

    if (!raw) {
      return DEFAULT_TARGETS;
    }

    const parsed = JSON.parse(raw) as Partial<DailyTargets>;

    return {
      bike: sanitizeTarget(parsed.bike, DEFAULT_TARGETS.bike),
      car: sanitizeTarget(parsed.car, DEFAULT_TARGETS.car),
    };
  } catch {
    return DEFAULT_TARGETS;
  }
}

export function saveTargets(targets: DailyTargets) {
  localStorage.setItem(TARGETS_STORAGE_KEY, JSON.stringify(targets));
}

function sanitizeTarget(value: unknown, fallback: number) {
  const number = Number(value);

  return Number.isFinite(number) && number >= 0 ? Math.round(number) : fallback;
}

/* =========================================================
   DATES (Riyadh, matches backend periods)
========================================================= */

interface SimpleDate {
  year: number;
  month: number;
  day: number;
}

function getRiyadhToday(): SimpleDate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value);

  return { year: get("year"), month: get("month"), day: get("day") };
}

function toUtcDate(date: SimpleDate) {
  return new Date(Date.UTC(date.year, date.month - 1, date.day));
}

function fromUtcDate(date: Date): SimpleDate {
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

function formatDate(date: SimpleDate) {
  const dd = String(date.day).padStart(2, "0");
  const mm = String(date.month).padStart(2, "0");

  return `${dd} / ${mm} / ${date.year}`;
}

function formatFileDate(date: SimpleDate) {
  const dd = String(date.day).padStart(2, "0");
  const mm = String(date.month).padStart(2, "0");

  return `${date.year}-${mm}-${dd}`;
}

/**
 * Period start (backend uses luxon: ISO week
 * starting Monday, calendar month) and the number
 * of days elapsed so far, today included.
 */
function getPeriodInfo(period: StatsPeriod) {
  const today = getRiyadhToday();
  const todayUtc = toUtcDate(today);

  let start: SimpleDate = today;

  if (period === "week") {
    const weekday = (todayUtc.getUTCDay() + 6) % 7; // Monday = 0
    const startUtc = new Date(todayUtc);

    startUtc.setUTCDate(startUtc.getUTCDate() - weekday);
    start = fromUtcDate(startUtc);
  }

  if (period === "month") {
    start = { ...today, day: 1 };
  }

  const days =
    Math.round(
      (todayUtc.getTime() - toUtcDate(start).getTime()) / 86_400_000,
    ) + 1;

  return { today, start, days };
}

/* =========================================================
   BUILD REPORT
========================================================= */

const STATUS_ORDER: Record<RowStatus, number> = {
  superior: 0,
  met: 1,
  low: 2,
  absent: 3,
};

export function buildReport({
  drivers,
  period,
  targets,
  lang,
}: {
  drivers: ReportDriverInput[];
  period: StatsPeriod;
  targets: DailyTargets;
  lang: ReportLang;
}): ReportData {
  const { today, start, days } = getPeriodInfo(period);

  const rows: ReportRow[] = drivers.map((driver) => {
    const vehicleType = driver.vehicleType ?? null;

    const dailyTarget =
      vehicleType === "bike" ? targets.bike : targets.car;

    const target = dailyTarget * days;
    const achieved = Math.max(0, driver.delivered || 0);
    const diff = achieved - target;

    let status: RowStatus;

    if (achieved === 0) {
      status = "absent";
    } else if (diff > 0) {
      status = "superior";
    } else if (diff === 0) {
      status = "met";
    } else {
      status = "low";
    }

    return {
      name: driver.name,
      vehicleType,
      target,
      achieved,
      diff,
      status,
    };
  });

  rows.sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      b.diff - a.diff ||
      b.achieved - a.achieved ||
      a.name.localeCompare(b.name, lang),
  );

  const dateLabel =
    period === "today"
      ? formatDate(today)
      : `${formatDate(start)}  —  ${formatDate(today)}`;

  return {
    lang,
    period,
    bikeTarget: targets.bike,
    carTarget: targets.car,
    dateLabel,
    rows,
  };
}

/* =========================================================
   LABELS
========================================================= */

function getVehicleLabel(data: ReportData, vehicleType: VehicleType | null) {
  const text = TEXT[data.lang];

  if (vehicleType === "bike") return text.bike;
  if (vehicleType === "car") return text.car;

  return "—";
}

function getStatusLabel(
  data: ReportData,
  row: ReportRow,
  options: { icon: boolean; isolate: boolean },
) {
  const text = TEXT[data.lang];

  let label: string = text[row.status];

  if (row.status === "superior" || row.status === "low") {
    const diff = row.diff > 0 ? `+${row.diff}` : String(row.diff);
    const amount = `(${diff})`;

    // Keep "(+7)" readable inside RTL text.
    label += ` ${options.isolate ? `⁦${amount}⁩` : amount}`;
  }

  return options.icon ? `${STATUS_ICON[row.status]} ${label}` : label;
}

function getInfoCells(data: ReportData) {
  const text = TEXT[data.lang];
  const suffix = data.period === "today" ? "" : ` ${text.perDay}`;

  // Logical order: start -> end (right -> left in Arabic).
  return [
    `${text.bikeTarget}: ${data.bikeTarget} ${text.orders}${suffix}`,
    `${text.carTarget}: ${data.carTarget} ${text.orders}${suffix}`,
    `${text.date}: ${data.dateLabel}`,
  ];
}

function getFileName(data: ReportData, extension: string) {
  const { today } = getPeriodInfo(data.period);

  return `performance-report-${data.period}-${formatFileDate(today)}.${extension}`;
}

/* =========================================================
   DOWNLOAD
========================================================= */

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* =========================================================
   IMAGE EXPORT (canvas)
========================================================= */

const IMAGE_FONT = "Tahoma, 'Segoe UI', Arial, sans-serif";

// Logical column widths: #, name, vehicle, target, achieved, status
const IMAGE_COLUMNS = [70, 320, 150, 130, 130, 230];

export async function exportReportImage(data: ReportData) {
  const rtl = data.lang === "ar";
  const text = TEXT[data.lang];

  const scale = 2;
  const padding = 16;
  const tableWidth = IMAGE_COLUMNS.reduce((sum, width) => sum + width, 0);
  const width = tableWidth + padding * 2;

  const titleHeight = 52;
  const infoHeight = 38;
  const gap = 22;
  const headerHeight = 38;
  const rowHeight = 42;

  const height =
    padding * 2 +
    titleHeight +
    infoHeight +
    gap +
    headerHeight +
    Math.max(data.rows.length, 1) * rowHeight;

  const canvas = document.createElement("canvas");

  canvas.width = width * scale;
  canvas.height = height * scale;

  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Canvas is not supported");
  }

  ctx.scale(scale, scale);
  ctx.direction = rtl ? "rtl" : "ltr";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";

  // Background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  const left = padding;
  let y = padding;

  // Columns laid out from the start side
  const columnX: number[] = [];
  let cursor = rtl ? left + tableWidth : left;

  for (const columnWidth of IMAGE_COLUMNS) {
    if (rtl) {
      cursor -= columnWidth;
      columnX.push(cursor);
    } else {
      columnX.push(cursor);
      cursor += columnWidth;
    }
  }

  const drawText = (
    value: string,
    x: number,
    cellY: number,
    cellWidth: number,
    cellHeight: number,
    font: { size: number; weight?: string; color: string },
  ) => {
    let size = font.size;

    ctx.font = `${font.weight ?? "normal"} ${size}px ${IMAGE_FONT}`;

    while (ctx.measureText(value).width > cellWidth - 14 && size > 9) {
      size -= 1;
      ctx.font = `${font.weight ?? "normal"} ${size}px ${IMAGE_FONT}`;
    }

    ctx.fillStyle = font.color;
    ctx.fillText(value, x + cellWidth / 2, cellY + cellHeight / 2 + 1);
  };

  const strokeRect = (x: number, rectY: number, w: number, h: number) => {
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, rectY + 0.5, w, h);
  };

  // Title
  ctx.fillStyle = COLORS.titleBg;
  ctx.fillRect(left, y, tableWidth, titleHeight);

  drawText(text.title[data.period], left, y, tableWidth, titleHeight, {
    size: 24,
    weight: "bold",
    color: COLORS.titleText,
  });

  y += titleHeight;

  // Info row (3 equal cells)
  const infoCells = getInfoCells(data);
  const infoWidth = tableWidth / infoCells.length;

  infoCells.forEach((value, index) => {
    const x = rtl
      ? left + tableWidth - infoWidth * (index + 1)
      : left + infoWidth * index;

    ctx.fillStyle = COLORS.infoBg;
    ctx.fillRect(x, y, infoWidth, infoHeight);
    strokeRect(x, y, infoWidth, infoHeight);

    drawText(value, x, y, infoWidth, infoHeight, {
      size: 15,
      weight: "bold",
      color: COLORS.infoText,
    });
  });

  y += infoHeight + gap;

  // Table header
  text.headers.forEach((header, index) => {
    const x = columnX[index];
    const columnWidth = IMAGE_COLUMNS[index];

    ctx.fillStyle = COLORS.headerBg;
    ctx.fillRect(x, y, columnWidth, headerHeight);
    strokeRect(x, y, columnWidth, headerHeight);

    drawText(header, x, y, columnWidth, headerHeight, {
      size: 16,
      weight: "bold",
      color: COLORS.headerText,
    });
  });

  y += headerHeight;

  // Rows
  data.rows.forEach((row, rowIndex) => {
    const palette = COLORS.rows[row.status];

    const cells: {
      value: string;
      size: number;
      weight?: string;
      color: string;
    }[] = [
      { value: String(rowIndex + 1), size: 15, color: COLORS.rowText },
      { value: row.name, size: 19, weight: "bold", color: COLORS.rowText },
      { value: getVehicleLabel(data, row.vehicleType), size: 15, color: COLORS.rowText },
      { value: String(row.target), size: 16, color: COLORS.rowText },
      { value: String(row.achieved), size: 16, weight: "bold", color: palette.achieved },
      {
        value: getStatusLabel(data, row, { icon: true, isolate: true }),
        size: 15,
        weight: "bold",
        color: palette.status,
      },
    ];

    cells.forEach((cell, index) => {
      const x = columnX[index];
      const columnWidth = IMAGE_COLUMNS[index];

      ctx.fillStyle = palette.bg;
      ctx.fillRect(x, y, columnWidth, rowHeight);
      strokeRect(x, y, columnWidth, rowHeight);

      drawText(cell.value, x, y, columnWidth, rowHeight, cell);
    });

    y += rowHeight;
  });

  if (data.rows.length === 0) {
    strokeRect(left, y, tableWidth, rowHeight);
    drawText("—", left, y, tableWidth, rowHeight, {
      size: 16,
      color: COLORS.rowText,
    });
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );

  if (!blob) {
    throw new Error("Unable to create image");
  }

  downloadBlob(blob, getFileName(data, "png"));
}

/* =========================================================
   EXCEL EXPORT (exceljs, loaded on demand)
========================================================= */

function argb(hex: string) {
  return `FF${hex.replace("#", "").toUpperCase()}`;
}

export async function exportReportExcel(data: ReportData) {
  const { default: ExcelJS } = await import("exceljs");

  const rtl = data.lang === "ar";
  const text = TEXT[data.lang];

  const workbook = new ExcelJS.Workbook();

  workbook.created = new Date();

  const sheet = workbook.addWorksheet(text.sheet, {
    views: [{ rightToLeft: rtl, showGridLines: false }],
    pageSetup: {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  sheet.columns = [
    { width: 7 },
    { width: 38 },
    { width: 14 },
    { width: 12 },
    { width: 12 },
    { width: 26 },
  ];

  const border = {
    top: { style: "thin" as const, color: { argb: argb(COLORS.grid) } },
    left: { style: "thin" as const, color: { argb: argb(COLORS.grid) } },
    bottom: { style: "thin" as const, color: { argb: argb(COLORS.grid) } },
    right: { style: "thin" as const, color: { argb: argb(COLORS.grid) } },
  };

  const center = {
    vertical: "middle" as const,
    horizontal: "center" as const,
    readingOrder: rtl ? ("rtl" as const) : ("ltr" as const),
  };

  const fill = (hex: string) => ({
    type: "pattern" as const,
    pattern: "solid" as const,
    fgColor: { argb: argb(hex) },
  });

  // Title
  sheet.mergeCells("A1:F1");

  const title = sheet.getCell("A1");

  title.value = text.title[data.period];
  title.font = { name: "Tahoma", size: 16, bold: true, color: { argb: argb(COLORS.titleText) } };
  title.fill = fill(COLORS.titleBg);
  title.alignment = center;
  sheet.getRow(1).height = 34;

  // Info row
  const infoCells = getInfoCells(data);
  const infoRanges = [
    ["A2", "B2"],
    ["C2", "D2"],
    ["E2", "F2"],
  ];

  infoCells.forEach((value, index) => {
    const [from, to] = infoRanges[index];

    sheet.mergeCells(`${from}:${to}`);

    const cell = sheet.getCell(from);

    cell.value = value;
    cell.font = { name: "Tahoma", size: 11, bold: true, color: { argb: argb(COLORS.infoText) } };
    cell.fill = fill(COLORS.infoBg);
    cell.alignment = center;
    cell.border = border;
  });

  sheet.getRow(2).height = 24;
  sheet.getRow(3).height = 12;

  // Header
  const header = sheet.getRow(4);

  header.values = [...text.headers];
  header.height = 26;

  header.eachCell((cell) => {
    cell.font = { name: "Tahoma", size: 12, bold: true, color: { argb: argb(COLORS.headerText) } };
    cell.fill = fill(COLORS.headerBg);
    cell.alignment = center;
    cell.border = border;
  });

  // Rows
  data.rows.forEach((row, index) => {
    const palette = COLORS.rows[row.status];

    const excelRow = sheet.addRow([
      index + 1,
      row.name,
      getVehicleLabel(data, row.vehicleType),
      row.target,
      row.achieved,
      getStatusLabel(data, row, { icon: true, isolate: false }),
    ]);

    excelRow.height = 26;

    excelRow.eachCell((cell, columnNumber) => {
      const isName = columnNumber === 2;
      const isAchieved = columnNumber === 5;
      const isStatus = columnNumber === 6;

      cell.fill = fill(palette.bg);
      cell.border = border;
      cell.alignment = center;
      cell.font = {
        name: "Tahoma",
        size: isName ? 13 : 11,
        bold: isName || isAchieved || isStatus,
        color: {
          argb: argb(
            isStatus ? palette.status : isAchieved ? palette.achieved : COLORS.rowText,
          ),
        },
      };
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();

  downloadBlob(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    getFileName(data, "xlsx"),
  );
}
