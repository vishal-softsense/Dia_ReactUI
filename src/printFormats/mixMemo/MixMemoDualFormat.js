import React from "react";
import { renderCompanyFooter } from "../../helpers/companyFooterLink";
import {
  fmtCarat,
  fmtDate,
  fmtNum,
  getVal,
  paginateFixed,
  resolveTransactionPrintTotals
} from "../shared/printUtils";
import deltaQr from "../../assets/images/print/deltaqr.png";
import deltaInstaQr from "../../assets/images/print/delta.png";

const PAGE_SIZE = 10;
const borderColor = "#444";
const border = `1px solid ${borderColor}`;
const SANS_FONT = 'Arial, "Helvetica Neue", "Segoe UI", sans-serif';
const headerBg = "#cccccc";
const metaThStyle = {
  background: headerBg,
  border,
  padding: "2px 4px",
  textAlign: "center",
  fontWeight: "bold",
  fontFamily: SANS_FONT,
  lineHeight: 1.25
};
const mainThStyle = {
  background: headerBg,
  border,
  padding: "3px 4px",
  textAlign: "center",
  fontWeight: "bold",
  fontFamily: SANS_FONT,
  fontSize: 8.5,
  lineHeight: 1.2,
  whiteSpace: "nowrap",
  overflow: "hidden"
};

/**
 * MVC MixMemoDualPrint — OFFICE + CUSTOMER on one Letter/A4 page.
 * 10 records per page (both copies share the same 10 lines).
 * When showSizeColumn=true (Mix Memo Dubai Single Fomat), adds the Size column and
 * uses Image 2 column headers + TOTAL row (Total Pcs, Carats, Avg Rate, Amount).
 */
