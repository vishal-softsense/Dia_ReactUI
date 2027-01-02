import React, { useEffect, useState } from "react";
import { renderCompanyFooter } from "../../helpers/companyFooterLink";
import axios from "axios";
import {
  collectDriveImageCandidates,
  getPrimaryMediaPath,
  looksLikeDriveMedia
} from "../../helpers/googleDriveMedia";
import {
  fmtCaratNum,
  fmtDateSlash,
  fmtNum,
  fmtQty,
  getItemImageCandidates,
  getPrintAmountHeader,
  getPrintExtraCurrencyTotals,
  getVal,
  paginateVariable,
  resolveImageFullPath
} from "../shared/printUtils";
import { isJewelleryMixRow } from "./JewSalePrintUsaFormat";

// MVC Views/Mix/MixSalePrint_USA.cshtml
const COL_COUNT = 10;
const SINGLE_PAGE = 16;
const FIRST_PAGE = 20;
const MIDDLE_PAGE = 20;
const LAST_PAGE = 14;
const ITEM_ROW_H = 22;
const ITEM_FULL_PAGE_ROW_H = 28;
/** SoftSense Jewellery_SaleUSA_Print thumb — compact for ITEM col when image exists */
const ITEM_IMG_W = 54;
const ITEM_IMG_H = 38;

const th = {
  background: "#BFBFBF",
  border: "1px solid #000",
  padding: "3px 4px",
  textAlign: "center",
  fontWeight: "bold",
  whiteSpace: "nowrap"
};

const topCell = {
  border: "1px solid #000",
  padding: "1px 6px",
  textAlign: "center",
  verticalAlign: "middle",
  height: 18,
  fontSize: 11
};

const itemCell = {
  borderLeft: "1px solid #000",
  borderRight: "1px solid #000",
  borderTop: "none",
  borderBottom: "none",
  padding: "1px 6px",
  textAlign: "center",
  verticalAlign: "middle",
  height: ITEM_ROW_H,
  lineHeight: 1.2,
  fontSize: 11
};

const getStockNo = (item) => {
  const direct = getVal(
    item,
    "Lotno",
    "lotno",
    "LotNo",
    "lotNo",
    "StockNo",
    "stockNo",
    "Stock_ID",
    "stock_ID",
    "JewItem",
    "jewItem"
  );
  if (direct) return direct;

  const name = String(getVal(item, "ItemName", "itemName", "Description", "description") || "").trim();
  if (!name) return "";

  const stockType = String(getVal(item, "StockType", "stockType") || "").toLowerCase();
  const carats = Number(getVal(item, "Carats", "carats", "Weight", "weight")) || 0;
  const isJewellery =
    stockType === "jewellery" ||
    stockType === "jew" ||
    stockType === "jewelry" ||
    (carats === 0 && /\b\d+\s*KT\b/i.test(name));

  if (!isJewellery) return "";
  return name.split(/\s+/)[0] || "";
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
    // Avoid embedding HTML error pages as "images"
    if (blob.type && blob.type.indexOf("text/") === 0) return "";
    return await blobToDataUrl(blob);
  } catch {
    return "";
  }
};

/**
 * ITEM column: first/main product image only.
 * Prefers API-embedded data URL; otherwise resolves Google Drive (find-by-name → CDN/proxy)
 * and embeds as data URL so Print/PDF shows the photo.
 */
