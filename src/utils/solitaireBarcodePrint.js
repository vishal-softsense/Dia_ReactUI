// Dynamic Solitaire Diamond Barcode Sticker Print Utility
// Built for Zebra ZD230 (203 DPI thermal printer) & any standard Windows label printer.
// Default sticker size: 70 mm x 30 mm (560 x 240 dots @ 203 DPI), fully configurable.
// Supports:
//  1) Direct native ZPL II printing via Zebra Browser Print (localhost:9100 / https://localhost:9101)
//     when installed on the client PC (silent 1-click printing, razor-sharp 203 DPI thermal bars).
//  2) Zero-install Windows System Print Dialog fallback using crisp ISO Code 128 vector SVG
//     and exact @page sizing (works immediately with any installed Zebra ZD230 Windows driver).

import { encodeCode128, generateCode128Svg } from "./jewelleryBarcodeTagPrint";

export const SOLITAIRE_LABEL_SETTINGS_KEY = "solitaire_barcode_label_settings_v2";

export const DEFAULT_SOLITAIRE_LABEL_SETTINGS = {
  labelWidthMm: 70,
  labelHeightMm: 30,
  barcodeSource: "cNo", // "cNo" (Report/Cert No, fallback lotNo) | "lotNo" (Stock ID)
  showGrowth: true, // e.g., CTS-1.54 CVD
  offsetXmm: 0,
  offsetYmm: 0,
  dpi: 203, // Zebra ZD230 standard resolution
  preferredPrinter: ""
};

const ZEBRA_ENDPOINTS = [
  "http://127.0.0.1:9100",
  "https://127.0.0.1:9101",
  "http://localhost:9100",
  "https://localhost:9101"
];

// ---------------------------------------------------------------------------
// 1. Diamond Field Normalizers & Short-Code Formatters
// ---------------------------------------------------------------------------
const SHAPE_SHORT_MAP = {
  ROUND: "RD",
  "ROUND BRILLIANT": "RD",
  "ROUND MODIFIED BRILLIANT": "RD",
  RBC: "RD",
  BR: "RD",
  RD: "RD",
  "CUSHION MODIFIED BRILLIANT": "CMB",
  "SQUARE CUSHION MODIFIED BRILLIANT": "CMB",
  "CUSHION MODIFIED": "CMB",
  CMB: "CMB",
  "CUSHION BRILLIANT": "CB",
  CUSHION: "CU",
  "ANTIQUE CUSHION CUT": "ACC",
  "ANTIQUE CUSHION": "ACC",
  "OLD MINE BRILLIANT": "OMB",
  "OLD EUROPEAN BRILLIANT": "OEC",
  EUROPEANCUT: "EC",
  MARQUISE: "MQ",
  "MARQUISE BRILLIANT": "MQ",
  "MARQUISE MODIFIED BRILLIANT": "MQ",
  MQ: "MQ",
  OVAL: "OV",
  "OVAL BRILLIANT": "OV",
  "OVAL MODIFIED BRILLIANT": "OV",
  OV: "OV",
  PEAR: "PR",
  "PEAR BRILLIANT": "PR",
  "PEAR MODIFIED BRILLIANT": "PR",
  PS: "PR",
  PR: "PR",
  EMERALD: "EM",
  "EMERALD CUT": "EM",
  "SQUARE EMERALD": "SQE",
  "SQUARE EMERALD CUT": "SQE",
  EM: "EM",
  PRINCESS: "PRN",
  "PRINCESS CUT": "PRN",
  PRN: "PRN",
  RADIANT: "RAD",
  "RADIANT CUT": "RAD",
  "SQUARE RADIANT": "SQR",
  "CUT-CORNERED RECTANGULAR MODIFIED BRILLIANT": "RAD",
  "CUT-CORNERED SQUARE MODIFIED BRILLIANT": "SQR",
  RA: "RAD",
  RAD: "RAD",
  ASSCHER: "AS",
  AS: "AS",
  HEART: "HT",
  HEARTS: "HT",
  "HEART BRILLIANT": "HT",
  "HEART MODIFIED BRILLIANT": "HT",
  HE: "HT",
  HT: "HT",
  TRILLIANT: "TR",
  TRIANGLE: "TR",
  "TRIANGULAR BRILLIANT": "TR",
  BAGUETTE: "BG",
  "TAPERED BAGUETTE": "TBG",
  "HALF MOON": "HM",
  SHIELD: "SHD",
  KITE: "KT",
  HEXAGONAL: "HEX",
  OCTAGONAL: "OCT",
  LOZENGE: "LOZ",
  ROSE: "RS"
};

