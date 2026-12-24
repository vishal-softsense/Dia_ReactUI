import React from "react";
import { renderCompanyFooter } from "../../helpers/companyFooterLink";
import {
  FALLBACK_MEMO_CONDITIONS,
  fmtCaratNum,
  fmtDateSlash,
  fmtNum,
  fmtQty,
  getVal,
  paginateStella,
  resolveTransactionPrintTotals
} from "../shared/printUtils";

// MVC Views/GeneralMemo/MixMemoOutPrint_Single.cshtml (MixMemoUSA_Stella) — 25/22 records per page
const ITEMS_PER_PAGE = 25;
const LAST_PAGE_ITEMS = 22;
const FONT_BODY = "Verdana, Arial, sans-serif";
const FS = 13;
const FS_COMPANY = 14;
const FS_TITLE = 24;
const FS_COMPANY_ADDR = 12; // company address — smaller than name
const FS_PARTY_ADDR = 11; // AddressLine 1,2,3 — small
const FS_META = 11;
const FS_ITEM_HDR = 12;
const FS_ITEM = 10.5;
const ROW_H = 22;
const COL_W_WITH_JEW = ["5%", "14%", "4.5%", "6.5%", "9%", "7.5%", "27.5%", "12%", "14%"];
const COL_W_NO_JEW = ["5%", "15%", "5%", "8%", "39%", "12%", "16%"];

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
  return Number.isFinite(n) && n > 0 ? fmtCaratNum(n) : "-";
};

const th = {
  background: "#BFBFBF",
  border: "1px solid #000",
  padding: "4px 2px",
  textAlign: "center",
  fontFamily: FONT_BODY,
  fontWeight: "bold",
  whiteSpace: "nowrap"
};
const td = {
  borderLeft: "1px solid #000",
  borderRight: "1px solid #000",
  borderTop: "none",
  borderBottom: "none",
  padding: "1px 4px",
  textAlign: "center",
  verticalAlign: "middle",
  height: ROW_H,
  lineHeight: 1.2,
  fontFamily: FONT_BODY
};
const tdFull = {
  ...td,
  border: "1px solid #000"
};
const tdRight = { ...td, textAlign: "right", paddingRight: 6, paddingLeft: 2 };

