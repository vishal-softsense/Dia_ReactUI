import React from "react";
import { renderCompanyFooter } from "../../helpers/companyFooterLink";
import { fmtCarat, fmtDate, fmtDateSlash, fmtNum, fmtQty, getVal } from "../shared/printUtils";
import deltaQr from "../../assets/images/print/deltaqr.png";
import deltaInstaQr from "../../assets/images/print/delta.png";

const border = "1px solid #A2A1A1";
const thBg = {
  background: "#ccc",
  border,
  padding: "3px 4px",
  textAlign: "center",
  fontWeight: "bold",
  WebkitPrintColorAdjust: "exact",
  printColorAdjust: "exact"
};

const PARCEL_USA_COL_WIDTHS = ["5%", "25%", "8%", "12%", "10%", "10%", "10%", "20%"];

/**
 * Shared paper container + print rules for all Parcel USA Memo formats:
 * - UpAndDownDual (11-row 2-up): A4 portrait (210mm x 297mm)
 * - UpAndDownDual Long (39-row) & USA SinglePage (45-row): Letter portrait
 */
export const ParcelUsaPrintSheet = ({ children, isDual = false }) => (
  <div className={`parcel-usa-print-container${isDual ? " parcel-usa-dual" : " parcel-usa-single"}`}>
    <style>{`
      .parcel-usa-print-container {
        font-family: Verdana, Arial, sans-serif;
        color: #000;
        background: #fff;
        box-sizing: border-box;
      }
      @media screen {
        .parcel-usa-print-container {
          width: ${isDual ? "210mm" : "8.5in"};
          max-width: 100%;
          min-height: ${isDual ? "297mm" : "0"};
          margin: 0 auto 24px;
          padding: ${isDual ? "10mm 9mm" : "7mm 8mm"};
          border: 1px solid #c8c8c8;
          box-shadow: 0 1px 6px rgba(0, 0, 0, 0.12);
        }
        .parcel-usa-print-container.parcel-usa-dual .parcel-usa-page {
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          min-height: 274mm;
          box-sizing: border-box;
        }
        .parcel-usa-print-container .parcel-usa-page + .parcel-usa-page {
          margin-top: 22px;
          padding-top: 16px;
          border-top: 2px dashed #bbb;
        }
      }
      @media print {
        .parcel-usa-print-container {
          width: 100% !important;
          max-width: 100% !important;
          min-height: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          border: none !important;
          box-shadow: none !important;
        }
        .parcel-usa-print-container.parcel-usa-dual {
          zoom: 0.98 !important;
        }
        .parcel-usa-print-container.parcel-usa-dual .parcel-usa-page {
          display: flex !important;
          flex-direction: column !important;
          justify-content: space-between !important;
          height: 274mm !important;
          min-height: 274mm !important;
          max-height: 274mm !important;
          box-sizing: border-box !important;
        }
        .parcel-usa-print-container.parcel-usa-single {
          zoom: 0.89 !important;
        }
        .parcel-usa-print-container .parcel-usa-page {
          margin: 0 !important;
          padding: 0 !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        .parcel-usa-print-container .parcel-usa-page-last {
          page-break-after: avoid !important;
          break-after: avoid !important;
        }
        .parcel-usa-print-container th {
          background-color: #c0c0c0 !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .parcel-usa-print-container .parcel-usa-meta-th {
          background-color: #ccc !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .parcel-usa-print-container .parcel-usa-items thead {
          display: table-row-group !important;
        }
      }
      .parcel-usa-print-container .parcel-usa-items td,
      .parcel-usa-print-container .parcel-usa-items th {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    `}</style>
    {children}
  </div>
);