const GRADE_SHORT_MAP = {
  "SUPER IDEAL": "SID",
  IDEAL: "ID",
  ID: "ID",
  EXCELLENT: "EX",
  EX: "EX",
  "VERY GOOD": "VG",
  VG: "VG",
  GOOD: "GD",
  GD: "GD",
  FAIR: "FR",
  FR: "FR",
  POOR: "PR",
  PR: "PR"
};

const FLUORO_SHORT_MAP = {
  NONE: "NON",
  NON: "NON",
  NIL: "NON",
  N: "NON",
  FAINT: "FNT",
  FNT: "FNT",
  F: "FNT",
  SLIGHT: "SLT",
  "VERY SLIGHT": "VSL",
  MEDIUM: "MED",
  MED: "MED",
  M: "MED",
  STRONG: "STG",
  STG: "STG",
  S: "STG",
  "VERY STRONG": "VST",
  VST: "VST",
  VS: "VST"
};

export function cleanText(v) {
  if (v === null || v === undefined) return "";
  return String(v).replace(/\s+/g, " ").trim();
}

export function formatShapeShort(shape) {
  const s = cleanText(shape).toUpperCase();
  if (!s) return "";
  if (SHAPE_SHORT_MAP[s]) return SHAPE_SHORT_MAP[s];
  if (s.includes("CUSHION") && s.includes("MODIFIED")) return "CMB";
  if (s.includes("CUSHION") && s.includes("ANTIQUE")) return "ACC";
  if (s.includes("CUSHION")) return "CU";
  if (s.includes("MARQUISE")) return "MQ";
  if (s.includes("ROUND")) return "RD";
  if (s.includes("OVAL")) return "OV";
  if (s.includes("PEAR")) return "PR";
  if (s.includes("EMERALD")) return "EM";
  if (s.includes("PRINCESS")) return "PRN";
  if (s.includes("RADIANT")) return "RAD";
  if (s.includes("HEART")) return "HT";
  if (s.includes("ASSCHER")) return "AS";
  if (s.includes("TRILLIANT") || s.includes("TRIANG")) return "TR";
  if (s.includes("BAGUETTE")) return "BG";
  if (s.length <= 4) return s;
  return s.replace(/[^A-Z0-9]/g, "").slice(0, 4);
}

export function formatGradeShort(grade) {
  const g = cleanText(grade).toUpperCase();
  if (!g) return "";
  return GRADE_SHORT_MAP[g] || g.slice(0, 3);
}

export function formatFluoroShort(fl) {
  const f = cleanText(fl).toUpperCase();
  if (!f) return "";
  if (FLUORO_SHORT_MAP[f]) return FLUORO_SHORT_MAP[f];
  // Handle values like "NONE BLUE", "FAINT BLUE", "MEDIUM BLUE"
  const firstWord = f.split(" ")[0];
  if (FLUORO_SHORT_MAP[firstWord]) return FLUORO_SHORT_MAP[firstWord];
  return f.slice(0, 4);
}

export function formatClarityShort(clarity) {
  // Turns "VS 1" -> "VS1", "VVS 2" -> "VVS2", "SI 1" -> "SI1"
  return cleanText(clarity).toUpperCase().replace(/\s+/g, "");
}

export function formatCarats2(carats) {
  const n = Number(carats);
  if (!Number.isFinite(n) || n <= 0) return "";
  return n.toFixed(2);
}

export function formatPercent2(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return "";
  return `${n.toFixed(2)}%`;
}

