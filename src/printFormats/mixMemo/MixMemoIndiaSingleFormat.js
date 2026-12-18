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
const line = "2px solid #585858";
const COL_WIDTHS = ["4%", "11%", "5%", "6%", "5%", "5%", "4%", "4%", "4%", "4%", "5%", "9%", "14%", "6%", "14%"];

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
            width: 210mm;
            max-width: 100%;
            min-height: 297mm;
            margin: 0 auto 24px;
            padding: 8mm;
            border: 1px solid #c8c8c8;
            box-shadow: 0 1px 6px rgba(0, 0, 0, 0.12);
          }
          .india-single-print-container .india-single-page + .india-single-page {
            margin-top: 24px;
            padding-top: 16px;
            border-top: 2px dashed #bbb;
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
            zoom: 0.96 !important;
          }
        }
        .india-single-print-container .memo-table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
        }
        .india-single-print-container .memo-table thead th {
          border-bottom: 2px solid #585858;
          padding: 3px 2px;
          font-weight: bold;
          white-space: nowrap;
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
          padding: 1.5px 3px;
          font-size: 11.5px;
          line-height: 1.2;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .india-single-print-container .india-single-page {
          width: 100%;
          padding-top: 4px;
          box-sizing: border-box;
          overflow: visible;
        }
        .india-single-print-container .india-single-page-first {
          padding-top: 14px;
        }
        .india-single-print-container .india-single-page-last {
          page-break-after: avoid !important;
          break-after: avoid !important;
        }
        .india-single-print-container .header-box {
          border: 2px solid #585858;
          position: relative;
          padding-top: 18px;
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
            className={`india-single-page${isFirstPage ? " india-single-page-first" : ""}${
              isLastPage ? " india-single-page-last" : " page-break"
            }`}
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
                        <td style={{ width: "20%", padding: "0 10px 6px", verticalAlign: "middle" }}>
                          {logoUrl ? (
                            <img
                              src={logoUrl}
                              alt="Logo"
                              style={{ height: 86, width: 108, objectFit: "contain" }}
                            />
                          ) : null}
                        </td>
                        <td style={{ width: "57%", textAlign: "center", paddingBottom: 6 }}>
                          <div style={{ fontSize: 20, letterSpacing: "0.8px" }}>{companyName}</div>
                          <div style={{ fontSize: 11.5, fontWeight: "bold", paddingTop: 2 }}>
                            TRUST AND QUALITY IS OUR IDENTITY
                          </div>
                          <div style={{ fontSize: 11.5, fontWeight: "bold", paddingTop: 2 }}>
                            {company?.companyAddress}
                          </div>
                          <div style={{ fontSize: 11.5, fontWeight: "bold", paddingTop: 8 }}>
                            Ph : {company?.companyPhone}
                            <span style={{ marginLeft: 32 }}>Email : {company?.companyEmail}</span>
                          </div>
                        </td>
                        <td style={{ width: "23%", fontSize: 11.5, verticalAlign: "top", paddingRight: 6 }}>
                          <table style={{ borderCollapse: "collapse" }}>
                            <tbody>
                              <tr>
                                <td>GST No :</td>
                                <td style={{ paddingLeft: 6 }}>
                                  <b>{company?.companyGSTNo}</b>
                                </td>
                              </tr>
                              <tr>
                                <td>HSN CODE :</td>
                                <td style={{ paddingLeft: 6 }}>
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
                            fontSize: 22,
                            paddingTop: 2,
                            paddingBottom: 2,
                            lineHeight: 1.2
                          }}
                        >
                          MEMO OUT
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div style={{ height: 8 }} />
              </>
            )}

            <div
              style={{
                border: "2px solid #585858",
                padding: 0,
                marginTop: isFirstPage ? -2 : 4,
                width: "100%",
                boxSizing: "border-box"
              }}
            >
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  <tr>
                    <td style={{ padding: "6px 14px 8px", borderBottom: "2px solid #585858" }}>
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                        <tbody>
                          <tr>
                            <td style={{ width: "9%", fontWeight: "bold", padding: "3px 0" }}>
                              M/S
                            </td>
                            <td style={{ width: "2%" }}>:</td>
                            <td style={{ width: "44%" }}>
                              {getVal(data, "PartyName", "partyName")}
                            </td>
                            <td
                              style={{
                                width: "13%",
                                fontWeight: "bold",
                                paddingLeft: 12
                              }}
                            >
                              Issue Date
                            </td>
                            <td style={{ width: "2%" }}>:</td>
                            <td style={{ width: "18%" }}>
                              {fmtDate(getVal(data, "TrnDate", "trnDate"))}
                            </td>
                          </tr>
                          <tr>
                            <td style={{ fontWeight: "bold", padding: "2px 0" }}>GST No</td>
                            <td>:</td>
                            <td>{company?.companyGSTNo}</td>
                            <td style={{ fontWeight: "bold", paddingLeft: 12 }}>No</td>
                            <td>:</td>
                            <td>{getVal(data, "InvNo", "invNo")}</td>
                          </tr>
                          <tr>
                            <td style={{ fontWeight: "bold", padding: "3px 0" }}>Broker</td>
                            <td>:</td>
                            <td>{getVal(data, "BrokerName", "brokerName")}</td>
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
                        <colgroup>
                          {COL_WIDTHS.map((w, idx) => (
                            <col key={idx} style={{ width: w }} />
                          ))}
                        </colgroup>
                        <thead>
                          <tr style={{ fontSize: 12.5 }}>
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

            <div style={{ marginTop: 8 }} />

            {isLastPage && (
              <div style={{ pageBreakInside: "avoid", breakInside: "avoid", width: "100%" }}>
                <table
                  style={{
                    width: "100%",
                    border: line,
                    borderCollapse: "collapse"
                  }}
                >
                  <tbody>
                    <tr style={{ fontSize: 13 }}>
                      <td
                        style={{
                          width: "10%",
                          borderRight: line,
                          fontWeight: "bold",
                          padding: "3px 5px",
                          textAlign: "center"
                        }}
                      >
                        Total :
                      </td>
                      <td style={{ width: "10%" }} />
                      <td style={{ width: "16%", fontWeight: "bold", padding: "3px 6px", textAlign: "left" }}>
                        {totalCts}
                      </td>
                      <td style={{ width: "64%", fontWeight: "bold", textAlign: "right", padding: "3px 12px 3px 5px" }}>
                        {totalAmt}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <hr style={{ border: "none", borderTop: "1px solid #585858", margin: "4px 0" }} />

                <div style={{ border: line }}>
                  <div style={{ height: 42, lineHeight: "42px", paddingLeft: 14 }}>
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
                    fontSize: 11,
                    textAlign: "justify",
                    marginTop: 8,
                    lineHeight: 1.35,
                    wordSpacing: 3
                  }}
                >
                  {conditions}
                </div>

                <table style={{ width: "100%", marginTop: 24, borderCollapse: "collapse" }}>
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
