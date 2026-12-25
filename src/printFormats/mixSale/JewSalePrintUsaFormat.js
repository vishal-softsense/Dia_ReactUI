import React, { useEffect, useState } from "react";
import axios from "axios";
import { api } from "../../config";
import { renderCompanyFooter } from "../../helpers/companyFooterLink";
import {
  collectDriveImageCandidates,
  getPrimaryMediaPath,
  looksLikeDriveMedia
} from "../../helpers/googleDriveMedia";
import {
  FALLBACK_USA_MEMO_INFORMATION,
  fmtDateSlash,
  fmtNum,
  fmtQty,
  getItemImageCandidates,
  getPrintAmountHeader,
  getVal,
  resolveImageFullPath
} from "../shared/printUtils";

const FALLBACK_JEW_SALE_CONDITIONS =
  "\"The diamonds herein invoiced have been purchased from legitimate sources not involved in funding conflict and in compliance with United Nations resolutions. The seller hereby guarantees that these diamonds are conflict free, based on personal knowledge and/or written guarantees provided by the supplier of these diamonds\"";

// Exact React equivalent of MVC Jewellery USA print templates:
// - Views/JewellerySale/Jewellery_SaleUSA_Print.cshtml       (SALE INVOICE)
// - Views/JewelleryMemo/Jewellery_MemoOuttUSA_Print.cshtml   (JEWELLERY MEMORANDUM)
// - Views/JewelleryConsignmentIn/Jewellery_ConsignUSA_Print.cshtml (JEWELLERY MEMO IN)
// - Views/JewelleryPurchase/Jewellery_PurchaseUSA_Print.cshtml (JEWELLERY PURCHASE)
// - CRreport/JewSale/JewSaleReturnUSA.rpt                    (JEWELLERY SALE RETURN)
const ITEMS_PER_PAGE = 7;
const ITEM_IMG_W = 82;
const ITEM_IMG_H = 50;
const ITEM_ROW_H = 56;

export const isJewelleryMixRow = (item) => {
  if (!item) return false;
  const st = String(getVal(item, "StockType", "stockType") || "").trim().toLowerCase();
  if (st) {
    return st === "jewellery" || st === "jewelry" || st === "jew";
  }
  const grossWt = Number(getVal(item, "GrossWeight", "grossWeight")) || 0;
  const tdc = Number(getVal(item, "TotalDiamondCarat", "totalDiamondCarat")) || 0;
  return grossWt > 0 || tdc > 0;
};

/** Wait for all Drive/embedded print thumbnails inside a print container before window.print(). */
export const waitForPrintThumbImages = async (rootId) => {
  if (typeof document === "undefined") return;
  const root = document.getElementById(rootId);
  const imgs = root ? Array.from(root.querySelectorAll("img.mix-sale-item-thumb")) : [];
  if (!imgs.length) return;
  await Promise.all(
    imgs.map(
      (img) =>
        new Promise((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }
          const done = () => resolve();
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
          setTimeout(done, 4000);
        })
    )
  );
};

const fmtWeight3 = (val) => {
  if (val === null || val === undefined || val === "") return "";
  const n = Number(val);
  if (!Number.isFinite(n) || n === 0) return "";
  return n.toFixed(3);
};

/** Convert blob → data URL so print does not depend on live Drive/CDN URLs. */
const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

const fetchUrlAsDataUrl = async (url) => {
  if (!url) return "";
  if (url.startsWith("data:")) return url;
  try {
    const res = await axios.get(url, { responseType: "blob" });
    const blob = res instanceof Blob ? res : res?.data;
    if (!(blob instanceof Blob) || blob.size === 0) return "";
    if (blob.type && blob.type.indexOf("text/") === 0) return "";
    return await blobToDataUrl(blob);
  } catch {
    return "";
  }
};

