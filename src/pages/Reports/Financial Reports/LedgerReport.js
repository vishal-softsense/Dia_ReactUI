import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { renderCompanyFooter, renderCompanyFooterHtml } from "../../../helpers/companyFooterLink";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
    Button,
    Card,
    CardBody,
    Col,
    Container,
    DropdownItem,
    DropdownMenu,
    DropdownToggle,
    FormGroup,
    Input,
    Label,
    Modal,
    ModalBody,
    ModalFooter,
    ModalHeader,
    Row,
    Spinner,
    Table,
    UncontrolledDropdown
} from "reactstrap";
import Select from "react-select";
import { toast, ToastContainer } from "react-toastify";

import BreadCrumb from "../../../Components/Common/BreadCrumb";
import { useSettingReportDates } from "../../../Components/Hooks/useSettingReportDates";
import { formatCarat, getCachedCaratFormat } from "../../../helpers/caratFormatDefaults";
import useViewportTableHeight from "../../../helpers/useViewportTableHeight";
import {
    getAccGrpMasters,
    getLedgerReportList1,
    getLedgerReportLists,
    getLedgerReportPrintJS
} from "../../../helpers/fakebackend_helper";
import {
    getCachedReportCompany,
    getReportCompanySettings,
    resolveCompanyLogoUrl
} from "../../../helpers/reportCompanyDefaults";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const REPORT_STYLES = [
    { value: "Dual Ledger", label: "Dual Ledger" },
    { value: "Running Balance Ledger", label: "Running Balance Ledger" }
];

const JV_LINK_TYPES = new Set(["JV", "JVPAY", "JVREC", "PAY", "REC", "IPAY", "IREC"]);

const fmtPrintAmt = (value) => {
    const n = Number(value);
    if (Number.isNaN(n)) return "0.00";
    return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const escapeHtml = (value) =>
    String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

/**
 * Builds HTML matching MVC Views/AccReport/LedgerReportJS_Print.cshtml
 * (tight spacing — no empty filler rows that create blank print pages).
 */
const writeLedgerPrintWindow = (printWin, printData, company) => {
    if (!printWin || printWin.closed) {
        throw new Error("Print window was closed.");
    }

    const items = Array.isArray(printData?.Items || printData?.items)
        ? printData.Items || printData.items
        : [];
    // Browser print fits fewer rows than Rotativa PDF — keep pages compact
    const rowsPerPage = 28;
    const totalItems = items.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage) || 1);

    const partyName = printData?.PartyName || printData?.partyName || "";
    const throuhDate = printData?.ThrouhDate || printData?.throuhDate || printData?.DateRange || "";
    const toDate = printData?.ToDate || printData?.toDate || printData?.GenerateDate || "";
    const balanceAmt = printData?.BalanceAmt ?? printData?.balanceAmt ?? 0;
    const address1 = printData?.AddressLine1 || printData?.addressLine1 || "";
    const address2 = printData?.AddressLine2 || printData?.addressLine2 || "";
    const address3 = printData?.AddressLine3 || printData?.addressLine3 || "";

    const logo = resolveCompanyLogoUrl(company?.companyLogo) || "";
    const companyName = company?.companyName || "";
    const companyAdd = company?.companyAddress || "";
    const companyAdd1 = company?.companyAddress1 || "";
    const companyAdd2 = company?.companyAddress2 || "";
    const companyNum = company?.companyPhone || "";
    const companyEmail = company?.companyEmail || "";
    const companyFooter = company?.companyFooter || "";

    const renderHeader = () => `
        <table class="hdr-table">
            <tr>
                <td class="hdr-logo">
                    ${logo ? `<img src="${escapeHtml(logo)}" alt="" onerror="this.style.display='none'" />` : ""}
                </td>
                <td class="hdr-company">
                    <div class="co-name">${escapeHtml(companyName)}</div>
                    <div>${escapeHtml(companyAdd)}</div>
                    <div>${escapeHtml(companyAdd1)}</div>
                    <div>${escapeHtml(companyAdd2)}</div>
                    <div class="co-contact"><b>Tel:</b>&nbsp;&nbsp;${escapeHtml(companyNum)}</div>
                    <div class="co-contact"><b>Email:</b>&nbsp;&nbsp;${escapeHtml(companyEmail)}</div>
                </td>
                <td class="hdr-title">
                    <div class="statement-word">STATEMENT</div>
                </td>
            </tr>
        </table>

        <table class="meta-table">
            <tr>
                <td class="meta-left">
                    <fieldset class="address-box">
                        <legend>Consigned To:</legend>
                        <div class="party-name">${escapeHtml(partyName)}</div>
                        ${address1 ? `<div>${escapeHtml(address1)}</div>` : ""}
                        ${address2 ? `<div>${escapeHtml(address2)}</div>` : ""}
                        ${address3 ? `<div>${escapeHtml(address3)}</div>` : ""}
                    </fieldset>
                </td>
                <td class="meta-gap"></td>
                <td class="meta-right">
                    <div class="statement-box">
                        <div class="statement-title">Statement Period</div>
                        <div class="statement-content">${escapeHtml(throuhDate)}</div>
                    </div>
                    <div class="generated-on">Generated on ${escapeHtml(toDate)}</div>
                </td>
            </tr>
        </table>`;

    let pagesHtml = "";
    for (let page = 0; page < totalPages; page++) {
        const isLastPage = page === totalPages - 1;
        const skip = page * rowsPerPage;
        const pageItems = items.slice(skip, skip + rowsPerPage);
        let srNo = skip + 1;

        const rowsHtml = pageItems
            .map((item) => {
                const jv = item.JVDate || item.jvDate || "";
                const vtype = item.VType || item.vType || "";
                const account = item.Account || item.account || "";
                const invNo = item.InvNo || item.invNo || "";
                const debit = item.StockDebit ?? item.stockDebit;
                const credit = item.StockCredit ?? item.stockCredit;
                const bal = item.StockFinalAmount ?? item.stockFinalAmount;
                const row = `
                    <tr>
                        <td class="c-sr">${srNo}</td>
                        <td class="c-date">${escapeHtml(jv)}</td>
                        <td class="c-type">${escapeHtml(vtype)}</td>
                        <td class="c-desc">${escapeHtml(account)}</td>
                        <td class="c-ref">${escapeHtml(invNo)}</td>
                        <td class="c-amt">${fmtPrintAmt(debit)}</td>
                        <td class="c-amt">${fmtPrintAmt(credit)}</td>
                        <td class="c-amt">${fmtPrintAmt(bal)}</td>
                    </tr>`;
                srNo += 1;
                return row;
            })
            .join("");

        const totalsRow = isLastPage
            ? `<tr class="total-row">
                    <td colspan="6"></td>
                    <td colspan="2" class="total-amt">${fmtPrintAmt(balanceAmt)}</td>
               </tr>`
            : "";

        pagesHtml += `
            <div class="print-page${page < totalPages - 1 ? " page-break" : ""}">
                ${renderHeader()}
                <table class="invoice-item-table">
                    <thead>
                        <tr>
                            <th>Sr No</th>
                            <th>DATE</th>
                            <th>Type</th>
                            <th>DESCRIPTION</th>
                            <th>REF #</th>
                            <th>CHARGES/DEBITS</th>
                            <th>CREDITS</th>
                            <th>BALANCE</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml || `<tr><td colspan="8" style="text-align:center;">&nbsp;</td></tr>`}
                        ${totalsRow}
                    </tbody>
                </table>
                <div class="page-footer">
                    <span>${renderCompanyFooterHtml(companyFooter)}</span>
                    <span>${page + 1}</span>
                </div>
            </div>`;
    }

    const html = `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8" />
    <title>Ledger_${escapeHtml(partyName)}</title>
    <style>
        * { box-sizing: border-box; }
        html, body {
            margin: 0;
            padding: 0;
            font-family: Verdana, Arial, sans-serif;
            font-size: 12px;
            color: #000;
            background: #fff;
        }
        .print-page { padding: 8px 12px 6px; }
        .page-break { page-break-after: always; break-after: page; }

        .hdr-table { width: 100%; border-collapse: collapse; margin: 0 0 4px; }
        .hdr-logo { width: 13%; vertical-align: top; }
        .hdr-logo img { width: 80px; height: auto; display: block; }
        .hdr-company { width: 48%; vertical-align: top; font-size: 12px; line-height: 1.35; padding-left: 6px; }
        .co-name { font-weight: bold; font-size: 14px; margin-bottom: 2px; }
        .co-contact { margin-top: 2px; }
        .hdr-title { width: 39%; vertical-align: middle; text-align: center; }
        .statement-word { font-weight: bold; font-size: 32px; letter-spacing: 0.5px; padding-top: 18px; }

        .meta-table { width: 100%; border-collapse: collapse; margin: 4px 0 6px; }
        .meta-left { width: 50%; vertical-align: top; padding-right: 8px; }
        .meta-gap { width: 4%; }
        .meta-right { width: 46%; vertical-align: top; padding-left: 8px; }

        .address-box {
            border: 1px solid #000;
            border-radius: 10px;
            padding: 4px 10px 6px;
            margin: 0;
            min-height: 0;
        }
        .address-box legend {
            font-weight: bold;
            font-size: 13px;
            padding: 0 8px;
            margin-left: 8px;
            background: #fff;
            border: none;
            width: auto;
        }
        .address-box div { line-height: 1.35; font-size: 13px; margin: 0 0 1px; }
        .party-name { font-size: 14px; }

        .statement-box {
            border: 1px solid #000;
            border-radius: 10px;
            overflow: hidden;
            width: 100%;
            margin: 0;
        }
        .statement-title {
            text-align: center;
            font-weight: bold;
            padding: 4px 0;
            border-bottom: 1px solid #000;
            font-size: 13px;
        }
        .statement-content {
            text-align: center;
            padding: 4px 0;
            font-size: 13px;
        }
        .generated-on {
            text-align: center;
            font-size: 13px;
            padding-top: 2px;
            margin: 0;
        }

        .invoice-item-table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
            margin: 0;
        }
        .invoice-item-table th {
            background-color: #BFBFBF !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            border: 1px solid #000;
            padding: 4px 2px;
            text-align: center;
            font-size: 8px;
            font-weight: bold;
        }
        .invoice-item-table td {
            border: 1px solid #000;
            padding: 2px 5px;
            vertical-align: middle;
            height: 20px;
            font-size: 8px;
        }
        .c-sr { text-align: left; width: 6%; }
        .c-date { text-align: left; width: 11%; }
        .c-type { text-align: left; width: 8%; }
        .c-desc { text-align: left; width: 22%; }
        .c-ref { text-align: right; width: 10%; }
        .c-amt { text-align: right; width: 14%; }

        .total-row td {
            border: 1px solid #000;
            font-weight: bold;
        }
        .total-amt {
            text-align: right !important;
            font-size: 16px !important;
            font-weight: bold;
            padding: 4px 6px !important;
        }

        .page-footer {
            margin-top: 6px;
            display: flex;
            justify-content: space-between;
            font-size: 12px;
        }

        @page { size: A4 landscape; margin: 8mm; }
        @media print {
            body { margin: 0; }
            .print-page { padding: 0; }
        }
    </style>
</head>
<body>
${pagesHtml}
<script>
    window.onload = function () {
        setTimeout(function () { window.focus(); window.print(); }, 250);
    };
</script>
</body>
</html>`;

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    try {
        printWin.focus();
    } catch {
        /* ignore */
    }
};
/** MVC Ledger.js setlink / setlink1 URL map */
const VTYPE_URL_MAP = {
    PPUR: "/purchaseparcel/edit-purchaseparcel",
    PUR: "/purchase/edit-purchase",
    SALE: "/sale/edit-sale",
    PSALE: "/saleParcel/edit-saleParcel",
    CPUR: "/mix-purchase/edit-mixpur",
    CSALE: "/mix/edit-mixdata",
    PJEW: "/jewpurchase/edit-jew-purchase",
    SJEW: "/MixSale/edit-MixSale",
    PPurRtn: "/PurchaseParcelReturn/edit-ppurchasertnview",
    PSaleRtn: "/SaleReturnPartial/edit-salereturnParcel",
    PurRtn: "/purchasereturn/edit-purchasereturn",
    SaleRtn: "/salereturn/edit-salereturn",
    CPurrtn: "/MixPurchaseReturn/edit-mixpurchasertndata",
    CSaleRtn: "/MixSaleReturn/edit-mixsalereturnParcel",
    SJEWRtn: "/MixSaleReturn/edit-mixsalereturnParcel",
    MJEW: "/mix-memo/edit-mixmemo",
    JV: "/payment/edit-journal-entry",
    JVPAY: "/payment/edit-payment?mode=jv",
    JVREC: "/payment/edit-payment?mode=jv",
    PAY: "/payment/edit-income-expense",
    REC: "/payment/edit-income-expense",
    IPAY: "/payment/edit-payment",
    IREC: "/payment/edit-payment"
};

