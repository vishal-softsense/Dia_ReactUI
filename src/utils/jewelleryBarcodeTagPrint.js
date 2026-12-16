// Dynamic Jewellery Barcode Tag Print Utility
// Works on live HTTPS servers and local dev for any tenant (US, India, UAE, etc.):
//  1) Auto-detects any local DYMO Connect printer on the user's Windows/Mac PC (e.g. DYMO LabelWriter 550 Turbo)
//     via DYMO Connect Local Web Service (https://localhost:41951..41960/DYMO/DLS/Printing/...).
//  2) Uses dynamic tag width/height (mm), dynamic company currency symbol, dynamic company name, and dynamic report data.
//  3) Seamlessly supports custom .dymo/.label templates AND universal Browser Print fallback for any thermal printer.

const DYMO_PORTS = [41951, 41952, 41953, 41954, 41955, 41956, 41957, 41958, 41959, 41960];

export const DYMO_CUSTOM_TEMPLATE_KEY = "jewellery_dymo_custom_xml_v1";
export const TAG_SETTINGS_STORAGE_KEY = "jewellery_barcode_tag_settings_v2";

export const DEFAULT_TAG_SETTINGS = {
  barcodeSource: "lotNo", // "lotNo" | "certificateNo" | "itemName"
  orientation: "landscape", // "landscape" | "portrait"
  labelWidthMm: 24, // Default 15/16" (~24mm) for RatTail jewellery tags; configurable dynamically
  labelHeightMm: 22, // Default 7/8" (~22mm) for RatTail jewellery tags; configurable dynamically
  dymoLabelName: "30373", // Default DYMO SKU; configurable dynamically in Tag Settings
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

// ---------------------------------------------------------------------------
// 2. Dynamic Tag Data Extraction & Formatting
// ---------------------------------------------------------------------------
const to2Dec = (val) => {
  const n = Number(val);
  return Number.isFinite(n) ? n.toFixed(2) : "0.00";
};

const toInt = (val) => {
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n) : 0;
};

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

    const diaCarat = diaList.reduce((acc, d) => acc + Number(d?.diamondCarat ?? d?.DiamondCarat ?? 0), 0);
    const diaPcs = diaList.reduce((acc, d) => acc + Number(d?.diamondPcs ?? d?.DiamondPcs ?? 0), 0);

    const stoneCarat = stoneList.reduce(
      (acc, s) =>
        acc +
        Number(s?.diamondCarat ?? s?.DiamondCarat ?? s?.stoneCarat ?? s?.StoneCarat ?? s?.carat ?? s?.Carat ?? 0),
      0
    );
    const stonePcs = stoneList.reduce(
      (acc, s) =>
        acc +
        Number(s?.diamondPcs ?? s?.DiamondPcs ?? s?.stonePcs ?? s?.StonePcs ?? s?.pcs ?? s?.Pcs ?? 0),
      0
    );

    const lotNo = String(j?.lotNo ?? j?.LotNo ?? "").trim();
    const certificateNo = String(j?.certificateNo ?? j?.CertificateNo ?? j?.certNo ?? j?.CertNo ?? "").trim();
    const purity = String(j?.jewPurity ?? j?.JewPurity ?? j?.purity ?? j?.Purity ?? "").trim();
    const itemName = String(j?.itemName ?? j?.ItemName ?? j?.category ?? j?.Category ?? "").trim();
    const priceNum = Number(
      j?.finalJAmount ?? j?.FinalJAmount ?? j?.finalAmount ?? j?.FinalAmount ?? j?.amount ?? j?.Amount ?? 0
    );

    return {
      key: `${lotNo || "row"}-${idx}`,
      lotNo,
      certificateNo,
      purity,
      itemName,
      grossWeight: to2Dec(j?.grossWeight ?? j?.GrossWeight),
      netWeight: to2Dec(j?.netWeight ?? j?.NetWeight),
      diaCarat: to2Dec(diaCarat),
      diaPcs: toInt(diaPcs),
      stoneCarat: to2Dec(stoneCarat),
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

export function buildTagTextLines(
  tag,
  settings = DEFAULT_TAG_SETTINGS,
  companyName = "",
  currencySymbol = "$"
) {
  const lines = [];
  if (settings?.showCompany && companyName) {
    lines.push(String(companyName).trim().slice(0, 22));
  }
  const codeText = getTagBarcodeValue(tag, settings);
  const line1 = tag.purity ? `${codeText}  ${tag.purity}` : codeText;
  lines.push(line1);
  lines.push(`GW:${tag.grossWeight}  NW:${tag.netWeight}`);

  const hasDia = tag.diaPcs > 0 || Number(tag.diaCarat) > 0;
  if (hasDia || settings?.showZeroDia) {
    lines.push(`D:${tag.diaPcs}p/${tag.diaCarat}ct`);
  }
  if (settings?.showStone && (Number(tag.stoneCarat) > 0 || tag.stonePcs > 0)) {
    lines.push(`S:${tag.stonePcs}p/${tag.stoneCarat}ct`);
  }
  if (settings?.showPrice && tag.price) {
    const sym = String(currencySymbol || "$").trim();
    lines.push(`${sym}${tag.price}`);
  }
  return lines;
}

// ---------------------------------------------------------------------------
// 3. Dynamic DYMO Label XML Builders (DesktopLabel + DieCutLabel)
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

/**
 * Dynamic DieCutLabel 8.0 XML computed from tag width/height in mm & DYMO SKU.
 */
export function buildDymoDieCutLabelXml(
  tag,
  settings = DEFAULT_TAG_SETTINGS,
  companyName = "",
  currencySymbol = "$"
) {
  const { widthMm, heightMm, isPortrait } = resolveTagDimensionsMm(settings);
  const wTwips = Math.round((widthMm / 25.4) * 1440);
  const hTwips = Math.round((heightMm / 25.4) * 1440);
  const pad = Math.max(40, Math.round(wTwips * 0.04));
  const innerW = Math.max(300, wTwips - pad * 2);
  const barcodeH = Math.round(hTwips * 0.34);
  const textY = pad + barcodeH + 20;
  const textH = Math.max(250, hTwips - textY - pad);

  const labelSku = String(settings?.dymoLabelName || "30373").trim() || "30373";
  const paperName = labelSku === "30373" ? "30373 Price Tag" : labelSku;
  const barcodeVal = escapeXml(getTagBarcodeValue(tag, settings));
  const detailLines = buildTagTextLines(tag, settings, companyName, currencySymbol).join("\n");
  const fontSize = detailLines.split("\n").length >= 5 ? "5.5" : "6.5";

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
      <Text>${barcodeVal}</Text>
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

/**
 * Dynamic DYMO Connect DesktopLabel XML (Version 1 / DYMOLabel Version 3) for LW 550 Turbo & newer printers.
 */
export function buildDymoConnectLabelXml(
  tag,
  settings = DEFAULT_TAG_SETTINGS,
  companyName = "",
  currencySymbol = "$"
) {
  const { widthMm, heightMm, isPortrait } = resolveTagDimensionsMm(settings);
  const wIn = widthMm / 25.4;
  const hIn = heightMm / 25.4;
  const padIn = 0.04;
  const innerW = Math.max(0.3, wIn - padIn * 2);
  const innerH = Math.max(0.3, hIn - padIn * 2);
  const barcodeH = +(innerH * 0.37).toFixed(3);
  const textY = +(padIn + barcodeH + 0.015).toFixed(3);
  const textH = +Math.max(0.2, innerH - barcodeH - 0.015).toFixed(3);

  const labelSku = String(settings?.dymoLabelName || "30373").trim() || "30373";
  const barcodeVal = escapeXml(getTagBarcodeValue(tag, settings));
  const detailLines = buildTagTextLines(tag, settings, companyName, currencySymbol).join("\n");
  const fontSize = detailLines.split("\n").length >= 5 ? "5.5" : "6.5";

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
        <BarcodeObject>
          <Name>BARCODE</Name>
          <Brushes>
            <BackgroundBrush>
              <SolidColorBrush>
                <Color A="0" R="1" G="1" B="1"></Color>
              </SolidColorBrush>
            </BackgroundBrush>
            <BorderBrush>
              <SolidColorBrush>
                <Color A="1" R="0" G="0" B="0"></Color>
              </SolidColorBrush>
            </BorderBrush>
            <StrokeBrush>
              <SolidColorBrush>
                <Color A="1" R="0" G="0" B="0"></Color>
              </SolidColorBrush>
            </StrokeBrush>
            <FillBrush>
              <SolidColorBrush>
                <Color A="1" R="0" G="0" B="0"></Color>
              </SolidColorBrush>
            </FillBrush>
          </Brushes>
          <Rotation>Rotation0</Rotation>
          <OutlineThickness>0</OutlineThickness>
          <IsOutlined>False</IsOutlined>
          <BorderStyle>SolidLine</BorderStyle>
          <Margin>
            <DYMOThickness Left="0" Top="0" Right="0" Bottom="0" />
          </Margin>
          <BarcodeFormat>Code128Auto</BarcodeFormat>
          <Data>
            <DataString>${barcodeVal}</DataString>
          </Data>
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
            <FontBrush>
              <SolidColorBrush>
                <Color A="1" R="0" G="0" B="0"></Color>
              </SolidColorBrush>
            </FontBrush>
          </FontInfo>
          <ObjectLayout>
            <DYMOPoint>
              <X>${padIn}</X>
              <Y>${padIn}</Y>
            </DYMOPoint>
            <Size>
              <Width>${innerW.toFixed(3)}</Width>
              <Height>${barcodeH}</Height>
            </Size>
          </ObjectLayout>
        </BarcodeObject>
        <TextObject>
          <Name>DETAILS</Name>
          <Brushes>
            <BackgroundBrush>
              <SolidColorBrush>
                <Color A="0" R="1" G="1" B="1"></Color>
              </SolidColorBrush>
            </BackgroundBrush>
            <BorderBrush>
              <SolidColorBrush>
                <Color A="1" R="0" G="0" B="0"></Color>
              </SolidColorBrush>
            </BorderBrush>
            <StrokeBrush>
              <SolidColorBrush>
                <Color A="1" R="0" G="0" B="0"></Color>
              </SolidColorBrush>
            </StrokeBrush>
            <FillBrush>
              <SolidColorBrush>
                <Color A="1" R="0" G="0" B="0"></Color>
              </SolidColorBrush>
            </FillBrush>
          </Brushes>
          <Rotation>Rotation0</Rotation>
          <OutlineThickness>0</OutlineThickness>
          <IsOutlined>False</IsOutlined>
          <BorderStyle>SolidLine</BorderStyle>
          <Margin>
            <DYMOThickness Left="0" Top="0" Right="0" Bottom="0" />
          </Margin>
          <HorizontalAlignment>Center</HorizontalAlignment>
          <VerticalAlignment>Top</VerticalAlignment>
          <FitMode>AlwaysFit</FitMode>
          <IsVertical>False</IsVertical>
          <FormattedText>
            <FitMode>AlwaysFit</FitMode>
            <HorizontalAlignment>Center</HorizontalAlignment>
            <VerticalAlignment>Top</VerticalAlignment>
            <IsVertical>False</IsVertical>
            <LineTextSpan>
              <TextSpan>
                <Text>${escapeXml(detailLines)}</Text>
                <FontInfo>
                  <FontName>Arial</FontName>
                  <FontSize>${fontSize}</FontSize>
                  <IsBold>True</IsBold>
                  <IsItalic>False</IsItalic>
                  <IsUnderline>False</IsUnderline>
                  <FontBrush>
                    <SolidColorBrush>
                      <Color A="1" R="0" G="0" B="0"></Color>
                    </SolidColorBrush>
                  </FontBrush>
                </FontInfo>
              </TextSpan>
            </LineTextSpan>
          </FormattedText>
          <ObjectLayout>
            <DYMOPoint>
              <X>${padIn}</X>
              <Y>${textY}</Y>
            </DYMOPoint>
            <Size>
              <Width>${innerW.toFixed(3)}</Width>
              <Height>${textH}</Height>
            </Size>
          </ObjectLayout>
        </TextObject>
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

/**
 * Populates a client-uploaded custom .dymo / .label template dynamically.
 */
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

  const sym = String(currencySymbol || "$").trim();
  const barcodeVal = getTagBarcodeValue(tag, settings);
  const detailsText = buildTagTextLines(tag, settings, companyName, sym).join("\n");
  const valuesMap = {
    BARCODE: barcodeVal,
    DETAILS: detailsText,
    LOTNO: tag.lotNo,
    STOCKID: tag.lotNo,
    CERTNO: tag.certificateNo,
    GPURITY: tag.purity,
    PURITY: tag.purity,
    GRWT: tag.grossWeight,
    NTWT: tag.netWeight,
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
    setBarcodeNodeValue(barcodeObjects[0], barcodeVal);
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

  // Fast path: check default https://localhost:41951 first (<100ms when installed)
  const primary = "https://localhost:41951/DYMO/DLS/Printing";
  try {
    await probeDymoBase(primary, 900);
    cachedDymoBaseUrl = primary;
    return primary;
  } catch {
    // probe remaining ports in parallel so non-DYMO PCs finish in <1 second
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
// 5. Universal Dynamic Browser Tag Print (Works on Any OS & Any Label Printer)
// ---------------------------------------------------------------------------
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
  const offsetX = Number(settings?.offsetXmm || 0);
  const offsetY = Number(settings?.offsetYmm || 0);
  const barcodeHeightMm = +(pageH * 0.34).toFixed(2);
  const barcodeHeightCompactMm = +(pageH * 0.28).toFixed(2);

  const expandedTags = [];
  for (const tag of tags) {
    const copies = Math.max(1, Math.min(99, parseInt(tag.copies, 10) || 1));
    for (let c = 0; c < copies; c++) {
      expandedTags.push(tag);
    }
  }

  const tagHtmlBlocks = expandedTags
    .map((tag) => {
      const barcodeVal = getTagBarcodeValue(tag, settings);
      const svg = generateCode128Svg(barcodeVal, { height: 28, quietZone: 5 });
      const lines = buildTagTextLines(tag, settings, companyName, currencySymbol);
      const compact = lines.length >= 5;
      const linesHtml = lines
        .map(
          (ln, idx) =>
            `<div class="tag-line ${idx === (settings?.showCompany && companyName ? 1 : 0) ? "tag-lot" : ""}">${escapeHtml(ln)}</div>`
        )
        .join("");

      return `<div class="jew-tag-page">
  <div class="jew-tag-inner ${compact ? "compact" : ""}">
    <div class="tag-barcode">${svg}</div>
    <div class="tag-lines">${linesHtml}</div>
  </div>
</div>`;
    })
    .join("\n");

  const win = window.open("", "_blank", "width=500,height=660");
  if (!win) {
    throw new Error("Popup blocked. Please allow popups for this site to print barcode tags.");
  }

  win.document.open();
  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Jewellery Barcode Tags</title>
  <style>
    @page {
      size: ${pageW}mm ${pageH}mm;
      margin: 0mm;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      margin: 0;
      padding: 0;
      background: #f1f3f5;
      font-family: Arial, Helvetica, sans-serif;
      color: #000;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .screen-toolbar {
      background: #1e293b;
      color: #fff;
      padding: 10px 14px;
      font-size: 12px;
      line-height: 1.45;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .screen-toolbar button {
      background: #3b82f6;
      color: #fff;
      border: none;
      border-radius: 5px;
      padding: 6px 12px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }
    .jew-tag-page {
      width: ${pageW}mm;
      height: ${pageH}mm;
      background: #fff;
      margin: 5mm auto;
      border: 0.25mm dashed #94a3b8;
      overflow: hidden;
      position: relative;
      page-break-after: always;
      break-after: page;
    }
    .jew-tag-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .jew-tag-inner {
      width: 100%;
      height: 100%;
      padding: 1.2mm 1.2mm 1mm 1.2mm;
      transform: translate(${offsetX}mm, ${offsetY}mm);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      text-align: center;
    }
    .tag-barcode {
      width: 100%;
      height: ${barcodeHeightMm}mm;
      margin-bottom: 0.7mm;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .jew-tag-inner.compact .tag-barcode {
      height: ${barcodeHeightCompactMm}mm;
      margin-bottom: 0.4mm;
    }
    .tag-lines {
      width: 100%;
      line-height: 1.2;
    }
    .tag-line {
      font-size: 6pt;
      font-weight: 700;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: clip;
      letter-spacing: -0.15px;
    }
    .jew-tag-inner.compact .tag-line {
      font-size: 5.3pt;
      line-height: 1.12;
    }
    .tag-line.tag-lot {
      font-size: 6.5pt;
      font-weight: 800;
    }
    .jew-tag-inner.compact .tag-line.tag-lot {
      font-size: 5.8pt;
    }
    @media print {
      .screen-toolbar { display: none !important; }
      html, body { background: #fff !important; }
      .jew-tag-page {
        margin: 0 !important;
        border: none !important;
      }
    }
  </style>
</head>
<body>
  <div class="screen-toolbar">
    <div>
      <strong>Tag Size:</strong> ${pageW} &times; ${pageH} mm &bull; Set Margins = <b>None</b>, Scale = <b>100%</b>, Headers/Footers = <b>Off</b>
    </div>
    <button onclick="window.print()">Print (${expandedTags.length})</button>
  </div>
${tagHtmlBlocks}
<script>
  window.onload = function () {
    setTimeout(function () {
      window.focus();
      window.print();
    }, 250);
  };
</script>
</body>
</html>`);
  win.document.close();
  return expandedTags.length;
}