const ParcelUsaCopy = ({
  data,
  items,
  totals,
  company,
  logoUrl,
  copyTitle,
  startRow,
  padTo,
  showAttendee,
  isLastPage,
  compact = false,
  bottomGap = 0
}) => {
  const plusMinus =
    (Number(getVal(data, "PlusMinusAmount", "plusMinusAmount", "RoundOff", "roundOff")) || 0) *
    (Number(getVal(data, "BaseRate", "baseRate")) || 1);
  const subTotal = Number(totals?.masterAmount ?? totals?.amount) || 0;
  const finalAmount =
    Number(getVal(data, "FinalAmount", "finalAmount")) || subTotal + plusMinus;
  const emptyRows = Math.max(0, padTo - (items?.length || 0));

  const rowHeight = compact ? 17 : 15;
  const headerLogoMaxHeight = compact ? 74 : 76;
  const headerLogoWidth = compact ? 104 : 108;
  const cellPad = compact ? "0px 4px" : "1px 4px";
  const rowFontSize = compact ? 9.5 : 10;
  const formattedDate = compact
    ? fmtDate(getVal(data, "TrnDate", "trnDate"))
    : fmtDateSlash(getVal(data, "TrnDate", "trnDate"));

  return (
    <div
      className="parcel-usa-copy"
      style={{
        fontFamily: "Verdana, Arial, sans-serif",
        color: "#000",
        fontSize: compact ? 10.5 : 11.5,
        marginBottom: bottomGap
      }}
    >
      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 6 }}>
        <tbody>
          <tr>
            <td style={{ width: "14%", verticalAlign: "top", paddingRight: 4, textAlign: compact ? "center" : "left" }}>
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt="Logo"
                  style={{ width: headerLogoWidth, maxHeight: headerLogoMaxHeight, objectFit: "contain" }}
                />
              ) : null}
            </td>
            <td
              style={{
                width: "44%",
                verticalAlign: "top",
                fontSize: compact ? 10 : 11.5,
                letterSpacing: compact ? 0 : 0.7,
                lineHeight: compact ? 1.3 : 1.35,
                paddingLeft: 4
              }}
            >
              <div style={{ fontWeight: "bold", fontSize: compact ? 12.5 : 13.5 }}>
                {company?.companyName}
              </div>
              <div>{company?.companyAddress}</div>
              <div>{company?.companyAddress1}</div>
              <div>{company?.companyAddress2}</div>
              <div>{company?.companyPhone}</div>
              <div>{company?.companyEmail}</div>
            </td>
            <td style={{ width: "42%", verticalAlign: "top", textAlign: "right" }}>
              <div
                style={{
                  fontWeight: "bold",
                  fontSize: compact ? 19 : 21,
                  fontFamily: "Verdana, Arial, sans-serif",
                  marginTop: compact ? 0 : 6,
                  marginBottom: 3,
                  lineHeight: 1.15
                }}
              >
                {copyTitle}
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th className="parcel-usa-meta-th" style={{ ...thBg, width: "50%", fontSize: compact ? 10.5 : 11 }}>
                      Date
                    </th>
                    <th className="parcel-usa-meta-th" style={{ ...thBg, width: "50%", fontSize: compact ? 10.5 : 11 }}>
                      Memo #
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={{ border, padding: "3px 4px", textAlign: "center", fontSize: compact ? 10.5 : 11.5 }}>
                      {formattedDate}
                    </td>
                    <td style={{ border, padding: "3px 4px", textAlign: "center", fontSize: compact ? 10.5 : 11.5 }}>
                      {getVal(data, "InvNo", "invNo")}
                    </td>
                  </tr>
                </tbody>
              </table>
            </td>
          </tr>
        </tbody>
      </table>

      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 6 }}>
        <tbody>
          <tr>
            <td style={{ width: compact ? "48%" : "50%", verticalAlign: "top", paddingRight: compact ? 0 : 10 }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th
                      className="parcel-usa-meta-th"
                      style={{
                        ...thBg,
                        background: "#c0c0c0",
                        textAlign: compact ? "center" : "left",
                        padding: compact ? "3px 6px" : "3px 8px",
                        fontSize: compact ? 11 : 12
                      }}
                    >
                      Memo To
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td
                      style={{
                        border,
                        padding: compact ? "5px 7px" : "6px 8px",
                        fontSize: 11,
                        lineHeight: 1.3,
                        minHeight: compact ? 52 : undefined
                      }}
                    >
                      <div style={{ fontWeight: "bold", fontSize: compact ? 11.5 : 12.5, letterSpacing: 0.3 }}>
                        {getVal(data, "PartyName", "partyName")}
                      </div>
                      <div style={{ fontSize: 9.5 }}>{getVal(data, "AddressLine1", "addressLine1")}</div>
                      <div style={{ fontSize: 9.5 }}>{getVal(data, "AddressLine2", "addressLine2")}</div>
                      <div style={{ fontSize: 9.5 }}>{getVal(data, "AddressLine3", "addressLine3")}</div>
                    </td>
                  </tr>
                </tbody>
              </table>
              {showAttendee && (
                <table style={{ width: "100%", borderCollapse: "collapse", marginTop: compact ? 4 : 6 }}>
                  <tbody>
                    <tr>
                      <th
                        className="parcel-usa-meta-th"
                        style={{
                          width: "50%",
                          border: "2px solid #A2A1A1",
                          background: "#ccc",
                          padding: compact ? "2px 4px" : "3px 4px",
                          textAlign: "center",
                          fontSize: compact ? 10 : 11
                        }}
                      >
                        Attendee
                      </th>
                      <td
                        style={{
                          width: "50%",
                          border: "2px solid #A2A1A1",
                          padding: compact ? "2px 4px" : "3px 4px",
                          textAlign: "center",
                          fontSize: compact ? 10 : 11
                        }}
                      >
                        {getVal(data, "Attendee", "attendee")}
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}
            </td>
            {compact ? <td style={{ width: "10%" }} /> : null}
            <td style={{ width: compact ? "42%" : "50%", verticalAlign: "top", paddingLeft: compact ? 0 : 10 }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th className="parcel-usa-meta-th" style={{ ...thBg, width: "50%", fontSize: compact ? 10.5 : 11 }}>
                      Ship Via
                    </th>
                    <th className="parcel-usa-meta-th" style={{ ...thBg, width: "50%", fontSize: compact ? 10.5 : 11 }}>
                      Tracking No
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ height: compact ? 20 : undefined }}>
                    <td style={{ border, padding: compact ? "2px 4px" : "4px", textAlign: "center", fontSize: compact ? 10 : 11.5 }}>
                      {getVal(data, "ShipVia", "shipVia")}
                    </td>
                    <td style={{ border, padding: compact ? "2px 4px" : "4px", textAlign: "center", fontSize: compact ? 10 : 11.5 }}>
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
        className="parcel-usa-items"
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: rowFontSize,
          tableLayout: "fixed",
          fontFamily: "Verdana, Arial, sans-serif"
        }}
      >
        <colgroup>
          {PARCEL_USA_COL_WIDTHS.map((w, idx) => (
            <col key={idx} style={{ width: w }} />
          ))}
        </colgroup>
        <thead>
          <tr style={{ background: "#c0c0c0", height: compact ? 19 : 20 }}>
            {[
              "Sr No",
              "DESCRIPTION",
              "Pcs",
              "Carat / Qty.",
              "Price / Carat",
              "Return Cts",
              "Kept Cts",
              "Amount US $"
            ].map((h) => (
              <th
                key={h}
                style={{
                  border: "1px solid #999",
                  padding: "2px 3px",
                  textAlign: "center",
                  fontSize: compact ? 9 : 9.5,
                  fontWeight: "bold",
                  background: "#c0c0c0"
                }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(items || []).map((item, idx) => {
            const caratsVal = getVal(item, "Carats", "carats", "Weight", "weight");
            const caratsNum = Number(caratsVal) || 0;
            const retCts = Number(getVal(item, "ReturnCarats", "returnCarats")) || 0;
            const spCts = Number(getVal(item, "SpCarats", "spCarats")) || 0;
            const keptCts =
              retCts > 0
                ? Math.max(0, Number((caratsNum - retCts).toFixed(6)))
                : spCts > 0
                  ? spCts
                  : 0;
            const showKeptCts = retCts > 0 || keptCts > 0;
            const amtVal = getVal(item, "MasterCurrencyAmount", "masterCurrencyAmount", "Amount", "amount");
            return (
              <tr key={idx} style={{ fontSize: rowFontSize, height: rowHeight }}>
                <td style={{ border: "1px solid #999", padding: cellPad, textAlign: "center", height: rowHeight, lineHeight: `${rowHeight}px` }}>
                  {startRow + idx}
                </td>
                <td style={{ border: "1px solid #999", padding: cellPad, textAlign: compact ? "center" : "left", height: rowHeight, lineHeight: `${rowHeight}px` }}>
                  {getVal(item, "Description", "description", "ItemName", "itemName")}
                </td>
                <td style={{ border: "1px solid #999", padding: cellPad, textAlign: "center", height: rowHeight, lineHeight: `${rowHeight}px` }}>
                  {fmtQty(getVal(item, "Pcs", "pcs", "Qty", "qty"))}
                </td>
                <td style={{ border: "1px solid #999", padding: cellPad, textAlign: "right", height: rowHeight, lineHeight: `${rowHeight}px` }}>
                  {fmtCarat(caratsVal)}
                </td>
                <td style={{ border: "1px solid #999", padding: cellPad, textAlign: "right", height: rowHeight, lineHeight: `${rowHeight}px` }}>
                  {fmtNum(getVal(item, "Rate", "rate", "PricePerCarat", "pricePerCarat"), 2)}
                </td>
                <td style={{ border: "1px solid #999", padding: cellPad, textAlign: "right", height: rowHeight, lineHeight: `${rowHeight}px` }}>
                  {retCts > 0 ? fmtCarat(retCts) : ""}
                </td>
                <td style={{ border: "1px solid #999", padding: cellPad, textAlign: "right", height: rowHeight, lineHeight: `${rowHeight}px` }}>
                  {showKeptCts ? fmtCarat(keptCts) : ""}
                </td>
                <td style={{ border: "1px solid #999", padding: cellPad, textAlign: "right", height: rowHeight, lineHeight: `${rowHeight}px` }}>
                  {fmtNum(amtVal, 2)}
                </td>
              </tr>
            );
          })}
          {Array.from({ length: emptyRows }).map((_, idx) => (
            <tr key={`empty-${idx}`} style={{ height: rowHeight }}>
              {Array.from({ length: 8 }).map((__, c) => (
                <td
                  key={c}
                  style={{
                    height: rowHeight,
                    lineHeight: `${rowHeight}px`,
                    padding: 0,
                    fontSize: rowFontSize,
                    borderTop: "none",
                    borderBottom: "none",
                    borderLeft: c === 0 || c === 7 ? "1px solid #999" : "none",
                    borderRight: c === 7 ? "1px solid #999" : "none"
                  }}
                >
                  &nbsp;
                </td>
              ))}
            </tr>
          ))}
          {isLastPage && (
            <>
              <tr style={{ fontWeight: "bold", fontSize: compact ? 10 : 10.5, height: compact ? 20 : 21 }}>
                <td colSpan="3" style={{ border: "1px solid #999", textAlign: "left", paddingLeft: 18 }}>
                  Total Carats :
                </td>
                <td style={{ border: "1px solid #999", textAlign: compact ? "right" : "center", padding: cellPad }}>
                  {fmtCarat(totals?.wt)}
                </td>
                <td colSpan="3" style={{ border: "1px solid #999", textAlign: "right", paddingRight: 12 }}>
                  US $ :
                </td>
                <td style={{ border: "1px solid #999", textAlign: "right", padding: cellPad }}>
                  {fmtNum(subTotal, 2)}
                </td>
              </tr>
              <tr style={{ height: compact ? 19 : 21, fontSize: compact ? 9.5 : 10.5 }}>
                <td colSpan="7" style={{ border: "none" }} />
                <td style={{ border: "1px solid #999", padding: "2px 4px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>{compact ? "Round Off" : "+/- Amt"}</span>
                    <span style={{ fontWeight: "bold" }}>{fmtNum(plusMinus, 2)}</span>
                  </div>
                </td>
              </tr>
              <tr style={{ fontWeight: "bold", fontSize: compact ? 10 : 10.5, height: compact ? 20 : 21 }}>
                <td colSpan="7" style={{ border: "none" }} />
                <td style={{ border: "1px solid #999", textAlign: "right", padding: "2px 4px" }}>
                  {fmtNum(finalAmount, 2)}
                </td>
              </tr>
            </>
          )}
        </tbody>
      </table>

      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 10 }}>
        <tbody>
          <tr>
            <td style={{ width: "35%", verticalAlign: "bottom", textAlign: "left" }}>
              <img src={deltaQr} alt="QR" style={{ height: compact ? 46 : 44, marginRight: 5 }} />
              <img src={deltaInstaQr} alt="Insta QR" style={{ height: compact ? 46 : 44 }} />
            </td>
            <td style={{ width: "30%", verticalAlign: "middle", textAlign: "center", color: "#777", fontSize: 9 }}>
              {renderCompanyFooter(company?.companyFooter || "Powered by SoftOnCloud")}
            </td>
            <td
              style={{
                width: "35%",
                verticalAlign: "middle",
                textAlign: "right",
                fontWeight: "bold",
                fontSize: compact ? 12 : 13.5,
                whiteSpace: "nowrap"
              }}
            >
              Signature &nbsp;&nbsp;&nbsp; ______________________
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};

export default ParcelUsaCopy;
