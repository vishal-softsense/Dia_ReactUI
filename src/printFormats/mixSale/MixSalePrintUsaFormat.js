import React, { useEffect, useState } from "react";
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
  getItemImageCandidates,
  getPrintAmountHeader,
  getPrintExtraCurrencyTotals,
  getVal,
  paginateVariable,
  resolveImageFullPath
} from "../shared/printUtils";

// MVC Views/Mix/MixSalePrint_USA.cshtml
const COL_COUNT = 10;
const SINGLE_PAGE = 20;
const FIRST_PAGE = 20;
const MIDDLE_PAGE = 20;
const LAST_PAGE = 14;
/** Non-last pages only — fill table height (MVC pageFillRows) */
const PAGE_FILL_ROWS = 28;
/** SoftSense Jewellery_SaleUSA_Print thumb — small enough for ITEM col, clear on print */
const ITEM_IMG_W = 70;
const ITEM_IMG_H = 50;

const th = {
  background: "#BFBFBF",
  border: "1px solid #000",
  padding: "6px 0",
  textAlign: "center",
  fontWeight: "bold"
};

const topCell = {
  border: "1px solid #000",
  padding: "0 6px",
  textAlign: "center",
  verticalAlign: "middle",
  height: 24,
  fontSize: 11
};

const itemCell = {
  borderLeft: "1px solid #000",
  borderRight: "1px solid #000",
  borderTop: "none",
  borderBottom: "none",
  padding: "0 6px",
  textAlign: "center",
  verticalAlign: "middle",
  height: ITEM_IMG_H,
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
    return <div style={{ height: ITEM_IMG_H, width: ITEM_IMG_W }} />;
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

const MixSalePrintUsaFormat = ({ data, items, totals, company, logoUrl }) => {
  const pages = paginateVariable(items, {
    single: SINGLE_PAGE,
    first: FIRST_PAGE,
    middle: MIDDLE_PAGE,
    last: LAST_PAGE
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

  const currencySymbol =
    getVal(data, "CurrencySymbol", "currencySymbol") ||
    (isUsd ? "$" : (isMasterInr ? "₹" : (rawCurrency || masterSymbol || "$")));

  const amountHeader = isUsd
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
    currentCurrency: rawCurrency || (isUsd ? stockSymbol : (isMaster ? masterSymbol : ""))
  });

  const printedOn =
    fmtDateSlash(getVal(data, "RoundDate", "roundDate")) || fmtDateSlash(new Date().toISOString());

  const displayOrBlank = (...keys) => {
    const v = getVal(data, ...keys);
    if (v === null || v === undefined) return "";
    const s = String(v).trim();
    if (!s || s.toLowerCase() === "null") return "";
    return s;
  };

  const renderHeader = () => (
    <>
      <table style={{ width: "100%", paddingBottom: 10 }}>
        <tbody>
          <tr>
            <td style={{ width: "13%", verticalAlign: "top" }}>
              {logoUrl ? <img src={logoUrl} alt="Logo" style={{ width: 90 }} /> : null}
            </td>
            <td style={{ width: "55%", verticalAlign: "top", fontSize: 12 }}>
              <div style={{ fontWeight: "bold", fontSize: 14 }}>{company.companyName}</div>
              <div style={{ marginTop: 3 }}>{company.companyAddress}</div>
              <div>{company.companyAddress1}</div>
              <div>{company.companyAddress2}</div>
              <div style={{ marginTop: 5 }}>
                <b>Tel:</b>&nbsp;&nbsp;{company.companyPhone}
              </div>
              <div style={{ marginTop: 5 }}>
                <b>Email:</b>&nbsp;&nbsp;{company.companyEmail}
              </div>
            </td>
            <td style={{ width: "32%", verticalAlign: "top" }}>
              <div style={{ textAlign: "left", fontWeight: "bold", fontSize: 24, paddingTop: 5 }}>
                GENERAL INVOICE
              </div>
              <table style={{ width: "100%", fontSize: 13, marginTop: 10 }}>
                <tbody>
                  <tr>
                    <td style={{ width: "40%" }}>
                      <b>Date :</b>
                    </td>
                    <td style={{ width: "5%" }} />
                    <td>{fmtDateSlash(getVal(data, "TrnDate", "trnDate"))}</td>
                  </tr>
                  <tr>
                    <td style={{ padding: "5px 0" }}>
                      <b>Memo # :</b>
                    </td>
                    <td style={{ width: "5%", padding: "5px 0" }} />
                    <td style={{ padding: "5px 0" }}>{getVal(data, "InvNo", "invNo")}</td>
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

      <table style={{ width: "100%", marginTop: 10 }}>
        <tbody>
          <tr>
            {["Bill To:", "Ship To:"].map((label) => (
              <td
                key={label}
                style={{ width: "50%", padding: label === "Bill To:" ? "0 20px 0 0" : "0 0 0 20px" }}
              >
                <fieldset
                  style={{
                    border: "1px solid #000",
                    borderRadius: 12,
                    padding: "8px 15px 12px 10px",
                    height: 150,
                    margin: 0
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
                  <div style={{ fontSize: 13, marginBottom: 5 }}>{getVal(data, "PartyName", "partyName")}</div>
                  <div style={{ lineHeight: 1.6, fontSize: 12, marginBottom: 5 }}>
                    {getVal(data, "AddressLine1", "addressLine1")}
                  </div>
                  <div style={{ lineHeight: 1.6, fontSize: 12, marginBottom: 5 }}>
                    {getVal(data, "AddressLine2", "addressLine2")}
                  </div>
                  <div style={{ lineHeight: 1.6, fontSize: 12, marginBottom: 5 }}>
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
          style={{
            fontSize: 11,
            textAlign: "justify",
            margin: "7px 0",
            fontFamily: "Segoe UI"

          }}
        >
          {company.information}
        </div>
      ) : (
        <div style={{ margin: "7px 0", minHeight: 14 }} />
      )}

      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 10, fontSize: 11 }}>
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
            <td style={{ ...topCell, textAlign: "left" }}>
              {displayOrBlank("InvDisc", "invDisc", "Description", "description")}
            </td>
            <td style={topCell}>{displayOrBlank("SalesPersons", "salesPersons", "SalesPerson", "salesPerson")}</td>
            <td style={topCell} />
            <td style={topCell}>{displayOrBlank("ShipVia", "shipVia")}</td>
            <td style={topCell}>{displayOrBlank("Tracking", "tracking")}</td>
          </tr>
        </tbody>
      </table>
    </>
  );

  return (
    <div className="mix-sale-usa-root" style={{ fontFamily: "Verdana, Arial, sans-serif", fontSize: 13, color: "#000" }}>
      {pages.map((pageItems, pageIdx) => {
        const isLastPage = pageIdx === pages.length - 1;
        const srNoStart = pages.slice(0, pageIdx).reduce((sum, p) => sum + p.length, 0) + 1;
        let srNo = srNoStart;

        return (
          <div
            key={pageIdx}
            className={`mix-sale-usa-page${isLastPage ? "" : " page-break"}${pageIdx > 0 ? " mix-sale-print-page-next" : ""}`}
          >
            {renderHeader()}

            <table className="mix-sale-usa-items" style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ fontSize: 12 }}>
                  {[
                    ["Sr No", "5%"],
                    ["ITEM", "7%"],
                    ["MemoNo", "10%"],
                    ["Stock #", "10%"],
                    ["QTY", "8%"],
                    ["WT.", "9%"],
                    ["TDC", "9%"],
                    ["DESCRIPTION", "22%"],
                    ["Price/Carat", "13%"],
                    [amountHeader, "13%"]
                  ].map(([h, w]) => (
                    <th key={h} style={{ ...th, width: w }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((item, idx) => (
                  <tr key={idx} className="mix-sale-item-row" style={{ fontSize: 11 }}>
                    <td style={itemCell}>{srNo++}</td>
                    <td
                      style={{
                        ...itemCell,
                        padding: "4px 0",
                        height: ITEM_IMG_H,
                        verticalAlign: "middle"
                      }}
                    >
                      <PrintItemThumb item={item} />
                    </td>
                    <td style={itemCell}>{getVal(item, "MemoNo", "memoNo", "ExportNo", "exportNo")}</td>
                    <td style={{ ...itemCell, textAlign: "left", paddingLeft: 15 }}>{getStockNo(item)}</td>
                    <td style={{ ...itemCell, textAlign: "center" }}>
                      {getVal(item, "Pcs", "pcs", "Qty", "qty")}
                    </td>
                    <td style={{ ...itemCell, textAlign: "right", paddingRight: 20 }}>
                      {fmtCaratNum(getVal(item, "Carats", "carats", "Weight", "weight"))}
                    </td>
                    <td style={{ ...itemCell, textAlign: "right", paddingRight: 20 }}>{formatTdc(item)}</td>
                    <td style={{ ...itemCell, textAlign: "left" }}>
                      {getVal(item, "ItemName", "itemName", "Description", "description")}
                    </td>
                    <td style={{ ...itemCell, textAlign: "right" }}>
                      {fmtNum(getVal(item, "PricePerCarat", "pricePerCarat", "Rate", "rate"), 2)}
                    </td>
                    <td style={{ ...itemCell, textAlign: "right" }}>
                      {fmtNum(getVal(item, "Amount", "amount", "MasterCurrencyAmount", "masterCurrencyAmount"), 2)}
                    </td>
                  </tr>
                ))}

                {/* Empty rows on non-last pages only (MVC) — last/single page skips fillers so totals+payment fit */}
                {!isLastPage &&
                  Array.from({ length: Math.max(0, PAGE_FILL_ROWS - pageItems.length) }).map((_, i) => (
                    <tr key={`empty-${i}`} className="mix-sale-empty-row">
                      {Array.from({ length: COL_COUNT }).map((__, col) => (
                        <td
                          key={col}
                          style={{
                            ...itemCell,
                            borderLeft: "1px solid #000",
                            borderRight: "1px solid #000",
                            borderTop: "none",
                            borderBottom: "none"
                          }}
                        >
                          &nbsp;
                        </td>
                      ))}
                    </tr>
                  ))}

                {!isLastPage && (
                  <tr>
                    {Array.from({ length: COL_COUNT }).map((_, col) => (
                      <td key={col} style={{ borderBottom: "1px solid #000" }} />
                    ))}
                  </tr>
                )}

                {isLastPage && (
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
                      {totals.qty}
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
                        paddingLeft: 10,
                        fontSize: 12,
                        lineHeight: 1.8,
                        textAlign: "right",
                        verticalAlign: "top"
                      }}
                    >
                      Sub Total
                      <br />
                      Charges
                      <br />
                      Discount
                      <br />
                      <b style={{ fontSize: 15 }}>TOTAL</b>
                      {extraCurrencyTotals.map((ex) => (
                        <React.Fragment key={ex.symbol}>
                          <br />
                          <b style={{ fontSize: 13 }}>{`TOTAL ${ex.symbol}`}</b>
                        </React.Fragment>
                      ))}
                    </td>
                    <td
                      style={{
                        borderLeft: "1px solid #000",
                        borderRight: "1px solid #000",
                        textAlign: "right",
                        fontSize: 13,
                        lineHeight: 1.8,
                        verticalAlign: "top",
                        padding: "0 6px",
                        whiteSpace: "nowrap"
                      }}
                    >
                      {fmtNum(totalAmount, 2)}
                      <br />
                      {chargesVal > 0 ? fmtNum(chargesVal, 2) : ""}
                      <br />
                      {discountVal > 0 ? fmtNum(discountVal, 2) : ""}
                      <br />
                      <b>{fmtNum(finalTotal, 2)}</b>
                      {extraCurrencyTotals.map((ex) => (
                        <React.Fragment key={ex.symbol}>
                          <br />
                          <b>{fmtNum(ex.amount, 2)}</b>
                        </React.Fragment>
                      ))}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {isLastPage && (
              <div className="mix-sale-usa-footer-block">
                <table
                  style={{
                    width: "100%",
                    fontFamily: "Verdana",
                    fontSize: 13,
                    borderCollapse: "collapse",
                    marginTop: 10
                  }}
                >
                  <tbody>
                    <tr>
                      <td colSpan={2} style={{ fontWeight: "bold", color: "red", paddingBottom: 6 }}>
                        {getVal(data, "InvFeesDescription", "invFeesDescription")}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} style={{ fontWeight: "bold", paddingBottom: 6 }}>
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
                      <td style={{ width: 140, paddingTop: 6 }}>Bank Name :</td>
                      <td style={{ paddingLeft: 40 }}>{getVal(data, "bnm", "Bnm")}</td>
                    </tr>
                    <tr>
                      <td>Account No :</td>
                      <td style={{ paddingLeft: 40 }}>
                        <b>{getVal(data, "BankAccNo", "bankAccNo")}</b>
                      </td>
                    </tr>
                    <tr>
                      <td>Routing Number :</td>
                      <td style={{ paddingLeft: 40 }}>
                        <b>{getVal(data, "ABARoutingNumber", "abaRoutingNumber")}</b>
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <b>Swift Code :</b>
                      </td>
                      <td style={{ paddingLeft: 40 }}>
                        <b>{getVal(data, "SwiftCode", "swiftCode")}</b>
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <b>ZELLE Id :</b>
                      </td>
                      <td style={{ paddingLeft: 40 }}>
                        <b>{getVal(data, "ZelleID", "zelleID")}</b>
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div style={{ marginTop: 15 }}>
                  <span style={{ fontSize: 13 }}>Signature:</span>
                  <span
                    style={{
                      display: "inline-block",
                      borderBottom: "1px solid #000",
                      width: 300,
                      marginLeft: 10
                    }}
                  />
                </div>

                {company.saleConditions ? (
                  <div style={{ fontSize: 11, textAlign: "justify", margin: "10px 0", fontFamily: "Segoe UI" }}>
                    {company.saleConditions}
                  </div>
                ) : null}
              </div>
            )}

            <table style={{ width: "100%", marginTop: 6 }}>
              <tbody>
                <tr>
                  <td style={{ width: "50%", textAlign: "left" }}>{company.companyFooter || "Powered by SoftOnCloud"}</td>
                  <td style={{ width: "50%", textAlign: "right" }}>
                    {pageIdx + 1} / {pages.length}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
};

export default MixSalePrintUsaFormat;