export function extractGrowthType(row) {
  if (!row) return "";
  const explicit = cleanText(
    row.growthType ||
      row.GrowthType ||
      row.growth ||
      row.Growth ||
      row.growt ||
      row.GROWT ||
      row.typeID ||
      row.TypeID
  ).toUpperCase();

  if (explicit) {
    if (/\bCVD\b|CHEMICAL\s+VAPOR/i.test(explicit)) return "CVD";
    if (/\bHPHT\b|HIGH\s+PRESSURE/i.test(explicit)) return "HPHT";
    if (/NATURAL|\bNAT\b/i.test(explicit)) return "NAT";
    if (explicit.length <= 6) return explicit;
  }

  const textSources = [
    row.comments || row.Comments,
    row.remarks || row.Remarks,
    row.memberComments || row.MemberComments,
    row.productType || row.ProductType,
    row.category || row.Category
  ]
    .filter(Boolean)
    .join(" ");

  if (/\bCVD\b|Chemical\s+Vapor\s+Deposition/i.test(textSources)) return "CVD";
  if (/\bHPHT\b|High\s+Pressure\s+High\s+Temperature/i.test(textSources)) return "HPHT";

  return "";
}

export function formatMeasurements(row) {
  if (!row) return "";
  const rawDiam = cleanText(row.diam || row.Diam || row.measurement || row.Measurement);
  if (rawDiam && !/^0+(\.0+)?[-x*\s]+0+(\.0+)?[-x*\s]+0+(\.0+)?$/i.test(rawDiam)) {
    return rawDiam.replace(/\s+/g, "");
  }

  const len = Number(row.length ?? row.Length);
  const wid = Number(row.width ?? row.Width);
  const dep = Number(row.depth ?? row.Depth);
  if (len > 0 && wid > 0 && dep > 0) {
    return `${len.toFixed(2)}-${wid.toFixed(2)}*${dep.toFixed(2)}`;
  }
  return "";
}

export function formatLabCert(lab, cNo) {
  const cleanLab = cleanText(lab).toUpperCase();
  const cleanCert = cleanText(cNo);
  if (cleanLab && cleanCert) return `${cleanLab}-${cleanCert}`;
  return cleanCert || cleanLab || "";
}

// ---------------------------------------------------------------------------
// 2. Row Extraction & Sticker Model Builder
// ---------------------------------------------------------------------------
export function extractSolitaireLabelRows(rows = []) {
  if (!Array.isArray(rows)) return [];
  return rows.map((row, idx) => {
    const lotNo = cleanText(row.lotNo || row.LotNo || row.clientRef || row.ClientRef || row.stockId || row.StockID);
    const cNo = cleanText(row.cNo || row.CNo || row.reportNo || row.ReportNo || row.certificateNo || row.CertificateNo);
    const lab = cleanText(row.lab || row.LAB);
    const shapeRaw = cleanText(row.shape || row.Shape);
    const shapeShort = formatShapeShort(shapeRaw);
    const carats = Number(row.carats ?? row.Carats ?? row.size ?? row.Size ?? 0) || 0;
    const color = cleanText(row.color || row.Color).toUpperCase();
    const clarity = formatClarityShort(row.clarity || row.Clarity);
    const cut = formatGradeShort(row.prop || row.Prop || row.cut || row.Cut);
    const pol = formatGradeShort(row.pol || row.Pol || row.polish || row.Polish);
    const sym = formatGradeShort(row.sym || row.Sym || row.symmetry || row.Symmetry);
    const fl = formatFluoroShort(row.fl || row.FL || row.floro || row.Floro);
    const tDep = Number(row.tDep ?? row.TDep ?? row.depthPer ?? row.DepthPer ?? 0) || 0;
    const tabPer = Number(row.tabPer ?? row.TabPer ?? row.tablePer ?? row.TablePer ?? 0) || 0;
    const diam = formatMeasurements(row);
    const growth = extractGrowthType(row);

    return {
      key: `${lotNo || cNo || "stone"}-${idx}`,
      selected: true,
      copies: 1,
      lotNo,
      cNo,
      lab,
      shapeRaw,
      shapeShort,
      carats,
      color,
      clarity,
      cut,
      pol,
      sym,
      fl,
      tDep,
      tabPer,
      diam,
      growth
    };
  });
}

export function getSolitaireBarcodeValue(row, settings = DEFAULT_SOLITAIRE_LABEL_SETTINGS) {
  if (!row) return "";
  if (settings.barcodeSource === "lotNo") {
    return cleanText(row.lotNo || row.cNo);
  }
  // Default: Report / Cert No (fallback to Stock ID if Cert No is empty)
  return cleanText(row.cNo || row.lotNo);
}

