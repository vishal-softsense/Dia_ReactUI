import React from "react";
import {
  fmtCarat,
  fmtDateMMM,
  fmtNum,
  getPrintExtraCurrencyTotals,
  getVal,
  paginateVariable,
  resolveTransactionPrintTotals
} from "../shared/printUtils";

const VERDANA_FONT = "Verdana, Tahoma, Arial, sans-serif";
const VALUE_SANS_FONT = 'Tahoma, "Segoe UI", Arial, sans-serif';
const borderColor = "#444";
const border = `1px solid ${borderColor}`;
const th = {
  background: "#cccccc",
  border,
  padding: "4px 4px",
  textAlign: "center",
  fontWeight: "bold",
  fontFamily: VERDANA_FONT,
  fontSize: 9,
  lineHeight: 1.2
};
const td = {
  border,
  padding: "3px 4px",
  textAlign: "center",
  height: 23,
  fontFamily: VALUE_SANS_FONT,
  fontSize: 9,
  verticalAlign: "middle"
};
const itemTh = {
  background: "#cccccc",
  border,
  padding: "4px 4px",
  textAlign: "center",
  fontWeight: "bold",
  fontFamily: VERDANA_FONT,
  fontSize: 9,
  lineHeight: 1.2
};
const itemTd = {
  border,
  padding: "3px 6px",
  textAlign: "center",
  height: 21,
  fontFamily: VERDANA_FONT,
  fontSize: 9,
  verticalAlign: "middle"
};

const cleanDisplayText = (val) => {
  if (val === null || val === undefined) return "";
  const text = String(val).trim();
  return text.toLowerCase() === "null" ? "" : text;
};

