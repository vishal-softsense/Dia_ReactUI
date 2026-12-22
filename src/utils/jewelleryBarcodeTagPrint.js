// Dynamic Jewellery Barcode Tag Print Utility
// Engineered for DYMO LabelWriter 550 Turbo (300 DPI, Windows 11) + DYMO 30373 RatTail (7/8" x 15/16" / 22 mm x 24 mm)
// and any standard thermal label printer (Chrome, Edge, Firefox, Safari).
//  - Default Layout: "fold" (Front + Back fold-over DYMO 30373 — 24mm x 22mm split along center fold crease):
//      * FRONT half (24 x 11 mm): Left [G14W, Stock ID, Remarks/Category, G : 7.560, N : 6.160] + Right [QR Code]
//      * BACK half  (24 x 11 mm, rotated 180° on print so it reads upright when folded):
//        [Dia Pcs, Dia Carats, Dia Quality/Clarity/SubCategory, optional Stone / Price / Company]
//  - Optional Layout: "single" (Single-face 22 x 24 mm) & "code128" (1D linear barcode).

import { generateQrCodeSvg } from "./qrCodeSvg.js";

const DYMO_PORTS = [41951, 41952, 41953, 41954, 41955, 41956, 41957, 41958, 41959, 41960];

export const DYMO_CUSTOM_TEMPLATE_KEY = "jewellery_dymo_custom_xml_v1";
export const TAG_SETTINGS_STORAGE_KEY = "jewellery_barcode_tag_settings_v5";

export const DEFAULT_TAG_SETTINGS = {
  tagLayout: "fold", // "fold" (Front + Back DYMO 30373 fold-over) | "single" (1-sided flat face)
  barcodeType: "qr", // "qr" (QR Code on right — default) | "code128" (1D linear barcode)
  barcodeSource: "lotNo", // "lotNo" | "certificateNo" | "itemName"
  orientation: "landscape", // "landscape" (24mm W x 22mm H -> two 24x11mm Front/Back halves) | "portrait" (22mm W x 24mm H)
  labelWidthMm: 24, // DYMO 30373 RatTail printable face: 15/16" (~24mm)
  labelHeightMm: 22, // DYMO 30373 RatTail printable face: 7/8" (~22mm = 11mm Front + 11mm Back)
  rotateBack180: true, // Rotate Back half 180° when printing so it reads upright after folding
  dymoLabelName: "30373",
  showRemarks: true, // Remarks / Category / Description (e.g. "Customer Order")
  showPrice: false,
  showStone: false,
  showCompany: false,
  showZeroDia: false,
  offsetXmm: 0,
  offsetYmm: 0,
  preferredPrinter: ""
};

// ---------------------------------------------------------------------------
// 1. Official ISO/IEC 15417 Code 128 Pattern Table (0..106)
// ---------------------------------------------------------------------------
const CODE128_PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112"
];

const START_B = 104;
const START_C = 105;
const CODE_B = 100;
const CODE_C = 99;
const STOP_CODE = 106;

export function encodeCode128(rawText) {
  const text = String(rawText ?? "").replace(/[^\x20-\x7E]/g, "").trim();
  if (!text) return [];

  const isAllEvenDigits = /^\d{4,}$/.test(text) && text.length % 2 === 0;
  const codes = [];

  if (isAllEvenDigits) {
    codes.push(START_C);
    for (let i = 0; i < text.length; i += 2) {
      codes.push(parseInt(text.slice(i, i + 2), 10));
    }
  } else {
    let mode = "B";
    let i = 0;
    const leadingDigits = text.match(/^\d+/)?.[0]?.length || 0;
    if (leadingDigits >= 4 && leadingDigits % 2 === 0) {
      mode = "C";
      codes.push(START_C);
    } else {
      codes.push(START_B);
    }

    while (i < text.length) {
      if (mode === "C") {
        if (i + 2 <= text.length && /^\d\d$/.test(text.slice(i, i + 2))) {
          codes.push(parseInt(text.slice(i, i + 2), 10));
          i += 2;
        } else {
          codes.push(CODE_B);
          mode = "B";
        }
      } else {
        const remDigits = text.slice(i).match(/^\d+/)?.[0]?.length || 0;
        if (remDigits >= 4 && remDigits % 2 === 0) {
          codes.push(CODE_C);
          mode = "C";
        } else if (remDigits >= 6) {
          codes.push(text.charCodeAt(i) - 32);
          i += 1;
          codes.push(CODE_C);
          mode = "C";
        } else {
          codes.push(text.charCodeAt(i) - 32);
          i += 1;
        }
      }
    }
  }

  let sum = codes[0];
  for (let idx = 1; idx < codes.length; idx++) {
    sum += codes[idx] * idx;
  }
  codes.push(sum % 103);
  codes.push(STOP_CODE);
  return codes;
}

export function generateCode128Svg(value, { height = 28, quietZone = 6 } = {}) {
  const codes = encodeCode128(value);
  if (!codes.length) return "";

  const bars = [];
  let x = quietZone;
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    if (!pattern) continue;
    for (let i = 0; i < pattern.length; i++) {
      const w = parseInt(pattern[i], 10);
      if (i % 2 === 0) {
        bars.push(`<rect x="${x}" y="0" width="${w}" height="${height}" fill="#000"/>`);
      }
      x += w;
    }
  }

  const totalWidth = x + quietZone;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${height}" width="100%" height="100%" preserveAspectRatio="none" shape-rendering="crispEdges">${bars.join("")}</svg>`;
}

export { generateQrCodeSvg };

// ---------------------------------------------------------------------------
// 2. Dynamic Tag Data Extraction & Formatting (Front + Back RatTail Tag)
// ---------------------------------------------------------------------------
const to3Dec = (val) => {
  const n = Number(val);
  return Number.isFinite(n) ? n.toFixed(3) : "0.000";
};

const toInt = (val) => {
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n) : 0;
};

/**
 * Formats Metal + Purity + Color into jewellery tag short code (e.g. Gold + 14KT + White -> "G14W").
 * If DB metal/purity/color columns are empty (e.g. Mounting rows), tries parsing from description (e.g. "14k WG" -> "G14W").
 */
export function formatMetalPurityColor(metalType, purity, jewColor, fallbackText = "") {
  const mRaw = String(metalType ?? "").trim().toUpperCase();
  const pRaw = String(purity ?? "").trim().toUpperCase();
  const cRaw = String(jewColor ?? "").trim().toUpperCase();

  let mCode = "";
  if (mRaw) {
    if (mRaw.startsWith("GOLD") || mRaw === "G" || mRaw === "AU") mCode = "G";
    else if (mRaw.startsWith("PLAT") || mRaw === "PT") mCode = "PT";
    else if (mRaw.startsWith("SILV") || mRaw === "AG" || mRaw === "S") mCode = "S";
    else if (mRaw.startsWith("BRASS")) mCode = "BR";
    else mCode = mRaw.slice(0, 2);
  }

  let pCode = pRaw.replace(/\s+/g, "");
  if (mCode && pCode) {
    pCode = pCode.replace(/KT$/i, "").replace(/K$/i, "");
  }

  let cCode = "";
  if (cRaw) {
    if (cRaw.startsWith("WHITE") || cRaw === "W" || cRaw === "WG") cCode = "W";
    else if (cRaw.startsWith("YELLOW") || cRaw === "Y" || cRaw === "YG") cCode = "Y";
    else if (cRaw.startsWith("ROSE") || cRaw.startsWith("PINK") || cRaw === "R" || cRaw === "RG") cCode = "R";
    else if (cRaw.includes("TWO") || cRaw.includes("2T") || cRaw.includes("2 ")) cCode = "TT";
    else if (cRaw.includes("TRI") || cRaw.includes("3T") || cRaw.includes("3 ")) cCode = "3T";
    else cCode = cRaw.slice(0, 1);
  }

  const combined = `${mCode}${pCode}${cCode}`.trim();
  if (combined) return combined;

  // Fallback parse from Description / ItemName when DB metal fields are empty (e.g., "14k WG", "18KT YG", "14K ROSE")
  const fb = String(fallbackText ?? "").toUpperCase();
  if (fb) {
    const match = fb.match(/\b(10|14|18|22|24)\s*K(?:T)?\s*(WG|YG|RG|WHITE|YELLOW|ROSE|PINK)?\b/);
    if (match) {
      const kt = match[1];
      const colRaw = match[2] || "";
      const col = colRaw.startsWith("W")
        ? "W"
        : colRaw.startsWith("Y")
          ? "Y"
          : colRaw.startsWith("R") || colRaw.startsWith("P")
            ? "R"
            : "";
      return `G${kt}${col}`;
    }
    if (/\bPT\s*950\b|\bPLATINUM\b/.test(fb)) return "PT950";
  }

  return pRaw || mRaw || "";
}

