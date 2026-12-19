import React from "react";
import { renderCompanyFooter } from "../../helpers/companyFooterLink";
import {
  FALLBACK_MEMO_CONDITIONS,
  fmtCarat,
  fmtDateSlash,
  fmtNum,
  fmtQty,
  getPrintExtraCurrencyTotals,
  getVal,
  paginateVariable,
  resolveTransactionPrintTotals
} from "../shared/printUtils";

const th = { background: "#BFBFBF", border: "1px solid #000", padding: "4px 2px", textAlign: "center", whiteSpace: "nowrap" };
const td = { border: "1px solid #000", padding: "1px 4px", textAlign: "center", height: 22, lineHeight: 1.25 };
const addressBox = { border: "1px solid #000", borderRadius: 12, padding: "6px 12px 8px 10px", height: 116, boxSizing: "border-box" };
const COL_W_WITH_JEW = ["5%", "8%", "13.5%", "4.5%", "6%", "8.5%", "7%", "21.5%", "12%", "14%"];
const COL_W_NO_JEW = ["5%", "8%", "15%", "5%", "8%", "31%", "13%", "15%"];

const isJewelleryRow = (item) => {
  const st = String(getVal(item, "StockType", "stockType") || "").trim().toLowerCase();
  if (st) return st === "jewellery" || st === "jewelry" || st === "jew";
  return (Number(getVal(item, "GrossWeight", "grossWeight")) || 0) > 0
    || (Number(getVal(item, "TotalDiamondCarat", "totalDiamondCarat")) || 0) > 0;
};

const fmtJewOnlyWt = (item, ...keys) => {
  if (!isJewelleryRow(item)) return "-";
  const v = getVal(item, ...keys);
  if (v === "" || v === null || v === undefined) return "-";
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? fmtCarat(n) : "-";
};

