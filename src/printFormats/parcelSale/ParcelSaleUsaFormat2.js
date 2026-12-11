import React from "react";
import {
  FALLBACK_MEMO_CONDITIONS,
  fmtCarat,
  fmtDateSlash,
  fmtNum,
  getPrintExtraCurrencyTotals,
  getVal,
  paginateVariable,
  resolveTransactionPrintTotals
} from "../shared/printUtils";

const th = { background: "#BFBFBF", border: "1px solid #000", padding: "6px 0", textAlign: "center" };
const td = { border: "1px solid #000", padding: "0 6px", textAlign: "center", height: 24 };
const addressBox = { border: "1px solid #000", borderRadius: 12, padding: "8px 15px 12px 10px", height: 150 };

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
  const pages = paginateVariable(items, { single: 15, first: 24, middle: 24, last: 14 });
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
    <div style={{ fontFamily: "Verdana, Arial, sans-serif", fontSize: 13, color: "#000" }}>
      {pages.map((pageItems, pageIdx) => {
        const isLastPage = pageIdx === pages.length - 1;
        const itemsPerPage = pages.length === 1 ? 15 : pageIdx === 0 ? 24 : isLastPage ? 14 : 24;
        let srNo = (items || []).indexOf(pageItems[0]) + 1 || 1;
        return (
          <div key={pageIdx} className={isLastPage ? "" : "page-break"}>
            <table style={{ width: "100%", marginBottom: 10 }}>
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
                    <div style={{ marginTop: 5 }}><b>Tel:</b>&nbsp;&nbsp;{company.companyPhone}</div>
                    <div style={{ marginTop: 5 }}><b>Email:</b>&nbsp;&nbsp;{company.companyEmail}</div>
                  </td>
                  <td style={{ width: "32%", verticalAlign: "top" }}>
                    <div style={{ fontWeight: "bold", fontSize: 24, paddingTop: 5, whiteSpace: "nowrap" }}>{heading}</div>
                    <table style={{ width: "100%", fontSize: 13, marginTop: 10 }}>
                      <tbody>
                        <tr><td style={{ width: "40%" }}><b>Date :</b></td><td>{fmtDateSlash(getVal(data, "TrnDate", "trnDate"))}</td></tr>
                        <tr><td style={{ padding: "5px 0" }}><b>Memo # :</b></td><td>{getVal(data, "InvNo", "invNo")}</td></tr>
                        <tr><td><b>Printed On :</b></td><td>{fmtDateSlash(getVal(data, "RoundDate", "roundDate") || new Date())}</td></tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              </tbody>
            </table>
            <table style={{ width: "100%", marginTop: 10 }}>
              <tbody>
                <tr>
                  {["Consigned To:", "Ship To:"].map((legend, i) => (
                    <td key={legend} style={{ width: "50%", paddingRight: i === 0 ? 20 : 0, paddingLeft: i === 1 ? 20 : 0 }}>
                      <fieldset style={addressBox}>
                        <legend style={{ float: "none", width: "auto", lineHeight: 1.2, fontWeight: "bold", fontSize: 13, padding: "0 10px", marginLeft: 10, marginBottom: 2, background: "#fff", border: "none" }}>{legend}</legend>
                        <div style={{ fontSize: 13 }}>{getVal(data, "PartyName", "partyName")}</div>
                        <div>{getVal(data, "AddressLine1", "addressLine1")}</div>
                        <div>{getVal(data, "AddressLine2", "addressLine2")}</div>
                        <div>{getVal(data, "AddressLine3", "addressLine3")}</div>
                      </fieldset>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
            <div style={{ fontSize: 11, textAlign: "justify", height: 80, margin: "13px 0", fontFamily: "Segoe UI" }}>{information}</div>
            <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 10, fontSize: 11 }}>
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
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ fontSize: 12 }}>
                  {(showJewelleryWeights
                    ? ["Sr No", "MemoNo", "Stock #", "QTY", "WT.", "Gross Wt", "Dia. Ct", "DESCRIPTION", "Price/Carat", amountHeader]
                    : ["Sr No", "MemoNo", "Stock #", "QTY", "WT.", "DESCRIPTION", "Price/Carat", amountHeader]
                  ).map((h) => (
                    <th key={h} style={th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((item, idx) => (
                  <tr key={idx} style={{ fontSize: 11 }}>
                    <td style={td}>{srNo++}</td>
                    <td style={td}>{getVal(item, "MemoNo", "memoNo")}</td>
                    <td style={td}>{getVal(item, "Lotno", "lotNo", "lotno")}</td>
                    <td style={td}>{getVal(item, "Pcs", "pcs")}</td>
                    <td style={{ ...td, textAlign: "right" }}>{fmtCarat(getVal(item, "Carats", "carats", "Weight", "weight"))}</td>
                    {showJewelleryWeights ? (
                      <>
                        <td style={{ ...td, textAlign: "right" }}>{fmtJewOnlyWt(item, "GrossWeight", "grossWeight")}</td>
                        <td style={{ ...td, textAlign: "right" }}>{fmtJewOnlyWt(item, "TotalDiamondCarat", "totalDiamondCarat")}</td>
                      </>
                    ) : null}
                    <td style={td}>{getVal(item, "ItemName", "itemName")}</td>
                    <td style={{ ...td, textAlign: "right" }}>{fmtNum(getVal(item, "Rate", "rate", "PricePerCarat", "pricePerCarat"), 2)}</td>
                    <td style={{ ...td, textAlign: "right" }}>{fmtNum(getItemAmount(item), 2)}</td>
                  </tr>
                ))}
                {Array.from({ length: Math.max(0, itemsPerPage - pageItems.length) }).map((_, i) => (
                  <tr key={`e-${i}`} style={{ height: 24 }}>
                    {Array.from({ length: showJewelleryWeights ? 10 : 8 }).map((__, c) => (
                      <td key={c} style={{ borderLeft: "1px solid #000", borderRight: "1px solid #000" }}>&nbsp;</td>
                    ))}
                  </tr>
                ))}
                {isLastPage && (
                  <tr style={{ borderTop: "1px solid #000", borderBottom: "1px solid #000" }}>
                    <td style={td}></td><td style={td}></td><td style={td}></td>
                    <td style={td}>{totals.qty}</td>
                    <td style={{ ...td, textAlign: "right" }}>{fmtCarat(totals.wt)}</td>
                    {showJewelleryWeights ? (
                      <>
                        <td style={{ ...td, textAlign: "right" }}>
                          {(Number(totals?.grossWt) || 0) > 0 ? fmtCarat(totals.grossWt) : "-"}
                        </td>
                        <td style={{ ...td, textAlign: "right" }}>
                          {(Number(totals?.tdc) || 0) > 0 ? fmtCarat(totals.tdc) : "-"}
                        </td>
                      </>
                    ) : null}
                    <td style={{ ...td, fontWeight: "bold", fontSize: 10 }}>
                      Terms: Due upon receipt
                      <div>Avg Price : {fmtNum(avgPrice, 2)} per Carat</div>
                    </td>
                    <td style={{ ...td, textAlign: "left", lineHeight: 1.8 }}>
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
                    <td style={{ ...td, textAlign: "right", lineHeight: 1.8, whiteSpace: "nowrap" }}>
                      {fmtNum(subTotal, 2)}
                      <br />
                      {fmtNum(chargesVal, 2)}
                      <br />
                      {fmtNum(discountVal, 2)}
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
              <table style={{ fontFamily: "Verdana", fontSize: 13, marginTop: 10 }}>
                <tbody>
                  <tr><td colSpan={2} style={{ fontWeight: "bold", paddingBottom: 6 }}>Payment Instruction:</td></tr>
                  <tr><td colSpan={2}>{company.companyName}</td></tr>
                  <tr><td colSpan={2}>{company.companyAddress}</td></tr>
                  <tr><td style={{ width: 140, paddingTop: 6 }}>Bank Name :</td><td style={{ paddingLeft: 40 }}>{getVal(data, "bnm", "BankName")}</td></tr>
                  <tr><td>Account No :</td><td style={{ paddingLeft: 40 }}><strong>{getVal(data, "BankAccNo")}</strong></td></tr>
                  <tr><td>Routing Number :</td><td style={{ paddingLeft: 40 }}><strong>{getVal(data, "ABARoutingNumber")}</strong></td></tr>
                  <tr><td><b>Swift Code :</b></td><td style={{ paddingLeft: 40 }}><strong>{getVal(data, "SwiftCode")}</strong></td></tr>
                  <tr><td><b>ZELLE Id :</b></td><td style={{ paddingLeft: 40 }}><strong>{getVal(data, "ZelleID")}</strong></td></tr>
                </tbody>
              </table>
            )}
            <div style={{ marginTop: 15 }}>
              <span style={{ fontSize: 13 }}>Signature:</span>
              <span style={{ display: "inline-block", borderBottom: "1px solid #000", width: 300, marginLeft: 10 }} />
            </div>
            <div style={{ fontSize: 11, textAlign: "justify", margin: "10px 0", fontFamily: "Segoe UI" }}>{conditions}</div>
            <table style={{ width: "100%" }}>
              <tbody>
                <tr>
                  <td style={{ width: "50%" }}>{company.companyFooter}</td>
                  <td style={{ width: "50%", textAlign: "right" }}>{pageIdx + 1}</td>
                </tr>
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
};

export default ParcelSaleUsaFormat2;