function buildDiamondQualityCode(diaList, subCategory = "") {
  if (Array.isArray(diaList) && diaList.length > 0) {
    const first = diaList[0] || {};
    const shape = String(first.diamondShape ?? first.DiamondShape ?? "").trim();
    const color = String(first.diamondColor ?? first.DiamondColor ?? "").trim();
    const clarity = String(first.diamondClarity ?? first.DiamondClarity ?? "").trim();
    const dType = String(first.diamondType ?? first.DiamondType ?? "").trim();

    const gradeParts = [color, clarity].filter(Boolean);
    if (gradeParts.length > 0) {
      return [shape ? shape.slice(0, 3).toUpperCase() : "", ...gradeParts].filter(Boolean).join(" ");
    }
    if (shape) return shape.toUpperCase().slice(0, 8);
    if (/lab\s*grown/i.test(dType)) return "LGD";
    if (/natural/i.test(dType)) return "NAT";
  }
  return String(subCategory || "").trim().slice(0, 10);
}

export function resolveTagDimensionsMm(settings = DEFAULT_TAG_SETTINGS) {
  const baseW = Math.max(12, Math.min(120, Number(settings?.labelWidthMm) || 24));
  const baseH = Math.max(12, Math.min(120, Number(settings?.labelHeightMm) || 22));
  const isPortrait = settings?.orientation === "portrait";
  return {
    widthMm: isPortrait ? Math.min(baseW, baseH) : Math.max(baseW, baseH),
    heightMm: isPortrait ? Math.max(baseW, baseH) : Math.min(baseW, baseH),
    isPortrait
  };
}

export function extractJewelleryTagRows(reportData, getJewelleryRow) {
  return (reportData || []).map((item, idx) => {
    const j =
      typeof getJewelleryRow === "function"
        ? getJewelleryRow(item)
        : (item?.Jewellery || item?.jewellery || item || {});
    const diaList = item?.diamondDetails ?? item?.DiamondDetails ?? [];
    const stoneList = item?.stoneDetails ?? item?.StoneDetails ?? [];

    const diaListCarat = diaList.reduce((acc, d) => acc + Number(d?.diamondCarat ?? d?.DiamondCarat ?? 0), 0);
    const diaListPcs = diaList.reduce((acc, d) => acc + Number(d?.diamondPcs ?? d?.DiamondPcs ?? 0), 0);

    // IMPORTANT: Never fall back to j.carats (which is item Qty=1 for Mounting/Jewellery rows!)
    const diaCarat =
      diaListCarat > 0
        ? diaListCarat
        : Number(j?.totalDiamondCarat ?? j?.TotalDiamondCarat ?? 0);
    const diaPcs =
      diaListPcs > 0
        ? diaListPcs
        : Number(j?.totalDiamondQty ?? j?.TotalDiamondQty ?? 0);

    const stoneListCarat = stoneList.reduce(
      (acc, s) =>
        acc +
        Number(s?.diamondCarat ?? s?.DiamondCarat ?? s?.stoneCarat ?? s?.StoneCarat ?? s?.carat ?? s?.Carat ?? 0),
      0
    );
    const stoneListPcs = stoneList.reduce(
      (acc, s) =>
        acc +
        Number(s?.diamondPcs ?? s?.DiamondPcs ?? s?.stonePcs ?? s?.StonePcs ?? s?.pcs ?? s?.Pcs ?? 0),
      0
    );
    const stoneCarat =
      stoneListCarat > 0
        ? stoneListCarat
        : Number(j?.totalStoneCarat ?? j?.TotalStoneCarat ?? 0);
    const stonePcs =
      stoneListPcs > 0
        ? stoneListPcs
        : Number(j?.totalStoneQty ?? j?.TotalStoneQty ?? 0);

    const lotNo = String(
      j?.lotNo ?? j?.LotNo ?? j?.stock_ID ?? j?.Stock_ID ?? j?.stockId ?? j?.StockID ?? ""
    ).trim();
    const certificateNo = String(
      j?.certificateNo ?? j?.CertificateNo ?? j?.cNo ?? j?.CNo ?? j?.jewelleryCerNo ?? j?.JewelleryCerNo ?? ""
    ).trim();
    const metalType = String(j?.metalType ?? j?.MetalType ?? "").trim();
    const purity = String(j?.jewPurity ?? j?.JewPurity ?? j?.purity ?? j?.Purity ?? "").trim();
    const jewColor = String(j?.jewColor ?? j?.JewColor ?? j?.color ?? j?.Color ?? "").trim();
    const category = String(j?.category ?? j?.Category ?? "").trim();
    const subCategory = String(j?.subCategory ?? j?.SubCategory ?? "").trim();
    const itemName = String(j?.itemName ?? j?.ItemName ?? category ?? "").trim();
    const descText = String(j?.description ?? j?.Description ?? itemName ?? "").trim();

    const metalCode = formatMetalPurityColor(metalType, purity, jewColor, descText);
    const diaQuality = buildDiamondQualityCode(diaList, subCategory);

    // Remarks / Category / Description line (matching "Customer Order" on Front of physical tag)
    const rawRemarks = [
      j?.remarks ?? j?.Remarks,
      j?.comments ?? j?.Comments,
      j?.memberComments ?? j?.MemberComments,
      j?.description ?? j?.Description,
      category,
      subCategory,
      j?.mountCategory ?? j?.MountCategory,
      itemName
    ]
      .map((v) => String(v ?? "").trim())
      .find((v) => v && v.toLowerCase() !== lotNo.toLowerCase());

    const priceCandidates = [
      j?.finalJAmount,
      j?.FinalJAmount,
      j?.finalAmount,
      j?.FinalAmount,
      j?.amount,
      j?.Amount,
      j?.askingAmount,
      j?.AskingAmount,
      j?.mrpAmount,
      j?.MRPAmount,
      j?.purChaseAmount,
      j?.PurChaseAmount
    ];
    const priceNum = priceCandidates.map(Number).find((n) => Number.isFinite(n) && n > 0) || 0;

    return {
      key: `${lotNo || "row"}-${idx}`,
      lotNo,
      certificateNo,
      metalType,
      purity,
      jewColor,
      metalCode,
      category,
      subCategory,
      itemName,
      remarks: rawRemarks || "",
      diaQuality,
      grossWeight: to3Dec(j?.grossWeight ?? j?.GrossWeight),
      netWeight: to3Dec(j?.netWeight ?? j?.NetWeight),
      diaCarat: to3Dec(diaCarat),
      diaPcs: toInt(diaPcs),
      stoneCarat: to3Dec(stoneCarat),
      stonePcs: toInt(stonePcs),
      price: Number.isFinite(priceNum) && priceNum > 0 ? Math.round(priceNum).toLocaleString("en-US") : "",
      selected: true,
      copies: 1
    };
  });
}

export function getTagBarcodeValue(tag, settings = DEFAULT_TAG_SETTINGS) {
  if (settings?.barcodeSource === "certificateNo") {
    return tag.certificateNo || tag.lotNo || "";
  }
  if (settings?.barcodeSource === "itemName") {
    return tag.itemName || tag.lotNo || "";
  }
  return tag.lotNo || tag.certificateNo || "";
}

/**
 * Builds structured Front & Back data matching the client's physical yellow RatTail tag:
 *  - FRONT: Left [G14W, 12605762, Customer Order, G : 7.560, N : 6.160] + Right [QR Code]
 *  - BACK:  [Dia Pcs (52), Dia Carat (7.000), Quality/Grade/SubCat (EX2 / LGD / TENNIS)] + optional Stone / Price / Company
 */