const JewPrintItemThumb = ({ item }) => {
  const [src, setSrc] = useState("");
  const [fallbacks, setFallbacks] = useState([]);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIdx(0);
      setFallbacks([]);
      setSrc("");

      // 1) Already embedded by print API (ImageFullPath or data: URL)
      const embedded =
        resolveImageFullPath(item) ||
        (() => {
          const p = String(getVal(item, "ImagePath", "imagePath") || "").trim();
          return p.startsWith("data:") ? p : "";
        })();
      if (embedded) {
        if (!cancelled) setSrc(embedded);
        return;
      }

      const rawPath = getVal(
        item,
        "ImagePath",
        "imagePath",
        "AssetImagePath",
        "assetImagePath",
        "Image",
        "image"
      );
      const primary = getPrimaryMediaPath(rawPath);

      // 2) Google Drive — resolve name → fileId → proxy first, then CDN
      if (primary && looksLikeDriveMedia(primary)) {
        const driveUrls = await collectDriveImageCandidates(primary);
        const ordered = [
          ...driveUrls.filter((u) => String(u).indexOf("jew-drive-image") >= 0),
          ...driveUrls.filter((u) => String(u).indexOf("jew-drive-image") < 0)
        ];
        for (const url of ordered) {
          const dataUrl = await fetchUrlAsDataUrl(url);
          if (cancelled) return;
          if (dataUrl) {
            setSrc(dataUrl);
            return;
          }
        }
        if (!cancelled && ordered.length) {
          setFallbacks(ordered);
          setSrc(ordered[0]);
        }
        return;
      }

      // 3) Local / static path candidates
      const local = getItemImageCandidates(item);
      for (const url of local) {
        if (url.startsWith("data:")) {
          if (!cancelled) setSrc(url);
          return;
        }
        const dataUrl = await fetchUrlAsDataUrl(url);
        if (cancelled) return;
        if (dataUrl) {
          setSrc(dataUrl);
          return;
        }
      }
      if (!cancelled && local.length) {
        setFallbacks(local);
        setSrc(local[0]);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [item]);

  const displaySrc = src || fallbacks[idx] || "";
  if (!displaySrc) {
    return <div style={{ height: ITEM_IMG_H }} />;
  }

  return (
    <img
      src={displaySrc}
      alt=""
      className="mix-sale-item-thumb jew-sale-item-thumb"
      style={{
        width: ITEM_IMG_W,
        height: ITEM_IMG_H,
        maxWidth: "100%",
        objectFit: "contain",
        display: "block",
        margin: "0 auto"
      }}
      onError={() => {
        if (idx + 1 < fallbacks.length) setIdx((n) => n + 1);
        else setSrc("");
      }}
    />
  );
};

const thStyle = {
  backgroundColor: "#c0c0c0",
  border: "1.5px solid #555",
  padding: "5px 3px",
  textAlign: "center",
  fontWeight: "bold",
  whiteSpace: "nowrap"
};

const topTdStyle = {
  border: "1.5px solid #555",
  padding: "0 6px",
  textAlign: "center",
  verticalAlign: "middle",
  height: 20
};

const itemTdStyle = {
  border: "1.5px solid #555",
  padding: "0 5px",
  textAlign: "center",
  verticalAlign: "top"
};

const addressBoxStyle = {
  border: "1px solid #000",
  borderRadius: 12,
  padding: "5px 14px 6px 10px",
  minHeight: 100,
  margin: 0
};

const legendStyle = {
  fontWeight: "bold",
  fontSize: 13,
  padding: "0 10px",
  width: "auto",
  marginLeft: 10,
  marginBottom: 2,
  background: "#fff",
  border: "none",
  float: "none"
};

