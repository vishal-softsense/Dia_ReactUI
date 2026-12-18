import React from "react";
import {
  FALLBACK_MEMO_CONDITIONS,
  fmt,
  fmtCarat,
  fmtDateMMM,
  fmtNum,
  getVal,
  paginateVariable,
  resolveTransactionPrintTotals
} from "../shared/printUtils";

const th = { border: "2px solid #454545", padding: 4, background: "#c0c0c0", textAlign: "center" };
const td = { border: "2px solid #454545", textAlign: "center" };

const ParcelSaleDubaiLocalFormat = ({ data, items, totals, company, logoUrl, heading = "TAX INVOICE" }) => {
  const pages = paginateVariable(items, { single: 15, first: 30, middle: 40, last: 20 });
  const conditions = company.saleConditions || FALLBACK_MEMO_CONDITIONS;
  const {
    effectiveCurrency,
    isUsd,
    getItemAmount,
    subTotal,
    chargesVal,
    discountVal,
    grandTotal
  } = resolveTransactionPrintTotals(data, items, company);

  const stockSymbol = String(
    getVal(data, "StockSymbol", "stockSymbol") || company?.stockSymbol || "USD"
  ).trim();
  const masterSymbol = String(
    getVal(data, "MasterSymbol", "masterSymbol") || company?.masterSymbol || "INR"
  ).trim();
  const currencyLabel = isUsd ? "USD" : effectiveCurrency;

  const rate = Number(getVal(data, "MasterCurrencyRate", "masterCurrencyRate", "BaseRate", "baseRate")) || 1;
  const taxAmt = (Number(getVal(data, "CGSTAmount")) || 0) + (Number(getVal(data, "SGSTAmount")) || 0) + (Number(getVal(data, "IGSTAmount")) || 0);
  const stockTax = rate ? taxAmt / rate : 0;
  const masterTax = taxAmt;

  const totalWt = Number(totals?.wt) || 0;
  const avgPrice = totalWt > 0 ? subTotal / totalWt : 0;

  const rawNet = Number(getVal(data, "NetAmount", "netAmount")) || 0;
  const txNet = rawNet > 0 ? rawNet : subTotal;

  const sumStockItems = (items || []).reduce((s, it) => {
    const v = getVal(it, "StockCurrencyAmount", "stockCurrencyAmount");
    return s + (v !== "" && v !== null && v !== undefined ? Number(v) || 0 : 0);
  }, 0);
  const sumMasterItems = (items || []).reduce((s, it) => {
    const v = getVal(it, "MasterCurrencyAmount", "masterCurrencyAmount");
    return s + (v !== "" && v !== null && v !== undefined ? Number(v) || 0 : 0);
  }, 0);

  const stockGross = isUsd
    ? txNet
    : (sumStockItems > 0 ? sumStockItems : (rate ? txNet / rate : txNet));
  const masterGross = !isUsd
    ? txNet
    : (sumMasterItems > 0 ? sumMasterItems : txNet * rate);

  const rawFinal = Number(getVal(data, "FinalAmount", "finalAmount")) || 0;
  const txFinal =
    rawFinal > 0 && !(isUsd && rawFinal > (subTotal + chargesVal - discountVal) * 5)
      ? rawFinal
      : grandTotal;
  const txAdj = chargesVal - discountVal;
  const stockAdj = isUsd ? txAdj : (rate ? txAdj / rate : txAdj);
  const masterAdj = !isUsd ? txAdj : txAdj * rate;

  const rawStockFinal = getVal(data, "StockCurrencyFinalAmount", "stockCurrencyFinalAmount");
  const rawMasterFinal = getVal(data, "MasterCurrencyFinalAmount", "masterCurrencyFinalAmount");
  const usdFinal =
    rawStockFinal !== "" && rawStockFinal !== null && rawStockFinal !== undefined
      ? fmtNum(rawStockFinal, 2)
      : fmtNum(isUsd ? txFinal + stockTax : stockGross + stockAdj + stockTax, 2);
  const aedFinal =
    rawMasterFinal !== "" && rawMasterFinal !== null && rawMasterFinal !== undefined
      ? fmtNum(rawMasterFinal, 2)
      : fmtNum(!isUsd ? txFinal + masterTax : masterGross + masterAdj + masterTax, 2);

  return (
    <div className="parcel-sale-dubai-local-root" style={{ fontFamily: "Verdana, Arial, sans-serif", fontSize: 13, color: "#000" }}>
      <style>{`
        .parcel-sale-dubai-local-page {
          display: flex;
          flex-direction: column;
        }
        @media print {
          .parcel-sale-dubai-local-root {
            zoom: 0.94 !important;
          }
          .parcel-sale-dubai-local-page {
            min-height: 276mm !important;
            box-sizing: border-box !important;
          }
          .parcel-sale-dubai-local-footer {
            margin-top: auto !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}</style>
      {pages.map((pageItems, pageIdx) => {
        const isFirstPage = pageIdx === 0;
        const isLastPage = pageIdx === pages.length - 1;
        const itemsPerPage = isFirstPage && isLastPage ? 15 : isFirstPage ? 30 : isLastPage ? 20 : 40;
        let srNo = (items || []).indexOf(pageItems[0]) + 1 || 1;
        return (
          <div key={pageIdx} className={`parcel-sale-dubai-local-page${isLastPage ? "" : " page-break"}`}>
            <table style={{ width: "100%", marginBottom: 10 }}>
              <tbody>
                <tr>
                  <td style={{ width: "20%", verticalAlign: "middle", paddingRight: 8 }}>
                    {logoUrl ? (
                      <img
                        src={logoUrl}
                        alt="Logo"
                        style={{ width: 120, maxWidth: "100%", height: "auto", maxHeight: 105, objectFit: "contain", display: "block" }}
                      />
                    ) : null}
                  </td>
                  <td style={{ width: "47%", verticalAlign: "top", fontSize: 13 }}>
                    <div style={{ fontWeight: "bold", fontSize: 22 }}>{company.companyName}</div>
                    <div style={{ marginTop: 4, width: 250 }}>{company.companyAddress}</div>
                  </td>
                  <td style={{ width: "33%", verticalAlign: "top", padding: "8px 0 8px 10px", fontSize: 12, fontWeight: "bold" }}>
                    Tel : {company.companyPhone}<br />
                    Fax : {getVal(data, "CompanyFax")}<br />
                    Mobile : {getVal(data, "CompanyMob")}<br />
                    Email : {company.companyEmail}<br />
                    Website : {getVal(data, "CompanyWebsite")}
                  </td>
                </tr>
                <tr>
                  <td></td>
                  <td style={{ paddingTop: 12, fontSize: 12 }}><b>Tax Registration Number :&nbsp; {getVal(data, "CompanyTaxRegNumber")}</b></td>
                  <td></td>
                </tr>
              </tbody>
            </table>
            <div style={{ background: "#000", color: "#fff", margin: "10px 0", textAlign: "center", fontFamily: "Calibri", fontSize: 14, fontWeight: "bold" }}>
              Diamond & Diamond Studded Jewellery Exporters, Importers & Manufacturers
            </div>
            {isFirstPage && (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <tbody>
                  <tr>
                    <td colSpan={2} style={{ textAlign: "center", fontWeight: "bold", padding: "5px 0", fontSize: 14 }}>{heading}</td>
                  </tr>
                  <tr>
                    <td style={{ width: "65%", verticalAlign: "top" }}>
                      <table style={{ width: "100%" }}>
                        <tbody>
                          <tr><td style={{ width: 140, padding: "3px 0" }}>Invoice No :</td><td style={{ fontWeight: "bold" }}>{getVal(data, "InvNo")}</td></tr>
                          <tr><td style={{ padding: "3px 0" }}>To,</td><td style={{ fontWeight: "bold" }}>{getVal(data, "PartyName")}</td></tr>
                          <tr><td style={{ padding: "3px 0" }}>Address :</td><td style={{ fontWeight: "bold" }}>{getVal(data, "AddressLine1")}</td></tr>
                          <tr>
                            <td style={{ padding: "3px 0" }}>TRN No :</td><td></td>
                            <td style={{ padding: "3px 0" }}>Country of Origin:</td><td></td>
                          </tr>
                          <tr>
                            <td style={{ padding: "3px 0" }}>Contact No :</td><td></td>
                            <td style={{ padding: "3px 0" }}>Contact Person :</td><td style={{ fontWeight: "bold" }}>{getVal(data, "ContactPerson")}</td>
                          </tr>
                          <tr><td style={{ paddingTop: 5 }}>Description :</td><td></td></tr>
                        </tbody>
                      </table>
                    </td>
                    <td style={{ width: "35%", verticalAlign: "top" }}>
                      <table style={{ width: "100%" }}>
                        <tbody>
                          <tr><td style={{ width: 130, padding: "3px 0" }}>Invoice Date :</td><td style={{ fontWeight: "bold" }}>{fmtDateMMM(getVal(data, "TrnDate"))}</td></tr>
                          <tr><td style={{ padding: "3px 0" }}>Terms :</td><td style={{ fontWeight: "bold" }}>{getVal(data, "DueDays")}</td></tr>
                          <tr><td style={{ padding: "3px 0" }}>Due Date :</td><td style={{ fontWeight: "bold" }}>{fmtDateMMM(getVal(data, "DueDate"))}</td></tr>
                          <tr><td style={{ padding: "3px 0" }}>Through :</td><td style={{ fontWeight: "bold" }}>{getVal(data, "Through")}</td></tr>
                        </tbody>
                      </table>
                    </td>
                  </tr>
                </tbody>
              </table>
            )}
            {!isFirstPage && (
              <div style={{ fontSize: 10, margin: "5px 0" }}>
                <span style={{ float: "left" }}>Invoice No: <b>{getVal(data, "InvNo")}</b></span>
                <span style={{ float: "right" }}>Invoice Date:<b> {fmtDateMMM(getVal(data, "TrnDate"))}</b></span>
              </div>
            )}
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, marginTop: 15 }}>
              <thead>
                <tr style={{ fontSize: 10 }}>
                  {["Sr.No.", "Description", "RapPrice", "Discount", "Pkts", "Carats", `Price/Cts(${currencyLabel})`, `Amount(${currencyLabel})`].map((h) => (
                    <th key={h} style={th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((item, idx) => (
                  <tr key={idx} style={{ fontSize: 13 }}>
                    <td style={td}>{srNo++}</td>
                    <td style={td}>{getVal(item, "ItemName", "itemName")}</td>
                    <td style={td}>{fmt(getVal(item, "MRP", "Rap", "rap"), 2)}</td>
                    <td style={td}>{fmt(getVal(item, "PMRPDown", "Back", "back"), 2)}</td>
                    <td style={td}>{fmt(getVal(item, "Pcs", "pcs"), 2)}</td>
                    <td style={td}>{fmtCarat(getVal(item, "Carats", "carats", "Weight", "weight"))}</td>
                    <td style={td}>{fmtNum(getVal(item, "Rate", "rate", "PricePerCarat", "pricePerCarat"), 2)}</td>
                    <td style={{ ...td, textAlign: "right", paddingRight: 3 }}>{fmtNum(getItemAmount(item), 2)}</td>
                  </tr>
                ))}
                {Array.from({ length: Math.max(0, itemsPerPage - pageItems.length) }).map((_, i) => {
                  const lastEmpty = i === itemsPerPage - pageItems.length - 1;
                  return (
                    <tr key={`e-${i}`} style={{ height: 24 }}>
                      {Array.from({ length: 8 }).map((__, c) => (
                        <td key={c} style={{ height: 24, borderTop: "none", borderBottom: lastEmpty ? "2px solid #454545" : "none", borderLeft: "2px solid #454545", borderRight: "2px solid #454545" }}>&nbsp;</td>
                      ))}
                    </tr>
                  );
                })}
                {isLastPage && (
                  <>
                    <tr style={{ fontWeight: "bold" }}>
                      <td style={{ borderTop: "2px solid #454545", borderLeft: "2px solid #454545" }}></td>
                      <td style={{ borderTop: "2px solid #454545" }}></td>
                      <td style={{ borderTop: "2px solid #454545" }}></td>
                      <td style={{ borderTop: "2px solid #454545" }}></td>
                      <td style={{ borderTop: "2px solid #454545" }}></td>
                      <td style={td}>{fmtCarat(totals.wt)}</td>
                      <td style={{ ...td, fontSize: 10 }}>
                        Total
                        <div style={{ fontWeight: "normal" }}>Avg {fmtNum(avgPrice, 2)} / Ct</div>
                      </td>
                      <td style={{ ...td, textAlign: "right", paddingRight: 3 }}>{fmtNum(subTotal, 2)}</td>
                    </tr>
                    <tr style={{ fontWeight: "bold", height: 25 }}>
                      <td style={td}></td><td style={td}></td><td style={td}></td>
                      <td colSpan={3} style={{ ...td, textAlign: "right", paddingRight: 5 }}>1 {stockSymbol} = {fmtNum(rate, 2)} {masterSymbol}</td>
                      <td style={{ ...td, fontSize: 10 }}>Total {stockSymbol}</td>
                      <td style={{ ...td, fontSize: 10 }}>Total {masterSymbol}</td>
                    </tr>
                    <tr>
                      <td colSpan={4} style={{ border: "none", fontSize: 10, paddingTop: 6, verticalAlign: "top" }}>Amount in Words : <b>{currencyLabel} {getVal(data, "AmountWords")}.</b></td>
                      <td colSpan={2} style={{ ...td, fontWeight: "bold" }}>Gross Amount</td>
                      <td style={{ ...td, fontWeight: "bold" }}>{fmtNum(stockGross, 2)}</td>
                      <td style={{ ...td, fontWeight: "bold" }}>{fmtNum(masterGross, 2)}</td>
                    </tr>
                    <tr>
                      <td colSpan={4} style={{ border: "none", fontSize: 10 }}>Payment Details :</td>
                      <td colSpan={2} style={{ ...td, fontWeight: "bold" }}>Tax Amount</td>
                      <td style={{ ...td, fontWeight: "bold" }}>{fmtNum(stockTax, 2)}</td>
                      <td style={{ ...td, fontWeight: "bold" }}>{fmtNum(masterTax, 2)}</td>
                    </tr>
                    <tr>
                      <td style={{ border: "none", fontSize: 10 }}><b>Company Name</b></td>
                      <td style={{ border: "none", fontSize: 10 }}><b>- {company.companyName}</b></td>
                      <td colSpan={2} style={{ border: "none" }} />
                      <td colSpan={2} style={{ ...td, fontWeight: "bold" }}>Total Amount</td>
                      <td style={{ ...td, fontWeight: "bold" }}>{usdFinal}</td>
                      <td style={{ ...td, fontWeight: "bold" }}>{aedFinal}</td>
                    </tr>
                    <tr>
                      <td style={{ border: "none", fontSize: 10 }}><b>Account Number</b></td>
                      <td style={{ border: "none", fontSize: 10 }}><b>- {getVal(data, "BankAccNo")}</b></td>
                      <td colSpan={6} style={{ border: "none" }} />
                    </tr>
                    <tr>
                      <td style={{ border: "none", fontSize: 10 }}><b>Swift Code</b></td>
                      <td style={{ border: "none", fontSize: 10 }}><b>- {getVal(data, "SwiftCode")}</b></td>
                      <td colSpan={6} style={{ border: "none" }} />
                    </tr>
                    <tr>
                      <td style={{ border: "none", fontSize: 10 }}><b>Bank Name</b></td>
                      <td style={{ border: "none", fontSize: 10 }}><b>- {getVal(data, "bnm", "BankName")}</b></td>
                      <td colSpan={6} style={{ border: "none" }} />
                    </tr>
                    <tr>
                      <td style={{ border: "none", fontSize: 10 }}><b>Bank Address</b></td>
                      <td style={{ border: "none", fontSize: 10 }}><b>- {getVal(data, "BankAddress1")}</b></td>
                      <td colSpan={6} style={{ border: "none" }} />
                    </tr>
                    <tr>
                      <td style={{ border: "none", fontSize: 10 }}><b>Iban No</b></td>
                      <td style={{ border: "none", fontSize: 10 }}><b>- {getVal(data, "IbanNo")}</b></td>
                      <td colSpan={6} style={{ border: "none" }} />
                    </tr>
                  </>
                )}
              </tbody>
            </table>
            <div className="parcel-sale-dubai-local-footer" style={{ marginTop: "auto" }}>
              {isLastPage && (
                <>
                  <div style={{ fontSize: 10, marginTop: 5, textAlign: "justify", marginLeft: 12, fontFamily: "Segoe UI" }}>{conditions}</div>
                  <table style={{ width: "100%", marginTop: 42, marginBottom: 10, fontFamily: "Calibri", fontSize: 12 }}>
                    <tbody>
                      <tr>
                        <td style={{ width: "40%", verticalAlign: "top" }}>
                          <div style={{ borderTop: "2px solid #000", width: "94%", marginBottom: 5 }} />
                          <div><b>Buyer's signature & Co. Stamp confirming the purchase of above<br />mentioned goods as per terms set out.</b></div>
                        </td>
                        <td style={{ width: "20%", textAlign: "center", verticalAlign: "top" }}>
                          <div style={{ fontWeight: "bold", fontSize: 16 }}>THANK YOU</div>
                          <div style={{ fontSize: 13, marginTop: 7 }}>FOR DOING BUSINESS WITH US</div>
                        </td>
                        <td style={{ width: "40%", textAlign: "center", verticalAlign: "top", fontWeight: "bold", fontSize: 15 }}>For {company.companyName}</td>
                      </tr>
                    </tbody>
                  </table>
                  <div style={{ background: "#000", color: "#fff", margin: "2px 0", textAlign: "center", fontFamily: "Calibri", fontSize: 14, fontWeight: "bold" }}>
                    The right source for quality & consistency…
                  </div>
                </>
              )}
              <div style={{ textAlign: "center", fontWeight: "bold", fontSize: 12 }}>Page {pageIdx + 1} of {pages.length}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default ParcelSaleDubaiLocalFormat;