export function buildJewelleryTagModel(
  tag,
  settings = DEFAULT_TAG_SETTINGS,
  companyName = "",
  currencySymbol = "$"
) {
  const tagLayout = settings?.tagLayout === "single" ? "single" : "fold";
  const barcodeType = settings?.barcodeType === "code128" ? "code128" : "qr";
  const barcodeValue = getTagBarcodeValue(tag, settings);
  const rawSym = String(currencySymbol || "$").trim();
  const sym = rawSym.toUpperCase() === "USD" ? "$" : (rawSym.length > 1 ? `${rawSym} ` : rawSym);

  const metalLine = tag.metalCode || tag.purity || "";
  const stockLine = barcodeValue;
  const remarksLine = settings?.showRemarks && tag.remarks ? String(tag.remarks).trim() : "";
  const grossLine = `G : ${tag.grossWeight}`;
  const netLine = `N : ${tag.netWeight}`;

  const hasDia = tag.diaPcs > 0 || Number(tag.diaCarat) > 0;
  const showDia = hasDia || !!settings?.showZeroDia;
  const diaLine = showDia
    ? tag.diaPcs > 0
      ? `D : ${tag.diaPcs} / ${tag.diaCarat}`
      : `D : ${tag.diaCarat}ct`
    : "";

  const hasStone = tag.stonePcs > 0 || Number(tag.stoneCarat) > 0;
  const stoneLine =
    settings?.showStone && hasStone
      ? tag.stonePcs > 0
        ? `S : ${tag.stonePcs} / ${tag.stoneCarat}`
        : `S : ${tag.stoneCarat}ct`
      : "";

  const priceLine = settings?.showPrice && tag.price ? `${sym}${tag.price}` : "";
  const companyLine = settings?.showCompany && companyName ? String(companyName).trim().slice(0, 22) : "";

  // FRONT left-side stacked lines (matches Image 1: G14W, 12605762, Customer Order, G : 7.560, N : 6.160)
  const frontLeftLines = [];
  if (tagLayout === "single" && companyLine) {
    frontLeftLines.push({ text: companyLine, kind: "company" });
  }
  if (metalLine) frontLeftLines.push({ text: metalLine, kind: "metal" });
  if (stockLine) frontLeftLines.push({ text: stockLine, kind: "stock" });
  if (remarksLine) frontLeftLines.push({ text: remarksLine, kind: "remarks" });
  frontLeftLines.push({ text: grossLine, kind: "weight" });
  frontLeftLines.push({ text: netLine, kind: "weight" });

  // BACK side lines (matches Image 2: Pcs, Carats, Quality/SubCat + optional Stone / Price / Company)
  const backPrimaryItems = [];
  if (showDia) {
    if (tag.diaPcs > 0 || settings?.showZeroDia) backPrimaryItems.push(String(tag.diaPcs));
    backPrimaryItems.push(tag.diaCarat);
  }
  if (tag.diaQuality) {
    backPrimaryItems.push(tag.diaQuality);
  }

  const backSecondaryItems = [];
  if (stoneLine) backSecondaryItems.push(stoneLine);
  if (priceLine) backSecondaryItems.push(priceLine);

  const backCompanyLine = tagLayout === "fold" ? companyLine : "";

  // Bottom strip for single-face layout
  const singleBottomParts = [];
  if (diaLine) singleBottomParts.push(diaLine);
  if (stoneLine) singleBottomParts.push(stoneLine);
  if (priceLine) singleBottomParts.push(priceLine);

  return {
    tagLayout,
    barcodeType,
    barcodeValue,
    companyLine,
    metalLine,
    stockLine,
    remarksLine,
    grossLine,
    netLine,
    diaLine,
    stoneLine,
    priceLine,
    frontLeftLines,
    backPrimaryItems,
    backSecondaryItems,
    backCompanyLine,
    // Backward-compatible aliases
    qrLeftLines: frontLeftLines,
    qrBottomParts: singleBottomParts
  };
}

export function buildTagTextLines(
  tag,
  settings = DEFAULT_TAG_SETTINGS,
  companyName = "",
  currencySymbol = "$"
) {
  const m = buildJewelleryTagModel(tag, settings, companyName, currencySymbol);
  const lines = [];
  if (m.companyLine) lines.push(m.companyLine);
  const headerLine = m.metalLine ? `${m.metalLine}  ${m.stockLine}` : m.stockLine;
  if (headerLine) lines.push(headerLine);
  if (m.remarksLine) lines.push(m.remarksLine);
  lines.push(`G:${tag.grossWeight}  N:${tag.netWeight}`);
  if (m.diaLine) lines.push(m.diaLine);
  if (m.stoneLine) lines.push(m.stoneLine);
  if (m.priceLine) lines.push(m.priceLine);
  return lines;
}

// ---------------------------------------------------------------------------
// 3. Dynamic DYMO Label XML Builders (DesktopLabel + DieCutLabel)
//    Supports Folded Front+Back (default), Single Face, QR Code, & Code 128
// ---------------------------------------------------------------------------
function escapeXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildDymoConnectTextObjXml(
  name,
  text,
  xIn,
  yIn,
  wIn,
  hIn,
  fontSizePt,
  align = "Left",
  rotation = "Rotation0"
) {
  return `        <TextObject>
          <Name>${escapeXml(name)}</Name>
          <Brushes>
            <BackgroundBrush><SolidColorBrush><Color A="0" R="1" G="1" B="1"></Color></SolidColorBrush></BackgroundBrush>
            <BorderBrush><SolidColorBrush><Color A="1" R="0" G="0" B="0"></Color></SolidColorBrush></BorderBrush>
            <StrokeBrush><SolidColorBrush><Color A="1" R="0" G="0" B="0"></Color></SolidColorBrush></StrokeBrush>
            <FillBrush><SolidColorBrush><Color A="1" R="0" G="0" B="0"></Color></SolidColorBrush></FillBrush>
          </Brushes>
          <Rotation>${rotation}</Rotation>
          <OutlineThickness>0</OutlineThickness>
          <IsOutlined>False</IsOutlined>
          <BorderStyle>SolidLine</BorderStyle>
          <Margin><DYMOThickness Left="0" Top="0" Right="0" Bottom="0" /></Margin>
          <HorizontalAlignment>${align}</HorizontalAlignment>
          <VerticalAlignment>Middle</VerticalAlignment>
          <FitMode>AlwaysFit</FitMode>
          <IsVertical>False</IsVertical>
          <FormattedText>
            <FitMode>AlwaysFit</FitMode>
            <HorizontalAlignment>${align}</HorizontalAlignment>
            <VerticalAlignment>Middle</VerticalAlignment>
            <IsVertical>False</IsVertical>
            <LineTextSpan>
              <TextSpan>
                <Text>${escapeXml(text)}</Text>
                <FontInfo>
                  <FontName>Arial</FontName>
                  <FontSize>${fontSizePt}</FontSize>
                  <IsBold>True</IsBold>
                  <IsItalic>False</IsItalic>
                  <IsUnderline>False</IsUnderline>
                  <FontBrush><SolidColorBrush><Color A="1" R="0" G="0" B="0"></Color></SolidColorBrush></FontBrush>
                </FontInfo>
              </TextSpan>
            </LineTextSpan>
          </FormattedText>
          <ObjectLayout>
            <DYMOPoint><X>${xIn.toFixed(3)}</X><Y>${yIn.toFixed(3)}</Y></DYMOPoint>
            <Size><Width>${wIn.toFixed(3)}</Width><Height>${hIn.toFixed(3)}</Height></Size>
          </ObjectLayout>
        </TextObject>`;
}