export function buildSolitaireStickerModel(row, settings = DEFAULT_SOLITAIRE_LABEL_SETTINGS) {
  const barcodeValue = getSolitaireBarcodeValue(row, settings);
  const caratsText = formatCarats2(row.carats);
  const growthSuffix = settings.showGrowth && row.growth ? ` ${row.growth}` : "";
  const ctsLine = caratsText ? `CTS-${caratsText}${growthSuffix}` : (settings.showGrowth && row.growth ? row.growth : "");
  const colLine = row.color ? `COL-${row.color}` : "";
  const claLine = row.clarity ? `CLA-${row.clarity}` : "";
  const cpsLine = [row.cut, row.pol, row.sym].filter(Boolean).join(" ");
  const flLine = row.fl ? `FL-${row.fl}` : "";

  const shpLine = row.shapeShort ? `SHP-${row.shapeShort}` : "";
  const tdStr = formatPercent2(row.tDep);
  const tbStr = formatPercent2(row.tabPer);
  const tdTbParts = [];
  if (tdStr) tdTbParts.push(`TD-${tdStr}`);
  if (tbStr) tdTbParts.push(`TB-${tbStr}`);
  const tdTbLine = tdTbParts.join(" ");
  const labCertLine = formatLabCert(row.lab, row.cNo);
  const mmLine = row.diam ? `MM- ${row.diam}` : "";

  return {
    stockId: row.lotNo || row.cNo || "",
    barcodeValue,
    ctsLine,
    colLine,
    claLine,
    cpsLine,
    flLine,
    shpLine,
    tdTbLine,
    labCertLine,
    mmLine
  };
}

export function resolveSolitaireLabelDimsMm(settings = DEFAULT_SOLITAIRE_LABEL_SETTINGS) {
  const w = Number(settings.labelWidthMm);
  const h = Number(settings.labelHeightMm);
  return {
    widthMm: Number.isFinite(w) && w >= 25 && w <= 120 ? w : DEFAULT_SOLITAIRE_LABEL_SETTINGS.labelWidthMm,
    heightMm: Number.isFinite(h) && h >= 15 && h <= 80 ? h : DEFAULT_SOLITAIRE_LABEL_SETTINGS.labelHeightMm
  };
}

// ---------------------------------------------------------------------------
// 3. Native Zebra ZPL II Builder (203 DPI for Zebra ZD230)
// ---------------------------------------------------------------------------
function zplSanitize(text) {
  return String(text ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\^~]/g, " ")
    .trim();
}