const getRowVal = (row, ...keys) => {
    if (!row) return undefined;
    for (const key of keys) {
        if (Object.prototype.hasOwnProperty.call(row, key) && row[key] !== undefined && row[key] !== null) {
            return row[key];
        }
        const match = Object.keys(row).find((k) => k.toLowerCase() === String(key).toLowerCase());
        if (match && row[match] !== undefined && row[match] !== null) {
            return row[match];
        }
    }
    return undefined;
};

const safeText = (value) => {
    if (value === null || value === undefined || value === "" || value === "None") return "";
    return String(value);
};

const toNumber = (value) => {
    if (value === null || value === undefined || value === "") return 0;
    const n = parseFloat(String(value).replace(/,/g, ""));
    return Number.isNaN(n) ? 0 : n;
};

const formatLedgerDate = (value) => {
    if (value === null || value === undefined || value === "") return "";
    const text = String(value);

    const msMatch = /Date\((\d+)\)/.exec(text);
    if (msMatch) {
        const d = new Date(parseInt(msMatch[1], 10));
        if (!Number.isNaN(d.getTime())) {
            return `${String(d.getDate()).padStart(2, "0")}-${MONTH_NAMES[d.getMonth()]}-${d.getFullYear()}`;
        }
    }

    const d = new Date(text);
    if (!Number.isNaN(d.getTime())) {
        return `${String(d.getDate()).padStart(2, "0")}-${MONTH_NAMES[d.getMonth()]}-${d.getFullYear()}`;
    }

    return text;
};

const formatAnyDate = (dateStr) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
};