function buildDymoConnectBarcodeObjXml(format, barcodeVal, xIn, yIn, wIn, hIn) {
  return `        <BarcodeObject>
          <Name>BARCODE</Name>
          <Brushes>
            <BackgroundBrush><SolidColorBrush><Color A="0" R="1" G="1" B="1"></Color></SolidColorBrush></BackgroundBrush>
            <BorderBrush><SolidColorBrush><Color A="1" R="0" G="0" B="0"></Color></SolidColorBrush></BorderBrush>
            <StrokeBrush><SolidColorBrush><Color A="1" R="0" G="0" B="0"></Color></SolidColorBrush></StrokeBrush>
            <FillBrush><SolidColorBrush><Color A="1" R="0" G="0" B="0"></Color></SolidColorBrush></FillBrush>
          </Brushes>
          <Rotation>Rotation0</Rotation>
          <OutlineThickness>0</OutlineThickness>
          <IsOutlined>False</IsOutlined>
          <BorderStyle>SolidLine</BorderStyle>
          <Margin><DYMOThickness Left="0" Top="0" Right="0" Bottom="0" /></Margin>
          <BarcodeFormat>${format}</BarcodeFormat>
          <Data><DataString>${escapeXml(barcodeVal)}</DataString></Data>
          <HorizontalAlignment>Center</HorizontalAlignment>
          <VerticalAlignment>Middle</VerticalAlignment>
          <Size>Small</Size>
          <TextPosition>None</TextPosition>
          <FontInfo>
            <FontName>Arial</FontName>
            <FontSize>6</FontSize>
            <IsBold>False</IsBold>
            <IsItalic>False</IsItalic>
            <IsUnderline>False</IsUnderline>
            <FontBrush><SolidColorBrush><Color A="1" R="0" G="0" B="0"></Color></SolidColorBrush></FontBrush>
          </FontInfo>
          <ObjectLayout>
            <DYMOPoint><X>${xIn.toFixed(3)}</X><Y>${yIn.toFixed(3)}</Y></DYMOPoint>
            <Size><Width>${wIn.toFixed(3)}</Width><Height>${hIn.toFixed(3)}</Height></Size>
          </ObjectLayout>
        </BarcodeObject>`;
}

function buildBackTextForDymo(m) {
  const lines = [];
  if (m.backCompanyLine) lines.push(m.backCompanyLine);
  if (m.backPrimaryItems.length > 0) lines.push(m.backPrimaryItems.join("   "));
  if (m.backSecondaryItems.length > 0) lines.push(m.backSecondaryItems.join("  "));
  return lines.join("\n");
}

export function buildDymoDieCutLabelXml(
  tag,
  settings = DEFAULT_TAG_SETTINGS,
  companyName = "",
  currencySymbol = "$"
) {
  const { widthMm, heightMm, isPortrait } = resolveTagDimensionsMm(settings);
  const wTwips = Math.round((widthMm / 25.4) * 1440);
  const hTwips = Math.round((heightMm / 25.4) * 1440);
  const pad = Math.max(36, Math.round(wTwips * 0.035));
  const innerW = Math.max(300, wTwips - pad * 2);
  const innerH = Math.max(300, hTwips - pad * 2);

  const labelSku = String(settings?.dymoLabelName || "30373").trim() || "30373";
  const paperName = labelSku === "30373" ? "30373 Price Tag" : labelSku;
  const m = buildJewelleryTagModel(tag, settings, companyName, currencySymbol);

  if (m.barcodeType === "qr") {
    const isFold = m.tagLayout === "fold";
    const frontH = isFold ? Math.round(innerH * 0.5) : (m.qrBottomParts.length > 0 ? Math.round(innerH * 0.74) : innerH);
    const backH = Math.max(0, innerH - frontH);
    const qrSide = Math.min(Math.round(innerW * 0.40), Math.round(frontH * 0.90));
    const leftW = Math.max(240, innerW - qrSide - 28);
    const qrX = pad + innerW - qrSide;
    const qrY = pad + Math.round((frontH - qrSide) / 2);

    const leftText = m.frontLeftLines.map((l) => l.text).join("\n");
    const backText = isFold
      ? buildBackTextForDymo(m)
      : (m.qrBottomParts.length >= 3
          ? `${m.qrBottomParts[0]}  ${m.qrBottomParts[2]}\n${m.qrBottomParts[1]}`
          : m.qrBottomParts.join("\n"));
    const backRot = isFold && settings?.rotateBack180 !== false ? "Rotation180" : "Rotation0";

    const backBlock = backText && backH > 0
      ? `
  <ObjectInfo>
    <TextObject>
      <Name>BACK</Name>
      <ForeColor Alpha="255" Red="0" Green="0" Blue="0" />
      <BackColor Alpha="0" Red="255" Green="255" Blue="255" />
      <LinkedObjectName></LinkedObjectName>
      <Rotation>${backRot}</Rotation>
      <IsMirrored>False</IsMirrored>
      <IsVariable>True</IsVariable>
      <HorizontalAlignment>${isFold ? "Center" : "Left"}</HorizontalAlignment>
      <VerticalAlignment>Middle</VerticalAlignment>
      <TextFitMode>ShrinkToFit</TextFitMode>
      <UseFullFontHeight>True</UseFullFontHeight>
      <Verticalized>False</Verticalized>
      <StyledText>
        <Element>
          <String>${escapeXml(backText)}</String>
          <Attributes>
            <Font Family="Arial" Size="5.2" Bold="True" Italic="False" Underline="False" Strikeout="False" />
            <ForeColor Alpha="255" Red="0" Green="0" Blue="0" />
          </Attributes>
        </Element>
      </StyledText>
    </TextObject>
    <Bounds X="${pad}" Y="${pad + frontH}" Width="${innerW}" Height="${backH}" />
  </ObjectInfo>`
      : "";

    return `<?xml version="1.0" encoding="utf-8"?>
<DieCutLabel Version="8.0" Units="twips">
  <PaperOrientation>${isPortrait ? "Portrait" : "Landscape"}</PaperOrientation>
  <Id>PriceTag</Id>
  <PaperName>${escapeXml(paperName)}</PaperName>
  <DrawCommands>
    <RoundRectangle X="0" Y="0" Width="${wTwips}" Height="${hTwips}" Rx="120" Ry="120" />
  </DrawCommands>
  <ObjectInfo>
    <TextObject>
      <Name>DETAILS</Name>
      <ForeColor Alpha="255" Red="0" Green="0" Blue="0" />
      <BackColor Alpha="0" Red="255" Green="255" Blue="255" />
      <LinkedObjectName></LinkedObjectName>
      <Rotation>Rotation0</Rotation>
      <IsMirrored>False</IsMirrored>
      <IsVariable>True</IsVariable>
      <HorizontalAlignment>Left</HorizontalAlignment>
      <VerticalAlignment>Middle</VerticalAlignment>
      <TextFitMode>ShrinkToFit</TextFitMode>
      <UseFullFontHeight>True</UseFullFontHeight>
      <Verticalized>False</Verticalized>
      <StyledText>
        <Element>
          <String>${escapeXml(leftText)}</String>
          <Attributes>
            <Font Family="Arial" Size="${isFold ? "4.6" : "5.2"}" Bold="True" Italic="False" Underline="False" Strikeout="False" />
            <ForeColor Alpha="255" Red="0" Green="0" Blue="0" />
          </Attributes>
        </Element>
      </StyledText>
    </TextObject>
    <Bounds X="${pad}" Y="${pad}" Width="${leftW}" Height="${frontH}" />
  </ObjectInfo>
  <ObjectInfo>
    <BarcodeObject>
      <Name>BARCODE</Name>
      <ForeColor Alpha="255" Red="0" Green="0" Blue="0" />
      <BackColor Alpha="0" Red="255" Green="255" Blue="255" />
      <LinkedObjectName></LinkedObjectName>
      <Rotation>Rotation0</Rotation>
      <IsMirrored>False</IsMirrored>
      <IsVariable>True</IsVariable>
      <Text>${escapeXml(m.barcodeValue)}</Text>
      <Type>QRCode</Type>
      <Size>Small</Size>
      <TextPosition>None</TextPosition>
      <TextFont Family="Arial" Size="6" Bold="False" Italic="False" Underline="False" Strikeout="False" />
      <CheckSumFont Family="Arial" Size="6" Bold="False" Italic="False" Underline="False" Strikeout="False" />
      <TextEmbedding>None</TextEmbedding>
      <ECLevel>0</ECLevel>
      <HorizontalAlignment>Center</HorizontalAlignment>
      <QuietZonesPadding Left="0" Top="0" Right="0" Bottom="0" />
    </BarcodeObject>
    <Bounds X="${qrX}" Y="${qrY}" Width="${qrSide}" Height="${qrSide}" />
  </ObjectInfo>${backBlock}
</DieCutLabel>`;
  }

  // 1D Code 128 top-to-bottom layout
  const barcodeH = Math.round(hTwips * 0.30);
  const textY = pad + barcodeH + 20;
  const textH = Math.max(250, hTwips - textY - pad);
  const detailLines = buildTagTextLines(tag, settings, companyName, currencySymbol).join("\n");
  const fontSize = detailLines.split("\n").length >= 5 ? "5.0" : "5.8";

  return `<?xml version="1.0" encoding="utf-8"?>
<DieCutLabel Version="8.0" Units="twips">
  <PaperOrientation>${isPortrait ? "Portrait" : "Landscape"}</PaperOrientation>
  <Id>PriceTag</Id>
  <PaperName>${escapeXml(paperName)}</PaperName>
  <DrawCommands>
    <RoundRectangle X="0" Y="0" Width="${wTwips}" Height="${hTwips}" Rx="120" Ry="120" />
  </DrawCommands>
  <ObjectInfo>
    <BarcodeObject>
      <Name>BARCODE</Name>
      <ForeColor Alpha="255" Red="0" Green="0" Blue="0" />
      <BackColor Alpha="0" Red="255" Green="255" Blue="255" />
      <LinkedObjectName></LinkedObjectName>
      <Rotation>Rotation0</Rotation>
      <IsMirrored>False</IsMirrored>
      <IsVariable>True</IsVariable>
      <Text>${escapeXml(m.barcodeValue)}</Text>
      <Type>Code128Auto</Type>
      <Size>Small</Size>
      <TextPosition>None</TextPosition>
      <TextFont Family="Arial" Size="6" Bold="False" Italic="False" Underline="False" Strikeout="False" />
      <CheckSumFont Family="Arial" Size="6" Bold="False" Italic="False" Underline="False" Strikeout="False" />
      <TextEmbedding>None</TextEmbedding>
      <ECLevel>0</ECLevel>
      <HorizontalAlignment>Center</HorizontalAlignment>
      <QuietZonesPadding Left="0" Top="0" Right="0" Bottom="0" />
    </BarcodeObject>
    <Bounds X="${pad}" Y="${pad}" Width="${innerW}" Height="${barcodeH}" />
  </ObjectInfo>
  <ObjectInfo>
    <TextObject>
      <Name>DETAILS</Name>
      <ForeColor Alpha="255" Red="0" Green="0" Blue="0" />
      <BackColor Alpha="0" Red="255" Green="255" Blue="255" />
      <LinkedObjectName></LinkedObjectName>
      <Rotation>Rotation0</Rotation>
      <IsMirrored>False</IsMirrored>
      <IsVariable>True</IsVariable>
      <HorizontalAlignment>Center</HorizontalAlignment>
      <VerticalAlignment>Top</VerticalAlignment>
      <TextFitMode>ShrinkToFit</TextFitMode>
      <UseFullFontHeight>True</UseFullFontHeight>
      <Verticalized>False</Verticalized>
      <StyledText>
        <Element>
          <String>${escapeXml(detailLines)}</String>
          <Attributes>
            <Font Family="Arial" Size="${fontSize}" Bold="True" Italic="False" Underline="False" Strikeout="False" />
            <ForeColor Alpha="255" Red="0" Green="0" Blue="0" />
          </Attributes>
        </Element>
      </StyledText>
    </TextObject>
    <Bounds X="${pad}" Y="${textY}" Width="${innerW}" Height="${textH}" />
  </ObjectInfo>
</DieCutLabel>`;
}

