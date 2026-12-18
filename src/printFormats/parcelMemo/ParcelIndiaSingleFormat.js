import React from "react";
import { renderCompanyFooter } from "../../helpers/companyFooterLink";
import { FALLBACK_MEMO_CONDITIONS, fmtCarat, fmtDate, fmtNum, getVal, paginateFixed } from "../shared/printUtils";

const PAGE_SIZE = 40;
const line = "2px solid #585858";
const COL_WIDTHS = ["4%", "11%", "5%", "6%", "5%", "5%", "4%", "4%", "4%", "4%", "5%", "9%", "14%", "6%", "14%"];

const thBase = {
  borderLeft: line,
  borderRight: line,
  borderBottom: line,
  textAlign: "center",
  fontSize: 12.5,
  fontWeight: "bold",
  padding: "3px 2px",
  whiteSpace: "nowrap"
};

const tdBase = {
  borderLeft: line,
  borderRight: line,
  borderTop: "none",
  borderBottom: "none",
  padding: "1.5px 3px",
  textAlign: "center",
  fontSize: 11.5,
  lineHeight: 1.2,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis"
};

const ParcelIndiaSingleFormat = ({ data, items, totals, company, logoUrl }) => {
  const list = items || [];
  const pages = paginateFixed(list, PAGE_SIZE);
  const conditions = company?.memoConditions || FALLBACK_MEMO_CONDITIONS;
  const companyName = company?.companyName || "";

  let totalCtsNum = Number(totals?.wt);
  let totalAmtNum = Number(totals?.amount);
  if (!Number.isFinite(totalCtsNum) || (!totalCtsNum && list.length)) {
    totalCtsNum = list.reduce((acc, it) => acc + (Number(getVal(it, "Carats", "carats", "Weight", "weight")) || 0), 0);
  }
  if (!Number.isFinite(totalAmtNum) || (!totalAmtNum && list.length)) {
    totalAmtNum = list.reduce(
      (acc, it) => acc + (Number(getVal(it, "Amount", "amount", "MasterCurrencyAmount", "masterCurrencyAmount")) || 0),
      0
    );
  }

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
          .india-single-print-container,
          .india-single-print-container .india-single-page,
          .india-single-print-container .header-box {
            overflow: visible !important;
          }
          .india-single-print-container .india-single-page-last {
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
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
          padding: 0 6px;
          line-height: 1.1;
          font-size: 18px;
          font-weight: normal;
          white-space: nowrap;
          z-index: 5;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .india-single-print-container .top-shree .stick {
          font-size: 16px;
          position: relative;
          top: -3px;
        }
      `}</style>

      {pages.map((pageItems, pageIdx) => {
        const isFirstPage = pageIdx === 0;
        const isLastPage = pageIdx === pages.length - 1;
        let rowNo = pageIdx * PAGE_SIZE + 1;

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
                          <div style={{ fontSize: 20, letterSpacing: 0.8, fontWeight: 500 }}>{companyName}</div>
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
                            borderTop: line,
                            textAlign: "center",
                            fontWeight: "bold",
                            fontSize: 22,
                            lineHeight: 1.2,
                            padding: "2px 0"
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

            <div style={{ border: line, marginTop: isFirstPage ? -2 : 4, boxSizing: "border-box" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  <tr>
                    <td style={{ padding: "6px 14px 8px", borderBottom: line }}>
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                        <tbody>
                          <tr>
                            <td style={{ width: "9%", fontWeight: "bold", padding: "3px 0" }}>M/S</td>
                            <td style={{ width: "2%" }}>:</td>
                            <td style={{ width: "44%" }}>{getVal(data, "PartyName", "partyName")}</td>
                            <td style={{ width: "13%", fontWeight: "bold", paddingLeft: 12 }}>Issue Date</td>
                            <td style={{ width: "2%" }}>:</td>
                            <td style={{ width: "18%" }}>{fmtDate(getVal(data, "TrnDate", "trnDate"))}</td>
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
                      <table
                        className="memo-table"
                        style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}
                      >
                        <colgroup>
                          {COL_WIDTHS.map((w, idx) => (
                            <col key={idx} style={{ width: w }} />
                          ))}
                        </colgroup>
                        <thead>
                          <tr>
                            {[
                              "No",
                              "Stone Id",
                              "Shp",
                              "Cts",
                              "Col",
                              "Cla",
                              "Cu",
                              "Po",
                              "Sy",
                              "Fl",
                              "Lab",
                              "Rate",
                              "Certi No",
                              "Disc",
                              "Amt"
                            ].map((h, idx) => (
                              <th
                                key={h}
                                style={{
                                  ...thBase,
                                  borderLeft: idx === 0 ? "none" : line,
                                  borderRight: idx === 14 ? "none" : line,
                                  textAlign: idx === 3 || idx === 13 ? "left" : "center"
                                }}
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {pageItems.map((item, idx) => {
                            const backRaw = getVal(item, "Back", "back", "discount");
                            const disc =
                              backRaw === "" || backRaw === null || backRaw === undefined
                                ? "0.00"
                                : fmtNum(backRaw, 2);
                            const amtVal = getVal(item, "Amount", "amount", "MasterCurrencyAmount", "masterCurrencyAmount");
                            return (
                              <tr key={idx}>
                                <td style={{ ...tdBase, borderLeft: "none" }}>{rowNo++}</td>
                                <td style={tdBase}>{getVal(item, "Lotno", "lotNo", "lotno", "StockNo", "stockNo")}</td>
                                <td style={tdBase}>{getVal(item, "ShapeId", "shapeId", "shape")}</td>
                                <td style={{ ...tdBase, textAlign: "left" }}>
                                  {fmtCarat(getVal(item, "Carats", "carats", "Weight", "weight"))}
                                </td>
                                <td style={tdBase}>{getVal(item, "ColorId", "colorId", "color")}</td>
                                <td style={tdBase}>{getVal(item, "ClarityId", "clarityId", "clarity")}</td>
                                <td style={tdBase}>{getVal(item, "PropId", "propId", "cut")}</td>
                                <td style={tdBase}>{getVal(item, "PolishId", "polishId", "polish")}</td>
                                <td style={tdBase}>{getVal(item, "SymId", "symId", "symmetry")}</td>
                                <td style={tdBase}>{getVal(item, "FLId", "flId", "fl")}</td>
                                <td style={tdBase}>{getVal(item, "CertId", "certId", "lab")}</td>
                                <td style={{ ...tdBase, textAlign: "right" }}>
                                  {fmtNum(getVal(item, "Rate", "rate", "PricePerCarat", "pricePerCarat"), 2)}
                                </td>
                                <td style={tdBase}>{getVal(item, "CertificateNo", "certificateNo")}</td>
                                <td style={{ ...tdBase, textAlign: "right" }}>{disc}</td>
                                <td style={{ ...tdBase, borderRight: "none", textAlign: "right" }}>
                                  {fmtNum(amtVal, 2)}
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
                <table style={{ width: "100%", border: line, borderCollapse: "collapse" }}>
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
                        {fmtCarat(totalCtsNum)}
                      </td>
                      <td style={{ width: "64%", fontWeight: "bold", textAlign: "right", padding: "3px 12px 3px 5px" }}>
                        {fmtNum(totalAmtNum, 2)}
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
                        letterSpacing: 0.3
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
                          <div style={{ borderTop: line }} />
                          <div style={{ fontSize: 12, marginTop: 4, textAlign: "center" }}>
                            Receiver&apos;s Sign
                          </div>
                        </div>
                      </td>
                      <td style={{ width: "50%", textAlign: "right", verticalAlign: "top" }}>
                        <div style={{ width: 200, marginLeft: "auto" }}>
                          <div style={{ borderTop: line }} />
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

export default ParcelIndiaSingleFormat;