const MixMemoDualFormat = ({
  data,
  items,
  totals,
  company,
  logoUrl,
  isCurrentStatus,
  showSizeColumn = false
}) => {
  const pages = paginateFixed(items, PAGE_SIZE);
  const {
    effectiveCurrency,
    isUsd,
    amountHeader,
    summaryCurrencyLabel,
    getItemAmount,
    subTotal,
    roundOffVal,
    grandTotal
  } = resolveTransactionPrintTotals(data, items, company);

  const allItems = items || [];
  const totalPcs =
    Number(totals?.qty) ||
    allItems.reduce((s, it) => s + (Number(getVal(it, "Qty", "qty", "Pcs", "pcs")) || 0), 0);
  const totalCarats =
    Number(totals?.wt) ||
    allItems.reduce((s, it) => s + (Number(getVal(it, "Weight", "weight", "Carats", "carats")) || 0), 0);
  const avgRate = totalCarats > 0 ? subTotal / totalCarats : 0;
  const sizeAmountHeader = `Amount (${isUsd ? "$" : effectiveCurrency})`;
  const colWidths = showSizeColumn
    ? ["5%", "23%", "11%", "6%", "9%", "10%", "9%", "9%", "18%"]
    : ["6%", "29%", "7%", "10%", "11%", "10%", "9%", "18%"];
  const headers = showSizeColumn
    ? ["Sr No", "Description", "Size", "Pcs", "Carats", "Rate", "Return", "Kept", sizeAmountHeader]
    : ["Sr No", "Description", "Pcs", "Carats/Qty", "Price/Carat", "Return Cts", "Kept Cts", amountHeader];
  const showRoundOffInSize = showSizeColumn && Math.abs(roundOffVal) > 0.0001;

  const renderCopy = (copyTitle, pageItems, pageIdx, isLastPage, isOffice) => {
    let srNo = pageIdx * PAGE_SIZE;
    return (
      <div className="mix-memo-dual-copy">
        <table style={{ width: "100%", marginBottom: 6, borderCollapse: "collapse", tableLayout: "fixed" }}>
          <tbody>
            <tr>
              <td style={{ width: "14%", verticalAlign: "top", padding: 0 }}>
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt="Logo"
                    className="mix-memo-dual-logo"
                    style={{ width: 96, maxWidth: "100%", height: "auto", maxHeight: 78, objectFit: "contain", display: "block" }}
                  />
                ) : null}
              </td>
              <td
                style={{
                  width: "47%",
                  verticalAlign: "top",
                  fontFamily: SANS_FONT,
                  fontSize: 10,
                  fontWeight: "normal",
                  letterSpacing: 0,
                  paddingLeft: 8,
                  lineHeight: 1.32,
                  color: "#111"
                }}
              >
                <div style={{ fontWeight: "normal", fontSize: 10, lineHeight: 1.32 }}>
                  {company.companyName}
                </div>
                <div>{company.companyAddress}</div>
                <div>{company.companyAddress1}</div>
                <div>{company.companyAddress2}</div>
                <div>{company.companyPhone}</div>
                <div>{company.companyEmail}</div>
              </td>
              <td style={{ width: "39%", verticalAlign: "top", textAlign: "right", padding: 0 }}>
                <div
                  className="mix-memo-dual-copy-title"
                  style={{
                    fontWeight: "bold",
                    fontSize: 17,
                    fontFamily: SANS_FONT,
                    marginTop: 2,
                    marginBottom: 4,
                    textAlign: "right",
                    lineHeight: 1.1,
                    letterSpacing: 0.2
                  }}
                >
                  {copyTitle}
                </div>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ height: 19 }}>
                      <th style={{ ...metaThStyle, width: "50%", fontSize: 10 }}>Date</th>
                      <th style={{ ...metaThStyle, width: "50%", fontSize: 10 }}>Memo#</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ height: 21 }}>
                      <td
                        style={{
                          border,
                          padding: "2px 4px",
                          textAlign: "center",
                          fontFamily: SANS_FONT,
                          fontSize: 10
                        }}
                      >
                        {fmtDate(getVal(data, "TrnDate", "trnDate"))}
                      </td>
                      <td
                        style={{
                          border,
                          padding: "2px 4px",
                          textAlign: "center",
                          fontFamily: SANS_FONT,
                          fontSize: 10
                        }}
                      >
                        {getVal(data, "InvNo", "invNo")}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>

        <table
          style={{
            width: "100%",
            marginTop: 2,
            marginBottom: 8,
            borderCollapse: "collapse",
            tableLayout: "fixed",
            fontFamily: SANS_FONT
          }}
        >
          <tbody>
            <tr>
              <td style={{ width: "43%", verticalAlign: "top", padding: 0 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", border }}>
                  <thead>
                    <tr style={{ height: 20 }}>
                      <th style={{ ...metaThStyle, padding: "3px 6px", fontSize: 11 }}>
                        Memo To
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td
                        style={{
                          border,
                          padding: "4px 6px 12px 6px",
                          textAlign: "left",
                          lineHeight: 1.35,
                          verticalAlign: "top",
                          minHeight: 52
                        }}
                      >
                        <div style={{ fontSize: 11.5, fontWeight: "bold", letterSpacing: 0.2, marginBottom: 2 }}>
                          {getVal(data, "PartyName", "partyName")}
                        </div>
                        <div className="mix-memo-dual-addr" style={{ fontSize: 8, lineHeight: 1.35 }}>
                          {getVal(data, "AddressLine1", "addressLine1")}
                        </div>
                        <div className="mix-memo-dual-addr" style={{ fontSize: 8, lineHeight: 1.35 }}>
                          {getVal(data, "AddressLine2", "addressLine2")}
                        </div>
                        <div className="mix-memo-dual-addr" style={{ fontSize: 8, lineHeight: 1.35 }}>
                          {getVal(data, "AddressLine3", "addressLine3")}
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
              <td style={{ width: "18%", padding: 0 }} />
              <td style={{ width: "39%", verticalAlign: "top", textAlign: "center", padding: 0 }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ height: 18 }}>
                      <th style={{ ...metaThStyle, width: "50%", fontSize: 9.5 }}>Ship Via</th>
                      <th style={{ ...metaThStyle, width: "50%", fontSize: 9.5 }}>Tracking No</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ height: 18 }}>
                      <td
                        style={{
                          border,
                          padding: "2px 4px",
                          textAlign: "center",
                          fontFamily: SANS_FONT,
                          fontSize: 9.5
                        }}
                      >
                        {getVal(data, "ShipVia", "shipVia")}
                      </td>
                      <td
                        style={{
                          border,
                          padding: "2px 4px",
                          textAlign: "center",
                          fontFamily: SANS_FONT,
                          fontSize: 9.5
                        }}
                      >
                        {getVal(data, "Tracking", "tracking")}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>

        <table
          className="mix-memo-dual-main"
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: 8.5,
            tableLayout: "fixed",
            fontFamily: SANS_FONT,
            marginTop: 2
          }}
        >
          <colgroup>
            {colWidths.map((w, i) => (
              <col key={i} style={{ width: w }} />
            ))}
          </colgroup>
          <thead>
            <tr style={{ background: headerBg, height: 19 }}>
              {headers.map((h) => (
                <th key={h} style={mainThStyle}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageItems.map((item, idx) => {
              srNo += 1;
              const carats = getVal(item, "Weight", "weight", "Carats", "carats");
              const caratsNum = Number(carats) || 0;
              const ret = Number(getVal(item, "ReturnCarats", "returnCarats")) || 0;
              const sp = Number(getVal(item, "SpCarats", "spCarats")) || 0;
              const kept =
                ret > 0
                  ? Math.max(0, Number((caratsNum - ret).toFixed(6)))
                  : sp > 0
                    ? sp
                    : 0;
              const showKept = ret > 0 || kept > 0;
              const description =
                getVal(
                  item,
                  "Description",
                  "description",
                  "ItemName",
                  "itemName",
                  "StockNo",
                  "stockNo",
                  "LotNo",
                  "lotNo"
                ) || "";
              const sizeVal = getVal(item, "Size", "size", "SizeId", "sizeId", "PSize", "pSize", "Sieve", "sieve", "SieveId", "sieveId", "PSieve", "pSieve") || "";
              const pcs = getVal(item, "Qty", "qty", "Pcs", "pcs");
              const rate = getVal(item, "PricePerCarat", "pricePerCarat", "Rate", "rate");
              const amount = getItemAmount(item);
              const cell = {
                border,
                whiteSpace: "nowrap",
                overflow: "hidden",
                padding: "2px 4px",
                height: 17,
                lineHeight: "13px",
                fontSize: 8.5,
                fontFamily: SANS_FONT
              };
              return (
                <tr key={idx} className="mix-memo-dual-item-row" style={{ height: 17 }}>
                  <td style={{ ...cell, textAlign: "center" }}>{srNo}</td>
                  <td style={{ ...cell, textAlign: "center" }}>{description}</td>
                  {showSizeColumn && <td style={{ ...cell, textAlign: "center" }}>{sizeVal}</td>}
                  <td style={{ ...cell, textAlign: "center" }}>
                    {pcs === "" || pcs == null ? "" : pcs}
                  </td>
                  <td style={{ ...cell, textAlign: "right", paddingRight: 6 }}>{fmtCarat(carats)}</td>
                  <td style={{ ...cell, textAlign: "right", paddingRight: 5 }}>{fmtNum(rate, 2)}</td>
                  <td style={{ ...cell, textAlign: "right", paddingRight: 4 }}>{ret > 0 ? fmtCarat(ret) : ""}</td>
                  <td style={{ ...cell, textAlign: "right", paddingRight: 4 }}>{showKept ? fmtCarat(kept) : ""}</td>
                  <td style={{ ...cell, textAlign: "right", paddingRight: 5 }}>{fmtNum(amount, 2)}</td>
                </tr>
              );
            })}

            {Array.from({ length: Math.max(0, PAGE_SIZE - pageItems.length) }).map((_, i) => (
              <tr
                key={`e-${i}`}
                className="mix-memo-dual-empty-row"
                style={{ height: 17, borderLeft: border, borderRight: border }}
              >
                <td style={{ border: "none", borderLeft: border, height: 17, padding: 0 }} />
                <td style={{ border: "none", height: 17, padding: 0 }} />
                {showSizeColumn && <td style={{ border: "none", height: 17, padding: 0 }} />}
                <td style={{ border: "none", height: 17, padding: 0 }} />
                <td style={{ border: "none", height: 17, padding: 0 }} />
                <td style={{ border: "none", height: 17, padding: 0 }} />
                <td style={{ border: "none", height: 17, padding: 0 }} />
                <td style={{ border: "none", height: 17, padding: 0 }} />
                <td style={{ border: "none", borderLeft: border, borderRight: border, height: 17, padding: 0 }} />
              </tr>
            ))}

            {isLastPage && showSizeColumn && (
              <>
                <tr style={{ fontWeight: "bold", height: 20, fontSize: 9, borderTop: "1.5px solid #000" }}>
                  <td
                    colSpan={3}
                    style={{
                      border,
                      borderTop: "1.5px solid #000",
                      textAlign: "center",
                      padding: "2px 6px"
                    }}
                  >
                    Total
                  </td>
                  <td
                    style={{
                      border,
                      borderTop: "1.5px solid #000",
                      textAlign: "center",
                      padding: "2px 4px"
                    }}
                  >
                    {totalPcs}
                  </td>
                  <td
                    style={{
                      border,
                      borderTop: "1.5px solid #000",
                      textAlign: "right",
                      padding: "2px 6px"
                    }}
                  >
                    {fmtCarat(totalCarats)}
                  </td>
                  <td
                    style={{
                      border,
                      borderTop: "1.5px solid #000",
                      textAlign: "right",
                      padding: "2px 5px"
                    }}
                  >
                    {fmtNum(avgRate, 2)}
                  </td>
                  <td style={{ border, borderTop: "1.5px solid #000", padding: "2px 4px" }} />
                  <td style={{ border, borderTop: "1.5px solid #000", padding: "2px 4px" }} />
                  <td
                    style={{
                      border,
                      borderTop: "1.5px solid #000",
                      textAlign: "right",
                      padding: "2px 5px"
                    }}
                  >
                    {fmtNum(subTotal, 2)}
                  </td>
                </tr>
                {showRoundOffInSize && (
                  <>
                    <tr style={{ height: 19 }}>
                      <td colSpan={8} style={{ border: "none", padding: 0 }} />
                      <td style={{ border, padding: "2px 5px", fontSize: 7.5 }}>
                        <div style={{ overflow: "hidden", lineHeight: "14px" }}>
                          <span style={{ float: "left" }}>Round Off</span>
                          <span style={{ float: "right", fontWeight: "bold", fontSize: 9 }}>
                            {fmtNum(roundOffVal, 2)}
                          </span>
                        </div>
                      </td>
                    </tr>
                    <tr style={{ height: 21, fontSize: 9.5, fontWeight: "bold" }}>
                      <td colSpan={8} style={{ border: "none", padding: 0 }} />
                      <td style={{ border, textAlign: "right", padding: "2px 5px" }}>
                        {fmtNum(grandTotal, 2)}
                      </td>
                    </tr>
                  </>
                )}
              </>
            )}

            {isLastPage && !showSizeColumn && (
              <>
                <tr style={{ fontWeight: "bold", height: 20, fontSize: 9, borderTop: "1.5px solid #000" }}>
                  <td
                    colSpan={3}
                    style={{
                      border,
                      borderTop: "1.5px solid #000",
                      textAlign: "center",
                      padding: "2px 6px"
                    }}
                  >
                    Total Carats :
                  </td>
                  <td
                    style={{
                      border,
                      borderTop: "1.5px solid #000",
                      textAlign: "right",
                      padding: "2px 6px"
                    }}
                  >
                    {fmtCarat(totals.wt)}
                  </td>
                  <td
                    colSpan={3}
                    style={{
                      border,
                      borderTop: "1.5px solid #000",
                      textAlign: "right",
                      padding: "2px 8px"
                    }}
                  >
                    {summaryCurrencyLabel}
                  </td>
                  <td
                    style={{
                      border,
                      borderTop: "1.5px solid #000",
                      textAlign: "right",
                      padding: "2px 5px"
                    }}
                  >
                    {fmtNum(subTotal, 2)}
                  </td>
                </tr>
                <tr style={{ height: 19 }}>
                  <td colSpan={7} style={{ border: "none", padding: 0 }} />
                  <td style={{ border, padding: "2px 5px", fontSize: 7.5 }}>
                    <div style={{ overflow: "hidden", lineHeight: "14px" }}>
                      <span style={{ float: "left" }}>Round Off</span>
                      <span style={{ float: "right", fontWeight: "bold", fontSize: 9 }}>{fmtNum(roundOffVal, 2)}</span>
                    </div>
                  </td>
                </tr>
                <tr style={{ height: 21, fontSize: 9.5, fontWeight: "bold" }}>
                  <td colSpan={7} style={{ border: "none", padding: 0 }} />
                  <td
                    style={{
                      border,
                      textAlign: "right",
                      padding: "2px 5px"
                    }}
                  >
                    {fmtNum(grandTotal, 2)}
                  </td>
                </tr>
              </>
            )}
          </tbody>
        </table>

        <table style={{ width: "100%", marginTop: isOffice ? 6 : 6, borderCollapse: "collapse" }}>
          <tbody>
            <tr>
              <td style={{ width: "35%", verticalAlign: "bottom", textAlign: "left", paddingLeft: 14 }}>
                <img src={deltaQr} alt="QR" className="mix-memo-dual-qr" style={{ height: 46, marginRight: 4 }} />
                <img src={deltaInstaQr} alt="Insta QR" className="mix-memo-dual-qr" style={{ height: 46 }} />
              </td>
              <td
                style={{
                  width: "30%",
                  textAlign: "center",
                  color: "#888",
                  fontSize: 7.5,
                  fontFamily: SANS_FONT,
                  verticalAlign: "bottom",
                  paddingBottom: 6
                }}
              >
                {renderCompanyFooter(company.companyFooter)}
              </td>
              <td
                style={{
                  width: "35%",
                  textAlign: "right",
                  fontWeight: "bold",
                  fontSize: 11,
                  verticalAlign: "bottom",
                  paddingBottom: 4,
                  paddingRight: 16,
                  whiteSpace: "nowrap",
                  fontFamily: SANS_FONT
                }}
              >
                <span>Signature</span>
                <span
                  style={{
                    display: "inline-block",
                    width: 125,
                    borderBottom: "1.5px solid #000",
                    marginLeft: 14,
                    verticalAlign: "baseline"
                  }}
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div
      className="mix-memo-dual-root"
      style={{
        fontFamily: SANS_FONT,
        fontSize: 10,
        color: "#000",
        width: "100%",
        maxWidth: 794,
        margin: "0 auto"
      }}
    >
      {pages.map((pageItems, pageIdx) => {
        const isLastPage = pageIdx === pages.length - 1;
        const officeTitle = isCurrentStatus ? "OFFICE COPY - CURRENT STATUS" : "OFFICE COPY";
        const customerTitle = isCurrentStatus
          ? "CUSTOMER COPY - CURRENT STATUS"
          : "CUSTOMER COPY";
        return (
          <div
            key={pageIdx}
            className={`mix-memo-dual-page${isLastPage ? "" : " page-break"}`}
          >
            {renderCopy(officeTitle, pageItems, pageIdx, isLastPage, true)}
            {renderCopy(customerTitle, pageItems, pageIdx, isLastPage, false)}
          </div>
        );
      })}
    </div>
  );
};

export const MixMemoDualSizeFormat = (props) => (
  <MixMemoDualFormat {...props} showSizeColumn />
);

export default MixMemoDualFormat;