export function buildDymoConnectLabelXml(
  tag,
  settings = DEFAULT_TAG_SETTINGS,
  companyName = "",
  currencySymbol = "$"
) {
  const { widthMm, heightMm, isPortrait } = resolveTagDimensionsMm(settings);
  const wIn = widthMm / 25.4;
  const hIn = heightMm / 25.4;
  const padIn = 0.045;
  const innerW = Math.max(0.3, wIn - padIn * 2);
  const innerH = Math.max(0.3, hIn - padIn * 2);

  const labelSku = String(settings?.dymoLabelName || "30373").trim() || "30373";
  const m = buildJewelleryTagModel(tag, settings, companyName, currencySymbol);

  let objectsXml = "";
  if (m.barcodeType === "qr") {
    const isFold = m.tagLayout === "fold";
    const frontH = isFold ? innerH * 0.5 : (m.qrBottomParts.length > 0 ? innerH * 0.74 : innerH);
    const backH = Math.max(0, innerH - frontH);
    const qrSide = Math.min(innerW * 0.40, frontH * 0.90);
    const leftW = Math.max(0.25, innerW - qrSide - 0.02);
    const qrX = padIn + innerW - qrSide;
    const qrY = padIn + (frontH - qrSide) / 2;

    const leftText = m.frontLeftLines.map((l) => l.text).join("\n");
    const backText = isFold
      ? buildBackTextForDymo(m)
      : (m.qrBottomParts.length >= 3
          ? `${m.qrBottomParts[0]}  ${m.qrBottomParts[2]}\n${m.qrBottomParts[1]}`
          : m.qrBottomParts.join("\n"));
    const backRot = isFold && settings?.rotateBack180 !== false ? "Rotation180" : "Rotation0";

    objectsXml = [
      buildDymoConnectTextObjXml("DETAILS", leftText, padIn, padIn, leftW, frontH, isFold ? "4.6" : "5.2", "Left"),
      buildDymoConnectBarcodeObjXml("QRCode", m.barcodeValue, qrX, qrY, qrSide, qrSide),
      backText && backH > 0
        ? buildDymoConnectTextObjXml(
            "BACK",
            backText,
            padIn,
            padIn + frontH,
            innerW,
            backH,
            "5.2",
            isFold ? "Center" : "Left",
            backRot
          )
        : ""
    ]
      .filter(Boolean)
      .join("\n");
  } else {
    const barcodeH = +(innerH * 0.30).toFixed(3);
    const textY = +(padIn + barcodeH + 0.015).toFixed(3);
    const textH = +Math.max(0.2, innerH - barcodeH - 0.015).toFixed(3);
    const detailLines = buildTagTextLines(tag, settings, companyName, currencySymbol).join("\n");
    const fontSize = detailLines.split("\n").length >= 5 ? "5.0" : "5.8";

    objectsXml = [
      buildDymoConnectBarcodeObjXml("Code128Auto", m.barcodeValue, padIn, padIn, innerW, barcodeH),
      buildDymoConnectTextObjXml("DETAILS", detailLines, padIn, textY, innerW, textH, fontSize, "Center")
    ].join("\n");
  }

  return `<?xml version="1.0" encoding="utf-8"?>
<DesktopLabel Version="1">
  <DYMOLabel Version="3">
    <Description>Jewellery Tag ${escapeXml(labelSku)}</Description>
    <Orientation>${isPortrait ? "Portrait" : "Landscape"}</Orientation>
    <LabelName>${escapeXml(labelSku)}</LabelName>
    <InitialLength>0</InitialLength>
    <BorderStyle>SolidLine</BorderStyle>
    <DYMORect>
      <DYMOPoint>
        <X>${padIn}</X>
        <Y>${padIn}</Y>
      </DYMOPoint>
      <Size>
        <Width>${innerW.toFixed(3)}</Width>
        <Height>${innerH.toFixed(3)}</Height>
      </Size>
    </DYMORect>
    <BorderColor>
      <SolidColorBrush>
        <Color A="1" R="0" G="0" B="0"></Color>
      </SolidColorBrush>
    </BorderColor>
    <BorderThickness>0</BorderThickness>
    <Show_Border>False</Show_Border>
    <DynamicLayoutManager>
      <RotationBehavior>ClearObjects</RotationBehavior>
      <LabelObjects>
${objectsXml}
      </LabelObjects>
    </DynamicLayoutManager>
  </DYMOLabel>
  <LabelApplication>Blank</LabelApplication>
  <DataTable>
    <Columns></Columns>
    <Rows></Rows>
  </DataTable>
</DesktopLabel>`;
}

