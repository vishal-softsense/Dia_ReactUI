import React from "react";
import { renderCompanyFooter } from "../../helpers/companyFooterLink";
import { fmtCaratNum, fmtDateSlash, fmtNum, fmtQty, getPrintAmountHeader, getVal } from "../shared/printUtils";

// MVC Views/PPur/parcelpurchaseINV.cshtml & MixPurchasePrint_USA.cshtml — source of truth for Mix/Parcel Purchase (variant=note)
// MVC layout: 29 on full pages, 27 on last page for note; 24/22 for return/consignment.
const ITEMS_PER_PAGE_DEFAULT = 24;
const LAST_PAGE_ITEMS_DEFAULT = 22;
const ITEMS_PER_PAGE_NOTE = 29;
const LAST_PAGE_ITEMS_NOTE = 27;
const ITEMS_PER_PAGE_CONSIGNMENT = 29;
const LAST_PAGE_ITEMS_CONSIGNMENT = 27;
const COL_COUNT = 7;

const getItemStockNo = (item) =>
  getVal(
    item,
    "StockNo",
    "stockNo",
    "Lotno",
    "lotno",
    "LotNo",
    "lotNo",
    "Stock_ID",
    "Stock_Id",
    "stock_ID",
    "stockId",
    "JewItem",
    "jewItem"
  );

const getItemDescription = (item) =>
  getVal(item, "Description", "description", "ItemName", "itemName");

const countWrappedLines = (text, charsPerLine) => {
  const raw = String(text ?? "").trim();
  if (!raw) return 1;
  return raw.split(/\r?\n/).reduce((sum, segment) => {
    const trimmed = segment.trim();
    return sum + Math.max(1, Math.ceil(trimmed.length / charsPerLine));
  }, 0);
};

const estimateItemLineCount = (item, isNote = true) => {
  const descLines = countWrappedLines(getItemDescription(item), isNote ? 36 : 26);
  const stockText = String(getItemStockNo(item) ?? "").trim();
  const stockCharsPerLine = isNote
    ? 30
    : stockText.length > 26
      ? 25
      : stockText.length > 18
        ? 22
        : 19;
  const stockLines = countWrappedLines(stockText, stockCharsPerLine);
  const lines = Math.max(descLines, stockLines);
  if (!isNote || lines <= 1) return lines;
  return 1 + (lines - 1) * 0.6;
};

/**
 * Mix Purchase pagination:
 * - Splits cleanly across pages so wrapped rows don't push totals/footer off-page.
 */
export const paginateMixPur = (items, fullPageCap = 29, lastPageCap = 27, isNote = true) => {
  const list = items || [];
  if (!list.length) return [[]];

  const totalUnits = list.reduce((sum, item) => sum + estimateItemLineCount(item, isNote), 0);
  if (totalUnits <= lastPageCap) {
    return [list];
  }

  const pages = [];
  let currentPage = [];
  let currentUnits = 0;

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const itemUnits = estimateItemLineCount(item, isNote);
    if (currentPage.length > 0 && currentUnits + itemUnits > fullPageCap + 0.001) {
      pages.push(currentPage);
      currentPage = [item];
      currentUnits = itemUnits;
    } else {
      currentPage.push(item);
      currentUnits += itemUnits;
    }
  }

  if (currentPage.length > 0) {
    pages.push(currentPage);
  }

  while (pages.length > 0) {
    const last = pages[pages.length - 1];
    let acc = 0;
    let splitIdx = -1;
    for (let i = 0; i < last.length; i++) {
      const u = estimateItemLineCount(last[i], isNote);
      if (i > 0 && acc + u > lastPageCap + 0.001) {
        splitIdx = i;
        break;
      }
      acc += u;
    }
    if (splitIdx === -1) break;
    pages[pages.length - 1] = last.slice(0, splitIdx);
    pages.push(last.slice(splitIdx));
  }

  return pages;
};