const ParcelSaleUsaFormat = ({ data, items, totals, company, logoUrl, heading = "INVOICE" }) => {
  const pages = paginateVariable(items, { single: 23, first: 34, middle: 34, last: 23 });
  const {
    effectiveCurrency,
    amountHeader,
    summaryCurrencyLabel,
    isUsd,
    getItemAmount,
    subTotal,
    roundOffVal,
    grandTotal
  } = resolveTransactionPrintTotals(data, items, company);
  const displayAmountHeader = isUsd ? "Amount US $" : amountHeader;
  const totalCarat = Number(totals?.wt) || 0;
  const avgPrice = totalCarat > 0 ? subTotal / totalCarat : 0;
  const rawFinal = Number(getVal(data, "FinalAmount", "finalAmount")) || 0;
  const hasPlusMinusField = getVal(data, "PlusMinusAmount", "plusMinusAmount") !== "";
  const finalAmount =
    rawFinal > 0 && !(isUsd && rawFinal > (subTotal + roundOffVal) * 5)
      ? rawFinal
      : grandTotal;
  const plusMinusDisplay = hasPlusMinusField
    ? roundOffVal
    : roundOffVal !== 0
      ? roundOffVal
      : finalAmount - subTotal;
  const extraCurrencyTotals = getPrintExtraCurrencyTotals({
    data,
    items,
    company,
    finalTotal: finalAmount,
    isUsd,
    currentCurrency: effectiveCurrency
  });
  const feesNote = cleanDisplayText(getVal(data, "InvFeesDescription", "invFeesDescription"));

  const renderHeader = () => (
    <>
      <table style={{ width: "100%", marginBottom: 10, borderCollapse: "collapse" }}>
        <tbody>
          <tr>
            <td style={{ width: "55%", verticalAlign: "top", padding: 0 }}>
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt="Logo"
                  style={{ width: 100, maxWidth: "100%", height: "auto", maxHeight: 86, objectFit: "contain", display: "block" }}
                />
              ) : null}
              <div
                style={{
                  fontFamily: VERDANA_FONT,
                  marginTop: 5,
                  fontSize: 9.5,
                  fontWeight: "bold",
                  lineHeight: 1.4,
                  color: "#111"
                }}
              >
                <div style={{ fontSize: 11 }}>{company.companyName}</div>
                <div>{company.companyAddress}</div>
                <div>{company.companyAddress1}</div>
                <div>{company.companyAddress2}</div>
                <div style={{ marginTop: 1 }}>Phone : {company.companyPhone}</div>
                <div>E-Mail : {company.companyEmail}</div>
              </div>
            </td>
            <td style={{ width: "45%", verticalAlign: "top", textAlign: "right", padding: 0 }}>
              <div
                style={{
                  fontFamily: VERDANA_FONT,
                  fontWeight: "bold",
                  fontSize: 20,
                  marginBottom: 5,
                  whiteSpace: "nowrap",
                  letterSpacing: 0.3
                }}
              >
                {heading}
              </div>
              <table style={{ width: 300, borderCollapse: "collapse", fontSize: 11, marginLeft: "auto", marginTop: 2 }}>
                <tbody>
                  {[
                    ["Date", fmtDateMMM(getVal(data, "TrnDate", "trnDate"))],
                    ["Invoice #", getVal(data, "InvNo", "invNo")],
                    ["Printed on", fmtDateMMM(getVal(data, "RoundDate", "roundDate") || new Date())]
                  ].map(([k, v]) => (
                    <tr key={k}>
                      <td style={{ border, width: "52%", padding: "5px 8px", fontWeight: "bold", textAlign: "center", fontFamily: VERDANA_FONT }}>
                        {k}
                      </td>
                      <td style={{ border, width: "48%", padding: "5px 8px", textAlign: "center", fontFamily: VALUE_SANS_FONT }}>
                        {v}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </td>
          </tr>
        </tbody>
      </table>
      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 10 }}>
        <tbody>
          <tr>
            {["Bill To", "Ship To"].map((label, i) => (
              <React.Fragment key={label}>
                {i === 1 && <td style={{ width: "12%" }} />}
                <td style={{ width: "44%", border, verticalAlign: "top", padding: 0 }}>
                  <div
                    style={{
                      fontSize: 11,
                      background: "#cccccc",
                      borderBottom: border,
                      textAlign: "center",
                      fontWeight: "bold",
                      padding: "4px 6px",
                      fontFamily: VERDANA_FONT
                    }}
                  >
                    {label}
                  </div>
                  <div style={{ padding: "8px 8px 10px 8px", minHeight: 76, fontFamily: VERDANA_FONT }}>
                    <div style={{ fontSize: 12, fontWeight: "bold", padding: "3px 0 6px 0" }}>
                      {getVal(data, "PartyName", "partyName")}
                    </div>
                    <div style={{ fontSize: 9.5, lineHeight: 1.45 }}>{getVal(data, "AddressLine1", "addressLine1")}</div>
                    <div style={{ fontSize: 9.5, lineHeight: 1.45 }}>{getVal(data, "AddressLine2", "addressLine2")}</div>
                    <div style={{ fontSize: 9.5, lineHeight: 1.45 }}>{getVal(data, "AddressLine3", "addressLine3")}</div>
                  </div>
                </td>
              </React.Fragment>
            ))}
          </tr>
        </tbody>
      </table>
      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 8, fontSize: 9, tableLayout: "fixed" }}>
        <thead>
          <tr>
            {[
              ["Sales Person", "18%"],
              ["Terms", "10%"],
              ["Due Date", "22%"],
              ["Ship Via", "14%"],
              ["Ship Date", "16%"],
              ["Tracking No", "20%"]
            ].map(([h, w]) => (
              <th key={h} style={{ ...th, width: w }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr style={{ height: 23 }}>
            <td style={td}>{cleanDisplayText(getVal(data, "SalesPersons"))}</td>
            <td style={td}>{cleanDisplayText(getVal(data, "DueDays"))}</td>
            <td style={td}>{fmtDateMMM(getVal(data, "DueDate"))}</td>
            <td style={td}>{cleanDisplayText(getVal(data, "ShipVia"))}</td>
            <td style={td}></td>
            <td style={td}>{cleanDisplayText(getVal(data, "Tracking"))}</td>
          </tr>
        </tbody>
      </table>
    </>
  );

  return (
    <div
      className="ps-usa-root"
      style={{
        fontFamily: VERDANA_FONT,
        fontSize: 10.5,
        color: "#000",
        width: "100%",
        maxWidth: 794,
        margin: "0 auto"
      }}
    >
      <style>{`
        .ps-usa-root table,
        .ps-usa-root th,
        .ps-usa-root td {
          box-sizing: border-box;
        }
        .ps-usa-sheet {
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
        }
        .ps-usa-items {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
          font-size: 9px;
        }
        @media print {
          .ps-usa-root {
            zoom: 1 !important;
            max-width: 100% !important;
            width: 100% !important;
            margin: 0 !important;
          }
          .ps-usa-sheet {
            min-height: auto !important;
            height: auto !important;
            padding-top: 0 !important;
          }
          .ps-usa-root th {
            background-color: #cccccc !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>
      {pages.map((pageItems, pageIdx) => {
        const isLastPage = pageIdx === pages.length - 1;
        let srNo = (items || []).indexOf(pageItems[0]) + 1 || 1;
        return (
          <div key={pageIdx} className={`ps-usa-sheet${isLastPage ? "" : " page-break"}`} style={{ paddingTop: 4 }}>
            {renderHeader()}
            <table className="ps-usa-items">
              <thead>
                <tr style={{ height: 24 }}>
                  {[
                    ["Sr No", "6%"],
                    ["Memo No", "11%"],
                    ["ItemName", "33%"],
                    ["PCS", "9%"],
                    ["Carats/Qty", "13%"],
                    ["Price/Carat", "14%"],
                    [displayAmountHeader, "14%"]
                  ].map(([h, w]) => (
                    <th key={h} style={{ ...itemTh, width: w }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((item, idx) => {
                  const pcs = Number(getVal(item, "Pcs", "pcs")) || 0;
                  return (
                    <tr key={idx}>
                      <td style={itemTd}>{srNo++}</td>
                      <td style={itemTd}>{cleanDisplayText(getVal(item, "MemoNo", "memoNo"))}</td>
                      <td style={itemTd}>{getVal(item, "ItemName", "itemName")}</td>
                      <td style={itemTd}>{pcs === 0 ? "-" : pcs}</td>
                      <td style={{ ...itemTd, textAlign: "right" }}>{fmtCarat(getVal(item, "Carats", "carats", "Weight", "weight"))}</td>
                      <td style={{ ...itemTd, textAlign: "right" }}>{fmtNum(getVal(item, "Rate", "rate", "PricePerCarat", "pricePerCarat"), 2)}</td>
                      <td style={{ ...itemTd, textAlign: "right" }}>{fmtNum(getItemAmount(item), 2)}</td>
                    </tr>
                  );
                })}
                {isLastPage && (
                  <>
                    <tr>
                      <td
                        colSpan={5}
                        style={{
                          ...itemTd,
                          fontWeight: "bold",
                          textAlign: "left",
                          padding: "4px 8px",
                          borderRight: "none"
                        }}
                      >
                        Total: {fmtCarat(totals.wt)} Carats ; Avg {fmtNum(avgPrice, 2)}/carats
                      </td>
                      <td
                        style={{
                          ...itemTd,
                          fontWeight: "bold",
                          textAlign: "right",
                          paddingRight: 10,
                          fontSize: 9,
                          borderLeft: "none"
                        }}
                      >
                        {summaryCurrencyLabel}
                      </td>
                      <td style={{ ...itemTd, fontWeight: "bold", textAlign: "right", fontSize: 12.5, padding: "4px 6px" }}>
                        {fmtNum(subTotal, 2)}
                      </td>
                    </tr>
                    <tr>
                      <td
                        colSpan={6}
                        rowSpan={2}
                        style={{
                          border,
                          color: "red",
                          fontWeight: "bold",
                          fontSize: 9,
                          textAlign: "left",
                          verticalAlign: "middle",
                          padding: "8px 8px",
                          fontFamily: VERDANA_FONT
                        }}
                      >
                        {feesNote}
                      </td>
                      <td style={{ ...itemTd, padding: "4px 6px" }}>
                        <span style={{ float: "left", fontSize: 7.5, fontWeight: "bold" }}>+/- Amt</span>
                        <span style={{ float: "right", fontSize: 10, fontWeight: "bold" }}>{fmtNum(plusMinusDisplay, 2)}</span>
                      </td>
                    </tr>
                    <tr>
                      <td style={{ ...itemTd, fontWeight: "bold", fontSize: 12, textAlign: "right", padding: "4px 6px" }}>
                        {fmtNum(finalAmount, 2)}
                      </td>
                    </tr>
                    {extraCurrencyTotals.map((ex) => (
                      <tr key={ex.symbol}>
                        <td colSpan={6} style={{ ...itemTd, fontWeight: "bold", fontSize: 10, textAlign: "right", padding: "4px 6px" }}>
                          {`TOTAL ${ex.symbol}`}
                        </td>
                        <td style={{ ...itemTd, fontWeight: "bold", fontSize: 11.5, textAlign: "right", padding: "4px 6px" }}>
                          {fmtNum(ex.amount, 2)}
                        </td>
                      </tr>
                    ))}
                  </>
                )}
              </tbody>
            </table>
            {isLastPage && (
              <table style={{ width: "100%", marginTop: 34, borderCollapse: "collapse", fontFamily: VERDANA_FONT }}>
                <tbody>
                  <tr>
                    <td style={{ width: "62%", verticalAlign: "top", padding: 0 }}>
                      <table style={{ fontSize: 10, lineHeight: 1.55, borderCollapse: "collapse" }}>
                        <tbody>
                          <tr>
                            <td colSpan={2} style={{ fontWeight: "bold", fontSize: 11.5, paddingBottom: 10 }}>
                              Payment Instruction:
                            </td>
                          </tr>
                          <tr>
                            <td style={{ width: 170, fontWeight: "bold", whiteSpace: "nowrap" }}>Bank Name :</td>
                            <td style={{ paddingLeft: 40, fontFamily: VALUE_SANS_FONT }}>{getVal(data, "bnm", "BankName")}</td>
                          </tr>
                          <tr>
                            <td style={{ fontWeight: "bold", whiteSpace: "nowrap" }}>Account No :</td>
                            <td style={{ paddingLeft: 40, fontFamily: VALUE_SANS_FONT }}>{getVal(data, "BankAccNo")}</td>
                          </tr>
                          <tr>
                            <td style={{ fontWeight: "bold", whiteSpace: "nowrap" }}>ABA Routing Number :</td>
                            <td style={{ paddingLeft: 40, fontFamily: VALUE_SANS_FONT }}>{getVal(data, "ABARoutingNumber", "abaRoutingNumber")}</td>
                          </tr>
                          <tr>
                            <td style={{ fontWeight: "bold", whiteSpace: "nowrap" }}>Swift Code :</td>
                            <td style={{ paddingLeft: 40, fontFamily: VALUE_SANS_FONT }}>{getVal(data, "SwiftCode")}</td>
                          </tr>
                          <tr>
                            <td style={{ fontWeight: "bold", whiteSpace: "nowrap" }}>ZELLE Id :</td>
                            <td style={{ paddingLeft: 40, fontFamily: VALUE_SANS_FONT }}>{getVal(data, "ZelleID")}</td>
                          </tr>
                        </tbody>
                      </table>
                    </td>
                    <td style={{ width: "38%", textAlign: "right", verticalAlign: "bottom", padding: "0 0 6px 0" }}>
                      <div style={{ marginTop: 50, fontWeight: "bold", whiteSpace: "nowrap" }}>
                        <span style={{ fontSize: 11.5, fontFamily: VERDANA_FONT }}>Signature</span>
                        <span
                          style={{
                            display: "inline-block",
                            borderBottom: "1.5px solid #000",
                            width: 180,
                            marginLeft: 14,
                            verticalAlign: "baseline"
                          }}
                        />
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            )}
            <div style={{ textAlign: "right", fontSize: 10.5, marginTop: 8, fontFamily: VALUE_SANS_FONT }}>
              {pageIdx + 1} / {pages.length}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default ParcelSaleUsaFormat;