const JewSalePrintUsaFormat = ({
  data,
  items,
  totals,
  company,
  logoUrl,
  documentTitle = "JEWELLERY SALE INVOICE",
  numberLabel = "Invoice # :",
  showPaymentInstructions = true,
  showStatusColumns = false,
  overflowThreshold
}) => {
  const safeItems = Array.isArray(items) ? items : [];
  // Max items that fit comfortably on the final page alongside Totals (+ Payment Instructions) without overflowing A4
  const maxLastPageItems =
    typeof overflowThreshold === "number"
      ? overflowThreshold
      : showPaymentInstructions
        ? 5
        : 7;

  // Build pages so the last page NEVER exceeds maxLastPageItems and NEVER renders an empty-table overflow page (0 items)
  const pages = [];
  if (safeItems.length === 0) {
    pages.push({ startIndex: 0, items: [] });
  } else {
    let idx = 0;
    while (idx < safeItems.length) {
      const remaining = safeItems.length - idx;
      if (remaining <= maxLastPageItems) {
        pages.push({ startIndex: idx, items: safeItems.slice(idx) });
        break;
      }
      // If remaining fits in one non-last page (e.g. 6-7 items with payment instructions),
      // split as [maxLastPageItems, remainder] so the final page always has items + totals
      const take = remaining <= ITEMS_PER_PAGE ? maxLastPageItems : ITEMS_PER_PAGE;
      pages.push({ startIndex: idx, items: safeItems.slice(idx, idx + take) });
      idx += take;
    }
  }
  const totalRenderPages = pages.length;

  const stockSymbol =
    getVal(data, "StockSymbol", "stockSymbol") ||
    company?.stockSymbol ||
    "USD";
  const masterSymbol =
    getVal(data, "MasterSymbol", "masterSymbol") ||
    company?.masterSymbol ||
    "INR";
  const rawCurrency = String(
    getVal(data, "Currency", "currency") ||
      getVal(data, "Symbol", "symbol") ||
      ""
  ).trim();
  const curCode = String(getVal(data, "CurCode", "curCode") || "").trim();

  const isUsd =
    rawCurrency.toUpperCase() === "USD" ||
    rawCurrency === "$" ||
    (rawCurrency && stockSymbol && rawCurrency.toUpperCase() === stockSymbol.toUpperCase()) ||
    curCode === "7" ||
    (!rawCurrency && !curCode);

  const isMaster =
    !isUsd &&
    (rawCurrency.toUpperCase() === "INR" ||
      rawCurrency === "₹" ||
      (rawCurrency && masterSymbol && rawCurrency.toUpperCase() === masterSymbol.toUpperCase()) ||
      curCode === "1");
  const isMasterInr =
    isMaster &&
    (masterSymbol.toUpperCase() === "INR" ||
      rawCurrency.toUpperCase() === "INR" ||
      rawCurrency === "₹");

  const amountHeader = isUsd
    ? "Amount US $"
    : isMasterInr
      ? "Amount INR (₹)"
      : rawCurrency
        ? `Amount ${rawCurrency}`
        : getPrintAmountHeader(data, company);

  const computedItemSum = safeItems.reduce(
    (acc, it) =>
      acc +
      (Number(
        getVal(
          it,
          "JewelleryFAmount",
          "jewelleryFAmount",
          "Amount",
          "amount",
          "MasterCurrencyAmount",
          "masterCurrencyAmount"
        )
      ) || 0),
    0
  );
  const totalAmount = computedItemSum;
  const totalPcs =
    safeItems.reduce((acc, it) => acc + (Number(getVal(it, "Pcs", "pcs", "Qty", "qty")) || 0), 0) ||
    Number(totals?.qty) ||
    0;
  const chargesVal = Number(getVal(data, "Charges", "charges")) || 0;
  const discountVal = Number(getVal(data, "Discount", "discount")) || 0;
  const rawFinal = Number(getVal(data, "FinalAmount", "finalAmount")) || 0;
  const finalTotal =
    rawFinal > 0 && !(isUsd && rawFinal > (totalAmount + chargesVal - discountVal) * 5)
      ? rawFinal
      : totalAmount + chargesVal - discountVal;

  const printedOn =
    fmtDateSlash(getVal(data, "RoundDate", "roundDate")) ||
    fmtDateSlash(new Date().toISOString());

  const displayOrBlank = (...keys) => {
    const v = getVal(data, ...keys);
    if (v === null || v === undefined) return "";
    const s = String(v).trim();
    if (!s || s.toLowerCase() === "null") return "";
    return s;
  };

  const partyName = displayOrBlank("PartyName", "partyName");
  const addr1 = displayOrBlank("AddressLine1", "addressLine1");
  const addr2 = displayOrBlank("AddressLine2", "addressLine2");
  const addr3 = displayOrBlank("AddressLine3", "addressLine3");
  const infoText =
    company?.information ||
    getVal(data, "Information", "information") ||
    FALLBACK_USA_MEMO_INFORMATION;
  const saleConditionsText =
    company?.saleConditions ||
    getVal(data, "SaleConditions", "saleConditions") ||
    FALLBACK_JEW_SALE_CONDITIONS;

  return (
    <div className="jew-sale-usa-root" style={{ fontFamily: "Verdana, Arial, sans-serif", fontSize: 13, color: "#000" }}>
      <style>{`
        @media print {
          .jew-sale-usa-root .jew-sale-usa-page {
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            min-height: 254mm !important;
            box-sizing: border-box !important;
            margin-top: 0 !important;
            padding-top: 0 !important;
          }
          .jew-sale-usa-root .jew-sale-usa-page.mix-sale-print-page-next {
            padding-top: 8mm !important;
          }
          .jew-sale-usa-root .jew-sale-usa-page.page-break {
            page-break-after: always !important;
            break-after: page !important;
          }
          .jew-sale-usa-root .jew-sale-usa-page:last-child {
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          .jew-sale-usa-root .jew-sale-usa-footer-block {
            margin-top: auto !important;
            padding-top: 8px !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .jew-sale-usa-root .mix-sale-item-thumb.jew-sale-item-thumb {
            max-width: ${ITEM_IMG_W}px !important;
            max-height: ${ITEM_IMG_H}px !important;
          }
        }
      `}</style>
      {pages.map((pageObj, pageIdx) => {
        const isLastRenderPage = pageIdx === totalRenderPages - 1;
        const showTotals = isLastRenderPage;
        const skip = pageObj.startIndex;
        const pageItems = pageObj.items;

        return (
          <div
            key={pageIdx}
            className={`jew-sale-usa-page ${!isLastRenderPage ? "page-break" : ""} ${
              pageIdx > 0 ? "mix-sale-print-page-next" : ""
            }`}
            style={{
              boxSizing: "border-box"
            }}
          >
            <div>
            {/* ══════════ HEADER — every page ══════════ */}
            <table style={{ width: "100%", paddingBottom: 6 }}>
              <tbody>
                <tr>
                  <td style={{ width: "13%", verticalAlign: "top" }}>
                    {logoUrl ? (
                      <img
                        src={logoUrl}
                        alt=""
                        style={{ width: 84 }}
                        onError={(e) => {
                          const img = e.currentTarget;
                          const step = Number(img.dataset.fallbackStep || "0");
                          const fileName = String(logoUrl).split(/[\\/]/).pop() || "";
                          const apiBase = (api.API_URL || "").replace(/\/$/, "");
                          const imgBase = (api.IMAGE_URL || "").replace(/\/$/, "");
                          const candidates = fileName
                            ? [
                                `${apiBase}/Upload/${fileName}`,
                                `${apiBase}/CRreport/logos/${fileName}`,
                                imgBase ? `${imgBase}/CRreport/logos/${fileName}` : "",
                                imgBase ? `${imgBase}/Upload/${fileName}` : ""
                              ].filter((u) => u && u !== img.src)
                            : [];
                          if (step < candidates.length) {
                            img.dataset.fallbackStep = String(step + 1);
                            img.src = candidates[step];
                          } else {
                            img.style.display = "none";
                          }
                        }}
                      />
                    ) : null}
                  </td>
                  <td style={{ width: "43%", verticalAlign: "top", fontSize: 12 }}>
                    <div style={{ fontWeight: "bold", fontSize: 14 }}>{company?.companyName}</div>
                    <div style={{ marginTop: 2 }}>{company?.companyAddress}</div>
                    <div>{company?.companyAddress1}</div>
                    <div>{company?.companyAddress2}</div>
                    <div style={{ marginTop: 3 }}>
                      <b>Tel:</b>&nbsp;&nbsp;{company?.companyPhone}
                    </div>
                    <div style={{ marginTop: 2 }}>
                      <b>Email:</b>&nbsp;&nbsp;{company?.companyEmail}
                    </div>
                  </td>
                  <td style={{ width: "44%", verticalAlign: "top" }}>
                    <div
                      style={{
                        textAlign: "center",
                        fontWeight: "bold",
                        fontSize:
                          documentTitle.length > 22 ? 18 : documentTitle.length > 16 ? 20 : 22,
                        whiteSpace: "nowrap",
                        paddingTop: 2,
                        marginBottom: 8
                      }}
                    >
                      {documentTitle}
                    </div>
                    <table style={{ width: "78%", fontSize: 12.5, margin: "0 auto" }}>
                      <tbody>
                        <tr>
                          <td style={{ width: "44%", whiteSpace: "nowrap" }}>
                            <b>Date :</b>
                          </td>
                          <td style={{ width: "5%" }} />
                          <td>{fmtDateSlash(getVal(data, "TrnDate", "trnDate"))}</td>
                        </tr>
                        <tr>
                          <td style={{ padding: "4px 0", whiteSpace: "nowrap" }}>
                            <b>{numberLabel}</b>
                          </td>
                          <td style={{ width: "5%", padding: "4px 0" }} />
                          <td style={{ padding: "4px 0" }}>{getVal(data, "InvNo", "invNo")}</td>
                        </tr>
                        <tr>
                          <td style={{ whiteSpace: "nowrap" }}>
                            <b>Printed On :</b>
                          </td>
                          <td style={{ width: "5%" }} />
                          <td>{printedOn}</td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              </tbody>
            </table>

            {/* ══════════ BILL TO / SHIP TO — every page ══════════ */}
            <table style={{ width: "100%", marginTop: 4 }}>
              <tbody>
                <tr>
                  <td style={{ width: "50%", paddingRight: 16, verticalAlign: "top" }}>
                    <fieldset style={addressBoxStyle}>
                      <legend style={legendStyle}>Bill To:</legend>
                      <div style={{ fontSize: 12.5, lineHeight: 1.4, marginBottom: 2 }}>{partyName}</div>
                      <div style={{ fontSize: 11.5, lineHeight: 1.4, marginBottom: 2 }}>{addr1}</div>
                      <div style={{ fontSize: 11.5, lineHeight: 1.4, marginBottom: 2 }}>{addr2}</div>
                      <div style={{ fontSize: 11.5, lineHeight: 1.4, whiteSpace: "pre-line" }}>{addr3}</div>
                    </fieldset>
                  </td>
                  <td style={{ width: "50%", paddingLeft: 16, verticalAlign: "top" }}>
                    <fieldset style={addressBoxStyle}>
                      <legend style={legendStyle}>Ship To:</legend>
                      <div style={{ fontSize: 12.5, lineHeight: 1.4, marginBottom: 2 }}>{partyName}</div>
                      <div style={{ fontSize: 11.5, lineHeight: 1.4, marginBottom: 2 }}>{addr1}</div>
                      <div style={{ fontSize: 11.5, lineHeight: 1.4, marginBottom: 2 }}>{addr2}</div>
                      <div style={{ fontSize: 11.5, lineHeight: 1.4, whiteSpace: "pre-line" }}>{addr3}</div>
                    </fieldset>
                  </td>
                </tr>
              </tbody>
            </table>

            {infoText ? (
              <div
                style={{
                  fontSize: 10.5,
                  textAlign: "justify",
                  minHeight: 36,
                  margin: "6px 0",
                  fontFamily: "Segoe UI",
                  lineHeight: 1.3
                }}
              >
                {infoText}
              </div>
            ) : (
              <div style={{ height: 8 }} />
            )}

            {/* ══════════ CONTACT / SALES PERSON / SHIP VIA / TRACKING # ══════════ */}
            <div style={{ marginBottom: 8 }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 11
                }}
              >
                <thead>
                  <tr>
                    <th style={{ ...thStyle, height: 22 }}>CONTACT</th>
                    <th style={{ ...thStyle, height: 22 }}>SALES PERSON</th>
                    <th style={{ ...thStyle, height: 22 }}>CUST ORDER #</th>
                    <th style={{ ...thStyle, height: 22 }}>SHIP VIA</th>
                    <th style={{ ...thStyle, height: 22 }}>TRACKING #</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={topTdStyle} />
                    <td style={topTdStyle}>
                      {displayOrBlank("SalesPersons", "salesPersons", "SalesPerson", "salesPerson")}
                    </td>
                    <td style={topTdStyle} />
                    <td style={topTdStyle}>{displayOrBlank("ShipVia", "shipVia")}</td>
                    <td style={topTdStyle}>
                      {displayOrBlank("Tracking", "tracking", "TrackingNumber", "trackingNumber")}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* ══════════ JEWELLERY ITEM TABLE (8 cols, or 11 cols for Memo Out) ══════════ */}
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                tableLayout: "fixed"
              }}
            >
              {showStatusColumns ? (
                <colgroup>
                  <col style={{ width: "5%" }} />
                  <col style={{ width: "8%" }} />
                  <col style={{ width: "10%" }} />
                  <col style={{ width: "4%" }} />
                  <col style={{ width: "11%" }} />
                  <col style={{ width: "20.5%" }} />
                  <col style={{ width: "10.5%" }} />
                  <col style={{ width: "11.5%" }} />
                  <col style={{ width: "7.5%" }} />
                  <col style={{ width: "6%" }} />
                  <col style={{ width: "6%" }} />
                </colgroup>
              ) : (
                <colgroup>
                  <col style={{ width: "5.5%" }} />
                  <col style={{ width: "10.5%" }} />
                  <col style={{ width: "12.5%" }} />
                  <col style={{ width: "5%" }} />
                  <col style={{ width: "13%" }} />
                  <col style={{ width: "27.5%" }} />
                  <col style={{ width: "12.5%" }} />
                  <col style={{ width: "13.5%" }} />
                </colgroup>
              )}
              <thead>
                <tr style={{ fontSize: showStatusColumns ? 9.5 : 11.5 }}>
                  <th style={{ ...thStyle, padding: showStatusColumns ? "5px 2px" : "5px 3px" }}>Sr No</th>
                  <th style={{ ...thStyle, padding: showStatusColumns ? "5px 2px" : "5px 3px" }}>ITEM</th>
                  <th style={{ ...thStyle, padding: showStatusColumns ? "5px 2px" : "5px 3px" }}>Stock ID</th>
                  <th style={{ ...thStyle, padding: showStatusColumns ? "5px 2px" : "5px 3px" }}>PCS</th>
                  <th style={{ ...thStyle, padding: showStatusColumns ? "5px 2px" : "5px 3px" }}>WT.</th>
                  <th style={{ ...thStyle, padding: showStatusColumns ? "5px 2px" : "5px 3px" }}>DESCRIPTION</th>
                  <th style={{ ...thStyle, padding: showStatusColumns ? "5px 2px" : "5px 3px" }}>Price/Carat</th>
                  <th style={{ ...thStyle, padding: showStatusColumns ? "5px 2px" : "5px 3px" }}>{amountHeader}</th>
                  {showStatusColumns && (
                    <>
                      <th style={{ ...thStyle, padding: "5px 2px" }}>Status</th>
                      <th style={{ ...thStyle, padding: "5px 2px" }}>SpCts</th>
                      <th style={{ ...thStyle, padding: "5px 2px" }}>RtnCts</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((item, idx) => {
                  const srNo = skip + idx + 1;
                  const grossWtStr = fmtWeight3(getVal(item, "GrossWeight", "grossWeight"));
                  const rawTdcStr =
                    fmtWeight3(getVal(item, "TotalDiamondCarat", "totalDiamondCarat")) ||
                    fmtWeight3(getVal(item, "NetWeight", "netWeight"));
                  const tdcStr =
                    rawTdcStr ||
                    (grossWtStr
                      ? "0.000"
                      : fmtWeight3(getVal(item, "Carats", "carats", "Weight", "weight")));
                  const rateVal = getVal(
                    item,
                    "FinalJewAmount",
                    "finalJewAmount",
                    "PricePerCarat",
                    "pricePerCarat",
                    "Rate",
                    "rate"
                  );
                  const amountVal = getVal(
                    item,
                    "JewelleryFAmount",
                    "jewelleryFAmount",
                    "Amount",
                    "amount",
                    "MasterCurrencyAmount",
                    "masterCurrencyAmount"
                  );
                  const statusText = getVal(item, "Status", "status") || "";
                  const spCts = getVal(item, "SpCarats", "spCarats") || 0;
                  const rtnCts = getVal(item, "ReturnCarats", "returnCarats") || 0;
                  const stockIdText =
                    getVal(item, "StockNo", "stockNo", "LotNo", "lotNo", "lotno", "Stock_ID", "stock_ID") || "";

                  return (
                    <tr key={srNo} style={{ fontSize: showStatusColumns ? 10.5 : 11, height: ITEM_ROW_H }}>
                      <td style={{ ...itemTdStyle, paddingTop: 5 }}>{srNo}</td>
                      <td
                        style={{
                          ...itemTdStyle,
                          padding: "3px 2px",
                          height: ITEM_ROW_H,
                          verticalAlign: "middle"
                        }}
                      >
                        <JewPrintItemThumb item={item} />
                      </td>
                      <td
                        style={{
                          ...itemTdStyle,
                          textAlign: "center",
                          paddingTop: 5,
                          wordBreak: "break-word"
                        }}
                      >
                        {stockIdText}
                      </td>
                      <td style={{ ...itemTdStyle, textAlign: "right", paddingTop: 5 }}>
                        {fmtQty(getVal(item, "Pcs", "pcs", "Qty", "qty"))}
                      </td>
                      <td style={{ ...itemTdStyle, textAlign: "right", padding: 0 }}>
                        <table
                          style={{
                            width: "100%",
                            borderCollapse: "collapse",
                            tableLayout: "fixed"
                          }}
                        >
                          <tbody>
                            {grossWtStr ? (
                              <tr style={{ height: 18 }}>
                                <td
                                  style={{
                                    width: "56%",
                                    textAlign: "left",
                                    padding: "5px 2px 3px 5px",
                                    border: "none",
                                    whiteSpace: "nowrap"
                                  }}
                                >
                                  {grossWtStr}
                                </td>
                                <td
                                  style={{
                                    width: "44%",
                                    textAlign: "right",
                                    padding: "5px 5px 3px 2px",
                                    border: "none",
                                    whiteSpace: "nowrap"
                                  }}
                                >
                                  GMS
                                </td>
                              </tr>
                            ) : null}
                            {tdcStr ? (
                              <tr style={{ height: 18 }}>
                                <td
                                  style={{
                                    width: "56%",
                                    textAlign: "left",
                                    padding: grossWtStr ? "3px 2px 4px 5px" : "5px 2px 4px 5px",
                                    border: "none",
                                    whiteSpace: "nowrap"
                                  }}
                                >
                                  {tdcStr}
                                </td>
                                <td
                                  style={{
                                    width: "44%",
                                    textAlign: "right",
                                    padding: grossWtStr ? "3px 5px 4px 2px" : "5px 5px 4px 2px",
                                    border: "none",
                                    whiteSpace: "nowrap"
                                  }}
                                >
                                  Carat
                                </td>
                              </tr>
                            ) : null}
                          </tbody>
                        </table>
                      </td>
                      <td
                        style={{
                          ...itemTdStyle,
                          textAlign: "left",
                          paddingTop: 5,
                          wordBreak: "break-word"
                        }}
                      >
                        {getVal(item, "Description", "description", "ItemName", "itemName")}
                      </td>
                      <td
                        style={{
                          ...itemTdStyle,
                          textAlign: "right",
                          paddingTop: 5,
                          whiteSpace: "nowrap"
                        }}
                      >
                        {fmtNum(rateVal, 2)}
                      </td>
                      <td
                        style={{
                          ...itemTdStyle,
                          textAlign: "right",
                          paddingTop: 5,
                          whiteSpace: "nowrap"
                        }}
                      >
                        {fmtNum(amountVal, 2)}
                      </td>
                      {showStatusColumns && (
                        <>
                          <td
                            style={{
                              ...itemTdStyle,
                              textAlign: "center",
                              paddingTop: 5,
                              color:
                                statusText === "Sold"
                                  ? "purple"
                                  : statusText === "Return"
                                    ? "red"
                                    : statusText === "Sold+Return"
                                      ? "green"
                                      : "#000",
                              fontWeight:
                                statusText === "Sold" ||
                                statusText === "Return" ||
                                statusText === "Sold+Return"
                                  ? 600
                                  : "normal"
                            }}
                          >
                            {statusText}
                          </td>
                          <td
                            style={{
                              ...itemTdStyle,
                              textAlign: "right",
                              paddingTop: 5,
                              color: "purple",
                              whiteSpace: "nowrap"
                            }}
                          >
                            {fmtNum(spCts, 2)}
                          </td>
                          <td
                            style={{
                              ...itemTdStyle,
                              textAlign: "right",
                              paddingTop: 5,
                              color: "red",
                              whiteSpace: "nowrap"
                            }}
                          >
                            {fmtNum(rtnCts, 2)}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}

                {(() => {
                  const targetRows = showTotals
                    ? (showPaymentInstructions ? 5 : 7)
                    : 8;
                  const missingRows = Math.max(0, targetRows - pageItems.length);
                  if (missingRows <= 0) return null;
                  const colCount = showStatusColumns ? 11 : 8;
                  return (
                    <tr style={{ height: missingRows * ITEM_ROW_H }}>
                      {Array.from({ length: colCount }).map((_, cIdx) => (
                        <td
                          key={cIdx}
                          style={{
                            borderLeft: "1.5px solid #555",
                            borderRight: "1.5px solid #555",
                            borderTop: "none",
                            borderBottom:
                              !showTotals || (showStatusColumns && cIdx >= 8)
                                ? "1.5px solid #555"
                                : "none",
                            padding: 0
                          }}
                        />
                      ))}
                    </tr>
                  );
                })()}

                {showTotals && (
                  <>
                    <tr style={{ height: 24 }}>
                      <td style={itemTdStyle} />
                      <td style={itemTdStyle} />
                      <td style={itemTdStyle} />
                      <td
                        style={{
                          ...itemTdStyle,
                          textAlign: "right",
                          fontSize: 13,
                          fontWeight: "bold",
                          verticalAlign: "middle"
                        }}
                      >
                        {fmtQty(totalPcs)}
                      </td>
                      <td style={itemTdStyle} />
                      <td
                        style={{
                          ...itemTdStyle,
                          borderRight: "none",
                          textAlign: showStatusColumns ? "left" : "center",
                          verticalAlign: "middle",
                          padding: "2px 4px",
                          fontWeight: "bold",
                          fontSize: showStatusColumns ? 9.5 : 11,
                          whiteSpace: "nowrap"
                        }}
                      >
                        Terms: Due upon receipt
                      </td>
                      <td
                        style={{
                          ...itemTdStyle,
                          borderLeft: "none",
                          textAlign: "right",
                          verticalAlign: "middle",
                          padding: "2px 5px",
                          fontSize: showStatusColumns ? 10.5 : 12,
                          whiteSpace: "nowrap"
                        }}
                      >
                        Sub Total
                      </td>
                      <td
                        style={{
                          ...itemTdStyle,
                          textAlign: "right",
                          fontSize: showStatusColumns ? 11.5 : 13,
                          lineHeight: 1.8,
                          fontWeight: "bold",
                          verticalAlign: "middle",
                          whiteSpace: "nowrap"
                        }}
                      >
                        {fmtNum(totalAmount, 2)}
                      </td>
                      {showStatusColumns && <td colSpan={3} style={{ border: "none" }} />}
                    </tr>
                    <tr>
                      <td
                        colSpan={7}
                        style={{
                          ...itemTdStyle,
                          textAlign: "right",
                          paddingLeft: 10,
                          fontSize: showStatusColumns ? 10.5 : 11.5,
                          lineHeight: 1.55,
                          verticalAlign: "middle"
                        }}
                      >
                        <div>Charges</div>
                        <div>Discount</div>
                        <div>
                          <b style={{ fontSize: showStatusColumns ? 12.5 : 14 }}>TOTAL</b>
                        </div>
                      </td>
                      <td
                        style={{
                          ...itemTdStyle,
                          textAlign: "right",
                          fontSize: showStatusColumns ? 11.5 : 12.5,
                          lineHeight: 1.55,
                          verticalAlign: "middle",
                          whiteSpace: "nowrap"
                        }}
                      >
                        <div>{chargesVal > 0 ? fmtNum(chargesVal, 2) : "\u00A0"}</div>
                        <div>{discountVal > 0 ? fmtNum(discountVal, 2) : "\u00A0"}</div>
                        <div>
                          <b>{fmtNum(finalTotal, 2)}</b>
                        </div>
                      </td>
                      {showStatusColumns && <td colSpan={3} style={{ border: "none" }} />}
                    </tr>
                  </>
                )}
              </tbody>
            </table>

            {/* ══════════ PAYMENT INSTRUCTIONS (directly below table, last page) ══════════ */}
            {showTotals && showPaymentInstructions && (
              <div className="jew-sale-usa-payment-block">
                <table
                  style={{
                    fontSize: 11.5,
                    borderCollapse: "collapse",
                    marginTop: 10,
                    lineHeight: 1.4
                  }}
                >
                  <tbody>
                    {getVal(data, "InvFeesDescription", "invFeesDescription") ? (
                      <tr>
                        <td
                          colSpan={2}
                          style={{ fontWeight: "bold", color: "red", paddingBottom: 3 }}
                        >
                          {getVal(data, "InvFeesDescription", "invFeesDescription")}
                        </td>
                      </tr>
                    ) : null}
                    <tr>
                      <td colSpan={2} style={{ fontWeight: "bold", paddingBottom: 3 }}>
                        Payment Instruction:
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2}>{company?.companyName}</td>
                    </tr>
                    <tr>
                      <td colSpan={2}>{company?.companyAddress}</td>
                    </tr>
                    <tr>
                      <td style={{ width: 135 }}>Bank Name :</td>
                      <td style={{ paddingLeft: 32 }}>{getVal(data, "bnm", "Bnm")}</td>
                    </tr>
                    <tr>
                      <td>Account No :</td>
                      <td style={{ paddingLeft: 32 }}>
                        <strong>{getVal(data, "BankAccNo", "bankAccNo")}</strong>
                      </td>
                    </tr>
                    <tr>
                      <td>Routing Number :</td>
                      <td style={{ paddingLeft: 32 }}>
                        <strong>{getVal(data, "ABARoutingNumber", "abaRoutingNumber")}</strong>
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <b>Swift Code :</b>
                      </td>
                      <td style={{ paddingLeft: 32 }}>
                        <strong>{getVal(data, "SwiftCode", "swiftCode")}</strong>
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <b>ZELLE Id :</b>
                      </td>
                      <td style={{ paddingLeft: 32 }}>
                        <strong>{getVal(data, "ZelleID", "zelleID")}</strong>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
            </div>

            {/* ══════════ SIGNATURE + CONDITIONS + FOOTER ══════════ */}
            <div
              className="jew-sale-usa-footer-block"
              style={{ marginTop: 12 }}
            >
              {showTotals && (
                <>
                  <div style={{ marginBottom: 6 }}>
                    <span style={{ fontSize: 12.5 }}>Signature:</span>
                    <span
                      style={{
                        display: "inline-block",
                        borderBottom: "1px solid #000",
                        width: 290,
                        marginLeft: 14
                      }}
                    />
                  </div>

                  {saleConditionsText ? (
                    <div
                      style={{
                        fontSize: 10.5,
                        textAlign: "justify",
                        marginTop: 4,
                        marginBottom: 14,
                        fontFamily: "Segoe UI",
                        lineHeight: 1.3
                      }}
                    >
                      {saleConditionsText}
                    </div>
                  ) : null}
                </>
              )}

              <table style={{ width: "100%", fontSize: 12 }}>
                <tbody>
                  <tr>
                    <td style={{ width: "50%", textAlign: "left" }}>
                      {renderCompanyFooter(company?.companyFooter || "Powered by SoftOnCloud")}
                    </td>
                    <td style={{ width: "50%", textAlign: "right" }}>
                      {pageIdx + 1}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default JewSalePrintUsaFormat;