export function populateCustomDymoXml(
  templateXml,
  tag,
  settings = DEFAULT_TAG_SETTINGS,
  companyName = "",
  currencySymbol = "$"
) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(templateXml, "text/xml");
  if (doc.querySelector("parsererror")) {
    throw new Error("Invalid .dymo XML template file.");
  }

  const rawSym = String(currencySymbol || "$").trim();
  const sym = rawSym.toUpperCase() === "USD" ? "$" : (rawSym.length > 1 ? `${rawSym} ` : rawSym);
  const m = buildJewelleryTagModel(tag, settings, companyName, sym);
  const detailsText =
    m.barcodeType === "qr"
      ? m.frontLeftLines.map((l) => l.text).join("\n")
      : buildTagTextLines(tag, settings, companyName, sym).join("\n");

  const valuesMap = {
    BARCODE: m.barcodeValue,
    QRCODE: m.barcodeValue,
    DETAILS: detailsText,
    BACK: buildBackTextForDymo(m),
    BOTTOM: m.qrBottomParts.join("  "),
    METALCODE: tag.metalCode,
    METAL: tag.metalType,
    COLOR: tag.jewColor,
    REMARKS: tag.remarks,
    CATEGORY: tag.category,
    DIAQUALITY: tag.diaQuality,
    LOTNO: tag.lotNo,
    STOCKID: tag.lotNo,
    CERTNO: tag.certificateNo,
    GPURITY: tag.purity,
    PURITY: tag.purity,
    GRWT: tag.grossWeight,
    GWT: tag.grossWeight,
    NTWT: tag.netWeight,
    NWT: tag.netWeight,
    DCRT: tag.diaCarat,
    DPCS: String(tag.diaPcs),
    SCRT: tag.stoneCarat,
    SPCS: String(tag.stonePcs),
    PRICE: tag.price ? `${sym}${tag.price}` : "",
    COMPANY: companyName || ""
  };

  const setBarcodeNodeValue = (node, val) => {
    const target =
      node.querySelector("Data > DataString") ||
      node.querySelector("DataString") ||
      node.querySelector("BarcodeValue") ||
      node.querySelector("Text");
    if (target) target.textContent = val;
  };

  const setTextNodeValue = (node, val) => {
    const formattedText = node.querySelector("FormattedText");
    if (formattedText) {
      const spans = formattedText.querySelectorAll("LineTextSpan");
      if (spans.length > 0) {
        const firstText = spans[0].querySelector("TextSpan > Text, Text");
        if (firstText) firstText.textContent = val;
        for (let i = 1; i < spans.length; i++) {
          spans[i].parentNode?.removeChild(spans[i]);
        }
        return;
      }
    }
    const styledString = node.querySelector("StyledText Element String, String, Run, Text");
    if (styledString) {
      styledString.textContent = val;
    }
  };

  let matchedAnyBarcode = false;
  let matchedAnyText = false;

  const barcodeObjects = Array.from(doc.querySelectorAll("BarcodeObject, IBarcodeObject"));
  barcodeObjects.forEach((obj) => {
    const objName = String(obj.querySelector(":scope > Name")?.textContent || "").trim().toUpperCase();
    if (objName && Object.prototype.hasOwnProperty.call(valuesMap, objName)) {
      setBarcodeNodeValue(obj, valuesMap[objName]);
      matchedAnyBarcode = true;
    }
  });
  if (!matchedAnyBarcode && barcodeObjects.length > 0) {
    setBarcodeNodeValue(barcodeObjects[0], m.barcodeValue);
  }

  const textObjects = Array.from(doc.querySelectorAll("TextObject, ITextObject"));
  textObjects.forEach((obj) => {
    const objName = String(obj.querySelector(":scope > Name")?.textContent || "").trim().toUpperCase();
    if (objName && Object.prototype.hasOwnProperty.call(valuesMap, objName)) {
      setTextNodeValue(obj, valuesMap[objName]);
      matchedAnyText = true;
    }
  });
  if (!matchedAnyText && textObjects.length > 0) {
    setTextNodeValue(textObjects[0], detailsText);
  }

  let serialized = new XMLSerializer().serializeToString(doc);
  Object.entries(valuesMap).forEach(([k, v]) => {
    serialized = serialized.replace(new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, "gi"), escapeXml(v));
  });
  return serialized;
}

// ---------------------------------------------------------------------------
// 4. Fast Parallel DYMO Connect Local Service Discovery (Live HTTPS Safe)
// ---------------------------------------------------------------------------
let cachedDymoBaseUrl = null;

async function fetchWithTimeout(url, options = {}, timeoutMs = 1500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function probeDymoBase(base, timeoutMs = 900) {
  const res = await fetchWithTimeout(`${base}/StatusConnected`, {}, timeoutMs);
  if (res.ok) return base;
  throw new Error("not ok");
}

export async function discoverDymoServiceBaseUrl() {
  if (cachedDymoBaseUrl) {
    try {
      await probeDymoBase(cachedDymoBaseUrl, 1000);
      return cachedDymoBaseUrl;
    } catch {
      cachedDymoBaseUrl = null;
    }
  }

  const primary = "https://localhost:41951/DYMO/DLS/Printing";
  try {
    await probeDymoBase(primary, 900);
    cachedDymoBaseUrl = primary;
    return primary;
  } catch {
    // probe remaining ports in parallel
  }

  const protocols = window.location.protocol === "https:" ? ["https"] : ["https", "http"];
  const candidates = [];
  for (const proto of protocols) {
    for (const host of ["localhost", "127.0.0.1"]) {
      for (const port of DYMO_PORTS) {
        const base = `${proto}://${host}:${port}/DYMO/DLS/Printing`;
        if (base !== primary) candidates.push(base);
      }
    }
  }

  const results = await Promise.allSettled(candidates.map((base) => probeDymoBase(base, 900)));
  const found = results.find((r) => r.status === "fulfilled");
  if (found) {
    cachedDymoBaseUrl = found.value;
    return found.value;
  }
  return null;
}

export function parseDymoPrintersXml(xmlText) {
  if (!xmlText) return [];
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, "text/xml");
  const nodes = doc.querySelectorAll("LabelWriterPrinter, TapePrinter, Printer");
  const list = [];
  nodes.forEach((n) => {
    const name = n.querySelector("Name")?.textContent?.trim() || "";
    const modelName = n.querySelector("ModelName")?.textContent?.trim() || "";
    const isConnected = (n.querySelector("IsConnected")?.textContent || "").toLowerCase() === "true";
    const isLocal = (n.querySelector("IsLocal")?.textContent || "").toLowerCase() === "true";
    if (name) {
      list.push({ name, modelName, isConnected, isLocal });
    }
  });
  return list;
}

export async function detectDymoServiceAndPrinters() {
  const baseUrl = await discoverDymoServiceBaseUrl();
  if (!baseUrl) {
    return { connected: false, baseUrl: null, printers: [], error: null };
  }
  try {
    const res = await fetchWithTimeout(`${baseUrl}/GetPrinters`, {}, 3000);
    if (!res.ok) {
      return { connected: true, baseUrl, printers: [], error: `HTTP ${res.status}` };
    }
    const xml = await res.text();
    const printers = parseDymoPrintersXml(xml);
    return { connected: true, baseUrl, printers, error: null };
  } catch (err) {
    return { connected: false, baseUrl, printers: [], error: err?.message || null };
  }
}