const PrintItemThumb = ({ item }) => {
  const [src, setSrc] = useState("");
  const [fallbacks, setFallbacks] = useState([]);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIdx(0);
      setFallbacks([]);
      setSrc("");

      // 1) Already embedded by print API (best for print)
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

      const rawPath = getVal(item, "ImagePath", "imagePath", "AssetImagePath", "assetImagePath", "Image", "image");
      const primary = getPrimaryMediaPath(rawPath); // first/main image only

      // 2) Google Drive — resolve name → fileId → proxy first (no CORS), then CDN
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
        // Last resort: <img> can load lh3 CDN without axios CORS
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
    return null;
  }

  return (
    <img
      src={displaySrc}
      alt=""
      className="mix-sale-item-thumb"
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

const formatTdc = (item) => {
  const v = getVal(item, "TotalDiamondCarat", "totalDiamondCarat");
  if (v === "" || v === null || v === undefined) return "";
  return fmtCaratNum(v);
};

const MixSalePrintUsaFormat = ({
  data,
  items,
  totals,
  company,
  logoUrl,
  isDubaiSingleFormat = false
}) => {
  const colCount = isDubaiSingleFormat ? 7 : COL_COUNT;
  const hasLikelyImages = !isDubaiSingleFormat && (items || []).some((it) =>
    Boolean(getVal(it, "ImagePath", "imagePath", "AssetImagePath", "assetImagePath", "Image", "image"))
  );
  const pages = paginateVariable(items, {
    single: hasLikelyImages ? 10 : SINGLE_PAGE,
    first: hasLikelyImages ? 14 : FIRST_PAGE,
    middle: hasLikelyImages ? 14 : MIDDLE_PAGE,
    last: hasLikelyImages ? 9 : LAST_PAGE
  });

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
    isMaster && (masterSymbol.toUpperCase() === "INR" || rawCurrency.toUpperCase() === "INR" || rawCurrency === "₹");

  const amountHeader = isDubaiSingleFormat
    ? (isUsd ? "AMOUNT ($)" : `AMOUNT (${isMasterInr ? "₹" : (rawCurrency || "$")})`)
    : isUsd
      ? "Amount US $"
      : (isMasterInr
        ? "Amount INR (₹)"
        : (rawCurrency ? `Amount ${rawCurrency}` : getPrintAmountHeader(data, company)));

  const totalAmount = Number(totals.amount) || 0;
  const totalCarat = Number(totals.wt) || 0;
  const avgPrice = totalCarat > 0 ? totalAmount / totalCarat : 0;
  const chargesVal = Number(getVal(data, "Charges", "charges")) || 0;
  const discountVal = Number(getVal(data, "Discount", "discount")) || 0;
  const rawFinal = Number(getVal(data, "FinalAmount", "finalAmount")) || 0;
  // If entry is in USD but rawFinal holds master currency (INR, > 5x of subtotal), use computed final
  const finalTotal =
    rawFinal > 0 && !(isUsd && rawFinal > (totalAmount + chargesVal - discountVal) * 5)
      ? rawFinal
      : totalAmount + chargesVal - discountVal;

  const extraCurrencyTotals = getPrintExtraCurrencyTotals({
    data,
    items,
    company,
    finalTotal,
    isUsd,
    isMaster,
    currentCurrency: rawCurrency || (isUsd ? stockSymbol : (isMaster ? masterSymbol : "")),
    onlyMasterCurrency: true
  });
  const hasExtraSummary =
    isDubaiSingleFormat &&
    (chargesVal > 0 || discountVal > 0 || extraCurrencyTotals.length > 0);

  const printedOn =
    fmtDateSlash(getVal(data, "RoundDate", "roundDate")) || fmtDateSlash(new Date().toISOString());

  const displayOrBlank = (...keys) => {
    const v = getVal(data, ...keys);
    if (v === null || v === undefined) return "";
    const s = String(v).trim();
    if (!s || s.toLowerCase() === "null") return "";
    return s;
  };

  const renderHeader = (isFullGridPage = false) => (
    <>
      <table style={{ width: "100%", paddingBottom: isFullGridPage ? 10 : 6 }}>
        <tbody>
          <tr>
            <td style={{ width: "13%", verticalAlign: "top", paddingRight: 8 }}>
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt="Logo"
                  style={{ width: isFullGridPage ? 90 : 86, maxWidth: "100%", height: "auto", objectFit: "contain", display: "block" }}
                />
              ) : null}
            </td>
            <td style={{ width: "55%", verticalAlign: "top", fontSize: 12 }}>
              <div style={{ fontWeight: "bold", fontSize: 14 }}>{company.companyName}</div>
              <div style={{ marginTop: 2 }}>{company.companyAddress}</div>
              <div>{company.companyAddress1}</div>
              <div>{company.companyAddress2}</div>
              <div style={{ marginTop: 3 }}>
                <b>Tel:</b>&nbsp;&nbsp;{company.companyPhone}
              </div>
              <div style={{ marginTop: 2 }}>
                <b>Email:</b>&nbsp;&nbsp;{company.companyEmail}
              </div>
            </td>
            <td style={{ width: "32%", verticalAlign: "top" }}>
              <div style={{ textAlign: "left", fontWeight: "bold", fontSize: 24, paddingTop: 2, whiteSpace: "nowrap" }}>
                INVOICE
              </div>
              <table style={{ width: "100%", fontSize: 13, marginTop: isFullGridPage ? 8 : 6 }}>
                <tbody>
                  <tr>
                    <td style={{ width: "40%" }}>
                      <b>Date :</b>
                    </td>
                    <td style={{ width: "5%" }} />
                    <td>{fmtDateSlash(getVal(data, "TrnDate", "trnDate"))}</td>
                  </tr>
                  <tr>
                    <td style={{ padding: "3px 0" }}>
                      <b>Memo # :</b>
                    </td>
                    <td style={{ width: "5%", padding: "3px 0" }} />
                    <td style={{ padding: "3px 0" }}>{getVal(data, "InvNo", "invNo")}</td>
                  </tr>
                  <tr>
                    <td>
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

      <table style={{ width: "100%", marginTop: isFullGridPage ? 8 : 4 }}>
        <tbody>
          <tr>
            {["Bill To:", "Ship To:"].map((label) => (
              <td
                key={label}
                style={{ width: "50%", padding: label === "Bill To:" ? "0 20px 0 0" : "0 0 0 20px", verticalAlign: "top" }}
              >
                <fieldset
                  className="mix-sale-usa-address-box"
                  style={{
                    border: "1px solid #000",
                    borderRadius: 12,
                    padding: "6px 12px 8px 10px",
                    minHeight: isFullGridPage ? 114 : 110,
                    margin: 0,
                    boxSizing: "border-box"
                  }}
                >
                  <legend
                    style={{
                      float: "none",
                      fontWeight: "bold",
                      fontSize: 13,
                      lineHeight: 1.2,
                      padding: "0 10px",
                      width: "auto",
                      marginLeft: 10,
                      marginBottom: 2,
                      background: "#fff",
                      border: "none"
                    }}
                  >
                    {label}
                  </legend>
                  <div style={{ fontSize: 13, lineHeight: 1.35, marginBottom: 2 }}>{getVal(data, "PartyName", "partyName")}</div>
                  <div style={{ lineHeight: 1.35, fontSize: 11.5, marginBottom: 2 }}>
                    {getVal(data, "AddressLine1", "addressLine1")}
                  </div>
                  <div style={{ lineHeight: 1.35, fontSize: 11.5, marginBottom: 2 }}>
                    {getVal(data, "AddressLine2", "addressLine2")}
                  </div>
                  <div style={{ lineHeight: 1.35, fontSize: 11.5, marginBottom: 2, whiteSpace: "pre-line" }}>
                    {getVal(data, "AddressLine3", "addressLine3")}
                  </div>
                </fieldset>
              </td>
            ))}
          </tr>
        </tbody>
      </table>

      {company.information ? (
        <div
          className="mix-sale-usa-info"
          style={{
            fontSize: isFullGridPage ? 10.5 : 10,
            textAlign: "justify",
            margin: isFullGridPage ? "8px 0" : "5px 0",
            lineHeight: isFullGridPage ? 1.3 : 1.25,
            fontFamily: "Segoe UI"
          }}
        >
          {company.information}
        </div>
      ) : (
        <div style={{ margin: "3px 0", minHeight: 2 }} />
      )}

      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: isFullGridPage ? 8 : 4, fontSize: 11 }}>
        <thead>
          <tr>
            {["DESC", "SALES PERSON", "CUST ORDER #", "SHIP VIA", "TRACKING #"].map((h) => (
              <th key={h} style={th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={{ ...topCell, height: isFullGridPage ? 22 : 18, textAlign: "left" }}>
              {displayOrBlank("InvDisc", "invDisc", "Description", "description")}
            </td>
            <td style={{ ...topCell, height: isFullGridPage ? 22 : 18 }}>{displayOrBlank("SalesPersons", "salesPersons", "SalesPerson", "salesPerson")}</td>
            <td style={{ ...topCell, height: isFullGridPage ? 22 : 18 }} />
            <td style={{ ...topCell, height: isFullGridPage ? 22 : 18 }}>{displayOrBlank("ShipVia", "shipVia")}</td>
            <td style={{ ...topCell, height: isFullGridPage ? 22 : 18 }}>{displayOrBlank("Tracking", "tracking")}</td>
          </tr>
        </tbody>
      </table>
    </>
  );

  return (
    <div className="mix-sale-usa-root" style={{ fontFamily: "Verdana, Arial, sans-serif", fontSize: 13, color: "#000" }}>
      {pages.map((pageItems, pageIdx) => {
        const isSinglePage = pages.length === 1;
        const isLastPage = pageIdx === pages.length - 1;
        const isFirstPage = pageIdx === 0;
        const isFullGridPage = !isLastPage;
        const pageCapacity = hasLikelyImages
          ? (isSinglePage ? 10 : isLastPage ? 9 : 14)
          : (isSinglePage ? SINGLE_PAGE : isLastPage ? LAST_PAGE : isFirstPage ? FIRST_PAGE : MIDDLE_PAGE);
        const emptyFillCount = Math.max(0, pageCapacity - pageItems.length);
        const rowCellStyle = {
          ...itemCell,
          height: isFullGridPage ? (hasLikelyImages ? 42 : ITEM_FULL_PAGE_ROW_H) : ITEM_ROW_H
        };
        const srNoStart = pages.slice(0, pageIdx).reduce((sum, p) => sum + p.length, 0) + 1;
        let srNo = srNoStart;

        return (
          <div
            key={pageIdx}
            className={`mix-sale-usa-page${isFullGridPage ? " mix-sale-usa-page-full" : ""}${isLastPage && pageItems.length >= 15 ? " mix-sale-usa-page-dense-last" : ""}${isLastPage ? "" : " page-break"}${pageIdx > 0 ? " mix-sale-print-page-next" : ""}`}
            style={{ display: "flex", flexDirection: "column" }}
          >
            {renderHeader(isFullGridPage)}

            <table className="mix-sale-usa-items" style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", borderBottom: "1px solid #000" }}>
              <thead>
                <tr style={{ fontSize: 10.5 }}>
                  {(isDubaiSingleFormat
                    ? [
                        ["SR NO", "6%"],
                        ["DESCRIPTION", "32%"],
                        ["SIZE", "14%"],
                        ["PCS", "8%"],
                        ["CARATS", "12%"],
                        ["RATE", "12%"],
                        [amountHeader, "16%"]
                      ]
                    : [
                        ["Sr No", "5.5%"],
                        ["ITEM", "5.5%"],
                        ["MemoNo", "8%"],
                        ["Stock #", "17.5%"],
                        ["QTY", "4.5%"],
                        ["WT.", "7.5%"],
                        ["TDC", "5.5%"],
                        ["DESCRIPTION", "22%"],
                        ["Price/Carat", "11.5%"],
                        [amountHeader, "12.5%"]
                      ]
                  ).map(([h, w]) => (
                    <th key={h} style={{ ...th, width: w, padding: "4px 2px", whiteSpace: "nowrap" }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((item, idx) => {
                  const weightCellText = (() => {
                    const carats = Number(getVal(item, "Carats", "carats", "Weight", "weight")) || 0;
                    const grossWt = Number(getVal(item, "GrossWeight", "grossWeight")) || 0;
                    if ((isJewelleryMixRow(item) || carats === 0) && grossWt > 0) {
                      return `${grossWt.toFixed(3)} GMS`;
                    }
                    return fmtCaratNum(carats);
                  })();
                  const pcsText = fmtQty(getVal(item, "Pcs", "pcs", "Qty", "qty"));
                  const descText = getVal(item, "ItemName", "itemName", "Description", "description");
                  const rateText = fmtNum(getVal(item, "PricePerCarat", "pricePerCarat", "Rate", "rate"), 2);
                  const amtText = fmtNum(getVal(item, "Amount", "amount", "MasterCurrencyAmount", "masterCurrencyAmount"), 2);
                  const sizeText = getVal(item, "Size", "size", "SizeId", "sizeId", "PSize", "pSize", "Sieve", "sieve", "SieveId", "sieveId", "PSieve", "pSieve") || "";

                  if (isDubaiSingleFormat) {
                    return (
                      <tr key={idx} className="mix-sale-item-row" style={{ fontSize: 11 }}>
                        <td style={rowCellStyle}>{srNo++}</td>
                        <td style={{ ...rowCellStyle, textAlign: "left" }}>{descText}</td>
                        <td style={{ ...rowCellStyle, textAlign: "center" }}>{sizeText}</td>
                        <td style={{ ...rowCellStyle, textAlign: "center" }}>{pcsText}</td>
                        <td style={{ ...rowCellStyle, textAlign: "right", paddingRight: 10, whiteSpace: "nowrap" }}>
                          {weightCellText}
                        </td>
                        <td style={{ ...rowCellStyle, textAlign: "right", whiteSpace: "nowrap" }}>{rateText}</td>
                        <td style={{ ...rowCellStyle, textAlign: "right", whiteSpace: "nowrap" }}>{amtText}</td>
                      </tr>
                    );
                  }

                  return (
                    <tr
                      key={idx}
                      className={`mix-sale-item-row${hasLikelyImages ? " mix-sale-item-row-img" : ""}`}
                      style={{ fontSize: 11 }}
                    >
                      <td style={rowCellStyle}>{srNo++}</td>
                      <td
                        style={{
                          ...rowCellStyle,
                          padding: "2px",
                          verticalAlign: "middle"
                        }}
                      >
                        <PrintItemThumb item={item} />
                      </td>
                      <td style={rowCellStyle}>{getVal(item, "MemoNo", "memoNo", "ExportNo", "exportNo")}</td>
                      <td style={{ ...rowCellStyle, textAlign: "left", paddingLeft: 6, paddingRight: 4, wordBreak: "break-word" }}>{getStockNo(item)}</td>
                      <td style={{ ...rowCellStyle, textAlign: "center" }}>{pcsText}</td>
                      <td style={{ ...rowCellStyle, textAlign: "right", paddingRight: 10, whiteSpace: "nowrap" }}>
                        {weightCellText}
                      </td>
                      <td style={{ ...rowCellStyle, textAlign: "right", paddingRight: 10 }}>{formatTdc(item)}</td>
                      <td style={{ ...rowCellStyle, textAlign: "left" }}>{descText}</td>
                      <td style={{ ...rowCellStyle, textAlign: "right", whiteSpace: "nowrap" }}>{rateText}</td>
                      <td style={{ ...rowCellStyle, textAlign: "right", whiteSpace: "nowrap" }}>{amtText}</td>
                    </tr>
                  );
                })}

                {Array.from({ length: emptyFillCount }).map((_, i) => (
                  <tr
                    key={`e-${i}`}
                    className={`mix-sale-empty-row${hasLikelyImages ? " mix-sale-item-row-img" : ""}`}
                    style={{ height: rowCellStyle.height }}
                  >
                    {Array.from({ length: colCount }).map((__, col) => (
                      <td
                        key={col}
                        style={{
                          borderLeft: "1px solid #000",
                          borderRight: "1px solid #000",
                          borderTop: "none",
                          borderBottom: "none",
                          height: rowCellStyle.height
                        }}
                      >
                        &nbsp;
                      </td>
                    ))}
                  </tr>
                ))}

                {!isLastPage && (
                  <tr>
                    {Array.from({ length: colCount }).map((_, col) => (
                      <td key={col} style={{ borderBottom: "1px solid #000", height: 0, padding: 0 }} />
                    ))}
                  </tr>
                )}

                {isLastPage && isDubaiSingleFormat && (
                  <>
                    <tr style={{ borderTop: "1px solid #000", borderBottom: "1px solid #000", fontWeight: "bold", fontSize: 12 }}>
                      <td
                        colSpan={3}
                        style={{
                          border: "1px solid #000",
                          textAlign: "center",
                          padding: "3px 6px"
                        }}
                      >
                        TOTAL
                      </td>
                      <td
                        style={{
                          border: "1px solid #000",
                          textAlign: "center",
                          padding: "3px 6px"
                        }}
                      >
                        {fmtQty(totals.qty)}
                      </td>
                      <td
                        style={{
                          border: "1px solid #000",
                          textAlign: "right",
                          padding: "3px 10px 3px 4px",
                          whiteSpace: "nowrap"
                        }}
                      >
                        {fmtCaratNum(totals.wt)}
                      </td>
                      <td
                        style={{
                          border: "1px solid #000",
                          textAlign: "right",
                          padding: "3px 6px",
                          whiteSpace: "nowrap"
                        }}
                      >
                        {fmtNum(avgPrice, 2)}
                      </td>
                      <td
                        style={{
                          border: "1px solid #000",
                          textAlign: "right",
                          padding: "3px 6px",
                          whiteSpace: "nowrap"
                        }}
                      >
                        {fmtNum(totalAmount, 2)}
                      </td>
                    </tr>
                    {hasExtraSummary && (
                      <tr style={{ borderBottom: "1px solid #000" }}>
                        <td
                          colSpan={5}
                          style={{
                            borderLeft: "1px solid #000",
                            borderRight: "1px solid #000",
                            fontWeight: "bold",
                            verticalAlign: "top",
                            textAlign: "left",
                            padding: "3px 6px",
                            fontSize: 11.5
                          }}
                        >
                          Terms: Due upon receipt
                        </td>
                        <td
                          style={{
                            borderLeft: "1px solid #000",
                            borderRight: "1px solid #000",
                            padding: "2px 6px",
                            fontSize: 11.5,
                            lineHeight: 1.5,
                            textAlign: "right",
                            verticalAlign: "top",
                            whiteSpace: "nowrap"
                          }}
                        >
                          {(chargesVal > 0 || discountVal > 0) && (
                            <>
                              <div>Sub Total</div>
                              <div>Charges</div>
                              <div>Discount</div>
                              <div><b>TOTAL</b></div>
                            </>
                          )}
                          {extraCurrencyTotals.map((ex) => (
                            <div key={ex.symbol}><b>{`TOTAL ${ex.symbol}`}</b></div>
                          ))}
                        </td>
                        <td
                          style={{
                            borderLeft: "1px solid #000",
                            borderRight: "1px solid #000",
                            textAlign: "right",
                            fontSize: 11.5,
                            lineHeight: 1.5,
                            verticalAlign: "top",
                            padding: "2px 6px",
                            whiteSpace: "nowrap"
                          }}
                        >
                          {(chargesVal > 0 || discountVal > 0) && (
                            <>
                              <div>{fmtNum(totalAmount, 2)}</div>
                              <div>{chargesVal > 0 ? fmtNum(chargesVal, 2) : "\u00A0"}</div>
                              <div>{discountVal > 0 ? fmtNum(discountVal, 2) : "\u00A0"}</div>
                              <div><b>{fmtNum(finalTotal, 2)}</b></div>
                            </>
                          )}
                          {extraCurrencyTotals.map((ex) => (
                            <div key={ex.symbol}><b>{fmtNum(ex.amount, 2)}</b></div>
                          ))}
                        </td>
                      </tr>
                    )}
                  </>
                )}

                {isLastPage && !isDubaiSingleFormat && (
                  <tr style={{ borderTop: "1px solid #000", borderBottom: "1px solid #000" }}>
                    <td style={{ borderLeft: "1px solid #000", borderRight: "1px solid #000" }} />
                    <td style={{ borderLeft: "1px solid #000", borderRight: "1px solid #000" }} />
                    <td style={{ borderLeft: "1px solid #000", borderRight: "1px solid #000" }} />
                    <td style={{ borderLeft: "1px solid #000", borderRight: "1px solid #000" }} />
                    <td
                      style={{
                        borderLeft: "1px solid #000",
                        borderRight: "1px solid #000",
                        textAlign: "right",
                        fontSize: 13,
                        verticalAlign: "top",
                        padding: "0 6px"
                      }}
                    >
                      {fmtQty(totals.qty)}
                    </td>
                    <td
                      style={{
                        borderLeft: "1px solid #000",
                        borderRight: "1px solid #000",
                        textAlign: "right",
                        fontSize: 13,
                        verticalAlign: "top",
                        padding: "0 6px 0 0",
                        paddingRight: 20
                      }}
                    >
                      {fmtCaratNum(totals.wt)}
                    </td>
                    <td
                      style={{
                        borderLeft: "1px solid #000",
                        borderRight: "1px solid #000",
                        textAlign: "right",
                        fontSize: 13,
                        verticalAlign: "top",
                        padding: "0 6px 0 0",
                        paddingRight: 20
                      }}
                    >
                      {fmtCaratNum(totals.tdc)}
                    </td>
                    <td
                      style={{
                        borderLeft: "1px solid #000",
                        borderRight: "1px solid #000",
                        fontWeight: "bold",
                        verticalAlign: "top",
                        textAlign: "left",
                        padding: "0 6px"
                      }}
                    >
                      <div>Terms: Due upon receipt</div>
                      <div style={{ marginTop: 4 }}>
                        Avg Price : {fmtNum(avgPrice, 2)} per Carat
                      </div>
                    </td>
                    <td
                      style={{
                        borderLeft: "1px solid #000",
                        borderRight: "1px solid #000",
                        padding: "2px 6px",
                        fontSize: 11.5,
                        lineHeight: 1.5,
                        textAlign: "right",
                        verticalAlign: "top",
                        whiteSpace: "nowrap"
                      }}
                    >
                      <div>Sub Total</div>
                      <div>Charges</div>
                      <div>Discount</div>
                      <div><b>TOTAL</b></div>
                      {extraCurrencyTotals.map((ex) => (
                        <div key={ex.symbol}><b>{`TOTAL ${ex.symbol}`}</b></div>
                      ))}
                    </td>
                    <td
                      style={{
                        borderLeft: "1px solid #000",
                        borderRight: "1px solid #000",
                        textAlign: "right",
                        fontSize: 11.5,
                        lineHeight: 1.5,
                        verticalAlign: "top",
                        padding: "2px 6px",
                        whiteSpace: "nowrap"
                      }}
                    >
                      <div>{fmtNum(totalAmount, 2)}</div>
                      <div>{chargesVal > 0 ? fmtNum(chargesVal, 2) : "\u00A0"}</div>
                      <div>{discountVal > 0 ? fmtNum(discountVal, 2) : "\u00A0"}</div>
                      <div><b>{fmtNum(finalTotal, 2)}</b></div>
                      {extraCurrencyTotals.map((ex) => (
                        <div key={ex.symbol}><b>{fmtNum(ex.amount, 2)}</b></div>
                      ))}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            <div className="mix-sale-usa-bottom-wrap" style={{ marginTop: "auto", paddingTop: 6 }}>
              {isLastPage && (
                <div className="mix-sale-usa-footer-block">
                  <table
                    style={{
                      width: "100%",
                      fontFamily: "Verdana",
                      fontSize: 11,
                      lineHeight: 1.2,
                      borderCollapse: "collapse",
                      marginTop: 4
                    }}
                  >
                    <tbody>
                      {getVal(data, "InvFeesDescription", "invFeesDescription") ? (
                        <tr>
                          <td colSpan={2} style={{ fontWeight: "bold", color: "red", paddingBottom: 2 }}>
                            {getVal(data, "InvFeesDescription", "invFeesDescription")}
                          </td>
                        </tr>
                      ) : null}
                      <tr>
                        <td colSpan={2} style={{ fontWeight: "bold", paddingBottom: 2 }}>
                          Payment Instruction:
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={2}>{company.companyName}</td>
                      </tr>
                      <tr>
                        <td colSpan={2}>{company.companyAddress}</td>
                      </tr>
                      <tr>
                        <td style={{ width: 130, paddingTop: 2 }}>Bank Name :</td>
                        <td style={{ paddingLeft: 30 }}>{getVal(data, "bnm", "Bnm")}</td>
                      </tr>
                      <tr>
                        <td>Account No :</td>
                        <td style={{ paddingLeft: 30 }}>
                          <b>{getVal(data, "BankAccNo", "bankAccNo")}</b>
                        </td>
                      </tr>
                      <tr>
                        <td>Routing Number :</td>
                        <td style={{ paddingLeft: 30 }}>
                          <b>{getVal(data, "ABARoutingNumber", "abaRoutingNumber")}</b>
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <b>Swift Code :</b>
                        </td>
                        <td style={{ paddingLeft: 30 }}>
                          <b>{getVal(data, "SwiftCode", "swiftCode")}</b>
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <b>ZELLE Id :</b>
                        </td>
                        <td style={{ paddingLeft: 30 }}>
                          <b>{getVal(data, "ZelleID", "zelleID")}</b>
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div style={{ marginTop: 6 }}>
                    <span style={{ fontSize: 11.5 }}>Signature:</span>
                    <span
                      style={{
                        display: "inline-block",
                        borderBottom: "1px solid #000",
                        width: 280,
                        marginLeft: 10
                      }}
                    />
                  </div>

                  {company.saleConditions ? (
                    <div style={{ fontSize: 9.5, textAlign: "justify", margin: "4px 0", lineHeight: 1.2, fontFamily: "Segoe UI" }}>
                      {company.saleConditions}
                    </div>
                  ) : null}
                </div>
              )}

              <table style={{ width: "100%", marginTop: 4, fontSize: 11.5 }}>
                <tbody>
                  <tr>
                    <td style={{ width: "50%", textAlign: "left" }}>{renderCompanyFooter(company.companyFooter || "Powered by SoftOnCloud")}</td>
                    <td style={{ width: "50%", textAlign: "right" }}>
                      {pageIdx + 1} / {pages.length}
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

export const MixSaleDubaiSingleFormat = (props) => (
  <MixSalePrintUsaFormat {...props} isDubaiSingleFormat />
);

export default MixSalePrintUsaFormat;