const ParcelSaleUsaFormat2 = ({ data, items, totals, company, logoUrl, showJewelleryWeights = false, heading = "INVOICE" }) => {
  const showJewCols = Boolean(showJewelleryWeights) && (items || []).some(isJewelleryRow);
  const colW = showJewCols ? COL_W_WITH_JEW : COL_W_NO_JEW;
  const pages = paginateVariable(items, { single: 17, first: 21, middle: 21, last: 15 });
  const {
    effectiveCurrency,
    amountHeader,
    isUsd,
    getItemAmount,
    subTotal,
    chargesVal,
    discountVal,
    grandTotal
  } = resolveTransactionPrintTotals(data, items, company);
  const totalCarat = Number(totals?.wt) || 0;
  const avgPrice = totalCarat > 0 ? subTotal / totalCarat : 0;
  const rawFinal = Number(getVal(data, "FinalAmount", "finalAmount")) || 0;
  const finalTotal =
    rawFinal > 0 && !(isUsd && rawFinal > (subTotal + chargesVal - discountVal) * 5)
      ? rawFinal
      : grandTotal;
  const extraCurrencyTotals = getPrintExtraCurrencyTotals({
    data,
    items,
    company,
    finalTotal,
    isUsd,
    currentCurrency: effectiveCurrency
  });
  const conditions = company.saleConditions || FALLBACK_MEMO_CONDITIONS;
  const information = company.information || "";

  return (
    <div className="parcel-sale-usa2-root" style={{ fontFamily: "Verdana, Arial, sans-serif", fontSize: 13, color: "#000" }}>
      {pages.map((pageItems, pageIdx) => {
        const isLastPage = pageIdx === pages.length - 1;
        const itemsPerPage = pages.length === 1 ? 17 : pageIdx === 0 ? 21 : isLastPage ? 15 : 21;
        let srNo = pages.slice(0, pageIdx).reduce((sum, p) => sum + p.length, 0) + 1;
        return (
          <div
            key={pageIdx}
            className={`parcel-sale-usa2-page${isLastPage ? "" : " page-break"}${pageIdx > 0 ? " mix-sale-print-page-next" : ""}`}
            style={{ display: "flex", flexDirection: "column" }}
          >
            <table style={{ width: "100%", marginBottom: 6 }}>
              <tbody>
                <tr>
                  <td style={{ width: "13%", verticalAlign: "top", paddingRight: 8 }}>
                    {logoUrl ? (
                      <img
                        src={logoUrl}
                        alt="Logo"
                        style={{ width: 86, maxWidth: "100%", height: "auto", objectFit: "contain", display: "block" }}
                      />
                    ) : null}
                  </td>
                  <td style={{ width: "55%", verticalAlign: "top", fontSize: 12 }}>
                    <div style={{ fontWeight: "bold", fontSize: 14 }}>{company.companyName}</div>
                    <div style={{ marginTop: 2 }}>{company.companyAddress}</div>
                    <div>{company.companyAddress1}</div>
                    <div>{company.companyAddress2}</div>
                    <div style={{ marginTop: 3 }}><b>Tel:</b>&nbsp;&nbsp;{company.companyPhone}</div>
                    <div style={{ marginTop: 2 }}><b>Email:</b>&nbsp;&nbsp;{company.companyEmail}</div>
                  </td>
                  <td style={{ width: "32%", verticalAlign: "top" }}>
                    <div style={{ fontWeight: "bold", fontSize: 24, paddingTop: 2, whiteSpace: "nowrap" }}>{heading}</div>
                    <table style={{ width: "100%", fontSize: 13, marginTop: 6 }}>
                      <tbody>
                        <tr><td style={{ width: "40%" }}><b>Date :</b></td><td>{fmtDateSlash(getVal(data, "TrnDate", "trnDate"))}</td></tr>
                        <tr><td style={{ padding: "3px 0" }}><b>Memo # :</b></td><td>{getVal(data, "InvNo", "invNo")}</td></tr>
                        <tr><td><b>Printed On :</b></td><td>{fmtDateSlash(getVal(data, "RoundDate", "roundDate") || new Date())}</td></tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              </tbody>
            </table>
            <table style={{ width: "100%", marginTop: 6 }}>
              <tbody>
                <tr>
                  {["Consigned To:", "Ship To:"].map((legend, i) => (
                    <td key={legend} style={{ width: "50%", paddingRight: i === 0 ? 20 : 0, paddingLeft: i === 1 ? 20 : 0 }}>
                      <fieldset className="parcel-sale-usa2-address-box" style={addressBox}>
                        <legend style={{ float: "none", width: "auto", lineHeight: 1.2, fontWeight: "bold", fontSize: 13, padding: "0 10px", marginLeft: 10, marginBottom: 2, background: "#fff", border: "none" }}>{legend}</legend>
                        <div style={{ fontSize: 13, lineHeight: 1.3 }}>{getVal(data, "PartyName", "partyName")}</div>
                        <div style={{ fontSize: 11, lineHeight: 1.3 }}>{getVal(data, "AddressLine1", "addressLine1")}</div>
                        <div style={{ fontSize: 11, lineHeight: 1.3 }}>{getVal(data, "AddressLine2", "addressLine2")}</div>
                        <div style={{ fontSize: 11, lineHeight: 1.3 }}>{getVal(data, "AddressLine3", "addressLine3")}</div>
                      </fieldset>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
            <div className="parcel-sale-usa2-info" style={{ fontSize: 10.5, textAlign: "justify", margin: "7px 0", lineHeight: 1.3, fontFamily: "Segoe UI" }}>{information}</div>
            <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 6, fontSize: 11 }}>
              <thead>
                <tr>{["CONTACT", "SALES PERSON", "CUST ORDER #", "SHIP VIA", "TRACKING #"].map((h) => <th key={h} style={th}>{h}</th>)}</tr>
              </thead>
              <tbody>
                <tr>
                  <td style={td}></td>
                  <td style={td}>{getVal(data, "SalesPersons")}</td>
                  <td style={td}></td>
                  <td style={td}>{getVal(data, "ShipVia")}</td>
                  <td style={td}>{getVal(data, "Tracking")}</td>
                </tr>
              </tbody>
            </table>
            <table className="parcel-sale-usa2-items" style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
              <thead>
                <tr style={{ fontSize: showJewCols ? 10.5 : 11 }}>
                  {(showJewCols
                    ? ["Sr No", "MemoNo", "Stock #", "QTY", "WT.", "Gross Wt", "Dia. Ct", "DESCRIPTION", "Price/Carat", amountHeader]
                    : ["Sr No", "MemoNo", "Stock #", "QTY", "WT.", "DESCRIPTION", "Price/Carat", amountHeader]
                  ).map((h, idx) => (
                    <th key={h} style={{ ...th, width: colW[idx] }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((item, idx) => (
                  <tr key={idx} className="parcel-sale-usa2-item-row" style={{ fontSize: 10.5 }}>
                    <td style={{ ...td, width: colW[0] }}>{srNo++}</td>
                    <td style={{ ...td, width: colW[1], whiteSpace: "nowrap" }}>{getVal(item, "MemoNo", "memoNo")}</td>
                    <td style={{ ...td, width: colW[2], whiteSpace: "nowrap" }}>{getVal(item, "Lotno", "lotNo", "lotno")}</td>
                    <td style={{ ...td, width: colW[3] }}>{fmtQty(getVal(item, "Pcs", "pcs"))}</td>
                    <td style={{ ...td, width: colW[4], textAlign: "right" }}>{fmtCarat(getVal(item, "Carats", "carats", "Weight", "weight"))}</td>
                    {showJewCols ? (
                      <>
                        <td style={{ ...td, width: colW[5], textAlign: "right" }}>{fmtJewOnlyWt(item, "GrossWeight", "grossWeight")}</td>
                        <td style={{ ...td, width: colW[6], textAlign: "right" }}>{fmtJewOnlyWt(item, "TotalDiamondCarat", "totalDiamondCarat")}</td>
                      </>
                    ) : null}
                    <td style={{ ...td, width: colW[showJewCols ? 7 : 5], textAlign: "left" }}>{getVal(item, "ItemName", "itemName")}</td>
                    <td style={{ ...td, width: colW[showJewCols ? 8 : 6], textAlign: "right", whiteSpace: "nowrap" }}>{fmtNum(getVal(item, "Rate", "rate", "PricePerCarat", "pricePerCarat"), 2)}</td>
                    <td style={{ ...td, width: colW[showJewCols ? 9 : 7], textAlign: "right", whiteSpace: "nowrap" }}>{fmtNum(getItemAmount(item), 2)}</td>
                  </tr>
                ))}
                {Array.from({ length: Math.max(0, itemsPerPage - pageItems.length) }).map((_, i) => (
                  <tr key={`e-${i}`} className="parcel-sale-usa2-empty-row" style={{ height: 22 }}>
                    {Array.from({ length: showJewCols ? 10 : 8 }).map((__, c) => (
                      <td key={c} style={{ borderLeft: "1px solid #000", borderRight: "1px solid #000", width: colW[c] }}>&nbsp;</td>
                    ))}
                  </tr>
                ))}
                {!isLastPage && (
                  <tr>
                    {Array.from({ length: showJewCols ? 10 : 8 }).map((__, c) => (
                      <td
                        key={c}
                        style={{
                          borderLeft: "1px solid #000",
                          borderRight: "1px solid #000",
                          borderBottom: "1px solid #000",
                          height: 0,
                          padding: 0,
                          width: colW[c]
                        }}
                      />
                    ))}
                  </tr>
                )}
                {isLastPage && (
                  <tr style={{ borderTop: "1px solid #000", borderBottom: "1px solid #000" }}>
                    <td style={{ ...td, width: colW[0] }}></td><td style={{ ...td, width: colW[1] }}></td><td style={{ ...td, width: colW[2] }}></td>
                    <td style={{ ...td, width: colW[3] }}>{fmtQty(totals.qty)}</td>
                    <td style={{ ...td, width: colW[4], textAlign: "right" }}>{fmtCarat(totals.wt)}</td>
                    {showJewCols ? (
                      <>
                        <td style={{ ...td, width: colW[5], textAlign: "right" }}>
                          {(Number(totals?.grossWt) || 0) > 0 ? fmtCarat(totals.grossWt) : "-"}
                        </td>
                        <td style={{ ...td, width: colW[6], textAlign: "right" }}>
                          {(Number(totals?.tdc) || 0) > 0 ? fmtCarat(totals.tdc) : "-"}
                        </td>
                      </>
                    ) : null}
                    <td style={{ ...td, width: colW[showJewCols ? 7 : 5], fontWeight: "bold", fontSize: 10 }}>
                      Terms: Due upon receipt
                      <div>Avg Price : {fmtNum(avgPrice, 2)} per Carat</div>
                    </td>
                    <td style={{ ...td, width: colW[showJewCols ? 8 : 6], textAlign: "right", lineHeight: 1.5, fontSize: 11.5, whiteSpace: "nowrap", verticalAlign: "top" }}>
                      <div>Sub Total</div>
                      <div>Charges</div>
                      <div>Discount</div>
                      <div><b>TOTAL</b></div>
                      {extraCurrencyTotals.map((ex) => (
                        <div key={ex.symbol}><b>{`TOTAL ${ex.symbol}`}</b></div>
                      ))}
                    </td>
                    <td style={{ ...td, width: colW[showJewCols ? 9 : 7], textAlign: "right", lineHeight: 1.5, fontSize: 11.5, whiteSpace: "nowrap", verticalAlign: "top" }}>
                      <div>{fmtNum(subTotal, 2)}</div>
                      <div>{fmtNum(chargesVal, 2)}</div>
                      <div>{fmtNum(discountVal, 2)}</div>
                      <div><b>{fmtNum(finalTotal, 2)}</b></div>
                      {extraCurrencyTotals.map((ex) => (
                        <div key={ex.symbol}><b>{fmtNum(ex.amount, 2)}</b></div>
                      ))}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <div className="parcel-sale-usa2-footer-block" style={{ marginTop: "auto", paddingTop: 6 }}>
              {isLastPage && (
                <table className="parcel-sale-usa2-payment" style={{ fontFamily: "Verdana", fontSize: 11.5, lineHeight: 1.25, marginTop: 6 }}>
                  <tbody>
                    <tr><td colSpan={2} style={{ fontWeight: "bold", paddingBottom: 3 }}>Payment Instruction:</td></tr>
                    <tr><td colSpan={2}>{company.companyName}</td></tr>
                    <tr><td colSpan={2}>{company.companyAddress}</td></tr>
                    <tr><td style={{ width: 130, paddingTop: 3 }}>Bank Name :</td><td style={{ paddingLeft: 30 }}>{getVal(data, "bnm", "BankName")}</td></tr>
                    <tr><td>Account No :</td><td style={{ paddingLeft: 30 }}><strong>{getVal(data, "BankAccNo")}</strong></td></tr>
                    <tr><td>Routing Number :</td><td style={{ paddingLeft: 30 }}><strong>{getVal(data, "ABARoutingNumber", "abaRoutingNumber")}</strong></td></tr>
                    <tr><td><b>Swift Code :</b></td><td style={{ paddingLeft: 30 }}><strong>{getVal(data, "SwiftCode")}</strong></td></tr>
                    <tr><td><b>ZELLE Id :</b></td><td style={{ paddingLeft: 30 }}><strong>{getVal(data, "ZelleID")}</strong></td></tr>
                  </tbody>
                </table>
              )}
              <div style={{ marginTop: 8 }}>
                <span style={{ fontSize: 12 }}>Signature:</span>
                <span style={{ display: "inline-block", borderBottom: "1px solid #000", width: 280, marginLeft: 10 }} />
              </div>
              <div className="parcel-sale-usa2-conditions" style={{ fontSize: 10, textAlign: "justify", margin: "5px 0", lineHeight: 1.25, fontFamily: "Segoe UI" }}>{conditions}</div>
              <table style={{ width: "100%", fontSize: 11.5 }}>
                <tbody>
                  <tr>
                    <td style={{ width: "50%" }}>{renderCompanyFooter(company.companyFooter)}</td>
                    <td style={{ width: "50%", textAlign: "right" }}>{pageIdx + 1}</td>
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

export default ParcelSaleUsaFormat2;