/** MVC body: Verdana — header 13px, item rows 12px (MixPurchasePrint_USA) */
const FONT_BODY = "Verdana, Arial, sans-serif";
const FS = 13; // meta / header chrome
const FS_ITEM_HDR = 13; // MVC thead font-size:13px
const FS_ITEM = 12; // MVC tbody tr font-size:12px
const FS_COMPANY = 14; // MVC company name
const FS_PARTY = 14; // MVC party name in address box
const FS_TITLE_NOTE = 18; // MVC MixPurchasePrint_USA "GENERAL PURCHASE NOTE"
const FS_TITLE_RETURN = 24; // MVC MixPurRtnPrint_USA "GENERAL PUR RETURN"
const FS_ADDR = 12; // MVC .address-box div / company address lines
const FS_TOTALS = 13; // MVC totals row
const ROW_H = 20; // 20px row height keeps 29 full / 27 totals + signature + footer cleanly on 1 Letter page

const th = {
  background: "#c0c0c0",
  border: "1px solid #000",
  padding: "4px 2px",
  textAlign: "center",
  fontWeight: "bold",
  fontFamily: FONT_BODY,
  fontSize: FS_ITEM_HDR
};

const topCell = {
  border: "1px solid #000",
  padding: "2px 6px",
  textAlign: "center",
  verticalAlign: "middle",
  height: "auto",
  minHeight: 22,
  lineHeight: 1.25,
  fontFamily: FONT_BODY,
  fontSize: FS
};

const itemCell = {
  borderLeft: "1px solid #000",
  borderRight: "1px solid #000",
  borderTop: "none",
  borderBottom: "none",
  padding: "0 6px",
  textAlign: "center",
  verticalAlign: "middle",
  height: ROW_H,
  fontFamily: FONT_BODY,
  fontSize: FS_ITEM
};

/**
 * MVC MixPurchasePrint_USA column proportions:
 * Sr No (5%), Stock # (18%), DESCRIPTION (28%), QTY (5%), WT. (8%), Price/Carat (14%), Amount (22%)
 */
const ITEM_COL_WIDTHS_DEFAULT = ["5%", "18%", "32%", "5%", "8%", "13%", "19%"];
const ITEM_COL_WIDTHS_NOTE = ["6%", "22%", "30%", "5%", "8%", "13%", "16%"];

const WRAPPED_CELL_STYLE = {
  height: ROW_H,
  minHeight: ROW_H,
  padding: "2px 6px",
  lineHeight: 1.2,
  whiteSpace: "normal",
  overflowWrap: "anywhere",
  wordBreak: "normal",
  textOverflow: "clip",
  overflow: "visible"
};

const getNoteStockCellStyle = (stockNo) => {
  const len = String(stockNo ?? "").trim().length;
  let fontSize = 10;
  if (len > 27) fontSize = 8;
  else if (len > 20) fontSize = 8.8;
  return {
    fontSize,
    padding: "2px 4px",
    lineHeight: 1.2,
    whiteSpace: "normal",
    overflowWrap: "anywhere",
    wordBreak: "normal",
    textOverflow: "clip",
    overflow: "visible"
  };
};

/** Keep MM/dd/yyyy from API; otherwise format like MVC ToString("MM/dd/yyyy"). */
const fmtDateSlashOrRaw = (val) => {
  if (!val) return "";
  const raw = String(val).trim();
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(raw)) return raw;
  return fmtDateSlash(val);
};

