import React from "react";
import {
  FALLBACK_MEMO_CONDITIONS,
  fmtCarat,
  fmtDate,
  fmtNum,
  getVal,
  resolveTransactionPrintTotals
} from "../shared/printUtils";

/**
 * Mix Memo India_Single Format — mirrors MVC India_singleformat.cshtml.
 * Screen preview renders as an A4/Letter sheet; print uses A4 portrait.
 * Pagination: 40 records per page.
 */
const PAGE_SIZE = 40;

const MixMemoIndiaSingleFormat = ({ data, items, totals, company, logoUrl }) => {
  const list = items || [];
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));

  const pages = [];
  for (let page = 0; page < totalPages; page++) {
    const skip = page * PAGE_SIZE;
    pages.push({
      pageItems: list.slice(skip, skip + PAGE_SIZE),
      srNoStart: skip + 1,
      isFirstPage: page === 0,
      isLastPage: page === totalPages - 1
    });
  }

  const {
    effectiveCurrency,
    isUsd,
    getItemAmount,
    grandTotal
  } = resolveTransactionPrintTotals(data, list, company);
  const amtHeader = `Amt ${isUsd ? "USD" : effectiveCurrency}`;
  const totalCts = fmtCarat(totals?.wt);
  const totalAmt = fmtNum(grandTotal, 2);
  const conditions = company?.memoConditions || FALLBACK_MEMO_CONDITIONS;
  const companyName = company?.companyName || "";

  return (
    <div className="india-single-print-container">
      <style>{`
        .india-single-print-container {
          font-family: "Segoe UI", Arial, sans-serif;
          font-size: 13px;
          color: #000;
          background: #fff;
          box-sizing: border-box;
        }
        @media screen {
          .india-single-print-container {
            width: 8.5in;
            max-width: 100%;
            min-height: 11in;
            margin: 0 auto 24px;
            padding: 10mm;
            border: 1px solid #c8c8c8;
            box-shadow: 0 1px 6px rgba(0, 0, 0, 0.12);
          }
        }
        @media print {
          .india-single-print-container {
            width: 100% !important;
            max-width: 100% !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }
        }
        .india-single-print-container .memo-table {
          width: 100%;
          border-collapse: collapse;
        }
        .india-single-print-container .memo-table thead th {
          border-bottom: 2px solid #585858;
          padding: 4px 5px;
          font-weight: bold;
        }
        .india-single-print-container .memo-table th {
          border-left: 2px solid #585858;
          border-right: 2px solid #585858;
          text-align: center;
        }
        .india-single-print-container .memo-table td {
          border-left: 2px solid #585858;
          border-right: 2px solid #585858;
          border-top: none;
          border-bottom: none;
          padding: 2px 4px;
        }
        .india-single-print-container .india-single-page {
          width: 100%;
          padding-top: 5px;
          box-sizing: border-box;
          overflow: visible;
        }
        .india-single-print-container .india-single-page-first {
          padding-top: 16px;
        }
        .india-single-print-container .header-box {
          border: 2px solid #585858;
          position: relative;
          padding-top: 22px;
          overflow: visible;
        }
        .india-single-print-container .top-shree {
          position: absolute;
          top: -12px;
          left: 50%;
          transform: translateX(-50%);
          background: #fff !important;
          padding: 0 5px;
          line-height: 1;
          font-size: 18px;
          font-weight: normal;
          white-space: nowrap;
          z-index: 5;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .india-single-print-container .top-shree .stick {
          font-size: 18px;
          position: relative;
          top: -3px;
        }
        @media print {
          .india-single-print-container,
          .india-single-print-container .india-single-page,
          .india-single-print-container .header-box {
            overflow: visible !important;
          }
        }
      `}</style>

      {pages.map((page, pageIdx) => {
        const { pageItems, srNoStart, isFirstPage, isLastPage } = page;
        let rowNumber = srNoStart;

        return (
          <div
            key={pageIdx}
            className={`india-single-page${isFirstPage ? " india-single-page-first" : ""}${isLastPage ? "" : " page-break"}`}
          >
            {isFirstPage && (
              <>
                <div className="header-box">
                  <div className="top-shree">
                    શ્રી૧<span className="stick">।</span>
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <tbody>
                      <tr>
                        <td style={{ width: "20%", padding: "0px 10px 10px 10px", verticalAlign: "middle" }}>
                          {logoUrl ? (
                            <img
                              src={logoUrl}
                              alt="Logo"
                              style={{ height: 100, width: 120, objectFit: "contain" }}
                            />
                          ) : null}
                        </td>
                        <td style={{ width: "57%", textAlign: "center", padding: "0px 0px 10px 0px" }}>
                          <div style={{ fontSize: 22, letterSpacing: "0.9px" }}>{companyName}</div>
                          <div style={{ fontSize: 12, fontWeight: "bold", paddingTop: 3 }}>
                            TRUST AND QUALITY IS OUR IDENTITY
                          </div>
                          <div style={{ fontSize: 12, fontWeight: "bold", paddingTop: 3 }}>
                            {company?.companyAddress}
                          </div>
                          <div style={{ fontSize: 12, fontWeight: "bold", paddingTop: 15 }}>
                            Ph : {company?.companyPhone}
                            <span style={{ marginLeft: 50 }}>Email : {company?.companyEmail}</span>
                          </div>
                        </td>
                        <td style={{ width: "23%", fontSize: 12, verticalAlign: "top", paddingTop: 0 }}>
                          <table style={{ borderCollapse: "collapse" }}>
                            <tbody>
                              <tr>
                                <td>GST No :</td>
                                <td style={{ paddingLeft: 10 }}>
                                  <b>{company?.companyGSTNo}</b>
                                </td>
                              </tr>
                              <tr>
                                <td>HSN CODE :</td>
                                <td style={{ paddingLeft: 10 }}>
                                  <b>{company?.companyHSNCode}</b>
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </td>
                      </tr>
                      <tr>
                        <td
                          colSpan={3}
                          style={{
                            borderTop: "2px solid #585858",
                            textAlign: "center",
                            fontWeight: "bold",
                            fontSize: 26,
                            paddingTop: 0,
                            lineHeight: 1.2
                          }}
                        >
                          MEMO OUT
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <br />
              </>
            )}

            <div
              style={{
                border: "2px solid #585858",
                padding: 0,
                marginTop: isFirstPage ? -10 : 5,
                width: "100%",
                boxSizing: "border-box"
              }}
            >
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  <tr>
                    <td style={{ padding: "10px 15px 15px 15px", borderBottom: "2px solid #585858" }}>
                      <table style={{ width: "100%", borderCollapse: "collapse" }}>
                        <tbody>
                          <tr>
                            <td style={{ width: "8%", fontWeight: "bold", padding: "9px 0", fontSize: 14 }}>
                              M/S
                            </td>
                            <td style={{ width: "2%" }}>:</td>
                            <td style={{ width: "45%", fontSize: 14 }}>
                              {getVal(data, "PartyName", "partyName")}
                            </td>
                            <td
                              style={{
                                width: "11%",
                                fontWeight: "bold",
                                fontSize: 14,
                                paddingLeft: 20
                              }}
                            >
                              Issue Date
                            </td>
                            <td style={{ width: "2%" }}>:</td>
                            <td style={{ width: "16%", fontSize: 14 }}>
                              {fmtDate(getVal(data, "TrnDate", "trnDate"))}
                            </td>
                          </tr>
                          <tr>
                            <td style={{ fontWeight: "bold", fontSize: 14 }}>GST No</td>
                            <td>:</td>
                            <td style={{ fontSize: 14 }}>{company?.companyGSTNo}</td>
                            <td style={{ fontWeight: "bold", fontSize: 14, paddingLeft: 20 }}>No</td>
                            <td>:</td>
                            <td style={{ fontSize: 14 }}>{getVal(data, "InvNo", "invNo")}</td>
                          </tr>
                          <tr>
                            <td style={{ fontWeight: "bold", padding: "9px 0", fontSize: 14 }}>Broker</td>
                            <td>:</td>
                            <td style={{ fontSize: 14 }}>{getVal(data, "BrokerName", "brokerName")}</td>
                            <td />
                            <td />
                            <td />
                          </tr>
                        </tbody>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td style={{ padding: 0 }}>
                      <table className="memo-table">
                        <thead>
                          <tr style={{ fontSize: 14 }}>
                            <th style={{ borderLeft: "none" }}>No</th>
                            <th>Stone Id</th>
                            <th>Shp</th>
                            <th style={{ textAlign: "left" }}>Cts</th>
                            <th>Col</th>
                            <th>Cla</th>
                            <th>Cu</th>
                            <th>Po</th>
                            <th>Sy</th>
                            <th>Fl</th>
                            <th>Lab</th>
                            <th>Rate</th>
                            <th>Certi No</th>
                            <th style={{ textAlign: "left" }}>Disc</th>
                            <th style={{ borderRight: "none" }}>{amtHeader}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pageItems.map((item, idx) => {
                            const no = rowNumber++;
                            const backRaw = getVal(item, "Back", "back", "discount");
                            const disc =
                              backRaw === "" || backRaw === null || backRaw === undefined
                                ? "0.00"
                                : fmtNum(backRaw, 2);
                            return (
                              <tr key={idx} style={{ fontSize: 13 }}>
                                <td style={{ borderLeft: "none", textAlign: "center" }}>{no}</td>
                                <td style={{ textAlign: "center" }}>
                                  {getVal(item, "StockNo", "stockNo", "Lotno", "lotNo", "lotno")}
                                </td>
                                <td style={{ textAlign: "center" }}>
                                  {getVal(item, "ShapeId", "shapeId", "shape")}
                                </td>
                                <td style={{ textAlign: "left" }}>
                                  {fmtCarat(getVal(item, "Weight", "weight", "Carats", "carats"))}
                                </td>
                                <td style={{ textAlign: "center" }}>
                                  {getVal(item, "ColorId", "colorId", "color")}
                                </td>
                                <td style={{ textAlign: "center" }}>
                                  {getVal(item, "ClarityId", "clarityId", "clarity")}
                                </td>
                                <td style={{ textAlign: "center" }}>
                                  {getVal(item, "PropId", "propId", "cut")}
                                </td>
                                <td style={{ textAlign: "center" }}>
                                  {getVal(item, "PolishId", "polishId", "polish")}
                                </td>
                                <td style={{ textAlign: "center" }}>
                                  {getVal(item, "SymId", "symId", "symmetry")}
                                </td>
                                <td style={{ textAlign: "center" }}>
                                  {getVal(item, "FLId", "flId", "fl")}
                                </td>
                                <td style={{ textAlign: "center" }}>
                                  {getVal(item, "CertId", "certId", "lab")}
                                </td>
                                <td style={{ textAlign: "center" }}>
                                  {fmtNum(getVal(item, "Rate", "rate", "PricePerCarat", "pricePerCarat"), 2)}
                                </td>
                                <td style={{ textAlign: "center" }}>
                                  {getVal(item, "CertificateNo", "certificateNo")}
                                </td>
                                <td style={{ textAlign: "center" }}>{disc}</td>
                                <td style={{ borderRight: "none", textAlign: "center" }}>
                                  {fmtNum(getItemAmount(item), 2)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div style={{ marginTop: 10 }} />

            {isLastPage && (
              <div style={{ pageBreakInside: "avoid", breakInside: "avoid", width: "100%" }}>
                <table
                  style={{
                    width: "100%",
                    border: "2px solid #585858",
                    borderCollapse: "collapse"
                  }}
                >
                  <tbody>
                    <tr style={{ fontSize: 14 }}>
                      <td
                        style={{
                          width: 80,
                          borderRight: "2px solid #585858",
                          fontWeight: "bold",
                          padding: "4px 5px",
                          textAlign: "center"
                        }}
                      >
                        Total :
                      </td>
                      <td />
                      <td />
                      <td style={{ width: 80, padding: "4px 5px", paddingLeft: 60 }}>
                        {totalCts}
                      </td>
                      <td style={{ textAlign: "right", padding: "4px 15px 4px 5px" }}>
                        {totalAmt}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <hr style={{ border: "none", borderTop: "1px solid #585858", margin: "4px 0" }} />

                <div style={{ border: "2px solid #585858" }}>
                  <div style={{ height: 50, lineHeight: "50px", paddingLeft: 17 }}>
                    <strong
                      style={{
                        fontSize: 11,
                        borderBottom: "1px solid #585858",
                        fontWeight: "bold",
                        letterSpacing: "0.3px"
                      }}
                    >
                      ACKNOWLEDGEMENT OF ENTRUSTMENT
                    </strong>
                  </div>
                </div>

                <div
                  style={{
                    fontSize: 12,
                    textAlign: "justify",
                    marginTop: 10,
                    lineHeight: 1.4,
                    wordSpacing: 5
                  }}
                >
                  {conditions}
                </div>

                <table style={{ width: "100%", marginTop: 30, borderCollapse: "collapse" }}>
                  <tbody>
                    <tr>
                      <td style={{ width: "50%", textAlign: "left", verticalAlign: "top" }}>
                        <div style={{ width: 200 }}>
                          <div style={{ borderTop: "2px solid #585858" }} />
                          <div style={{ fontSize: 12, marginTop: 4, textAlign: "center" }}>
                            Receiver&apos;s Sign
                          </div>
                        </div>
                      </td>
                      <td style={{ width: "50%", textAlign: "right", verticalAlign: "top" }}>
                        <div style={{ width: 200, marginLeft: "auto" }}>
                          <div style={{ borderTop: "2px solid #585858" }} />
                          <div style={{ fontSize: 12, marginTop: 4, textAlign: "center" }}>
                            {companyName}
                          </div>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default MixMemoIndiaSingleFormat;