/** Running balance date: DD MMM YYYY (MVC formatDate) */
const formatRunningDate = (value) => {
    if (value === null || value === undefined || value === "") return "";
    const text = String(value);
    const msMatch = /Date\((\d+)\)/.exec(text);
    const d = msMatch ? new Date(parseInt(msMatch[1], 10)) : new Date(text);
    if (Number.isNaN(d.getTime())) return text;
    return `${String(d.getDate()).padStart(2, "0")} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
};

/**
 * MVC Dual Ledger = 1 SP row -> 1 table row (DataTables columns).
 * Right side uses Date1 / DueDate1 / VType1 / Account1 / Carats1
 * (API renames duplicate SP columns the same way MVC DataTable.Load does).
 */
const normalizeExtraCurrencies = (list = []) => {
    const seen = new Set();
    return (Array.isArray(list) ? list : [])
        .map((c) => ({
            id: Number(c?.id ?? c?.ID ?? 0),
            symbol: String(c?.symbol ?? c?.Symbol ?? c?.name ?? c?.Name ?? "").trim(),
            name: String(c?.name ?? c?.Name ?? "").trim(),
            stockCurrencyOperator:
                String(c?.stockCurrencyOperator ?? c?.StockCurrencyOperator ?? "*").trim() || "*",
            stockCurrencyRate: Number(c?.stockCurrencyRate ?? c?.StockCurrencyRate ?? 0),
            masterCurrencyOperator:
                String(c?.masterCurrencyOperator ?? c?.MasterCurrencyOperator ?? "*").trim() || "*",
            masterCurrencyRate: Number(c?.masterCurrencyRate ?? c?.MasterCurrencyRate ?? 0)
        }))
        .filter((c) => {
            if (!c.symbol || c.masterCurrencyRate === 1 || c.stockCurrencyRate === 1) return false;
            const k = c.symbol.toUpperCase();
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
        });
};

const convertStockToExtra = (stockAmt, cur) => {
    const amt = toNumber(stockAmt);
    const rate = Number(cur?.stockCurrencyRate ?? 0);
    if (amt === 0 || rate <= 0) return 0;
    return cur?.stockCurrencyOperator === "/" ? amt * rate : amt / rate;
};

const getExtraAmtFromMap = (extraMap, stockAmt, cur) => {
    const sym = cur?.symbol || "";
    if (extraMap && typeof extraMap === "object") {
        const matchKey = Object.keys(extraMap).find(
            (k) => k.toLowerCase() === sym.toLowerCase()
        );
        if (matchKey !== undefined && extraMap[matchKey] !== null && extraMap[matchKey] !== undefined) {
            return toNumber(extraMap[matchKey]);
        }
    }
    return convertStockToExtra(stockAmt, cur);
};

const mapDualLedgerRow = (row) => ({
    date: getRowVal(row, "Date", "date", "TrnDate", "trnDate"),
    dueDate: getRowVal(row, "DueDate", "dueDate"),
    vtype: safeText(getRowVal(row, "VType", "vType")),
    account: safeText(getRowVal(row, "Account", "account", "DebitAccount", "debitAccount")),
    carats: getRowVal(row, "Carats", "carats"),
    sDebit: getRowVal(row, "SDebitAmount", "sDebitAmount", "SDebit", "sDebit"),
    mDebit: getRowVal(row, "MDebitAmount", "mDebitAmount", "MDebit", "mDebit"),
    extraDebit: getRowVal(row, "ExtraDebitAmounts", "extraDebitAmounts") || {},
    invDesc: safeText(getRowVal(row, "InvDescription", "invDescription", "Description")),
    date1: getRowVal(row, "Date1", "date1", "TrnDate1", "trnDate1"),
    dueDate1: getRowVal(row, "DueDate1", "dueDate1"),
    vtype1: safeText(getRowVal(row, "VType1", "vType1")),
    account1: safeText(getRowVal(row, "Account1", "account1", "CreditAccount", "creditAccount")),
    carats1: getRowVal(row, "Carats1", "carats1"),
    sCredit: getRowVal(row, "SCreditAmount", "sCreditAmount", "SCredit", "sCredit"),
    mCredit: getRowVal(row, "MCreditAmount", "mCreditAmount", "MCredit", "mCredit"),
    extraCredit: getRowVal(row, "ExtraCreditAmounts", "extraCreditAmounts") || {},
    invDesc1: safeText(getRowVal(row, "InvDescription1", "invDescription1", "Description1")),
    gCode: getRowVal(row, "GCode", "gCode", "GCODE", "gcode", "JvCode", "jvCode"),
    vCode: getRowVal(row, "VCode", "vCode", "Vcode", "vcode", "VCODE", "InvCode", "invCode"),
    gCode1: getRowVal(row, "GCode1", "gCode1", "GCODE1", "gcode1", "JvCode1", "jvCode1"),
    vCode1: getRowVal(row, "VCode1", "vCode1", "Vcode1", "vcode1", "VCODE1", "InvCode1", "invCode1")
});

const fmtCarats = (value) => {
    if (value === null || value === undefined || value === "") return "";
    const num = Number(value);
    if (Number.isNaN(num)) return String(value);
    return formatCarat(num, getCachedCaratFormat());
};

const fmtAmt = (value) => {
    const num = toNumber(value);
    return num.toFixed(2);
};

const ledgerPrintFields = (mode, stockSymbol, masterSymbol, extraCurrencies = []) => {
    const stock = stockSymbol || "Stock";
    const master = masterSymbol || "Master";
    const extras = normalizeExtraCurrencies(extraCurrencies);
    if (mode === "running") {
        const extraFields = extras.flatMap((c) => [
            { key: `extraDebit:${c.symbol}`, symbol: c.symbol, label: `debit ${c.symbol}`, checked: true },
            { key: `extraCredit:${c.symbol}`, symbol: c.symbol, label: `credit ${c.symbol}`, checked: true },
            { key: `extraBal:${c.symbol}`, symbol: c.symbol, label: `${c.symbol} balance`, checked: true }
        ]);
        return [
            { key: "jvdate", label: "jvdate", checked: true },
            { key: "vtype", label: "type", checked: false },
            { key: "description", label: "description", checked: false },
            { key: "stockDebit", label: `debit ${stock}`, checked: true },
            { key: "stockCredit", label: `credit ${stock}`, checked: true },
            { key: "clBalance", label: "cL balance", checked: true },
            { key: "masterDebit", label: `debit ${master}`, checked: true },
            { key: "masterCredit", label: `credit ${master}`, checked: true },
            { key: "cBalance", label: "c balance", checked: true },
            ...extraFields
        ];
    }
    return [
        { key: "date", label: "Date", checked: true },
        { key: "dueDate", label: "Due Date", checked: true },
        { key: "vtype", label: "VType", checked: false },
        { key: "account", label: "Account", checked: true },
        { key: "carats", label: "Carats", checked: true },
        { key: "stockAmt", label: `${stock} Amt`, checked: true },
        { key: "masterAmt", label: `${master} Amt`, checked: true },
        ...extras.map((c) => ({
            key: `extraAmt:${c.symbol}`,
            symbol: c.symbol,
            label: `${c.symbol} Amt`,
            checked: true
        })),
        { key: "description", label: "Description", checked: false }
    ];
};

const dualPrintCell = (row, key, side, extraCurrencies = []) => {
    const credit = side === "credit";
    if (key === "date") return escapeHtml(formatLedgerDate(credit ? row.date1 : row.date));
    if (key === "dueDate") return escapeHtml(formatLedgerDate(credit ? row.dueDate1 : row.dueDate));
    if (key === "vtype") return escapeHtml(credit ? row.vtype1 : row.vtype);
    if (key === "account") return escapeHtml(credit ? row.account1 : row.account);
    if (key === "carats") return escapeHtml(fmtCarats(credit ? row.carats1 : row.carats));
    if (key === "stockAmt") return escapeHtml(fmtAmt(credit ? row.sCredit : row.sDebit));
    if (key === "masterAmt") return escapeHtml(fmtAmt(credit ? row.mCredit : row.mDebit));
    if (key.startsWith("extraAmt:")) {
        const sym = key.slice("extraAmt:".length);
        const cur = extraCurrencies.find((c) => c.symbol.toLowerCase() === sym.toLowerCase()) || { symbol: sym };
        const val = credit
            ? getExtraAmtFromMap(row.extraCredit, row.sCredit, cur)
            : getExtraAmtFromMap(row.extraDebit, row.sDebit, cur);
        return escapeHtml(fmtAmt(val));
    }
    if (key === "description") return escapeHtml(credit ? row.invDesc1 : row.invDesc);
    return "";
};

const runningPrintCell = (row, key, extraCurrencies = []) => {
    if (key === "jvdate") {
        return escapeHtml(formatRunningDate(getRowVal(row, "JVDate", "jvDate", "FormattedJvDate")));
    }
    if (key === "vtype") return escapeHtml(safeText(getRowVal(row, "VType", "vType")));
    if (key === "description") return escapeHtml(safeText(getRowVal(row, "Account", "account")));
    if (key === "stockDebit") return escapeHtml(fmtAmt(getRowVal(row, "StockDebit", "stockDebit")));
    if (key === "stockCredit") return escapeHtml(fmtAmt(getRowVal(row, "StockCredit", "stockCredit")));
    if (key === "clBalance") return escapeHtml(fmtAmt(getRowVal(row, "StockFinalAmount", "stockFinalAmount")));
    if (key === "masterDebit") return escapeHtml(fmtAmt(getRowVal(row, "MasterDebit", "masterDebit")));
    if (key === "masterCredit") return escapeHtml(fmtAmt(getRowVal(row, "MasterCredit", "masterCredit")));
    if (key === "cBalance") return escapeHtml(fmtAmt(getRowVal(row, "MasterFinalAmount", "masterFinalAmount")));
    if (key.startsWith("extraDebit:")) {
        const sym = key.slice("extraDebit:".length);
        const cur = extraCurrencies.find((c) => c.symbol.toLowerCase() === sym.toLowerCase()) || { symbol: sym };
        const map = getRowVal(row, "ExtraDebitAmounts", "extraDebitAmounts");
        return escapeHtml(fmtAmt(getExtraAmtFromMap(map, getRowVal(row, "StockDebit", "stockDebit"), cur)));
    }
    if (key.startsWith("extraCredit:")) {
        const sym = key.slice("extraCredit:".length);
        const cur = extraCurrencies.find((c) => c.symbol.toLowerCase() === sym.toLowerCase()) || { symbol: sym };
        const map = getRowVal(row, "ExtraCreditAmounts", "extraCreditAmounts");
        return escapeHtml(fmtAmt(getExtraAmtFromMap(map, getRowVal(row, "StockCredit", "stockCredit"), cur)));
    }
    if (key.startsWith("extraBal:")) {
        const sym = key.slice("extraBal:".length);
        const cur = extraCurrencies.find((c) => c.symbol.toLowerCase() === sym.toLowerCase()) || { symbol: sym };
        const map = getRowVal(row, "ExtraFinalAmounts", "extraFinalAmounts");
        return escapeHtml(fmtAmt(getExtraAmtFromMap(map, getRowVal(row, "StockFinalAmount", "stockFinalAmount"), cur)));
    }
    return "";
};

const amountAlign = (key) =>
    ["carats", "stockAmt", "masterAmt", "stockDebit", "stockCredit", "clBalance", "masterDebit", "masterCredit", "cBalance"].includes(key) ||
    key.startsWith("extraAmt:") ||
    key.startsWith("extraDebit:") ||
    key.startsWith("extraCredit:") ||
    key.startsWith("extraBal:")
        ? "text-end"
        : "text-center";

const buildCustomLedgerHtml = ({
    mode,
    fields,
    dualRows,
    runningRows,
    company,
    logoUrl,
    partyTitle,
    fromDate,
    toDate,
    extraCurrencies = []
}) => {
    const extras = normalizeExtraCurrencies(extraCurrencies);
    const selected = fields.filter((field) => field.checked);
    const headerCells = (prefix) =>
        selected
            .map(
                (field) =>
                    `<th>${escapeHtml(prefix ? `${prefix} ${field.label}` : field.label)}</th>`
            )
            .join("");
    const accountLabel = (field, side) => {
        if (field.key !== "account") return field.label;
        return side === "credit" ? "Credit Account" : "Debit Account";
    };
    const dualHeaders =
        selected
            .map((field) => `<th>${escapeHtml(accountLabel(field, "debit"))}</th>`)
            .join("") +
        selected
            .map((field) => `<th>${escapeHtml(accountLabel(field, "credit"))}</th>`)
            .join("");

    let body = "";
    let footer = "";
    if (mode === "running") {
        const totals = { stockDebit: 0, stockCredit: 0, masterDebit: 0, masterCredit: 0, extraDebit: {}, extraCredit: {} };
        extras.forEach((c) => {
            totals.extraDebit[c.symbol] = 0;
            totals.extraCredit[c.symbol] = 0;
        });
        (runningRows || []).forEach((row) => {
            const sD = toNumber(getRowVal(row, "StockDebit", "stockDebit"));
            const sC = toNumber(getRowVal(row, "StockCredit", "stockCredit"));
            totals.stockDebit += sD;
            totals.stockCredit += sC;
            totals.masterDebit += toNumber(getRowVal(row, "MasterDebit", "masterDebit"));
            totals.masterCredit += toNumber(getRowVal(row, "MasterCredit", "masterCredit"));
            const exD = getRowVal(row, "ExtraDebitAmounts", "extraDebitAmounts");
            const exC = getRowVal(row, "ExtraCreditAmounts", "extraCreditAmounts");
            extras.forEach((c) => {
                totals.extraDebit[c.symbol] += getExtraAmtFromMap(exD, sD, c);
                totals.extraCredit[c.symbol] += getExtraAmtFromMap(exC, sC, c);
            });
            body += `<tr>${selected
                .map((field) => `<td class="${amountAlign(field.key)}">${runningPrintCell(row, field.key, extras)}</td>`)
                .join("")}</tr>`;
        });
        footer = `<tr>${selected
            .map((field, index) => {
                if (index === 0) return `<td class="text-start"><strong>Grand Total:</strong></td>`;
                if (field.key === "stockDebit") return `<td class="text-end"><strong>${totals.stockDebit.toFixed(2)}</strong></td>`;
                if (field.key === "stockCredit") return `<td class="text-end"><strong>${totals.stockCredit.toFixed(2)}</strong></td>`;
                if (field.key === "masterDebit") return `<td class="text-end"><strong>${totals.masterDebit.toFixed(2)}</strong></td>`;
                if (field.key === "masterCredit") return `<td class="text-end"><strong>${totals.masterCredit.toFixed(2)}</strong></td>`;
                if (field.key.startsWith("extraDebit:")) {
                    const sym = field.key.slice("extraDebit:".length);
                    return `<td class="text-end"><strong>${(totals.extraDebit[sym] || 0).toFixed(2)}</strong></td>`;
                }
                if (field.key.startsWith("extraCredit:")) {
                    const sym = field.key.slice("extraCredit:".length);
                    return `<td class="text-end"><strong>${(totals.extraCredit[sym] || 0).toFixed(2)}</strong></td>`;
                }
                return "<td></td>";
            })
            .join("")}</tr>`;
    } else {
        const totals = { sDebit: 0, mDebit: 0, sCredit: 0, mCredit: 0, extraDebit: {}, extraCredit: {} };
        extras.forEach((c) => {
            totals.extraDebit[c.symbol] = 0;
            totals.extraCredit[c.symbol] = 0;
        });
        (dualRows || []).forEach((row) => {
            totals.sDebit += toNumber(row.sDebit);
            totals.mDebit += toNumber(row.mDebit);
            totals.sCredit += toNumber(row.sCredit);
            totals.mCredit += toNumber(row.mCredit);
            extras.forEach((c) => {
                totals.extraDebit[c.symbol] += getExtraAmtFromMap(row.extraDebit, row.sDebit, c);
                totals.extraCredit[c.symbol] += getExtraAmtFromMap(row.extraCredit, row.sCredit, c);
            });
            const cells = (side) =>
                selected
                    .map((field) => `<td class="${amountAlign(field.key)}">${dualPrintCell(row, field.key, side, extras)}</td>`)
                    .join("");
            body += `<tr>${cells("debit")}${cells("credit")}</tr>`;
        });
        const totalCell = (side, field, index) => {
            if (side === "debit" && index === 0) return `<td class="text-end"><strong>Total:</strong></td>`;
            if (field.key === "stockAmt") {
                const value = side === "credit" ? totals.sCredit : totals.sDebit;
                return `<td class="text-end"><strong>${value.toFixed(2)}</strong></td>`;
            }
            if (field.key === "masterAmt") {
                const value = side === "credit" ? totals.mCredit : totals.mDebit;
                return `<td class="text-end"><strong>${value.toFixed(2)}</strong></td>`;
            }
            if (field.key.startsWith("extraAmt:")) {
                const sym = field.key.slice("extraAmt:".length);
                const value = side === "credit" ? (totals.extraCredit[sym] || 0) : (totals.extraDebit[sym] || 0);
                return `<td class="text-end"><strong>${value.toFixed(2)}</strong></td>`;
            }
            return "<td></td>";
        };
        const closingCell = (side, field, index) => {
            if (side === "debit" && index === 0) return `<td class="text-end"><strong>Closing Bal.</strong></td>`;
            if (field.key === "stockAmt" && side === "debit" && totals.sDebit > totals.sCredit) {
                return `<td class="text-end"><strong>${(totals.sDebit - totals.sCredit).toFixed(2)}</strong></td>`;
            }
            if (field.key === "stockAmt" && side === "credit" && totals.sCredit > totals.sDebit) {
                return `<td class="text-end"><strong>${(totals.sCredit - totals.sDebit).toFixed(2)}</strong></td>`;
            }
            if (field.key === "masterAmt" && side === "debit" && totals.mDebit > totals.mCredit) {
                return `<td class="text-end"><strong>${(totals.mDebit - totals.mCredit).toFixed(2)}</strong></td>`;
            }
            if (field.key === "masterAmt" && side === "credit" && totals.mCredit > totals.mDebit) {
                return `<td class="text-end"><strong>${(totals.mCredit - totals.mDebit).toFixed(2)}</strong></td>`;
            }
            if (field.key.startsWith("extraAmt:")) {
                const sym = field.key.slice("extraAmt:".length);
                const exD = totals.extraDebit[sym] || 0;
                const exC = totals.extraCredit[sym] || 0;
                if (side === "debit" && exD > exC) {
                    return `<td class="text-end"><strong>${(exD - exC).toFixed(2)}</strong></td>`;
                }
                if (side === "credit" && exC > exD) {
                    return `<td class="text-end"><strong>${(exC - exD).toFixed(2)}</strong></td>`;
                }
            }
            return "<td></td>";
        };
        footer =
            `<tr>${selected.map((field, index) => totalCell("debit", field, index)).join("")}` +
            `${selected.map((field, index) => totalCell("credit", field, index)).join("")}</tr>` +
            `<tr>${selected.map((field, index) => closingCell("debit", field, index)).join("")}` +
            `${selected.map((field, index) => closingCell("credit", field, index)).join("")}</tr>`;
    }

    const colCount = mode === "running" ? selected.length : selected.length * 2;
    if (!body) {
        body = `<tr><td colspan="${colCount || 1}" class="text-center">No data found.</td></tr>`;
        footer = "";
    }

    const logo = logoUrl ? `<img src="${escapeHtml(logoUrl)}" alt="" style="max-height:90px;width:96px;object-fit:contain;" onerror="this.style.display='none'" />` : "";
    return `
        <div id="company-header">
            <div class="row">
                <div class="col-md-7 d-flex">
                    ${logo}
                    <div style="font-size:13px;line-height:1.6;padding-left:15px;">
                        <div><strong>${escapeHtml(company?.companyName)}</strong></div>
                        <div>${escapeHtml(company?.companyAddress)}</div>
                        <div>${escapeHtml(company?.companyAddress1)}</div>
                        <div>${escapeHtml(company?.companyAddress2)}</div>
                        <div><strong>Tel:</strong> ${escapeHtml(company?.companyPhone)}</div>
                        <div><strong>Email:</strong> ${escapeHtml(company?.companyEmail)}</div>
                    </div>
                </div>
                <div class="col-md-5" style="text-align:right;">
                    <div style="font-size:22px;font-weight:800;">${escapeHtml(partyTitle)}</div>
                    <div style="font-size:15px;font-weight:bold;">ACCOUNT LEDGER : FROM DATE : ${escapeHtml(formatAnyDate(fromDate))}</div>
                    <div style="font-size:15px;font-weight:bold;">TO DATE : ${escapeHtml(formatAnyDate(toDate))}</div>
                </div>
            </div>
        </div>
        <table>
            <thead><tr>${mode === "running" ? headerCells("") : dualHeaders}</tr></thead>
            <tbody>${body}</tbody>
            <tfoot>${footer}</tfoot>
        </table>
        ${company?.companyFooter ? `<div id="cpny-footer">${renderCompanyFooterHtml(company.companyFooter)}</div>` : ""}
    `;
};

const writeStyledPrintWindow = (printWin, title, innerHtml) => {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${escapeHtml(title)}</title>
    <style>
        * { box-sizing: border-box; }
        html, body { margin: 0; padding: 8px; font-family: Arial, Verdana, sans-serif; font-size: 11px; color: #000; background: #fff; }
        table { border-collapse: collapse; width: 100%; }
        th, td { border: 1px solid #000; padding: 1px 4px; vertical-align: middle; line-height: 1.15; }
        th { background: #dbdbdb; font-weight: 600; text-align: center; }
        .text-end { text-align: right; }
        .text-start { text-align: left; }
        .text-center { text-align: center; }
        #company-header { margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px solid #ccc; }
        #company-header .row { display: flex; width: 100%; }
        #company-header .col-md-7 { width: 58%; }
        #company-header .col-md-5 { width: 42%; }
        #company-header .d-flex { display: flex; }
        #cpny-footer { margin-top: 8px; font-size: 11px; }
        @page { size: A4 landscape; margin: 8mm; }
    </style></head><body>${innerHtml}
    <script>window.onload=function(){setTimeout(function(){window.focus();window.print();},250);};</script>
    </body></html>`;
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    printWin.focus();
};