export function buildZebraZplForRow(row, settings = DEFAULT_SOLITAIRE_LABEL_SETTINGS, copies = 1) {
  const { widthMm, heightMm } = resolveSolitaireLabelDimsMm(settings);
  const dpi = Number(settings.dpi) === 300 ? 300 : 203;
  const dotsPerMm = dpi / 25.4;

  const pw = Math.round(widthMm * dotsPerMm); // 70mm @ 203dpi = 559 dots
  const ll = Math.round(heightMm * dotsPerMm); // 30mm @ 203dpi = 240 dots
  const ox = Math.round((Number(settings.offsetXmm) || 0) * dotsPerMm);
  const oy = Math.round((Number(settings.offsetYmm) || 0) * dotsPerMm);

  const scaleX = pw / 560;
  const scaleY = ll / 240;
  const sx = (v) => Math.max(0, Math.round(v * scaleX) + ox);
  const sy = (v) => Math.max(0, Math.round(v * scaleY) + oy);
  const fh = (v) => Math.max(14, Math.round(v * scaleY));
  const fw = (v) => Math.max(12, Math.round(v * scaleX));

  const m = buildSolitaireStickerModel(row, settings);
  const qty = Math.max(1, Math.min(999, parseInt(copies, 10) || 1));

  // Compute exact Code 128 module width so barcode never clips on 70mm (559 dots @ 203 DPI)
  const encodedLen = encodeCode128(m.barcodeValue).length;
  const estModules = encodedLen > 0 ? encodedLen * 11 + 2 : 0;
  const availBarDots = Math.max(120, pw - sx(238) - 16);
  const byWidth = estModules > 0 && estModules * 2 <= availBarDots ? 2 : 1;
  const barHeight = Math.max(36, Math.round(54 * scaleY));

  const lines = [
    "^XA",
    "^CI28",
    `^PW${pw}`,
    `^LL${ll}`,
    "^LH0,0",
    // Top-left: Bold Stock ID (e.g., CAM-5137)
    `^FO${sx(18)},${sy(14)}^A0N,${fh(38)},${fw(34)}^FD${zplSanitize(m.stockId)}^FS`
  ];

  // Top-right: Crisp Code 128 Barcode (Mode A = auto Subset B/C compression, no text below)
  if (m.barcodeValue) {
    lines.push(
      `^FO${sx(242)},${sy(12)}^BY${byWidth},2,${barHeight}^BCN,${barHeight},N,N,N,A^FD${zplSanitize(m.barcodeValue)}^FS`
    );
  }

  // Left Column (CTS, COL, CLA, Cut/Pol/Sym, FL)
  const leftFontH = fh(24);
  const leftFontW = fw(22);
  // Auto-narrow font width slightly for long fancy colors (e.g., COL-VERY LIGHT BROWN) so it never touches SHP
  const colFontW = m.colLine.length > 15 ? fw(17) : leftFontW;
  const shpX = m.colLine.length > 15 ? sx(365) : sx(275);
  if (m.ctsLine) lines.push(`^FO${sx(20)},${sy(60)}^A0N,${leftFontH},${leftFontW}^FD${zplSanitize(m.ctsLine)}^FS`);
  if (m.colLine) lines.push(`^FO${sx(20)},${sy(92)}^A0N,${leftFontH},${colFontW}^FD${zplSanitize(m.colLine)}^FS`);
  if (m.claLine) lines.push(`^FO${sx(20)},${sy(124)}^A0N,${leftFontH},${leftFontW}^FD${zplSanitize(m.claLine)}^FS`);
  if (m.cpsLine) lines.push(`^FO${sx(52)},${sy(156)}^A0N,${leftFontH},${leftFontW}^FD${zplSanitize(m.cpsLine)}^FS`);
  if (m.flLine) lines.push(`^FO${sx(20)},${sy(188)}^A0N,${leftFontH},${leftFontW}^FD${zplSanitize(m.flLine)}^FS`);

  // Right Column (SHP, TD/TB, LAB-CERT, MM)
  const rightFontH = fh(24);
  const rightFontW = fw(22);
  if (m.shpLine) lines.push(`^FO${shpX},${sy(92)}^A0N,${rightFontH},${rightFontW}^FD${zplSanitize(m.shpLine)}^FS`);
  if (m.tdTbLine) lines.push(`^FO${sx(205)},${sy(124)}^A0N,${rightFontH},${rightFontW}^FD${zplSanitize(m.tdTbLine)}^FS`);
  if (m.labCertLine) lines.push(`^FO${sx(205)},${sy(156)}^A0N,${rightFontH},${rightFontW}^FD${zplSanitize(m.labCertLine)}^FS`);
  if (m.mmLine) lines.push(`^FO${sx(205)},${sy(188)}^A0N,${rightFontH},${rightFontW}^FD${zplSanitize(m.mmLine)}^FS`);

  lines.push(`^PQ${qty},0,1,Y`);
  lines.push("^XZ");
  return lines.join("\r\n");
}

// ---------------------------------------------------------------------------
// 4. Silent Zebra Browser Print Detection & Direct ZPL Printing
// ---------------------------------------------------------------------------
async function fetchWithTimeout(url, options = {}, timeoutMs = 1200) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function detectZebraBrowserPrint() {
  const attempts = ZEBRA_ENDPOINTS.map(async (baseUrl) => {
    const res = await fetchWithTimeout(`${baseUrl}/available`, { method: "GET" }, 1100);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const list = Array.isArray(data?.printer) ? data.printer : [];
    const printers = list.map((p) => ({
      name: p.name || p.uid || "Zebra Printer",
      uid: p.uid || p.name || "",
      connection: p.connection || "usb",
      deviceType: p.deviceType || "printer",
      manufacturer: p.manufacturer || "Zebra Technologies",
      raw: p
    }));
    return { baseUrl, printers };
  });

  try {
    const first = await Promise.any(attempts);
    return { connected: true, baseUrl: first.baseUrl, printers: first.printers };
  } catch {
    return { connected: false, baseUrl: null, printers: [] };
  }
}