async function postDymoEndpoint(baseUrl, endpoint, paramsObj, timeoutMs = 10000) {
  const body = new URLSearchParams();
  Object.entries(paramsObj).forEach(([k, v]) => body.append(k, v ?? ""));
  const res = await fetchWithTimeout(
    `${baseUrl}/${endpoint}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: body.toString()
    },
    timeoutMs
  );
  const text = await res.text().catch(() => "");
  return { ok: res.ok, status: res.status, text };
}

export async function renderDymoPreviewPng({
  printerName,
  tag,
  settings = DEFAULT_TAG_SETTINGS,
  companyName = "",
  currencySymbol = "$",
  customTemplateXml = ""
}) {
  const baseUrl = await discoverDymoServiceBaseUrl();
  if (!baseUrl) {
    throw new Error("DYMO Connect service is not running on this PC.");
  }

  const candidateXmls = customTemplateXml
    ? [populateCustomDymoXml(customTemplateXml, tag, settings, companyName, currencySymbol)]
    : [
        buildDymoConnectLabelXml(tag, settings, companyName, currencySymbol),
        buildDymoDieCutLabelXml(tag, settings, companyName, currencySymbol)
      ];

  let lastErr = "";
  for (const labelXml of candidateXmls) {
    const res = await postDymoEndpoint(baseUrl, "RenderLabel", {
      labelXml,
      renderParamsXml: "",
      printerName: printerName || ""
    });
    if (res.ok && res.text) {
      const cleaned = res.text.trim().replace(/^"|"$/g, "");
      return `data:image/png;base64,${cleaned}`;
    }
    lastErr = res.text || `HTTP ${res.status}`;
  }
  throw new Error(`Printer render check failed (${lastErr}).`);
}

export async function printTagsViaDymo({
  printerName,
  tags,
  settings = DEFAULT_TAG_SETTINGS,
  companyName = "",
  currencySymbol = "$",
  customTemplateXml = ""
}) {
  if (!printerName) throw new Error("Please select a printer.");
  if (!tags || !tags.length) throw new Error("No tags selected to print.");

  const baseUrl = await discoverDymoServiceBaseUrl();
  if (!baseUrl) {
    throw new Error("Local DYMO Connect service is not running.");
  }

  let totalPrinted = 0;
  let preferredSchema = customTemplateXml ? "custom" : "connect";

  for (const tag of tags) {
    const copies = Math.max(1, Math.min(99, parseInt(tag.copies, 10) || 1));
    const printParamsXml = `<LabelWriterPrintParams><Copies>${copies}</Copies><PrintQuality>BarcodeAndGraphics</PrintQuality></LabelWriterPrintParams>`;

    const attempts =
      preferredSchema === "custom"
        ? [{ kind: "custom", xml: populateCustomDymoXml(customTemplateXml, tag, settings, companyName, currencySymbol) }]
        : preferredSchema === "diecut"
          ? [{ kind: "diecut", xml: buildDymoDieCutLabelXml(tag, settings, companyName, currencySymbol) }]
          : [
              { kind: "connect", xml: buildDymoConnectLabelXml(tag, settings, companyName, currencySymbol) },
              { kind: "diecut", xml: buildDymoDieCutLabelXml(tag, settings, companyName, currencySymbol) }
            ];

    let printed = false;
    let lastError = "";

    for (const attempt of attempts) {
      const res = await postDymoEndpoint(baseUrl, "PrintLabel", {
        printerName,
        printParamsXml,
        labelXml: attempt.xml,
        labelSetXml: ""
      });
      if (res.ok) {
        preferredSchema = attempt.kind;
        printed = true;
        break;
      }
      lastError = `HTTP ${res.status}: ${res.text || "Printer rejected label job"}`;
    }

    if (!printed) {
      throw new Error(`Print failed on ${tag.lotNo || tag.certificateNo} (${lastError}).`);
    }
    totalPrinted += copies;
  }

  return totalPrinted;
}

// ---------------------------------------------------------------------------
// 5. Cross-Browser Hidden-Iframe Thermal Print (Chrome, Edge, Firefox, Safari)
//    Zero clipping on DYMO 550 Turbo 30373 (Front + Back Folded & Single Face)
// ---------------------------------------------------------------------------
export function buildJewelleryTagHtml(tag, settings = DEFAULT_TAG_SETTINGS, companyName = "", currencySymbol = "$") {
  const m = buildJewelleryTagModel(tag, settings, companyName, currencySymbol);

  if (m.barcodeType === "qr") {
    const qrSvg = m.barcodeValue ? generateQrCodeSvg(m.barcodeValue, { quietZone: 2 }) : "";
    const stockLen = (m.stockLine || "").length;
    const stockSizeClass =
      stockLen >= 19
        ? "jt-stock-micro"
        : stockLen >= 16
          ? "jt-stock-xxs"
          : stockLen >= 13
            ? "jt-stock-xs"
            : stockLen >= 10
              ? "jt-stock-sm"
              : "";
    const denseLeft = m.frontLeftLines.length >= 5;

    const leftHtml = m.frontLeftLines
      .map((ln) => {
        const cls =
          ln.kind === "metal"
            ? "jt-line jt-metal"
            : ln.kind === "stock"
              ? `jt-line jt-stock ${stockSizeClass}`
              : ln.kind === "remarks"
                ? "jt-line jt-remarks"
                : ln.kind === "company"
                  ? "jt-line jt-company"
                  : "jt-line jt-wt";
        return `<div class="${cls}">${escapeHtml(ln.text)}</div>`;
      })
      .join("");

    // FOLD-OVER FRONT + BACK MODE (exact DYMO 30373 physical tag — Top half = Front, Bottom half = Back)
    if (m.tagLayout === "fold") {
      const rotateClass = settings?.rotateBack180 !== false ? "jt-back-rot180" : "";
      const backCompanyHtml = m.backCompanyLine
        ? `<div class="jt-back-company">${escapeHtml(m.backCompanyLine)}</div>`
        : "";
      const backPrimaryTextLen = m.backPrimaryItems.join(" ").length;
      const backPrimaryHtml =
        m.backPrimaryItems.length > 0
          ? `<div class="jt-back-primary ${backPrimaryTextLen > 14 ? "jt-back-primary-compact" : ""}">${m.backPrimaryItems
              .map((v) => `<span>${escapeHtml(v)}</span>`)
              .join("")}</div>`
          : "";
      const backSecondaryHtml =
        m.backSecondaryItems.length > 0
          ? `<div class="jt-back-secondary">${m.backSecondaryItems
              .map((v) => `<span>${escapeHtml(v)}</span>`)
              .join("")}</div>`
          : "";

      return `
        <div class="jt-tag jt-mode-fold ${denseLeft ? "jt-dense" : ""}">
          <div class="jt-front-half">
            <div class="jt-left">${leftHtml}</div>
            <div class="jt-qr jt-qr-fold">${qrSvg}</div>
          </div>
          <div class="jt-back-half ${rotateClass}">
            ${backCompanyHtml}
            ${backPrimaryHtml}
            ${backSecondaryHtml}
          </div>
        </div>
      `;
    }

    // SINGLE-FACE QR MODE
    const bottomHtml =
      m.qrBottomParts.length > 0
        ? `<div class="jt-bottom">${m.qrBottomParts
            .map((p) => `<span class="jt-bottom-item">${escapeHtml(p)}</span>`)
            .join("")}</div>`
        : "";

    return `
      <div class="jt-tag jt-mode-qr ${denseLeft ? "jt-dense" : ""}">
        <div class="jt-top-split">
          <div class="jt-left">${leftHtml}</div>
          <div class="jt-qr">${qrSvg}</div>
        </div>
        ${bottomHtml}
      </div>
    `;
  }

  // 1D Code 128 linear barcode mode
  const barSvg = m.barcodeValue ? generateCode128Svg(m.barcodeValue, { height: 28, quietZone: 5 }) : "";
  const lines = buildTagTextLines(tag, settings, companyName, currencySymbol);
  const compact = lines.length >= 5;
  const lotIdx = settings?.showCompany && companyName ? 1 : 0;
  const linesHtml = lines
    .map((ln, idx) => `<div class="jt-1d-line ${idx === lotIdx ? "jt-1d-lot" : ""}">${escapeHtml(ln)}</div>`)
    .join("");

  return `
    <div class="jt-tag jt-mode-1d ${compact ? "jt-1d-compact" : ""}">
      <div class="jt-1d-bar">${barSvg}</div>
      <div class="jt-1d-lines">${linesHtml}</div>
    </div>
  `;
}

export function printTagsViaBrowser({
  tags,
  settings = DEFAULT_TAG_SETTINGS,
  companyName = "",
  currencySymbol = "$"
}) {
  if (!tags || !tags.length) {
    throw new Error("No tags selected to print.");
  }

  const { widthMm: pageW, heightMm: pageH } = resolveTagDimensionsMm(settings);
  // For DYMO 30373 (7/8" x 15/16" = 22.2 x 23.8 mm), cap safeW/safeH inside 21.4 x 20.8 mm
  // so nothing can ever clip on the physical sticker even if Windows driver prints Portrait vs Landscape.
  const isDymo30373Range = pageW <= 25 && pageH <= 25;
  const safeW = isDymo30373Range ? Math.min(pageW - 1.2, 21.4) : Math.max(12, pageW - 1.2);
  const safeH = isDymo30373Range ? Math.min(pageH - 1.2, 20.8) : Math.max(12, pageH - 1.2);
  const offsetX = Number(settings?.offsetXmm || 0);
  const offsetY = Number(settings?.offsetYmm || 0);
  const scale = Math.min(safeW / 21.4, safeH / 20.8);
  const qrSingleMm = Math.max(6.6, +(7.4 * scale).toFixed(2));
  const qrFoldMm = Math.max(6.6, +(7.3 * scale).toFixed(2));
  const bar1dMm = +(safeH * 0.28).toFixed(2);
  const bar1dCompactMm = +(safeH * 0.22).toFixed(2);

  const expandedTags = [];
  for (const tag of tags) {
    const copies = Math.max(1, Math.min(99, parseInt(tag.copies, 10) || 1));
    for (let c = 0; c < copies; c++) {
      expandedTags.push(tag);
    }
  }

  const tagPagesHtml = expandedTags
    .map(
      (tag) =>
        `<div class="jew-tag-page">${buildJewelleryTagHtml(tag, settings, companyName, currencySymbol)}</div>`
    )
    .join("\n");

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Jewellery Barcode Tags</title>
  <style>
    @page {
      margin: 0;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    html, body {
      width: 100%;
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: Arial, Helvetica, sans-serif;
    }
    .jew-tag-page {
      position: relative;
      left: ${offsetX.toFixed(2)}mm;
      top: ${offsetY.toFixed(2)}mm;
      width: ${safeW.toFixed(2)}mm;
      height: ${safeH.toFixed(2)}mm;
      margin: 0 auto;
      padding: 0.65mm 0.75mm 0.65mm 0.8mm;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
      page-break-inside: avoid;
      break-inside: avoid;
      display: flex;
      flex-direction: column;
    }
    .jew-tag-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .jt-tag {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    /* FOLDED FRONT + BACK MODE (Top 50% = Front, Bottom 50% = Back) */
    .jt-mode-fold .jt-front-half {
      height: 50%;
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.55mm;
      padding-bottom: 0.35mm;
      overflow: hidden;
    }
    .jt-mode-fold .jt-back-half {
      height: 50%;
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.4mm;
      padding-top: 0.35mm;
      overflow: hidden;
    }
    .jt-back-rot180 {
      transform: rotate(180deg);
    }
    .jt-back-primary {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-around;
      gap: 0.6mm;
      font-size: ${(5.0 * scale).toFixed(2)}pt;
      font-weight: 800;
      line-height: 1.1;
      white-space: nowrap;
      overflow: hidden;
    }
    .jt-back-primary.jt-back-primary-compact {
      font-family: "Arial Narrow", Arial, Helvetica, sans-serif;
      font-size: ${(4.4 * scale).toFixed(2)}pt;
    }
    .jt-back-secondary {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-around;
      gap: 0.6mm;
      flex-wrap: wrap;
      font-size: ${(4.8 * scale).toFixed(2)}pt;
      font-weight: 700;
      line-height: 1.1;
      white-space: nowrap;
    }
    .jt-back-company {
      font-size: ${(4.4 * scale).toFixed(2)}pt;
      font-weight: 700;
      line-height: 1.08;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 100%;
    }
    /* SINGLE-FACE QR MODE */
    .jt-top-split {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.65mm;
      flex: 1;
      min-height: 0;
    }
    .jt-left {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 0.14mm;
    }
    .jt-dense .jt-left {
      gap: 0.06mm;
    }
    .jt-line {
      font-size: ${(4.75 * scale).toFixed(2)}pt;
      font-weight: 700;
      line-height: 1.10;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      letter-spacing: -0.1px;
    }
    .jt-mode-fold.jt-dense .jt-line {
      font-size: ${(4.25 * scale).toFixed(2)}pt;
      line-height: 1.05;
    }
    .jt-metal {
      font-size: ${(5.2 * scale).toFixed(2)}pt;
      font-weight: 800;
    }
    .jt-mode-fold.jt-dense .jt-metal {
      font-size: ${(4.65 * scale).toFixed(2)}pt;
    }
    .jt-tag .jt-line.jt-stock {
      font-size: ${(4.9 * scale).toFixed(2)}pt;
      font-weight: 800;
      text-overflow: clip;
    }
    .jt-tag .jt-line.jt-stock.jt-stock-sm {
      font-family: "Arial Narrow", Arial, Helvetica, sans-serif;
      font-size: ${(4.35 * scale).toFixed(2)}pt;
      letter-spacing: -0.15px;
    }
    .jt-tag .jt-line.jt-stock.jt-stock-xs {
      font-family: "Arial Narrow", Arial, Helvetica, sans-serif;
      font-size: ${(3.75 * scale).toFixed(2)}pt;
      letter-spacing: -0.2px;
    }
    .jt-tag .jt-line.jt-stock.jt-stock-xxs {
      font-family: "Arial Narrow", Arial, Helvetica, sans-serif;
      font-size: ${(3.35 * scale).toFixed(2)}pt;
      letter-spacing: -0.25px;
    }
    .jt-tag .jt-line.jt-stock.jt-stock-micro {
      font-family: "Arial Narrow", Arial, Helvetica, sans-serif;
      font-size: ${(2.95 * scale).toFixed(2)}pt;
      letter-spacing: -0.3px;
    }
    .jt-tag .jt-line.jt-remarks {
      font-family: "Arial Narrow", Arial, Helvetica, sans-serif;
      font-size: ${(4.0 * scale).toFixed(2)}pt;
      font-weight: 600;
    }
    .jt-tag .jt-line.jt-company {
      font-family: "Arial Narrow", Arial, Helvetica, sans-serif;
      font-size: ${(3.95 * scale).toFixed(2)}pt;
      font-weight: 700;
    }
    .jt-qr {
      flex: 0 0 ${qrSingleMm}mm;
      width: ${qrSingleMm}mm;
      height: ${qrSingleMm}mm;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .jt-qr.jt-qr-fold {
      flex: 0 0 ${qrFoldMm}mm;
      width: ${qrFoldMm}mm;
      height: ${qrFoldMm}mm;
    }
    .jt-qr svg {
      width: 100%;
      height: 100%;
      display: block;
    }
    .jt-bottom {
      width: 100%;
      border-top: 0.15mm solid #000;
      padding-top: 0.4mm;
      margin-top: 0.3mm;
      display: flex;
      align-items: center;
      justify-content: space-between;
      column-gap: 0.6mm;
      row-gap: 0.15mm;
      flex-wrap: wrap;
    }
    .jt-bottom-item {
      font-size: ${(4.85 * scale).toFixed(2)}pt;
      font-weight: 800;
      line-height: 1.1;
      white-space: nowrap;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    /* 1D Code 128 Layout */
    .jt-mode-1d {
      align-items: center;
      justify-content: space-between;
      text-align: center;
    }
    .jt-1d-bar {
      width: 100%;
      height: ${bar1dMm}mm;
      margin-bottom: 0.4mm;
    }
    .jt-1d-compact .jt-1d-bar {
      height: ${bar1dCompactMm}mm;
      margin-bottom: 0.25mm;
    }
    .jt-1d-lines {
      width: 100%;
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 0.18mm;
    }
    .jt-1d-line {
      font-size: ${(5.3 * scale).toFixed(2)}pt;
      font-weight: 700;
      line-height: 1.12;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .jt-1d-compact .jt-1d-line {
      font-size: ${(4.45 * scale).toFixed(2)}pt;
      line-height: 1.06;
    }
    .jt-1d-lot {
      font-size: ${(5.8 * scale).toFixed(2)}pt;
      font-weight: 800;
    }
    .jt-1d-compact .jt-1d-lot {
      font-size: ${(4.9 * scale).toFixed(2)}pt;
    }
  </style>
</head>
<body>
${tagPagesHtml}
</body>
</html>`;

  // Cross-browser safe iframe print (Chrome, Edge, Firefox, Safari)
  const existing = document.getElementById("jew-barcode-print-iframe");
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }

  const iframe = document.createElement("iframe");
  iframe.id = "jew-barcode-print-iframe";
  iframe.style.position = "fixed";
  iframe.style.left = "-9999px";
  iframe.style.top = "0";
  iframe.style.width = "1px";
  iframe.style.height = "1px";
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  };

  let triggered = false;
  const triggerPrint = () => {
    if (triggered) return;
    triggered = true;
    try {
      const win = iframe.contentWindow;
      if (!win) return;
      if (typeof win.addEventListener === "function") {
        win.addEventListener("afterprint", () => setTimeout(cleanup, 500), { once: true });
      }
      win.focus();
      win.print();
    } finally {
      setTimeout(cleanup, 60000);
    }
  };

  iframe.onload = () => setTimeout(triggerPrint, 120);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(triggerPrint, 300);

  return expandedTags.length;
}