const getVTypeHref = (id, vtype) => {
    if (!vtype || !id) return "#!";
    const typeUpper = String(vtype).trim().toUpperCase();
    const entry = Object.entries(VTYPE_URL_MAP).find(
        ([k]) => k.toUpperCase() === typeUpper
    );
    const path = entry ? entry[1] : VTYPE_URL_MAP[vtype];
    if (!path) return "#!";
    const sep = path.includes("?") ? "&" : "?";
    return `${path}${sep}Id=${encodeURIComponent(id)}&Mode=view`;
};

const openVTypeLink = (id, vtype) => {
    const targetUrl = getVTypeHref(id, vtype);
    if (!targetUrl || targetUrl === "#!") return;
    window.open(targetUrl, "_blank", "noopener,noreferrer");
};

const isValidId = (val) => val !== null && val !== undefined && val !== "" && val !== 0 && val !== "0";

const VTypeLink = ({ vtype, gCode, vCode }) => {
    if (!vtype) return null;
    const typeUpper = String(vtype).trim().toUpperCase();
    const isJv = JV_LINK_TYPES.has(typeUpper);
    const primaryId = isJv ? gCode : vCode;
    const secondaryId = isJv ? vCode : gCode;
    const linkId = isValidId(primaryId) ? primaryId : (isValidId(secondaryId) ? secondaryId : null);

    if (!linkId) {
        return <span>{vtype}</span>;
    }
    const href = getVTypeHref(linkId, typeUpper);
    return (
        <a
            href={href}
            className="ledger-vtype-link"
            onClick={(e) => {
                e.preventDefault();
                openVTypeLink(linkId, typeUpper);
            }}
        >
            {vtype}
        </a>
    );
};

/* Same dark/light theme select styles as MixSaleReport (CSS vars follow Velzon theme). */
const customSelectStyles = {
    control: (provided) => ({
        ...provided,
        backgroundColor: "var(--vz-secondary-bg, #fff)",
        borderColor: "var(--vz-border-color, #ced4da)",
        color: "var(--vz-body-color, #495057)",
        minHeight: "35px",
        height: "auto",
        fontSize: 13
    }),
    valueContainer: (provided) => ({
        ...provided,
        minHeight: "35px",
        padding: "2px 6px",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        rowGap: "4px"
    }),
    input: (provided) => ({
        ...provided,
        margin: "0px",
        padding: "0px",
        color: "var(--vz-body-color, #495057)"
    }),
    indicatorSeparator: () => ({ display: "none" }),
    indicatorsContainer: (provided) => ({
        ...provided,
        minHeight: "35px",
        height: "35px",
        alignSelf: "flex-start"
    }),
    menu: (provided) => ({
        ...provided,
        backgroundColor: "var(--vz-secondary-bg, #fff)",
        color: "var(--vz-body-color, #495057)",
        border: "1px solid var(--vz-border-color, #dee2e6)",
        zIndex: 20
    }),
    menuList: (provided) => ({
        ...provided,
        backgroundColor: "var(--vz-secondary-bg, #fff)",
        color: "var(--vz-body-color, #495057)"
    }),
    option: (provided, state) => ({
        ...provided,
        backgroundColor: state.isFocused
            ? "#3b5de7"
            : state.isSelected
                ? "rgba(59, 93, 231, 0.25)"
                : "transparent",
        color: state.isFocused ? "#ffffff" : "var(--vz-body-color, #495057)",
        cursor: "pointer",
        padding: "4px 10px",
        fontSize: "11px",
        ":active": { backgroundColor: "#3b5de7" }
    }),
    placeholder: (provided) => ({
        ...provided,
        color: "var(--vz-secondary-color, #878a99)",
        fontSize: "11px"
    }),
    singleValue: (provided) => ({
        ...provided,
        color: "var(--vz-body-color, #495057)",
        fontSize: "11px"
    }),
    multiValue: (provided) => ({
        ...provided,
        backgroundColor: "var(--vz-light)",
        fontSize: "10px",
        borderRadius: "4px",
        margin: "2px"
    }),
    clearIndicator: (provided) => ({
        ...provided,
        color: "var(--vz-secondary-color, #878a99)",
        padding: "4px",
        ":hover": { color: "var(--vz-body-color, #495057)" }
    }),
    dropdownIndicator: (provided) => ({
        ...provided,
        color: "var(--vz-secondary-color, #878a99)",
        padding: "4px",
        ":hover": { color: "var(--vz-body-color, #495057)" }
    })
};