export async function printSolitaireLabelsViaZebra({ baseUrl, printerDevice, rows, settings }) {
  if (!baseUrl || !printerDevice) {
    throw new Error("Zebra Browser Print service is not connected.");
  }

  const zplBatch = rows
    .filter((r) => r.selected && (parseInt(r.copies, 10) || 0) > 0)
    .map((r) => buildZebraZplForRow(r, settings, r.copies))
    .join("\r\n");

  if (!zplBatch) {
    throw new Error("Please select at least one stone to print.");
  }

  const res = await fetchWithTimeout(
    `${baseUrl}/write`,
    {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        device: printerDevice.raw || printerDevice,
        data: zplBatch
      })
    },
    10000
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(errText || `Zebra print failed (HTTP ${res.status})`);
  }

  return true;
}

// ---------------------------------------------------------------------------
// 5. Universal Browser Print (Zero-Install — Works with Zebra ZD230 Windows Driver)
// ---------------------------------------------------------------------------
function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildSolitaireStickerHtml(row, settings = DEFAULT_SOLITAIRE_LABEL_SETTINGS) {
  const m = buildSolitaireStickerModel(row, settings);
  // ISO/IEC 15417 recommends >= 10-module quiet zone for reliable handheld & mobile scanning
  const svg = m.barcodeValue
    ? generateCode128Svg(m.barcodeValue, { height: 28, quietZone: 6 })
    : "";

  const isLongColor = m.colLine.length > 14;
  const isVeryLongColor = m.colLine.length > 18;
  const idLen = (m.stockId || "").length;
  const idSizeClass =
    idLen >= 12 ? "sol-id-xs" : idLen >= 10 ? "sol-id-sm" : idLen >= 9 ? "sol-id-md" : "";

  const colShpRowHtml = isLongColor
    ? `<div class="sol-row sol-row-colshp">
          <div class="sol-col-text ${isVeryLongColor ? "sol-col-compact" : ""}">${escapeHtml(m.colLine)}</div>
          <div class="sol-shp-text">${escapeHtml(m.shpLine)}</div>
        </div>`
    : `<div class="sol-row">
          <div class="sol-left">${escapeHtml(m.colLine)}</div>
          <div class="sol-right sol-shp-aligned">${escapeHtml(m.shpLine)}</div>
        </div>`;

  return `
    <div class="sol-sticker">
      <div class="sol-top">
        <div class="sol-stock-id ${idSizeClass}">${escapeHtml(m.stockId)}</div>
        <div class="sol-barcode">${svg}</div>
      </div>
      <div class="sol-rows">
        <div class="sol-row">
          <div class="sol-left sol-full">${escapeHtml(m.ctsLine)}</div>
        </div>
        ${colShpRowHtml}
        <div class="sol-row">
          <div class="sol-left">${escapeHtml(m.claLine)}</div>
          <div class="sol-right">${escapeHtml(m.tdTbLine)}</div>
        </div>
        <div class="sol-row">
          <div class="sol-left sol-cps">${escapeHtml(m.cpsLine)}</div>
          <div class="sol-right">${escapeHtml(m.labCertLine)}</div>
        </div>
        <div class="sol-row">
          <div class="sol-left">${escapeHtml(m.flLine)}</div>
          <div class="sol-right">${escapeHtml(m.mmLine)}</div>
        </div>
      </div>
    </div>
  `;
}