const MixPurPrintUsaFormat = ({
  data,
  items,
  totals,
  company,
  logoUrl,
  heading = "PURCHASE NOTE",
  /**
   * "note" = MixPurchasePrint_USA (GENERAL PURCHASE NOTE)
   * "usa" = MixPurRtnPrint_USA (GENERAL PUR RETURN)
   * "consignment" = MixConsignmentPrint_USA (GENERAL MEMO IN)
   */
  variant = "usa"
}) => {
  const isNote = variant === "note";
  const isConsignment = variant === "consignment";
  const isCompactUsa = isNote || isConsignment;
  const colWidths = isCompactUsa ? ITEM_COL_WIDTHS_NOTE : ITEM_COL_WIDTHS_DEFAULT;
  const itemsPerPage = isNote
    ? ITEMS_PER_PAGE_NOTE
    : isConsignment
      ? ITEMS_PER_PAGE_CONSIGNMENT
      : ITEMS_PER_PAGE_DEFAULT;
  const lastPageItems = isNote
    ? LAST_PAGE_ITEMS_NOTE
    : isConsignment
      ? LAST_PAGE_ITEMS_CONSIGNMENT
      : LAST_PAGE_ITEMS_DEFAULT;
  const pages = paginateMixPur(items, itemsPerPage, lastPageItems, isCompactUsa);
  const trnDate = getVal(data, "TrnDate", "trnDate");
  const dueDays = getVal(data, "DueDays", "dueDays");
  const dueDateDisplay = fmtDateSlashOrRaw(getVal(data, "DueDate", "dueDate"));
  const customerInvoiceNo = getVal(data, "BillNo", "billNo");
  // MVC: note → InvNo; return/consignment → BillNo as Purchase #
  const purchaseNo = isNote
    ? getVal(data, "InvNo", "invNo")
    : getVal(data, "BillNo", "billNo");
  // MVC: RECEIVED VIA blank for note + consignment; return also blank in view
  const receivedVia = "";
  const rawAmountHeader = isNote ? getPrintAmountHeader(data, company) : "Amount US $";
  const amountHeader = rawAmountHeader === "Amount US USD" ? "Amount US $" : rawAmountHeader;
  const titleSize = isNote ? 22 : isConsignment ? 22 : FS_TITLE_RETURN;
  const companyColWidth = "51%";
  const titleColWidth = "36%";
  const companyDetailSize = isCompactUsa ? 9.5 : FS_ADDR;
  // MVC consignment: "Consigned To:"; purchase/return: "Purchase From:"
  const addressLegend = isConsignment ? "Consigned To:" : "Purchase From:";
  // MVC parcelpurchaseINV / consignment label has no colon after #
  const purchaseLabel = isConsignment || isNote ? "Purchase #" : "Purchase #:";
  const useNoteMeta = isNote;

  const getPageCapacity = (pageIdx) => {
    const isLastPage = pageIdx === pages.length - 1;
    return isLastPage ? lastPageItems : itemsPerPage;
  };

  const renderMetaTable = () => {
    // MVC parcelpurchaseINV: Calibri 11px meta table
    if (useNoteMeta) {
      const metaFont = { fontSize: 11, fontFamily: "Calibri, Verdana, Arial, sans-serif" };
      return (
        <div className="mix-pur-table-wrap mix-pur-meta-table-wrap" style={{ margin: "8px 0" }}>
          <table
            className="mix-pur-meta-table"
            style={{
              width: "100%",
              borderCollapse: "collapse",
              border: "1px solid #000",
              ...metaFont
            }}
          >
            <thead>
              <tr style={{ fontWeight: "bold", ...metaFont }}>
                {[
                  { label: "RECEIVED VIA", width: "30%" },
                  { label: "CUSTOMER INVOICE NO", width: "30%" },
                  { label: "TERMS", width: "18%" },
                  { label: "DUE DATE", width: "22%" }
                ].map((h, i) => (
                  <th
                    key={h.label}
                    style={{
                      ...th,
                      padding: "4px 4px",
                      width: h.width,
                      border: "1px solid #000",
                      ...(i === 3 ? { borderRight: "1px solid #000" } : {}),
                      ...metaFont
                    }}
                  >
                    {h.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ ...topCell, ...metaFont }}>{receivedVia || ""}</td>
                <td style={{ ...topCell, ...metaFont }}>{customerInvoiceNo}</td>
                <td style={{ ...topCell, ...metaFont }}>{dueDays ?? ""}</td>
                <td style={{ ...topCell, borderRight: "1px solid #000", ...metaFont }}>{dueDateDisplay}</td>
              </tr>
            </tbody>
          </table>
        </div>
      );
    }

    const metaFont = isCompactUsa
      ? { fontSize: 11, fontFamily: "Calibri, Verdana, Arial, sans-serif" }
      : { fontSize: FS, fontFamily: FONT_BODY };

    return (
      <div className="mix-pur-table-wrap mix-pur-meta-table-wrap" style={{ margin: isCompactUsa ? "8px 0" : "12px 0" }}>
        <table
          className="mix-pur-meta-table"
          style={{
            width: "100%",
            borderCollapse: "collapse",
            border: "1px solid #000",
            ...metaFont
          }}
        >
          <thead>
            <tr style={{ fontWeight: "bold", ...metaFont }}>
              {["RECEIVED VIA", "INVOICE #", "TERMS"].map((h, i) => (
                <th
                  key={h}
                  style={{
                    ...th,
                    padding: isCompactUsa ? "4px 4px" : "4px 2px",
                    width: i === 2 ? "34%" : "33%",
                    border: "1px solid #000",
                    ...(i === 2 ? { borderRight: "1px solid #000" } : {}),
                    ...metaFont
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ ...topCell, ...metaFont }} />
              <td style={{ ...topCell, ...metaFont }}>{getVal(data, "InvNo", "invNo")}</td>
              <td style={{ ...topCell, borderRight: "1px solid #000", ...metaFont }}>{getVal(data, "DueDays", "dueDays")}</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  const renderTotals = () => {
    const totalCellSize = isCompactUsa ? 10.5 : FS_TOTALS;
    const totalCell = {
      borderLeft: "1px solid #000",
      borderRight: "1px solid #000",
      borderTop: "1px solid #000",
      borderBottom: "1px solid #000",
      fontFamily: FONT_BODY,
      fontSize: totalCellSize,
      padding: isCompactUsa ? "3px 6px" : "4px 6px"
    };
    const finalDisplayAmt = Number(getVal(data, "FinalAmount", "finalAmount")) || totals.amount || 0;

    return (
      <tr
        className="mix-pur-total-row"
        style={{
          borderTop: "1px solid #000",
          borderBottom: "1px solid #000",
          fontSize: totalCellSize,
          fontFamily: FONT_BODY
        }}
      >
        <td style={{ ...totalCell, width: colWidths[0] }} />
        <td style={{ ...totalCell, width: colWidths[1] }} />
        <td style={{ ...totalCell, width: colWidths[2] }} />
        <td style={{ ...totalCell, width: colWidths[3], textAlign: "right", verticalAlign: "top" }}>
          {isCompactUsa ? Number(totals.qty) || 0 : fmtQty(totals.qty)}
        </td>
        <td style={{ ...totalCell, width: colWidths[4], textAlign: "right", verticalAlign: "top" }}>
          {fmtCaratNum(totals.wt)}
        </td>
        <td
          style={{
            ...totalCell,
            width: colWidths[5],
            textAlign: isCompactUsa ? "center" : "left",
            paddingLeft: isCompactUsa ? 4 : 8,
            verticalAlign: "top"
          }}
        >
          <div style={{ fontFamily: FONT_BODY, fontSize: totalCellSize, lineHeight: isCompactUsa ? 1.25 : 1.3 }}>Sub Total</div>
          <div style={{ fontFamily: FONT_BODY, fontSize: totalCellSize, lineHeight: isCompactUsa ? 1.25 : 1.3 }}>Charges</div>
          <div style={{ fontWeight: "bold", fontSize: totalCellSize, fontFamily: FONT_BODY, marginTop: isCompactUsa ? 6 : 10, lineHeight: isCompactUsa ? 1.25 : 1.3 }}>TOTAL</div>
        </td>
        <td style={{ ...totalCell, width: colWidths[6], textAlign: "right", verticalAlign: "top", paddingRight: 6 }}>
          <div style={{ fontFamily: FONT_BODY, fontSize: totalCellSize, lineHeight: isCompactUsa ? 1.25 : 1.3 }}>{fmtNum(totals.amount, 2)}</div>
          <div style={{ fontFamily: FONT_BODY, fontSize: totalCellSize, lineHeight: isCompactUsa ? 1.25 : 1.3 }}>&nbsp;</div>
          <div style={{ fontWeight: isCompactUsa ? "normal" : "bold", fontSize: totalCellSize, fontFamily: FONT_BODY, marginTop: isCompactUsa ? 6 : 10, lineHeight: isCompactUsa ? 1.25 : 1.3 }}>
            {fmtNum(finalDisplayAmt, 2)}
          </div>
        </td>
      </tr>
    );
  };

  const renderHeader = () => (
    <>
      <table className="mix-pur-header-table" style={{ width: "100%", paddingBottom: isCompactUsa ? 4 : 6, fontFamily: FONT_BODY, fontSize: FS }}>
        <tbody>
          <tr>
            <td className="mix-pur-logo-cell" style={{ width: "13%", verticalAlign: "top", paddingRight: 8 }}>
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt="Logo"
                  style={{ width: isCompactUsa ? 82 : 90, maxWidth: "100%", maxHeight: isCompactUsa ? 80 : "none", height: "auto", objectFit: "contain", display: "block" }}
                />
              ) : null}
            </td>
            <td className="mix-pur-company-cell" style={{ width: companyColWidth, verticalAlign: "top", fontSize: companyDetailSize, fontFamily: FONT_BODY, lineHeight: 1.4 }}>
              <div
                className="mix-pur-company-name"
                style={{ fontWeight: "bold", fontSize: isCompactUsa ? 11 : FS_COMPANY, fontFamily: FONT_BODY }}
              >
                {company.companyName}
              </div>
              <div className="mix-pur-company-detail" style={{ marginTop: 2, fontSize: companyDetailSize, fontFamily: FONT_BODY }}>
                {company.companyAddress}
              </div>
              <div className="mix-pur-company-detail" style={{ fontSize: companyDetailSize, fontFamily: FONT_BODY }}>
                {company.companyAddress1}
              </div>
              <div className="mix-pur-company-detail" style={{ fontSize: companyDetailSize, fontFamily: FONT_BODY }}>
                {company.companyAddress2}
              </div>
              <div className="mix-pur-company-detail" style={{ marginTop: 3, fontSize: companyDetailSize, fontFamily: FONT_BODY }}>
                <b>Tel:</b>&nbsp;&nbsp;{company.companyPhone}
              </div>
              <div className="mix-pur-company-detail" style={{ marginTop: 2, fontSize: companyDetailSize, fontFamily: FONT_BODY }}>
                <b>Email:</b>&nbsp;&nbsp;{company.companyEmail}
              </div>
            </td>
            <td className="mix-pur-title-cell" style={{ width: titleColWidth, verticalAlign: "top", fontFamily: FONT_BODY }}>
              <div
                className="mix-pur-title"
                style={{
                  textAlign: "left",
                  fontWeight: "bold",
                  fontSize: titleSize,
                  paddingTop: 4,
                  lineHeight: 1.15,
                  fontFamily: FONT_BODY
                }}
              >
                {heading}
              </div>
              <table style={{ width: "100%", fontSize: isCompactUsa ? 10.5 : FS, marginTop: 10, fontFamily: FONT_BODY }}>
                <tbody>
                  <tr>
                    <td
                      style={{
                        padding: "3px 0",
                        fontFamily: FONT_BODY,
                        fontSize: isCompactUsa ? 10.5 : FS,
                        whiteSpace: "nowrap",
                        verticalAlign: "top"
                      }}
                    >
                      <b>Date :</b>
                    </td>
                    <td
                      style={{
                        padding: isNote ? "3px 0 3px 38px" : isConsignment ? "3px 0 3px 16px" : "5px 0 5px 8px",
                        fontFamily: FONT_BODY,
                        fontSize: isCompactUsa ? 10.5 : FS,
                        whiteSpace: "nowrap",
                        verticalAlign: "top"
                      }}
                    >
                      {fmtDateSlashOrRaw(trnDate)}
                    </td>
                    <td style={{ width: "100%" }} />
                  </tr>
                  <tr>
                    <td
                      style={{
                        fontFamily: FONT_BODY,
                        fontSize: isCompactUsa ? 10.5 : FS,
                        whiteSpace: "nowrap",
                        verticalAlign: "top"
                      }}
                    >
                      <b>{purchaseLabel}</b>
                    </td>
                    <td
                      style={{
                        paddingLeft: isNote ? 38 : isConsignment ? 16 : 8,
                        fontFamily: FONT_BODY,
                        fontSize: isCompactUsa ? 10.5 : FS,
                        whiteSpace: "nowrap",
                        verticalAlign: "top"
                      }}
                    >
                      {purchaseNo}
                    </td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </td>
          </tr>
        </tbody>
      </table>

      <table className="mix-pur-address-table" style={{ width: "100%", marginTop: isCompactUsa ? 4 : 6, fontFamily: FONT_BODY, fontSize: FS }}>
        <tbody>
          <tr>
            <td className="mix-pur-address-cell" style={{ width: "50%", paddingRight: 20 }}>
              <fieldset
                className="mix-pur-address-box"
                style={{
                  border: "1px solid #000",
                  borderRadius: 10,
                  padding: isCompactUsa ? "6px 14px 6px 10px" : "8px 14px 10px 10px",
                  minHeight: isCompactUsa ? 92 : 125,
                  height: "auto",
                  boxSizing: "border-box",
                  margin: 0,
                  fontFamily: FONT_BODY,
                  fontSize: isCompactUsa ? 10 : FS
                }}
              >
                <legend
                  style={{
                    float: "none",
                    fontWeight: "bold",
                    fontSize: isCompactUsa ? 11 : 13,
                    lineHeight: 1.2,
                    padding: "0 10px",
                    width: "auto",
                    marginLeft: 10,
                    marginBottom: 2,
                    background: "#fff",
                    border: "none",
                    fontFamily: FONT_BODY
                  }}
                >
                  {addressLegend}
                </legend>
                <div
                  className="mix-pur-party-name"
                  style={{
                    fontSize: isCompactUsa ? 11.5 : FS,
                    letterSpacing: "0.6px",
                    marginBottom: isCompactUsa ? 3 : 5,
                    fontFamily: FONT_BODY
                  }}
                >
                  {getVal(data, "PartyName", "partyName")}
                </div>
                <div className="mix-pur-addr-line" style={{ lineHeight: isCompactUsa ? 1.35 : 1.5, fontSize: isCompactUsa ? 9.5 : FS_ADDR, marginBottom: isCompactUsa ? 2 : 4, fontFamily: FONT_BODY }}>
                  {getVal(data, "AddressLine1", "addressLine1")}
                </div>
                <div className="mix-pur-addr-line" style={{ lineHeight: isCompactUsa ? 1.35 : 1.5, fontSize: isCompactUsa ? 9.5 : FS_ADDR, marginBottom: isCompactUsa ? 2 : 4, fontFamily: FONT_BODY }}>
                  {getVal(data, "AddressLine2", "addressLine2")}
                </div>
                <div className="mix-pur-addr-line" style={{ lineHeight: isCompactUsa ? 1.35 : 1.5, fontSize: isCompactUsa ? 9.5 : FS_ADDR, marginBottom: isCompactUsa ? 2 : 4, fontFamily: FONT_BODY }}>
                  {getVal(data, "AddressLine3", "addressLine3")}
                </div>
              </fieldset>
            </td>
            <td className="mix-pur-address-spacer" style={{ width: "50%", paddingLeft: 20 }} />
          </tr>
        </tbody>
      </table>

      {renderMetaTable()}
    </>
  );

  return (
    <div className="mix-pur-format-root" style={{ fontFamily: FONT_BODY, fontSize: FS, color: "#000" }}>
      <style>{`
        .mix-pur-format-root .mix-pur-address-box legend {
          float: none !important;
          width: auto !important;
          line-height: 1.2 !important;
          font-weight: bold !important;
          font-size: 13px !important;
          padding: 0 10px !important;
          margin-left: 10px !important;
          margin-bottom: 2px !important;
          background: #fff !important;
          border: none !important;
        }
        .mix-pur-format-root .mix-pur-item-row td.mix-pur-desc-cell,
        .mix-pur-format-root .mix-pur-item-row td.mix-pur-stock-cell {
          height: ${ROW_H}px;
          min-height: ${ROW_H}px;
          white-space: normal !important;
          overflow-wrap: anywhere !important;
          word-break: normal !important;
          overflow: visible !important;
          text-overflow: clip !important;
        }
        @media (min-width: 768px), print {
          .mix-pur-format-root .mix-pur-title {
            white-space: nowrap;
          }
        }
        @media screen and (max-width: 767px) {
          .mix-pur-format-root .mix-pur-header-table > tbody > tr {
            display: flex;
            flex-wrap: wrap;
            gap: 10px;
          }
          .mix-pur-format-root .mix-pur-logo-cell {
            width: auto !important;
          }
          .mix-pur-format-root .mix-pur-company-cell {
            width: auto !important;
            flex: 1 1 180px;
          }
          .mix-pur-format-root .mix-pur-title-cell {
            width: 100% !important;
          }
          .mix-pur-format-root .mix-pur-address-cell {
            width: 100% !important;
            padding-right: 0 !important;
          }
          .mix-pur-format-root .mix-pur-address-spacer {
            display: none !important;
          }
          .mix-pur-format-root .mix-pur-address-box {
            height: auto !important;
            min-height: 0 !important;
          }
          .mix-pur-format-root .mix-pur-table-wrap {
            width: 100%;
            overflow-x: auto;
            -webkit-overflow-scrolling: touch;
          }
          .mix-pur-format-root .mix-pur-meta-table,
          .mix-pur-format-root .mix-pur-item-table {
            min-width: 620px;
          }
        }
        @media print {
          .mix-pur-format-root .mix-pur-table-wrap {
            overflow: visible !important;
          }
          .mix-pur-format-root .mix-pur-meta-table-wrap {
            margin: 8px 0 !important;
          }
          .mix-pur-format-root .mix-pur-meta-table,
          .mix-pur-format-root .mix-pur-item-table {
            min-width: 0 !important;
            width: 100% !important;
          }
          .mix-pur-format-root .mix-pur-meta-table th,
          .mix-pur-format-root .mix-pur-meta-table td {
            height: auto !important;
            min-height: 18px !important;
            padding: 2px 6px !important;
            line-height: 1.2 !important;
            border: 1px solid #000 !important;
          }
          .mix-pur-format-root .mix-pur-item-row td.mix-pur-desc-cell,
          .mix-pur-format-root .mix-pur-item-row td.mix-pur-stock-cell {
            height: ${ROW_H}px !important;
            max-height: none !important;
            line-height: 1.15 !important;
            padding-top: 1.5px !important;
            padding-bottom: 1.5px !important;
            white-space: normal !important;
            overflow-wrap: anywhere !important;
            word-break: normal !important;
            overflow: visible !important;
            text-overflow: clip !important;
          }
        }
      `}</style>
      {pages.map((pageItems, pageIdx) => {
        const isLastPage = pageIdx === pages.length - 1;
        const pageCapacity = getPageCapacity(pageIdx);
        const usedLineUnits = pageItems.reduce(
          (sum, item) => sum + estimateItemLineCount(item, isCompactUsa),
          0
        );
        const srNoStart = pages.slice(0, pageIdx).reduce((sum, page) => sum + page.length, 0) + 1;
        let srNo = srNoStart;

        return (
          <div
            key={pageIdx}
            className={`mix-pur-print-page-block${isLastPage ? "" : " page-break"}${pageIdx > 0 ? " mix-pur-print-page-next" : ""
              }`}
            style={{
              fontFamily: FONT_BODY,
              fontSize: FS,
              color: "#000",
              ...(pageIdx > 0 ? { marginTop: 24, paddingTop: 10 } : {})
            }}
          >
            {renderHeader()}

            <div className="mix-pur-table-wrap">
              <table
                className="mix-pur-item-table"
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  tableLayout: "fixed",
                  borderLeft: "1px solid #000",
                  borderRight: "1px solid #000",
                  borderBottom: "1px solid #000",
                  fontFamily: FONT_BODY,
                  fontSize: FS_ITEM
                }}
              >
                <colgroup>
                  {colWidths.map((w, i) => (
                    <col key={i} style={{ width: w }} />
                  ))}
                </colgroup>
                <thead>
                  <tr style={{ fontSize: isCompactUsa ? 10.5 : FS_ITEM_HDR, fontFamily: FONT_BODY }}>
                    {["Sr No", "Stock #", "DESCRIPTION", "QTY", "WT.", "Price/Carat", amountHeader].map(
                      (h, col) => (
                        <th
                          key={`${h}-${col}`}
                          style={{
                            ...th,
                            fontSize: isCompactUsa ? 10.5 : FS_ITEM_HDR,
                            width: colWidths[col],
                            ...(col === COL_COUNT - 1 ? { borderRight: "1px solid #000" } : {})
                          }}
                        >
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((item, idx) => {
                    const stockNo = getItemStockNo(item);
                    const qtyVal = getVal(item, "Qty", "qty", "Pcs", "pcs");

                    return (
                      <tr
                        key={idx}
                        className="mix-pur-item-row"
                        style={{ fontSize: isCompactUsa ? 10 : FS_ITEM, fontFamily: FONT_BODY }}
                      >
                        <td style={{ ...itemCell, width: colWidths[0], textAlign: "center", fontSize: isCompactUsa ? 10 : FS_ITEM }}>
                          {srNo++}
                        </td>
                        <td
                          className="mix-pur-stock-cell"
                          style={{
                            ...itemCell,
                            width: colWidths[1],
                            textAlign: "left",
                            ...(isCompactUsa
                              ? { height: ROW_H, minHeight: ROW_H, ...getNoteStockCellStyle(stockNo) }
                              : WRAPPED_CELL_STYLE)
                          }}
                        >
                          {stockNo}
                        </td>
                        <td
                          className="mix-pur-desc-cell"
                          style={{
                            ...itemCell,
                            width: colWidths[2],
                            textAlign: "left",
                            ...WRAPPED_CELL_STYLE,
                            ...(isCompactUsa ? { fontSize: 10, padding: "2px 4px" } : {})
                          }}
                        >
                          {getItemDescription(item)}
                        </td>
                        <td style={{ ...itemCell, width: colWidths[3], textAlign: "right", fontSize: isCompactUsa ? 10 : FS_ITEM }}>
                          {isCompactUsa ? (Number(qtyVal) || 0) : fmtQty(qtyVal)}
                        </td>
                        <td style={{ ...itemCell, width: colWidths[4], textAlign: "right", fontSize: isCompactUsa ? 10 : FS_ITEM }}>
                          {fmtCaratNum(getVal(item, "Weight", "weight", "Carats", "carats"))}
                        </td>
                        <td style={{ ...itemCell, width: colWidths[5], textAlign: "right", fontSize: isCompactUsa ? 10 : FS_ITEM }}>
                          {fmtNum(getVal(item, "PricePerCarat", "pricePerCarat", "Rate", "rate"), 2)}
                        </td>
                        <td style={{ ...itemCell, width: colWidths[6], textAlign: "right", borderRight: "1px solid #000", fontSize: isCompactUsa ? 10 : FS_ITEM }}>
                          {fmtNum(getVal(item, "Amount", "amount"), 2)}
                        </td>
                      </tr>
                    );
                  })}

                  {Array.from({ length: Math.max(0, Math.floor(pageCapacity - usedLineUnits + 0.001)) }).map((_, i) => (
                    <tr key={`empty-${i}`} className="mix-pur-empty-row" style={{ fontFamily: FONT_BODY }}>
                      {Array.from({ length: COL_COUNT }).map((__, col) => (
                        <td
                          key={col}
                          style={{
                            ...itemCell,
                            width: colWidths[col],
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
                    <tr style={{ height: 0 }}>
                      {Array.from({ length: COL_COUNT }).map((_, col) => (
                        <td
                          key={col}
                          style={{
                            borderBottom: "1px solid #000",
                            borderLeft: "1px solid #000",
                            borderRight: "1px solid #000",
                            width: colWidths[col],
                            padding: 0,
                            height: 0,
                            lineHeight: 0
                          }}
                        />
                      ))}
                    </tr>
                  )}

                  {isLastPage && renderTotals()}
                </tbody>
              </table>
            </div>

            <div className="mix-pur-signature" style={{ marginTop: isCompactUsa ? 10 : 14, fontFamily: FONT_BODY }}>
              <span style={{ fontSize: isCompactUsa ? 10.5 : FS, fontFamily: FONT_BODY }}>Signature:</span>
              <span
                style={{
                  display: "inline-block",
                  borderBottom: "1px solid #000",
                  width: "min(230px, 65%)",
                  maxWidth: 230,
                  marginLeft: 10,
                  verticalAlign: "baseline"
                }}
              />
            </div>

            <table
              className="mix-pur-footer"
              style={{
                width: "100%",
                marginTop: isCompactUsa ? 18 : 28,
                fontFamily: FONT_BODY,
                fontSize: isCompactUsa ? 10 : FS
              }}
            >
              <tbody>
                <tr>
                  <td style={{ width: "50%", textAlign: "left", fontSize: isCompactUsa ? 10 : FS, fontFamily: FONT_BODY }}>
                    {renderCompanyFooter(company.companyFooter || "Powered by SoftOnCloud")}
                  </td>
                  <td style={{ width: "50%", textAlign: "right", fontSize: isCompactUsa ? 10 : FS, fontFamily: FONT_BODY }}>
                    {pageIdx + 1}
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

export default MixPurPrintUsaFormat;