const LedgerReport = () => {
    const { t } = useTranslation();
    const location = useLocation();
    const printRef = useRef(null);
    const tableScrollRef = useRef(null);
    const autoLoadedQueryRef = useRef("");
    const { fromDate, toDate, getDates, mergeDates } = useSettingReportDates();

    const [filters, setFilters] = useState(() =>
        mergeDates({ reportStyle: "Dual Ledger", curcode: 0 }, { fromDate, toDate })
    );
    const [selectedParty, setSelectedParty] = useState(null);
    const [partyOptions, setPartyOptions] = useState([]);
    const [partyInput, setPartyInput] = useState("");
    const [loadingParties, setLoadingParties] = useState(false);
    const [loading, setLoading] = useState(false);
    const [printing, setPrinting] = useState(false);
    const [customPrintOpen, setCustomPrintOpen] = useState(false);
    const [customPrintMode, setCustomPrintMode] = useState("dual");
    const [customFields, setCustomFields] = useState([]);
    const [hasSearched, setHasSearched] = useState(false);
    const [reportMode, setReportMode] = useState(null);
    const [dualRows, setDualRows] = useState([]);
    const [runningRows, setRunningRows] = useState([]);
    const [companyInfo, setCompanyInfo] = useState(() => getCachedReportCompany());
    const [stockSymbol, setStockSymbol] = useState(() => getCachedReportCompany().stockSymbol || "");
    const [masterSymbol, setMasterSymbol] = useState(() => getCachedReportCompany().masterSymbol || "");
    const [extraCurrencies, setExtraCurrencies] = useState(() =>
        normalizeExtraCurrencies(getCachedReportCompany().extraCurrencies)
    );
    const tableMaxHeight = useViewportTableHeight(tableScrollRef, {
        enabled: hasSearched && !!reportMode,
        deps: [hasSearched, reportMode, dualRows.length, runningRows.length],
    });

    const loadSymbols = useCallback(async () => {
        const company = await getReportCompanySettings({ forceRefresh: true });
        if (company) setCompanyInfo(company);
        const cached = getCachedReportCompany();
        setStockSymbol(company?.stockSymbol || cached.stockSymbol || "");
        setMasterSymbol(company?.masterSymbol || cached.masterSymbol || "");
        setExtraCurrencies(normalizeExtraCurrencies(company?.extraCurrencies || cached.extraCurrencies));
    }, []);

    useEffect(() => {
        loadSymbols();
    }, [loadSymbols]);

    useEffect(() => {
        setFilters((prev) => mergeDates(prev, { fromDate, toDate }));
    }, [fromDate, toDate, mergeDates]);

    const handleAccountSearch = useCallback(async (term) => {
        setLoadingParties(true);
        try {
            const response = await getAccGrpMasters(term || "");
            const data = response?.data || response?.Data || (Array.isArray(response) ? response : []);
            setPartyOptions(
                (data || [])
                    .map((item) => {
                        const code = item.accGrpCode ?? item.AccGrpCode;
                        const name = item.accGrpName || item.AccGrpName || "";
                        if (code === null || code === undefined || code === "") return null;
                        return {
                            value: code,
                            label: String(name || code).toUpperCase(),
                            accGrpCode: code,
                            accGrpName: name
                        };
                    })
                    .filter(Boolean)
            );
        } catch (err) {
            console.error(err);
        } finally {
            setLoadingParties(false);
        }
    }, []);

    useEffect(() => {
        handleAccountSearch("");
    }, [handleAccountSearch]);

    useEffect(() => {
        const timer = setTimeout(() => {
            handleAccountSearch(partyInput);
        }, 300);
        return () => clearTimeout(timer);
    }, [partyInput, handleAccountSearch]);

    const resetResults = () => {
        setDualRows([]);
        setRunningRows([]);
        setReportMode(null);
        setHasSearched(false);
    };

    const handleClear = async () => {
        const d = await getDates();
        setFilters(mergeDates({ reportStyle: "Dual Ledger", curcode: 0 }, d));
        setSelectedParty(null);
        setPartyInput("");
        resetResults();
        handleAccountSearch("");
    };

    const handleNewSelection = () => {
        setHasSearched(false);
        setDualRows([]);
        setRunningRows([]);
        setReportMode(null);
    };

    const runLedgerSearch = useCallback(async (partyObj, activeFilters) => {
        if (!partyObj?.value && partyObj?.value !== 0) {
            toast.warning(t("Please select a party before continuing."));
            return;
        }
        if (!activeFilters.fromDate || !activeFilters.toDate) {
            toast.warning(t("Please select From Date and To Date."));
            return;
        }

        const partyCode = parseInt(String(partyObj.value), 10);
        if (Number.isNaN(partyCode)) {
            toast.warning(t("Invalid party selected."));
            return;
        }

        const payload = {
            FromDate: activeFilters.fromDate,
            ToDate: activeFilters.toDate,
            Party: partyCode,
            Curcode: activeFilters.curcode || 0,
            PartyName: partyObj.accGrpName || partyObj.label || ""
        };

        setLoading(true);
        try {
            const company = await getReportCompanySettings();
            if (company) setCompanyInfo(company);

            if (activeFilters.reportStyle === "Dual Ledger") {
                const response = await getLedgerReportLists(payload);
                const list = response?.data || response?.Data || [];
                const respExtra = response?.extraCurrencies || response?.ExtraCurrencies;
                if (Array.isArray(respExtra)) {
                    setExtraCurrencies(normalizeExtraCurrencies(respExtra));
                }
                setDualRows(Array.isArray(list) ? list : []);
                setRunningRows([]);
                setReportMode("dual");
                setHasSearched(true);
                toast.success(t("Report loaded successfully."));
            } else {
                const response = await getLedgerReportList1(payload);
                if (response?.success === false) {
                    toast.warning(safeText(response?.Data || response?.data || t("No data found.")));
                    return;
                }
                const list = response?.Data || response?.data || [];
                const respExtra = response?.extraCurrencies || response?.ExtraCurrencies;
                if (Array.isArray(respExtra)) {
                    setExtraCurrencies(normalizeExtraCurrencies(respExtra));
                }
                setRunningRows(Array.isArray(list) ? list : []);
                setDualRows([]);
                setReportMode("running");
                setHasSearched(true);
                toast.success(t("Report loaded successfully."));
            }
        } catch (err) {
            console.error(err);
            toast.error(err?.response?.data?.message || err?.message || t("Error fetching ledger report."));
        } finally {
            setLoading(false);
        }
    }, [t]);

    const handleReport = () => runLedgerSearch(selectedParty, filters);

    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const queryPartyCode = params.get("partyCode");
        const queryPartyName = params.get("partyName") || "";
        if (!queryPartyCode || !filters.fromDate || !filters.toDate) return;

        const key = `${queryPartyCode}|${queryPartyName}`;
        if (autoLoadedQueryRef.current === key) return;

        const parsedCode = parseInt(queryPartyCode, 10);
        if (Number.isNaN(parsedCode)) return;

        autoLoadedQueryRef.current = key;
        const nextParty = {
            value: parsedCode,
            label: String(queryPartyName || parsedCode).toUpperCase(),
            accGrpCode: parsedCode,
            accGrpName: queryPartyName
        };
        setSelectedParty(nextParty);
        runLedgerSearch(nextParty, filters);
    }, [location.search, filters, runLedgerSearch]);

    const handleLedgerPrint = async () => {
        if (!selectedParty?.value && selectedParty?.value !== 0) {
            toast.warning(t("Please select a party before continuing."));
            return;
        }
        if (!filters.fromDate || !filters.toDate) {
            toast.warning(t("Please select From Date and To Date."));
            return;
        }

        const partyCode = parseInt(String(selectedParty.value), 10);
        if (Number.isNaN(partyCode)) {
            toast.warning(t("Invalid party selected."));
            return;
        }

        // Open window synchronously on click — browsers block window.open() after await
        const printWin = window.open("about:blank", "_blank");
        if (!printWin) {
            toast.error(t("Popup blocked. Please allow popups for ledger print."));
            return;
        }
        try {
            printWin.document.write(
                "<!DOCTYPE html><html><head><title>Ledger Print</title></head>" +
                "<body style=\"font-family:Verdana,Arial,sans-serif;padding:24px;color:#333;\">" +
                "<p>Loading ledger statement...</p></body></html>"
            );
            printWin.document.close();
        } catch {
            /* ignore */
        }

        const payload = {
            FromDate: filters.fromDate,
            ToDate: filters.toDate,
            Party: partyCode,
            Curcode: filters.curcode || 0,
            PartyName: selectedParty.accGrpName || selectedParty.label || ""
        };

        setPrinting(true);
        try {
            const company = await getReportCompanySettings();
            if (company) setCompanyInfo(company);

            const response = await getLedgerReportPrintJS(payload);
            if (response?.success === false) {
                try {
                    printWin.close();
                } catch {
                    /* ignore */
                }
                toast.error(response?.message || t("Error generating ledger print."));
                return;
            }

            const printData = response?.data || response?.Data;
            if (!printData) {
                try {
                    printWin.close();
                } catch {
                    /* ignore */
                }
                toast.warning(t("No data found."));
                return;
            }

            writeLedgerPrintWindow(printWin, printData, company || companyInfo || getCachedReportCompany());
        } catch (err) {
            console.error(err);
            try {
                if (printWin && !printWin.closed) printWin.close();
            } catch {
                /* ignore */
            }
            toast.error(err?.response?.data?.message || err?.message || t("Error generating ledger print."));
        } finally {
            setPrinting(false);
        }
    };

    const handlePrint = async () => {
        if (!hasSearched || !reportMode) {
            const printWin = window.open("about:blank", "_blank");
            if (!printWin) {
                toast.error(t("Popup blocked. Please allow popups for print."));
                return;
            }
            setPrinting(true);
            try {
                const loaded = await collectLedger();
                if (!loaded) {
                    printWin.close();
                    return;
                }
                const activeExtra = loaded.extraCurrencies || extraCurrencies;
                const fields = ledgerPrintFields(loaded.mode, stockSymbol, masterSymbol, activeExtra).map((field) => ({
                    ...field,
                    checked: true
                }));
                const title = loaded.mode === "dual" ? "Dual Ledger Report" : "Running Balance Ledger Report";
                writeStyledPrintWindow(
                    printWin,
                    title,
                    buildCustomLedgerHtml({
                        mode: loaded.mode,
                        fields,
                        dualRows: loaded.dual,
                        runningRows: loaded.running,
                        company: loaded.company || companyInfo || getCachedReportCompany(),
                        logoUrl: resolveCompanyLogoUrl((loaded.company || companyInfo)?.companyLogo),
                        partyTitle: selectedParty?.accGrpName || selectedParty?.label || "",
                        fromDate: filters.fromDate,
                        toDate: filters.toDate,
                        extraCurrencies: activeExtra
                    })
                );
            } catch (err) {
                console.error(err);
                try { printWin.close(); } catch { /* ignore */ }
                toast.error(t("Unable to open print window."));
            } finally {
                setPrinting(false);
            }
            return;
        }

        const printArea = printRef.current || document.getElementById("ledger-print-area");
        if (!printArea) {
            toast.warning(t("No report is currently visible to print."));
            return;
        }

        // Open synchronously on click (avoid popup block), match MVC A4 landscape
        const printWin = window.open("about:blank", "_blank");
        if (!printWin) {
            toast.error(t("Popup blocked. Please allow popups for print."));
            return;
        }

        const title =
            reportMode === "dual"
                ? "Dual Ledger Report"
                : "Running Balance Ledger Report";

        const html = `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <style>
        * { box-sizing: border-box; }
        html, body {
            margin: 0;
            padding: 8px;
            font-family: Arial, Verdana, sans-serif;
            font-size: 11px;
            color: #000;
            background: #fff;
        }
        table {
            border-collapse: collapse;
            width: 100%;
            table-layout: auto;
        }
        th, td {
            border: 1px solid #000 !important;
            padding: 1px 4px !important;
            vertical-align: middle;
            line-height: 1.15;
            color: #000;
        }
        th {
            background-color: #dbdbdb !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            font-weight: 600;
            text-align: center;
        }
        .text-end, .text-right { text-align: right !important; }
        .text-start, .text-left { text-align: left !important; padding-left: 8px !important; }
        .text-center { text-align: center !important; }
        .text-nowrap { white-space: nowrap; }
        a { color: blue; text-decoration: underline; }
        #company-header { margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px solid #ccc; }
        #company-header .row {
            display: flex;
            flex-wrap: wrap;
            align-items: flex-start;
            width: 100%;
        }
        #company-header .col-md-7 { width: 58%; flex: 0 0 58%; }
        #company-header .col-md-5 { width: 42%; flex: 0 0 42%; text-align: right; }
        #company-header .d-flex { display: flex; }
        #cpny-footer { margin-top: 8px; font-size: 11px; }
        .table-responsive { width: 100%; overflow: visible; }
        table.table { width: 100%; }
        @page {
            size: A4 landscape;
            margin: 8mm;
        }
        @media print {
            html, body { margin: 0; padding: 0; }
        }
    </style>
</head>
<body>
${printArea.innerHTML}
<script>
    window.onload = function () {
        setTimeout(function () { window.focus(); window.print(); }, 250);
    };
</script>
</body>
</html>`;

        try {
            printWin.document.open();
            printWin.document.write(html);
            printWin.document.close();
            printWin.focus();
        } catch (err) {
            console.error(err);
            try {
                printWin.close();
            } catch {
                /* ignore */
            }
            toast.error(t("Unable to open print window."));
        }
    };

    const collectLedger = async () => {
        if (!selectedParty?.value && selectedParty?.value !== 0) {
            toast.warning(t("Please select a party before continuing."));
            return null;
        }
        if (!filters.fromDate || !filters.toDate) {
            toast.warning(t("Please select From Date and To Date."));
            return null;
        }
        const partyCode = parseInt(String(selectedParty.value), 10);
        if (Number.isNaN(partyCode)) {
            toast.warning(t("Invalid party selected."));
            return null;
        }
        const payload = {
            FromDate: filters.fromDate,
            ToDate: filters.toDate,
            Party: partyCode,
            Curcode: filters.curcode || 0,
            PartyName: selectedParty.accGrpName || selectedParty.label || ""
        };
        const company = await getReportCompanySettings();
        if (company) setCompanyInfo(company);
        if (filters.reportStyle === "Dual Ledger") {
            const response = await getLedgerReportLists(payload);
            const list = response?.data || response?.Data || [];
            const rows = Array.isArray(list) ? list : [];
            const respExtra = response?.extraCurrencies || response?.ExtraCurrencies;
            const resolvedExtra = Array.isArray(respExtra)
                ? normalizeExtraCurrencies(respExtra)
                : extraCurrencies;
            if (Array.isArray(respExtra)) setExtraCurrencies(resolvedExtra);
            setDualRows(rows);
            setRunningRows([]);
            setReportMode("dual");
            setHasSearched(true);
            return { mode: "dual", dual: rows.map(mapDualLedgerRow), running: [], company: company || companyInfo, extraCurrencies: resolvedExtra };
        }
        const response = await getLedgerReportList1(payload);
        if (response?.success === false) {
            toast.warning(safeText(response?.Data || response?.data || t("No data found.")));
            return null;
        }
        const list = response?.Data || response?.data || [];
        const rows = Array.isArray(list) ? list : [];
        const respExtra = response?.extraCurrencies || response?.ExtraCurrencies;
        const resolvedExtra = Array.isArray(respExtra)
            ? normalizeExtraCurrencies(respExtra)
            : extraCurrencies;
        if (Array.isArray(respExtra)) setExtraCurrencies(resolvedExtra);
        setRunningRows(rows);
        setDualRows([]);
        setReportMode("running");
        setHasSearched(true);
        return { mode: "running", dual: [], running: rows, company: company || companyInfo, extraCurrencies: resolvedExtra };
    };

    const openCustomPrint = () => {
        if (!selectedParty?.value && selectedParty?.value !== 0) {
            toast.warning(t("Please select a party before continuing."));
            return;
        }
        const mode = !hasSearched || !reportMode
            ? (filters.reportStyle === "Running Balance Ledger" ? "running" : "dual")
            : reportMode;
        setCustomPrintMode(mode);
        setCustomFields(ledgerPrintFields(mode, stockSymbol, masterSymbol, extraCurrencies));
        setCustomPrintOpen(true);
    };

    const handleCustomPrint = async () => {
        if (!customFields.some((field) => field.checked)) {
            toast.warning(t("Select at least one field to print."));
            return;
        }
        const printWin = window.open("about:blank", "_blank");
        if (!printWin) {
            toast.error(t("Popup blocked. Please allow popups for print."));
            return;
        }
        setCustomPrintOpen(false);
        setPrinting(true);
        try {
            const mode = customPrintMode;
            let dual = dualMappedRows;
            let running = runningRows;
            let company = companyInfo;
            let activeExtra = extraCurrencies;
            if (!hasSearched || reportMode !== mode) {
                const loaded = await collectLedger();
                if (!loaded) {
                    printWin.close();
                    return;
                }
                dual = loaded.dual;
                running = loaded.running;
                company = loaded.company || companyInfo;
                activeExtra = loaded.extraCurrencies || extraCurrencies;
            }
            const title = mode === "dual" ? "Dual Ledger Report" : "Running Balance Ledger Report";
            writeStyledPrintWindow(
                printWin,
                title,
                buildCustomLedgerHtml({
                    mode,
                    fields: customFields,
                    dualRows: dual,
                    runningRows: running,
                    company: company || getCachedReportCompany(),
                    logoUrl: resolveCompanyLogoUrl((company || companyInfo)?.companyLogo),
                    partyTitle: selectedParty?.accGrpName || selectedParty?.label || "",
                    fromDate: filters.fromDate,
                    toDate: filters.toDate,
                    extraCurrencies: activeExtra
                })
            );
        } catch (err) {
            console.error(err);
            try { printWin.close(); } catch { /* ignore */ }
            toast.error(t("Unable to open print window."));
        } finally {
            setPrinting(false);
        }
    };

    const dualMappedRows = useMemo(() => (dualRows || []).map(mapDualLedgerRow), [dualRows]);

    const dualTotals = useMemo(() => {
        let sDebit = 0;
        let mDebit = 0;
        let sCredit = 0;
        let mCredit = 0;
        const extraDebit = {};
        const extraCredit = {};
        extraCurrencies.forEach((c) => {
            extraDebit[c.symbol] = 0;
            extraCredit[c.symbol] = 0;
        });
        dualMappedRows.forEach((row) => {
            sDebit += toNumber(row.sDebit);
            mDebit += toNumber(row.mDebit);
            sCredit += toNumber(row.sCredit);
            mCredit += toNumber(row.mCredit);
            extraCurrencies.forEach((c) => {
                extraDebit[c.symbol] += getExtraAmtFromMap(row.extraDebit, row.sDebit, c);
                extraCredit[c.symbol] += getExtraAmtFromMap(row.extraCredit, row.sCredit, c);
            });
        });
        return { sDebit, mDebit, sCredit, mCredit, extraDebit, extraCredit };
    }, [dualMappedRows, extraCurrencies]);

    const runningTotals = useMemo(() => {
        const totals = {
            StockDebit: 0,
            StockCredit: 0,
            MasterDebit: 0,
            MasterCredit: 0,
            extraDebit: {},
            extraCredit: {}
        };
        extraCurrencies.forEach((c) => {
            totals.extraDebit[c.symbol] = 0;
            totals.extraCredit[c.symbol] = 0;
        });
        runningRows.forEach((row) => {
            const sD = toNumber(getRowVal(row, "StockDebit", "stockDebit"));
            const sC = toNumber(getRowVal(row, "StockCredit", "stockCredit"));
            totals.StockDebit += sD;
            totals.StockCredit += sC;
            totals.MasterDebit += toNumber(getRowVal(row, "MasterDebit", "masterDebit"));
            totals.MasterCredit += toNumber(getRowVal(row, "MasterCredit", "masterCredit"));
            const exD = getRowVal(row, "ExtraDebitAmounts", "extraDebitAmounts");
            const exC = getRowVal(row, "ExtraCreditAmounts", "extraCreditAmounts");
            extraCurrencies.forEach((c) => {
                totals.extraDebit[c.symbol] += getExtraAmtFromMap(exD, sD, c);
                totals.extraCredit[c.symbol] += getExtraAmtFromMap(exC, sC, c);
            });
        });
        return totals;
    }, [runningRows, extraCurrencies]);

    const companyLogoUrl = resolveCompanyLogoUrl(companyInfo?.companyLogo);
    const partyTitle = selectedParty?.accGrpName || selectedParty?.label || "";

    const renderCompanyHeader = () => (
        <div className="border-bottom mb-2 pb-2 ledger-company-header" id="company-header">
            <Row className="align-items-start">
                <Col md={7} className="d-flex">
                    {companyLogoUrl ? (
                        <img
                            src={companyLogoUrl}
                            alt="Company Logo"
                            style={{ maxHeight: 90, width: 96, objectFit: "contain" }}
                            onError={(e) => {
                                e.currentTarget.style.display = "none";
                            }}
                        />
                    ) : null}
                    <div className="ledger-company-meta" style={{ fontSize: 13, lineHeight: 1.8, paddingLeft: 15 }}>
                        <div style={{ fontWeight: "bold" }}>{companyInfo?.companyName}</div>
                        <div>{companyInfo?.companyAddress}</div>
                        <div>{companyInfo?.companyAddress1}</div>
                        <div>{companyInfo?.companyAddress2}</div>
                        <div>
                            <strong>Tel:</strong> {companyInfo?.companyPhone}
                        </div>
                        <div>
                            <strong>Email:</strong> {companyInfo?.companyEmail}
                        </div>
                    </div>
                </Col>
                <Col md={5} className="text-end ledger-company-title">
                    <div style={{ fontSize: 22, fontWeight: 800 }}>{partyTitle}</div>
                    <div style={{ fontSize: 15, fontWeight: "bold" }}>
                        ACCOUNT LEDGER : FROM DATE : {formatAnyDate(filters.fromDate)}
                    </div>
                    <div style={{ fontSize: 15, fontWeight: "bold" }}>
                        TO DATE : {formatAnyDate(filters.toDate)}
                    </div>
                </Col>
            </Row>
        </div>
    );

    const renderDualTable = () => {
        const closingTdStyle = { fontWeight: "bold", textAlign: "right" };
        const dualColCount = 16 + extraCurrencies.length * 2;
        return (
            <div
                ref={tableScrollRef}
                className="table-responsive viewport-table-scroll"
                style={{ maxHeight: tableMaxHeight }}
            >
                <Table
                    id="ledgerTable"
                    bordered
                    className="align-middle mb-0 ledger-report-table"
                    style={{ fontSize: "0.8rem", textAlign: "center" }}
                >
                    <thead>
                        <tr className="text-center ledger-thead-row">
                            <th>{t("Date")}</th>
                            <th>{t("Due Date")}</th>
                            <th>{t("VType")}</th>
                            <th>{t("Debit Account")}</th>
                            <th>{t("Carats")}</th>
                            <th>{stockSymbol ? `${stockSymbol} Amt` : t("Stock Amt")}</th>
                            <th>{masterSymbol ? `${masterSymbol} Amt` : t("Master Amt")}</th>
                            {extraCurrencies.map((c) => (
                                <th key={`dh-${c.symbol}`}>{`${c.symbol} Amt`}</th>
                            ))}
                            <th>{t("Description")}</th>
                            <th>{t("Date")}</th>
                            <th>{t("Due Date")}</th>
                            <th>{t("VType")}</th>
                            <th>{t("Credit Account")}</th>
                            <th>{t("Carats")}</th>
                            <th>{stockSymbol ? `${stockSymbol} Amt` : t("Stock Amt")}</th>
                            <th>{masterSymbol ? `${masterSymbol} Amt` : t("Master Amt")}</th>
                            {extraCurrencies.map((c) => (
                                <th key={`ch-${c.symbol}`}>{`${c.symbol} Amt`}</th>
                            ))}
                            <th>{t("Description")}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {dualMappedRows.length === 0 ? (
                            <tr>
                                <td colSpan={dualColCount} className="text-center text-muted py-4">
                                    {t("No data found.")}
                                </td>
                            </tr>
                        ) : (
                            dualMappedRows.map((row, idx) => {
                                const hasLeftEntry = Boolean(
                                    row.date || row.dueDate || row.vtype || row.account || toNumber(row.sDebit) !== 0 || toNumber(row.mDebit) !== 0
                                );
                                const hasRightEntry = Boolean(
                                    row.date1 || row.dueDate1 || row.vtype1 || row.account1 || toNumber(row.sCredit) !== 0 || toNumber(row.mCredit) !== 0
                                );
                                return (
                                    <tr key={`dual-${idx}`}>
                                        <td className="text-center text-nowrap">{formatLedgerDate(row.date)}</td>
                                        <td className="text-center text-nowrap">{formatLedgerDate(row.dueDate)}</td>
                                        <td className="text-center text-nowrap">
                                            <VTypeLink vtype={row.vtype} gCode={row.gCode} vCode={row.vCode} />
                                        </td>
                                        <td className="text-start text-nowrap">{row.account}</td>
                                        <td className="text-end text-nowrap">{fmtCarats(row.carats)}</td>
                                        <td className="text-end text-nowrap">{hasLeftEntry ? fmtAmt(row.sDebit) : ""}</td>
                                        <td className="text-end text-nowrap">{hasLeftEntry ? fmtAmt(row.mDebit) : ""}</td>
                                        {extraCurrencies.map((c) => (
                                            <td key={`dc-${idx}-${c.symbol}`} className="text-end text-nowrap">
                                                {hasLeftEntry ? fmtAmt(getExtraAmtFromMap(row.extraDebit, row.sDebit, c)) : ""}
                                            </td>
                                        ))}
                                        <td className="text-start">{row.invDesc}</td>
                                        <td className="text-center text-nowrap">{formatLedgerDate(row.date1)}</td>
                                        <td className="text-center text-nowrap">{formatLedgerDate(row.dueDate1)}</td>
                                        <td className="text-center text-nowrap">
                                            <VTypeLink vtype={row.vtype1} gCode={row.gCode1} vCode={row.vCode1} />
                                        </td>
                                        <td className="text-start text-nowrap">{row.account1}</td>
                                        <td className="text-end text-nowrap">{fmtCarats(row.carats1)}</td>
                                        <td className="text-end text-nowrap">{hasRightEntry ? fmtAmt(row.sCredit) : ""}</td>
                                        <td className="text-end text-nowrap">{hasRightEntry ? fmtAmt(row.mCredit) : ""}</td>
                                        {extraCurrencies.map((c) => (
                                            <td key={`cc-${idx}-${c.symbol}`} className="text-end text-nowrap">
                                                {hasRightEntry ? fmtAmt(getExtraAmtFromMap(row.extraCredit, row.sCredit, c)) : ""}
                                            </td>
                                        ))}
                                        <td className="text-start">{row.invDesc1}</td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                    {dualMappedRows.length > 0 ? (
                        <tfoot>
                            <tr className="ledger-total-row">
                                <td colSpan={5} className="text-end">
                                    {t("Total")}:
                                </td>
                                <td className="text-end">{dualTotals.sDebit.toFixed(2)}</td>
                                <td className="text-end">{dualTotals.mDebit.toFixed(2)}</td>
                                {extraCurrencies.map((c) => (
                                    <td key={`dt-${c.symbol}`} className="text-end">
                                        {(dualTotals.extraDebit[c.symbol] || 0).toFixed(2)}
                                    </td>
                                ))}
                                <td />
                                <td />
                                <td />
                                <td />
                                <td />
                                <td />
                                <td className="text-end">{dualTotals.sCredit.toFixed(2)}</td>
                                <td className="text-end">{dualTotals.mCredit.toFixed(2)}</td>
                                {extraCurrencies.map((c) => (
                                    <td key={`ct-${c.symbol}`} className="text-end">
                                        {(dualTotals.extraCredit[c.symbol] || 0).toFixed(2)}
                                    </td>
                                ))}
                                <td />
                            </tr>
                            <tr id="closing-bal-row">
                                <td />
                                <td />
                                <td />
                                <td />
                                <td style={closingTdStyle}>{t("Closing Bal.")}</td>
                                <td className={dualTotals.sDebit > dualTotals.sCredit ? "ledger-closing-amt" : undefined} style={dualTotals.sDebit > dualTotals.sCredit ? closingTdStyle : undefined}>
                                    {dualTotals.sDebit > dualTotals.sCredit ? (dualTotals.sDebit - dualTotals.sCredit).toFixed(2) : ""}
                                </td>
                                <td className={dualTotals.mDebit > dualTotals.mCredit ? "ledger-closing-amt" : undefined} style={dualTotals.mDebit > dualTotals.mCredit ? closingTdStyle : undefined}>
                                    {dualTotals.mDebit > dualTotals.mCredit ? (dualTotals.mDebit - dualTotals.mCredit).toFixed(2) : ""}
                                </td>
                                {extraCurrencies.map((c) => {
                                    const exD = dualTotals.extraDebit[c.symbol] || 0;
                                    const exC = dualTotals.extraCredit[c.symbol] || 0;
                                    return (
                                        <td
                                            key={`dcb-${c.symbol}`}
                                            className={exD > exC ? "ledger-closing-amt" : undefined}
                                            style={exD > exC ? closingTdStyle : undefined}
                                        >
                                            {exD > exC ? (exD - exC).toFixed(2) : ""}
                                        </td>
                                    );
                                })}
                                <td />
                                <td />
                                <td />
                                <td />
                                <td />
                                <td />
                                <td className={dualTotals.sCredit > dualTotals.sDebit ? "ledger-closing-amt" : undefined} style={dualTotals.sCredit > dualTotals.sDebit ? closingTdStyle : undefined}>
                                    {dualTotals.sCredit > dualTotals.sDebit ? (dualTotals.sCredit - dualTotals.sDebit).toFixed(2) : ""}
                                </td>
                                <td className={dualTotals.mCredit > dualTotals.mDebit ? "ledger-closing-amt" : undefined} style={dualTotals.mCredit > dualTotals.mDebit ? closingTdStyle : undefined}>
                                    {dualTotals.mCredit > dualTotals.mDebit ? (dualTotals.mCredit - dualTotals.mDebit).toFixed(2) : ""}
                                </td>
                                {extraCurrencies.map((c) => {
                                    const exD = dualTotals.extraDebit[c.symbol] || 0;
                                    const exC = dualTotals.extraCredit[c.symbol] || 0;
                                    return (
                                        <td
                                            key={`ccb-${c.symbol}`}
                                            className={exC > exD ? "ledger-closing-amt" : undefined}
                                            style={exC > exD ? closingTdStyle : undefined}
                                        >
                                            {exC > exD ? (exC - exD).toFixed(2) : ""}
                                        </td>
                                    );
                                })}
                                <td />
                            </tr>
                        </tfoot>
                    ) : null}
                </Table>
            </div>
        );
    };

    const renderRunningTable = () => (
        <div
            ref={tableScrollRef}
            className="table-responsive viewport-table-scroll"
            style={{ maxHeight: tableMaxHeight }}
        >
            <Table
                id="dynamic-LedgerReport"
                bordered
                className="align-middle mb-0 ledger-report-table"
                style={{ fontSize: "0.8rem" }}
            >
                <thead>
                    <tr className="text-center ledger-thead-row">
                        <th>{t("jvdate")}</th>
                        <th>{t("type")}</th>
                        <th>{t("description")}</th>
                        <th>{`debit ${stockSymbol || "Stock"} `}</th>
                        <th>{`credit ${stockSymbol || "Stock"} `}</th>
                        <th>{t("cL balance")}</th>
                        <th>{`debit ${masterSymbol || "Master"} `}</th>
                        <th>{`credit ${masterSymbol || "Master"} `}</th>
                        <th>{t("c balance")}</th>
                        {extraCurrencies.map((c) => (
                            <React.Fragment key={`rh-${c.symbol}`}>
                                <th>{`debit ${c.symbol} `}</th>
                                <th>{`credit ${c.symbol} `}</th>
                                <th>{`${c.symbol} balance`}</th>
                            </React.Fragment>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {runningRows.length === 0 ? (
                        <tr>
                            <td colSpan={9 + extraCurrencies.length * 3} className="text-center text-muted py-4">
                                {t("No data found.")}
                            </td>
                        </tr>
                    ) : (
                        runningRows.map((row, idx) => {
                            const vtype = safeText(getRowVal(row, "VType", "vType"));
                            const gCode = getRowVal(row, "GCode", "gCode", "gcode", "GCODE");
                            const vCode = getRowVal(row, "vcode", "Vcode", "VCode", "vCode", "VCODE");
                            const sD = getRowVal(row, "StockDebit", "stockDebit");
                            const sC = getRowVal(row, "StockCredit", "stockCredit");
                            const sBal = getRowVal(row, "StockFinalAmount", "stockFinalAmount");
                            const exD = getRowVal(row, "ExtraDebitAmounts", "extraDebitAmounts");
                            const exC = getRowVal(row, "ExtraCreditAmounts", "extraCreditAmounts");
                            const exBal = getRowVal(row, "ExtraFinalAmounts", "extraFinalAmounts");
                            return (
                                <tr key={`run-${idx}`}>
                                    <td className="text-nowrap">
                                        {formatRunningDate(getRowVal(row, "JVDate", "jvDate", "FormattedJvDate"))}
                                    </td>
                                    <td className="text-center text-nowrap">
                                        <VTypeLink vtype={vtype} gCode={gCode} vCode={vCode} />
                                    </td>
                                    <td style={{ whiteSpace: "pre", minWidth: 242 }}>
                                        {safeText(getRowVal(row, "Account", "account"))}
                                    </td>
                                    <td className="text-end">{fmtAmt(sD)}</td>
                                    <td className="text-end">{fmtAmt(sC)}</td>
                                    <td className="text-end">{fmtAmt(sBal)}</td>
                                    <td className="text-end">
                                        {fmtAmt(getRowVal(row, "MasterDebit", "masterDebit"))}
                                    </td>
                                    <td className="text-end">
                                        {fmtAmt(getRowVal(row, "MasterCredit", "masterCredit"))}
                                    </td>
                                    <td className="text-end">
                                        {fmtAmt(getRowVal(row, "MasterFinalAmount", "masterFinalAmount"))}
                                    </td>
                                    {extraCurrencies.map((c) => (
                                        <React.Fragment key={`rc-${idx}-${c.symbol}`}>
                                            <td className="text-end">{fmtAmt(getExtraAmtFromMap(exD, sD, c))}</td>
                                            <td className="text-end">{fmtAmt(getExtraAmtFromMap(exC, sC, c))}</td>
                                            <td className="text-end">{fmtAmt(getExtraAmtFromMap(exBal, sBal, c))}</td>
                                        </React.Fragment>
                                    ))}
                                </tr>
                            );
                        })
                    )}
                </tbody>
                {runningRows.length > 0 ? (
                    <tfoot>
                        <tr className="ledger-total-row">
                            <td style={{ textAlign: "left" }}>{t("Grand Total")}:</td>
                            <td />
                            <td />
                            <td className="text-end">{runningTotals.StockDebit.toFixed(2)}</td>
                            <td className="text-end">{runningTotals.StockCredit.toFixed(2)}</td>
                            <td />
                            <td className="text-end">{runningTotals.MasterDebit.toFixed(2)}</td>
                            <td className="text-end">{runningTotals.MasterCredit.toFixed(2)}</td>
                            <td />
                            {extraCurrencies.map((c) => (
                                <React.Fragment key={`rt-${c.symbol}`}>
                                    <td className="text-end">{(runningTotals.extraDebit[c.symbol] || 0).toFixed(2)}</td>
                                    <td className="text-end">{(runningTotals.extraCredit[c.symbol] || 0).toFixed(2)}</td>
                                    <td />
                                </React.Fragment>
                            ))}
                        </tr>
                    </tfoot>
                ) : null}
            </Table>
        </div>
    );

    document.title = `${t("Ledger Report")} | DiaJewSoft`;

    return (
        <React.Fragment>
            <ToastContainer position="top-right" autoClose={2500} />
            <style>{`
                .ledger-print-toggle.dropdown-toggle {
                    display: inline-flex;
                    align-items: center;
                    line-height: 1.2;
                }
                .ledger-print-toggle.dropdown-toggle::after {
                    align-self: center;
                    margin-left: 0.45rem;
                    vertical-align: middle;
                    position: relative;
                    top: 1px;
                }
                .ledger-company-header,
                .ledger-company-meta,
                .ledger-company-title {
                    color: var(--vz-body-color, #212529);
                }
                .ledger-report-table {
                    color: var(--vz-body-color, #212529);
                    --bs-table-bg: transparent;
                    --bs-table-color: var(--vz-body-color, #212529);
                    --bs-table-border-color: var(--vz-border-color, #dee2e6);
                }
                .ledger-report-table > :not(caption) > * > * {
                    border-color: var(--vz-border-color, #dee2e6);
                    color: inherit;
                    background-color: transparent;
                }
                .ledger-report-table .ledger-thead-row,
                .ledger-report-table .ledger-thead-row > th {
                    background-color: #dbdbdb !important;
                    color: #212529 !important;
                }
                .ledger-report-table .ledger-total-row,
                .ledger-report-table .ledger-total-row > td {
                    background-color: #e8e8e8 !important;
                    color: #212529 !important;
                    font-weight: bold;
                }
                .ledger-report-table .ledger-closing-amt {
                    color: #0a58ca !important;
                }
                .ledger-report-table a,
                .ledger-vtype-link {
                    color: #0d6efd;
                    text-decoration: underline;
                }

                [data-layout-mode="dark"] .ledger-company-header,
                [data-bs-theme="dark"] .ledger-company-header,
                [data-layout-mode="dark"] .ledger-company-meta,
                [data-bs-theme="dark"] .ledger-company-meta,
                [data-layout-mode="dark"] .ledger-company-title,
                [data-bs-theme="dark"] .ledger-company-title {
                    color: var(--vz-body-color, #e9ecef) !important;
                }
                [data-layout-mode="dark"] .ledger-report-table,
                [data-bs-theme="dark"] .ledger-report-table {
                    color: var(--vz-body-color, #e9ecef) !important;
                    --bs-table-color: var(--vz-body-color, #e9ecef);
                    --bs-table-border-color: var(--vz-border-color, #32383e);
                    --bs-table-bg: transparent;
                }
                [data-layout-mode="dark"] .ledger-report-table > :not(caption) > * > *,
                [data-bs-theme="dark"] .ledger-report-table > :not(caption) > * > * {
                    border-color: var(--vz-border-color, #32383e) !important;
                    color: inherit !important;
                    background-color: transparent !important;
                }
                [data-layout-mode="dark"] .ledger-report-table .ledger-thead-row,
                [data-bs-theme="dark"] .ledger-report-table .ledger-thead-row,
                [data-layout-mode="dark"] .ledger-report-table .ledger-thead-row > th,
                [data-bs-theme="dark"] .ledger-report-table .ledger-thead-row > th {
                    background-color: #2b303c !important;
                    color: #f3f6f9 !important;
                }
                [data-layout-mode="dark"] .ledger-report-table .ledger-total-row,
                [data-bs-theme="dark"] .ledger-report-table .ledger-total-row,
                [data-layout-mode="dark"] .ledger-report-table .ledger-total-row > td,
                [data-bs-theme="dark"] .ledger-report-table .ledger-total-row > td {
                    background-color: #353b48 !important;
                    color: #ffffff !important;
                }
                [data-layout-mode="dark"] .ledger-report-table tbody tr:nth-child(even) > td,
                [data-bs-theme="dark"] .ledger-report-table tbody tr:nth-child(even) > td {
                    background-color: rgba(255, 255, 255, 0.03) !important;
                }
                [data-layout-mode="dark"] .ledger-report-table .ledger-closing-amt,
                [data-bs-theme="dark"] .ledger-report-table .ledger-closing-amt {
                    color: #6ea8fe !important;
                }
                [data-layout-mode="dark"] .ledger-report-table a,
                [data-bs-theme="dark"] .ledger-report-table a,
                [data-layout-mode="dark"] .ledger-vtype-link,
                [data-bs-theme="dark"] .ledger-vtype-link {
                    color: #6ea8fe !important;
                }
            `}</style>

            <div className="page-content">
                <Container fluid>
                    <BreadCrumb title={t("Ledger Report")} pageTitle={t("Account Report")} />

                    <div className="card stock-search-header-bar d-flex flex-column flex-sm-row align-items-start align-items-sm-center justify-content-between mb-3 p-3 rounded-3 shadow-sm border gap-2">
                        <h5 className="mb-0 fw-bold text-primary d-flex align-items-center gap-2">
                            <i
                                className={
                                    hasSearched
                                        ? "ri-database-2-line fs-20 text-primary"
                                        : "ri-search-eye-line fs-20 text-primary"
                                }
                            />
                            {hasSearched ? t("Ledger Report Results") : t("Ledger Report Filters")}
                        </h5>

                        <div className="d-flex flex-wrap gap-2">
                            {hasSearched ? (
                                <Button
                                    color="primary"
                                    className="btn-sm rounded-2 px-3 py-1"
                                    onClick={handleNewSelection}
                                    disabled={loading}
                                >
                                    {t("New Selection")}
                                </Button>
                            ) : null}
                            <UncontrolledDropdown>
                                <DropdownToggle
                                    color="primary"
                                    caret
                                    className="btn-sm rounded-2 px-3 py-1 ledger-print-toggle"
                                    disabled={loading || printing}
                                >
                                    {printing ? <Spinner size="sm" className="me-1" /> : <i className="ri-printer-line me-1" />}
                                    {t("Print")}
                                </DropdownToggle>
                                <DropdownMenu end>
                                    <DropdownItem onClick={handlePrint}>{t("Print")}</DropdownItem>
                                    <DropdownItem onClick={handleLedgerPrint}>{t("Ledger Print")}</DropdownItem>
                                    <DropdownItem onClick={openCustomPrint}>{t("Custom Print")}</DropdownItem>
                                </DropdownMenu>
                            </UncontrolledDropdown>
                            {!hasSearched ? (
                                <>
                                    <Button
                                        color="primary"
                                        className="btn-sm rounded-2 px-3 py-1"
                                        onClick={handleReport}
                                        disabled={loading || printing}
                                    >
                                        {loading ? (
                                            <>
                                                <Spinner size="sm" className="me-1" />
                                                {t("Loading...")}
                                            </>
                                        ) : (
                                            t("Report")
                                        )}
                                    </Button>
                                    <Button
                                        color="soft-secondary"
                                        className="btn-sm rounded-2 px-3 py-1"
                                        onClick={handleClear}
                                        disabled={loading}
                                    >
                                        {t("Clear")}
                                    </Button>
                                </>
                            ) : null}
                        </div>
                    </div>

                    {!hasSearched ? (
                        <Card className="shadow-lg border-0 rounded-3 mb-4">
                            <CardBody className="bg-light-subtle">
                                <Row className="g-2">
                                    <Col sm={3}>
                                        <FormGroup className="mb-0">
                                            <Label className="fw-medium mb-1 small">{t("From Date")}</Label>
                                            <input
                                                type="date"
                                                className="form-control form-control-sm"
                                                style={{ height: "35px" }}
                                                value={filters.fromDate || ""}
                                                onChange={(e) =>
                                                    setFilters((prev) => ({ ...prev, fromDate: e.target.value }))
                                                }
                                            />
                                        </FormGroup>
                                    </Col>
                                    <Col sm={3}>
                                        <FormGroup className="mb-0">
                                            <Label className="fw-medium mb-1 small">{t("To Date")}</Label>
                                            <input
                                                type="date"
                                                className="form-control form-control-sm"
                                                style={{ height: "35px" }}
                                                value={filters.toDate || ""}
                                                onChange={(e) =>
                                                    setFilters((prev) => ({ ...prev, toDate: e.target.value }))
                                                }
                                            />
                                        </FormGroup>
                                    </Col>
                                    <Col sm={3}>
                                        <FormGroup className="mb-0">
                                            <Label className="fw-medium mb-1 small">{t("Party")}</Label>
                                            <Select
                                                classNamePrefix="react-select"
                                                styles={customSelectStyles}
                                                isClearable
                                                options={partyOptions}
                                                value={selectedParty}
                                                onMenuOpen={() => {
                                                    setPartyInput("");
                                                    handleAccountSearch("");
                                                }}
                                                onInputChange={(val, { action }) => {
                                                    if (action === "input-change") setPartyInput(val);
                                                }}
                                                onChange={(sel) => {
                                                    setSelectedParty(sel);
                                                    if (!sel) {
                                                        setPartyInput("");
                                                        handleAccountSearch("");
                                                    }
                                                }}
                                                placeholder={t("Search Party")}
                                                isLoading={loadingParties}
                                                maxMenuHeight={280}
                                            />
                                        </FormGroup>
                                    </Col>
                                    <Col sm={3}>
                                        <FormGroup className="mb-0">
                                            <Label className="fw-medium mb-1 small">{t("Report Style")}</Label>
                                            <Select
                                                classNamePrefix="react-select"
                                                styles={customSelectStyles}
                                                options={REPORT_STYLES.map((x) => ({
                                                    value: x.value,
                                                    label: t(x.label)
                                                }))}
                                                value={{
                                                    value: filters.reportStyle,
                                                    label: t(filters.reportStyle)
                                                }}
                                                onChange={(sel) =>
                                                    setFilters((prev) => ({
                                                        ...prev,
                                                        reportStyle: sel?.value || "Dual Ledger"
                                                    }))
                                                }
                                            />
                                        </FormGroup>
                                    </Col>
                                </Row>
                            </CardBody>
                        </Card>
                    ) : (
                        <Card className="shadow-lg border-0 rounded-3 mb-4">
                            <CardBody>
                                <div ref={printRef} id="ledger-print-area">
                                    {renderCompanyHeader()}
                                    {reportMode === "dual" ? renderDualTable() : null}
                                    {reportMode === "running" ? renderRunningTable() : null}
                                    {companyInfo?.companyFooter ? (
                                        <div className="mt-3 mb-1" id="cpny-footer">
                                            {renderCompanyFooter(companyInfo.companyFooter)}
                                        </div>
                                    ) : null}
                                </div>
                            </CardBody>
                        </Card>
                    )}
                </Container>
            </div>

            <Modal isOpen={customPrintOpen} toggle={() => setCustomPrintOpen(false)} centered>
                <ModalHeader toggle={() => setCustomPrintOpen(false)}>
                    {customPrintMode === "running" ? t("Custom Print - Running Balance Ledger") : t("Custom Print - Dual Ledger")}
                </ModalHeader>
                <ModalBody>
                    <p className="text-muted small mb-2">{t("Choose the fields to include in the print.")}</p>
                    <Row className="g-2">
                        {customFields.map((field) => (
                            <Col sm={6} key={field.key}>
                                <div className="form-check mb-0">
                                    <Input
                                        type="checkbox"
                                        className="form-check-input"
                                        id={`ledger-print-${field.key}`}
                                        checked={field.checked}
                                        onChange={(e) => {
                                            const checked = e.target.checked;
                                            setCustomFields((prev) =>
                                                prev.map((item) => (item.key === field.key ? { ...item, checked } : item))
                                            );
                                        }}
                                    />
                                    <Label check htmlFor={`ledger-print-${field.key}`} className="mb-0">
                                        {t(field.label)}
                                    </Label>
                                </div>
                            </Col>
                        ))}
                    </Row>
                </ModalBody>
                <ModalFooter>
                    <Button color="light" onClick={() => setCustomPrintOpen(false)}>{t("Cancel")}</Button>
                    <Button color="primary" onClick={handleCustomPrint} disabled={printing}>
                        {t("Print")}
                    </Button>
                </ModalFooter>
            </Modal>
        </React.Fragment>
    );
};

export default LedgerReport;