const MixMemoStellaFormat = ({ data, items, totals, company, logoUrl, isCurrentStatus }) => {
  const hasJewellery = (items || []).some(isJewelleryRow);
  const colW = hasJewellery ? COL_W_WITH_JEW : COL_W_NO_JEW;
  const colCount = colW.length;
  const pages = paginateStella(items, ITEMS_PER_PAGE, LAST_PAGE_ITEMS);
  const conditions = company.memoConditions || company.saleConditions || FALLBACK_MEMO_CONDITIONS;
  const information = company.information || getVal(data, "Information") || "";

  const {
    amountHeader,
    getItemAmount,
    subTotal,
    chargesVal,
    discountVal,
    grandTotal
  } = resolveTransactionPrintTotals(data, items, company);

  const renderAddressBox = (legend) => {
    const partyName = getVal(data, "PartyName", "partyName");
    const addr1 = getVal(data, "AddressLine1", "addressLine1");
    const addr2 = getVal(data, "AddressLine2", "addressLine2");
    const rawAddr3 = getVal(data, "AddressLine3", "addressLine3");
    const city = getVal(data, "CityCode", "cityCode", "City", "city");
    const state = getVal(data, "StateCode", "stateCode", "State", "state");
    const zip = getVal(data, "ZipCode", "zipCode", "Zipcode", "zipcode", "Zip", "zip");

    const hasCityStateZip = Boolean(city || state || zip);
    // Avoid duplicating City/State/Zip when AddressLine3 was enriched with them
    const addr3 = hasCityStateZip && rawAddr3
      ? String(rawAddr3)
          .split(/\r?\n/)
          .filter((line) => {
            const low = line.toLowerCase();
            if (city && low.includes(String(city).toLowerCase())) return false;
            if (zip && low.includes(String(zip).toLowerCase())) return false;
            return true;
          })
          .join("\n")
          .trim()
      : rawAddr3;

    return (
      <fieldset
        className="mix-memo-address-box"
        style={{
          border: "1px solid #000",
          borderRadius: 12,
          padding: "6px 12px 8px 10px",
          minHeight: 120,
          margin: 0,
          fontFamily: FONT_BODY,
          boxSizing: "border-box"
        }}
      >
        <legend
          style={{
            float: "none",
            fontWeight: "bold",
            fontSize: FS,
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
          {legend}
        </legend>
        <div style={{ fontSize: FS, lineHeight: 1.35, marginBottom: 2, fontFamily: FONT_BODY }}>
          {partyName}
        </div>
        {addr1 ? (
          <div className="mix-memo-addr-line" style={{ lineHeight: 1.3, fontSize: FS_PARTY_ADDR, marginBottom: 2, fontFamily: FONT_BODY }}>
            {addr1}
          </div>
        ) : null}
        {addr2 ? (
          <div className="mix-memo-addr-line" style={{ lineHeight: 1.3, fontSize: FS_PARTY_ADDR, marginBottom: 2, fontFamily: FONT_BODY }}>
            {addr2}
          </div>
        ) : null}
        {addr3 ? (
          <div className="mix-memo-addr-line" style={{ lineHeight: 1.3, fontSize: FS_PARTY_ADDR, marginBottom: 2, fontFamily: FONT_BODY }}>
            {addr3}
          </div>
        ) : null}
        {hasCityStateZip ? (
          <div className="mix-memo-addr-line" style={{ lineHeight: 1.3, fontSize: FS_PARTY_ADDR, marginBottom: 2, fontFamily: FONT_BODY }}>
            {city ? <span><strong>City:</strong> {city}&nbsp;&nbsp;&nbsp;&nbsp;</span> : null}
            {state ? <span><strong>State:</strong> {state}&nbsp;&nbsp;&nbsp;&nbsp;</span> : null}
            {zip ? <span><strong>Zipcode:</strong> {zip}</span> : null}
          </div>
        ) : null}
      </fieldset>
    );
  };

  return (
    <div className="mix-memo-stella-root" style={{ fontFamily: FONT_BODY, fontSize: FS, color: "#000" }}>
      {pages.map((pageItems, pageIdx) => {
        const isLastPage = pageIdx === pages.length - 1;
        // Always fill to page capacity — print stays a complete set for any record count
        const fillTo = isLastPage ? LAST_PAGE_ITEMS : ITEMS_PER_PAGE;
        const srNoStart = pages.slice(0, pageIdx).reduce((sum, p) => sum + p.length, 0) + 1;
        let srNo = srNoStart;

        return (
          <div
            key={pageIdx}
            className={`mix-memo-stella-page mix-memo-print-page-block${isLastPage ? "" : " page-break"}${pageIdx > 0 ? " mix-memo-print-page-next" : ""
              }`}
            style={{
              fontFamily: FONT_BODY,
              fontSize: FS,
              color: "#000",
              ...(pageIdx > 0 ? { marginTop: 10 } : {})
            }}
          >
            {/* HEADER — MVC */}
            <table style={{ width: "100%", paddingBottom: 6, fontFamily: FONT_BODY }}>
              <tbody>
                <tr>
                  <td style={{ width: "13%", verticalAlign: "top", paddingRight: 8 }}>
                    {logoUrl ? (
                      <img
                        src={logoUrl}
                        alt="Logo"
                        className="mix-memo-stella-logo"
                        style={{ width: 90, maxWidth: "100%", height: "auto", objectFit: "contain", display: "block" }}
                      />
                    ) : null}
                  </td>
                  <td style={{ width: "55%", verticalAlign: "top", fontSize: FS_COMPANY_ADDR, fontFamily: FONT_BODY }}>
                    <div className="mix-memo-company-name" style={{ fontWeight: "bold", fontSize: FS_COMPANY, fontFamily: FONT_BODY }}>
                      {company.companyName}
                    </div>
                    <div className="mix-memo-company-detail" style={{ marginTop: 2, fontSize: FS_COMPANY_ADDR, fontFamily: FONT_BODY }}>
                      {company.companyAddress}
                    </div>
                    <div className="mix-memo-company-detail" style={{ fontSize: FS_COMPANY_ADDR, fontFamily: FONT_BODY }}>
                      {company.companyAddress1}
                    </div>
                    <div className="mix-memo-company-detail" style={{ fontSize: FS_COMPANY_ADDR, fontFamily: FONT_BODY }}>
                      {company.companyAddress2}
                    </div>
                    <div className="mix-memo-company-detail" style={{ marginTop: 3, fontSize: FS_COMPANY_ADDR, fontFamily: FONT_BODY }}>
                      <b>Tel:</b>&nbsp;&nbsp;{company.companyPhone}
                    </div>
                    <div className="mix-memo-company-detail" style={{ marginTop: 2, fontSize: FS_COMPANY_ADDR, fontFamily: FONT_BODY }}>
                      <b>Email:</b>&nbsp;&nbsp;{company.companyEmail}
                    </div>
                  </td>
                  <td style={{ width: "32%", verticalAlign: "top", fontFamily: FONT_BODY }}>
                    <div
                      className="mix-memo-title"
                      style={{
                        textAlign: "left",
                        fontWeight: "bold",
                        fontSize: FS_TITLE,
                        paddingTop: 2,
                        fontFamily: FONT_BODY,
                        whiteSpace: "nowrap"
                      }}
                    >
                      GENERAL MEMO
                    </div>
                    {isCurrentStatus ? (
                      <div style={{ fontWeight: "bold", fontSize: FS, color: "#555", marginTop: 2 }}>CURRENT STATUS</div>
                    ) : null}
                    <table style={{ width: "100%", fontSize: FS, marginTop: 6, fontFamily: FONT_BODY }}>
                      <tbody>
                        <tr>
                          <td style={{ width: "40%" }}>
                            <b>Date :</b>
                          </td>
                          <td style={{ width: "5%" }} />
                          <td>{fmtDateSlash(getVal(data, "TrnDate", "trnDate"))}</td>
                        </tr>
                        <tr>
                          <td style={{ padding: "3px 0" }}>
                            <b>Memo # :</b>
                          </td>
                          <td style={{ width: "5%", padding: "3px 0" }} />
                          <td style={{ padding: "3px 0" }}>{getVal(data, "InvNo", "invNo")}</td>
                        </tr>
                        <tr>
                          <td>
                            <b>Printed On :</b>
                          </td>
                          <td style={{ width: "5%" }} />
                          <td>{fmtDateSlash(getVal(data, "RoundDate", "roundDate") || new Date())}</td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Consigned To / Ship To */}
            <table style={{ width: "100%", marginTop: 6 }}>
              <tbody>
                <tr>
                  <td style={{ width: "50%", paddingRight: 20, verticalAlign: "top" }}>
                    {renderAddressBox("Consigned To:")}
                  </td>
                  <td style={{ width: "50%", paddingLeft: 20, verticalAlign: "top" }}>
                    {renderAddressBox("Ship To:")}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Information — auto height so lines never clip or collide with table below */}
            <div
              className="mix-memo-stella-info"
              style={{
                fontSize: 10.5,
                textAlign: "justify",
                margin: "8px 0",
                lineHeight: 1.28,
                overflow: "visible",
                fontFamily: "Segoe UI, Verdana, Arial, sans-serif"
              }}
            >
              {information}
            </div>

            {/* Meta table */}
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                marginBottom: 6,
                fontSize: FS_META,
                fontFamily: FONT_BODY
              }}
            >
              <thead>
                <tr style={{ fontWeight: "bold" }}>
                  {["CONTACT", "SALES PERSON", "CUST ORDER #", "SHIP VIA", "TRACKING #", "REPORT BY"].map((h) => (
                    <th key={h} style={{ ...th, fontSize: FS_META }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={tdFull} />
                  <td style={tdFull}>{getVal(data, "SalesPersons", "salesPersons")}</td>
                  <td style={tdFull} />
                  <td style={tdFull}>{getVal(data, "ShipVia", "shipVia")}</td>
                  <td style={tdFull}>{getVal(data, "Tracking", "tracking")}</td>
                  <td style={tdFull} />
                </tr>
              </tbody>
            </table>

            {/* Items */}
            <table
              className="mix-memo-stella-items"
              style={{ width: "100%", borderCollapse: "collapse", fontFamily: FONT_BODY, tableLayout: "fixed" }}
            >
              <thead>
                <tr style={{ fontSize: hasJewellery ? 11 : FS_ITEM_HDR }}>
                  {(hasJewellery
                    ? ["Sr No", "Stock #", "QTY", "WT.", "Gross Wt", "Dia. Ct", "DESCRIPTION", "Price/Carat", amountHeader]
                    : ["Sr No", "Stock #", "QTY", "WT.", "DESCRIPTION", "Price/Carat", amountHeader]
                  ).map((h, col) => (
                    <th key={h} style={{ ...th, fontSize: hasJewellery ? 11 : FS_ITEM_HDR, border: "1px solid #000", width: colW[col] }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((item, idx) => {
                  const descCol = hasJewellery ? 6 : 4;
                  const priceCol = hasJewellery ? 7 : 5;
                  const amtCol = hasJewellery ? 8 : 6;
                  return (
                    <tr key={idx} className="mix-memo-item-row" style={{ fontSize: FS_ITEM, fontFamily: FONT_BODY, height: ROW_H }}>
                      <td style={{ ...td, width: colW[0], fontSize: FS_ITEM }}>{srNo++}</td>
                      <td style={{ ...td, width: colW[1], textAlign: "left", paddingLeft: 4, paddingRight: 4, fontSize: FS_ITEM, whiteSpace: "nowrap" }}>
                        {getVal(item, "Lotno", "lotNo", "StockNo", "stockNo")}
                      </td>
                      <td style={{ ...tdRight, width: colW[2], paddingRight: 5, fontSize: FS_ITEM }}>
                        {fmtQty(getVal(item, "Qty", "qty", "Pcs", "pcs"))}
                      </td>
                      <td style={{ ...tdRight, width: colW[3], paddingRight: 8, fontSize: FS_ITEM }}>
                        {fmtCaratNum(getVal(item, "Weight", "weight", "Carats", "carats"))}
                      </td>
                      {hasJewellery ? (
                        <>
                          <td style={{ ...tdRight, width: colW[4], paddingRight: 8, fontSize: FS_ITEM }}>
                            {fmtJewOnlyWt(item, "GrossWeight", "grossWeight")}
                          </td>
                          <td style={{ ...tdRight, width: colW[5], paddingRight: 8, fontSize: FS_ITEM }}>
                            {fmtJewOnlyWt(item, "TotalDiamondCarat", "totalDiamondCarat")}
                          </td>
                        </>
                      ) : null}
                      <td style={{ ...td, width: colW[descCol], textAlign: "left", fontSize: FS_ITEM }}>
                        {getVal(item, "Description", "description", "ItemName", "itemName")}
                      </td>
                      <td style={{ ...tdRight, width: colW[priceCol], fontSize: FS_ITEM, whiteSpace: "nowrap" }}>
                        {fmtNum(getVal(item, "PricePerCarat", "pricePerCarat", "Rate", "rate"), 2)}
                      </td>
                      <td style={{ ...tdRight, width: colW[amtCol], fontSize: FS_ITEM, whiteSpace: "nowrap" }}>
                        {fmtNum(getItemAmount(item), 2)}
                      </td>
                    </tr>
                  );
                })}
                {/* Fill empty rows to capacity on every page — complete set for any record count */}
                {Array.from({ length: Math.max(0, fillTo - pageItems.length) }).map((_, i) => (
                  <tr key={`e-${i}`} className="mix-memo-empty-row" style={{ height: ROW_H }}>
                    {
                      Array.from({ length: colCount }).map((__, c) => (
                        <td
                          key={c}
                          style={{
                            borderLeft: "1px solid #000",
                            borderRight: "1px solid #000",
                            borderTop: "none",
                            borderBottom: "none",
                            height: ROW_H,
                            width: colW[c]
                          }}
                        >
                          &nbsp;
                        </td>
                      ))
                    }
                  </tr>
                ))}
                {!isLastPage && (
                  <tr>
                    {
                      Array.from({ length: colCount }).map((_, c) => (
                        <td key={c} style={{ borderBottom: "1px solid #000", width: colW[c] }} />
                      ))
                    }
                  </tr>
                )}
                {isLastPage && (
                  <tr style={{ borderTop: "1px solid #000", borderBottom: "1px solid #000" }}>
                    <td style={{ ...tdFull, width: colW[0] }} />
                    <td style={{ ...tdFull, width: colW[1] }} />
                    <td style={{ ...tdFull, width: colW[2], textAlign: "right", paddingRight: 5, verticalAlign: "top", fontSize: FS }}>
                      {fmtQty(totals.qty)}
                    </td>
                    <td style={{ ...tdFull, width: colW[3], textAlign: "right", paddingRight: 8, verticalAlign: "top", fontSize: FS }}>
                      {fmtCaratNum(totals.wt)}
                    </td>
                    {hasJewellery ? (
                      <>
                        <td style={{ ...tdFull, width: colW[4], textAlign: "right", paddingRight: 8, verticalAlign: "top", fontSize: FS }}>
                          {(Number(totals.grossWt) || 0) > 0 ? fmtCaratNum(totals.grossWt) : "-"}
                        </td>
                        <td style={{ ...tdFull, width: colW[5], textAlign: "right", paddingRight: 8, verticalAlign: "top", fontSize: FS }}>
                          {(Number(totals.tdc) || 0) > 0 ? fmtCaratNum(totals.tdc) : "-"}
                        </td>
                      </>
                    ) : null}
                    <td style={{ ...tdFull, width: colW[hasJewellery ? 6 : 4] }} />
                    <td
                      style={{
                        ...tdFull,
                        width: colW[hasJewellery ? 7 : 5],
                        paddingLeft: 4,
                        paddingRight: 6,
                        fontSize: FS_ITEM_HDR,
                        lineHeight: 1.45,
                        textAlign: "right",
                        height: "auto",
                        verticalAlign: "top"
                      }}
                    >
                      Sub Total
                      <br />
                      Charges
                      <br />
                      Discount
                      <br />
                      <b style={{ fontSize: 14 }}>TOTAL</b>
                    </td>
                    <td
                      style={{
                        ...tdFull,
                        width: colW[hasJewellery ? 8 : 6],
                        textAlign: "right",
                        paddingRight: 6,
                        paddingLeft: 2,
                        fontSize: 12,
                        lineHeight: 1.45,
                        height: "auto",
                        verticalAlign: "top",
                        whiteSpace: "nowrap"
                      }}
                    >
                      {fmtNum(subTotal, 2)}
                      <br />
                      {fmtNum(chargesVal, 2)}
                      <br />
                      {fmtNum(discountVal, 2)}
                      <br />
                      {fmtNum(grandTotal, 2)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            <div className="mix-memo-stella-footer-block">
              <div className="mix-memo-stella-signature" style={{ marginTop: 10 }}>
                <span style={{ fontSize: 12.5, fontFamily: FONT_BODY }}>Signature:</span>
                <span
                  style={{
                    display: "inline-block",
                    borderBottom: "1px solid #000",
                    width: 280,
                    marginLeft: 10
                  }}
                />
              </div>

              {/* MemoConditions — compact auto height so signature+conditions stay on same print page */}
              <div
                className="mix-memo-stella-conditions"
                style={{
                  fontSize: 10.5,
                  textAlign: "justify",
                  maxHeight: 62,
                  margin: "6px 0",
                  lineHeight: 1.3,
                  overflow: "hidden",
                  fontFamily: "Segoe UI, Verdana, Arial, sans-serif"
                }}
              >
                {conditions}
              </div>

              <table className="mix-memo-footer" style={{ width: "100%", fontFamily: FONT_BODY, fontSize: 12.5 }}>
                <tbody>
                  <tr>
                    <td style={{ width: "50%", textAlign: "left", fontSize: 12 }}>{renderCompanyFooter(company.companyFooter)}</td>
                    <td style={{ width: "50%", textAlign: "right", fontSize: 12 }}>{pageIdx + 1}</td>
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

export default MixMemoStellaFormat;