export function printSolitaireLabelsViaBrowser({ rows, settings = DEFAULT_SOLITAIRE_LABEL_SETTINGS }) {
  const { widthMm, heightMm } = resolveSolitaireLabelDimsMm(settings);
  const offsetX = Number(settings.offsetXmm) || 0;
  const offsetY = Number(settings.offsetYmm) || 0;

  const stickerPages = [];
  rows
    .filter((r) => r.selected)
    .forEach((row) => {
      const copies = Math.max(1, Math.min(999, parseInt(row.copies, 10) || 1));
      const stickerHtml = buildSolitaireStickerHtml(row, settings);
      for (let c = 0; c < copies; c++) {
        stickerPages.push(`<div class="sol-page">${stickerHtml}</div>`);
      }
    });

  if (!stickerPages.length) {
    throw new Error("Please select at least one stone to print.");
  }

  const safeWidthMm = Math.max(20, widthMm - 0.5);
  const safeHeightMm = Math.max(12, heightMm - 0.5);
  const fontScale = Math.min(widthMm / 70, heightMm / 30);
  const idPt = (16.2 * fontScale).toFixed(2);
  const idMdPt = (15.5 * fontScale).toFixed(2);
  const idSmPt = (13.8 * fontScale).toFixed(2);
  const idXsPt = (12.0 * fontScale).toFixed(2);
  const linePt = (9.0 * fontScale).toFixed(2);
  const compactColPt = (7.8 * fontScale).toFixed(2);
  const barH = (7.8 * fontScale).toFixed(2);

  // IMPORTANT for Zebra ZD230 / Windows thermal drivers:
  // On Zebra Windows drivers, 70mm (across printhead) x 30mm (feed) is defined as PORTRAIT.
  // Specifying "@page { size: 70mm 30mm; }" makes Chrome see width > height and force LANDSCAPE,
  // which causes the Zebra driver to rotate the label 90° sideways and clip it!
  // Using "@page { margin: 0; }" + safeWidthMm/safeHeightMm (0.5mm inset) lets Chrome keep Portrait
  // and prevents Chrome sub-pixel rounding from feeding a blank sticker after each label.
  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Solitaire Barcode Labels</title>
  <style>
    @page {
      margin: 0;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    html, body {
      width: 100%;
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: Consolas, "Courier New", "Lucida Console", monospace;
    }
    .sol-page {
      position: relative;
      left: ${offsetX.toFixed(2)}mm;
      top: ${offsetY.toFixed(2)}mm;
      width: ${safeWidthMm.toFixed(2)}mm;
      height: ${safeHeightMm.toFixed(2)}mm;
      margin: 0 auto;
      page-break-after: always;
      break-after: page;
      page-break-inside: avoid;
      break-inside: avoid;
      overflow: hidden;
      padding: 1.5mm 2.0mm 1.2mm 2.2mm;
      display: flex;
      flex-direction: column;
    }
    .sol-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .sol-sticker {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .sol-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.8mm;
      height: ${barH}mm;
      margin-bottom: 0.5mm;
    }
    .sol-stock-id {
      flex: 0 0 49%;
      width: 49%;
      font-family: Consolas, "Lucida Console", "Courier New", monospace;
      font-size: ${idPt}pt;
      font-weight: 700;
      letter-spacing: 0.9px;
      line-height: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .sol-stock-id.sol-id-md { font-size: ${idMdPt}pt; letter-spacing: 0.6px; }
    .sol-stock-id.sol-id-sm { font-size: ${idSmPt}pt; letter-spacing: 0.3px; }
    .sol-stock-id.sol-id-xs { font-size: ${idXsPt}pt; letter-spacing: 0; }
    .sol-barcode {
      flex: 0 0 50%;
      width: 50%;
      height: ${barH}mm;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      overflow: hidden;
    }
    .sol-barcode svg {
      width: 100%;
      height: 100%;
      display: block;
    }
    .sol-rows {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      width: 100%;
      flex: 1;
    }
    .sol-row {
      display: flex;
      align-items: baseline;
      width: 100%;
      gap: 1.5mm;
      font-size: ${linePt}pt;
      font-weight: 700;
      letter-spacing: 0.45px;
      line-height: 1.16;
      min-height: 1.16em;
    }
    .sol-left {
      width: 38%;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .sol-left.sol-full {
      width: 100%;
    }
    .sol-right {
      width: 62%;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .sol-row-colshp {
      justify-content: space-between;
    }
    .sol-col-text {
      flex: 1 1 auto;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .sol-col-compact {
      font-size: ${compactColPt}pt;
      letter-spacing: 0.15px;
    }
    .sol-shp-text {
      flex: 0 0 auto;
      padding-right: 10.5mm;
      white-space: nowrap;
    }
    .sol-shp-aligned {
      padding-left: 7.5mm;
    }
    .sol-cps {
      padding-left: 0;
    }
  </style>
</head>
<body>
  ${stickerPages.join("")}
</body>
</html>`;

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1000);
  };

  setTimeout(() => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      cleanup();
    }
  }, 200);
}

