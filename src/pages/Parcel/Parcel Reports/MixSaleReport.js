import React, { useCallback, useEffect, useMemo, useState } from "react";
import { flexRender } from "@tanstack/react-table";
import { useTranslation } from "react-i18next";
import {
    Button,
    Card,
    CardBody,
    Col,
    Container,
    FormGroup,
    Input,
    Label,
    Row
} from "reactstrap";
import Select from "react-select";
import { toast, ToastContainer } from "react-toastify";

import BreadCrumb from "../../../Components/Common/BreadCrumb";
import TableContainer from "../../../Components/Common/TableContainer";
import ViewportScrollBox from "../../../Components/Common/ViewportScrollBox";
import { exportToExcel } from "../../../helpers/excel_helper";
import useCaratFormat from "../../../Components/Hooks/useCaratFormat";
import { formatCarat, getCachedCaratFormat } from "../../../helpers/caratFormatDefaults";
import {
    getMixSaleReport,
    getMixSaleReportDropdowns,
    getAccGrpMasters,
    getUserDropdown
} from "../../../helpers/fakebackend_helper";
import {
    getCachedReportCompany,
    getReportCompanySettings,
    REPORT_COMPANY_SETTINGS_EVENT,
    resolveCompanyLogoUrl
} from "../../../helpers/reportCompanyDefaults";
import { useSettingReportDates } from "../../../Components/Hooks/useSettingReportDates";
import useCompanyCurrencySymbols from "../../../Components/Hooks/useCompanyCurrencySymbols";

const dashText = (value) => (value === null || value === undefined || value === "" ? "-" : String(value));

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_MAP = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
};

const parseReportDateParts = (value) => {
    if (value === null || value === undefined || value === "") return null;
    const text = String(value).trim();
    if (!text) return null;

    const dmyMatch = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmyMatch) {
        return { day: Number(dmyMatch[1]), month: Number(dmyMatch[2]), year: Number(dmyMatch[3]) };
    }

    const dmyMmm = text.match(/^(\d{1,2})[-/]([A-Za-z]{3,9})[-/](\d{4})/);
    if (dmyMmm) {
        const monthKey = dmyMmm[2].slice(0, 3).toLowerCase();
        return {
            day: Number(dmyMmm[1]),
            month: MONTH_MAP[monthKey] || 1,
            year: Number(dmyMmm[3])
        };
    }

    const isoMatch = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
        return { day: Number(isoMatch[3]), month: Number(isoMatch[2]), year: Number(isoMatch[1]) };
    }

    return null;
};

/** Display date in DD-MMM-YYYY format (e.g. 19-Nov-2025) — matches MVC GeneralSaleReport */
const formatReportDisplayDate = (value) => {
    if (value === null || value === undefined || value === "") return "-";
    const parts = parseReportDateParts(value);
    if (!parts) {
        const text = String(value).trim();
        return text || "-";
    }

    const d = String(parts.day).padStart(2, "0");
    const mmm = MONTH_NAMES[parts.month - 1] || "Jan";
    return `${d}-${mmm}-${parts.year}`;
};

/** Sort key for date ordering: YYYYMMDD */
const getReportDateSortKey = (value) => {
    const parts = parseReportDateParts(value);
    if (!parts) return "00000000";
    const m = String(parts.month).padStart(2, "0");
    const d = String(parts.day).padStart(2, "0");
    return `${parts.year}${m}${d}`;
};

/** MVC safe(): empty → blank; numbers → fixed decimals */
const safeText = (value) => {
    if (value === null || value === undefined || value === "" || value === "None") return "";
    return String(value);
};

const safeFixed = (value, decimals) => {
    if (value === null || value === undefined || value === "" || value === "None") return "";
    const num = Number(value);
    if (Number.isNaN(num)) return "";
    return num.toFixed(decimals);
};

const fmtFixed = (value, decimals) => {
    if (value === null || value === undefined || value === "" || Number.isNaN(Number(value))) return (0).toFixed(decimals);
    return Number(value).toFixed(decimals);
};

const getRowVal = (row, ...keys) => {
    for (const key of keys) {
        if (row?.[key] !== undefined && row?.[key] !== null && row?.[key] !== "") return row[key];
    }
    return "";
};

const getRowDateRaw = (row) => getRowVal(row, "ConDATE", "conDATE", "condate", "Date", "date");
const getRowDueDateRaw = (row) => getRowDateRaw(row);

const GROUPED_SUM_COLUMNS = ["Pcs", "Carats", "ReturnCarats", "Amount"];
const CARAT_GROUP_KEYS = new Set(["Carats", "ReturnCarats"]);
const GROUPED_DECIMALS = {
    Pcs: 0,
    Amount: 2
};
const formatGroupedMetric = (value, key, caratFmt = getCachedCaratFormat()) =>
    CARAT_GROUP_KEYS.has(key)
        ? formatCarat(value, caratFmt)
        : key === "Pcs"
          ? String(Math.round(Number(value || 0)))
          : fmtFixed(value, GROUPED_DECIMALS[key] ?? 2);

const getGroupedNumeric = (row, key) => {
    const aliases = {
        Pcs: ["Pcs", "pcs"],
        Carats: ["Carats", "carats"],
        ReturnCarats: ["ReturnCarats", "returnCarats"],
        Amount: ["Amount", "amount"]
    };
    return Number(getRowVal(row, ...(aliases[key] || [key])) || 0);
};

const getGroupedInvNo = (row) => getRowVal(row, "Invno", "invno", "InvNo", "invNo");
const getGroupedLotNo = (row) => getRowVal(row, "Item", "item");

const buildGroupedReportSections = (rows, groupBy) => {
    const grouped = {};

    (rows || []).forEach((item) => {
        const key =
            groupBy === "PartyName"
                ? String(getRowVal(item, "Party", "party") || "Unknown Party")
                : String(getGroupedInvNo(item) || "Unknown Invoice");
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(item);
    });

    // Sale No = BillNo from GetGeneralSaleReportData (API MixSaleReportResultDTO.BillNo).
    const sections = Object.keys(grouped).map((groupKey) => {
        const groupRows = grouped[groupKey];
        const first = groupRows[0];
        const subtotal = {};
        GROUPED_SUM_COLUMNS.forEach((c) => {
            subtotal[c] = 0;
        });
        groupRows.forEach((item) => {
            GROUPED_SUM_COLUMNS.forEach((c) => {
                subtotal[c] += getGroupedNumeric(item, c);
            });
        });

        return { groupKey, first, rows: groupRows, subtotal };
    });

    const grandTotal = {};
    GROUPED_SUM_COLUMNS.forEach((c) => {
        grandTotal[c] = 0;
    });
    sections.forEach((section) => {
        GROUPED_SUM_COLUMNS.forEach((c) => {
            grandTotal[c] += section.subtotal[c];
        });
    });

    return { sections, grandTotal };
};

const escapeHtml = (value) =>
    String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

const GROUPED_PRINT_STYLES = `
    @page {
        size: A4 landscape;
        margin: 2mm;
    }
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
        font-family: Arial, sans-serif;
        font-size: 13.5px;
        color: #000;
        padding: 0;
        margin: 0;
    }
    #header {
        display: flex;
        flex-wrap: nowrap;
        justify-content: space-between;
        align-items: flex-start;
        max-width: 270mm;
        width: 100%;
        margin: 0 auto 8px auto;
    }
    #header .company-block {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        max-width: 70%;
    }
    #header img {
        max-height: 90px;
        width: 96px;
        object-fit: contain;
    }
    #header .company-text {
        font-size: 13px;
        line-height: 1.6;
    }
    #header .report-title {
        text-align: right;
        font-size: 20px;
        font-weight: 700;
        min-width: 180px;
    }
    #report-date-range {
        font-size: 12px;
        color: #555;
        margin-top: 4px;
        text-align: right;
    }
    #dynamic-sale-report-table {
        border-collapse: collapse;
        table-layout: fixed;
        width: 100%;
        max-width: 270mm;
        margin: 16px auto 0 auto;
    }
    #dynamic-sale-report-table th,
    #dynamic-sale-report-table td {
        padding: 2px;
        font-size: 10px;
        border: 1px solid #000;
        vertical-align: middle;
        word-break: break-word;
        white-space: normal;
    }
    #dynamic-sale-report-table thead th {
        background: #f2f2f2;
        text-align: center;
        font-weight: 600;
        white-space: nowrap;
    }
    /* Print widths: Sale No → Amount */
    #dynamic-sale-report-table col:nth-child(1) { width: 10%; }
    #dynamic-sale-report-table col:nth-child(2) { width: 10%; }
    #dynamic-sale-report-table col:nth-child(3) { width: 22%; }
    #dynamic-sale-report-table col:nth-child(4) { width: 12%; }
    #dynamic-sale-report-table col:nth-child(5) { width: 12%; }
    #dynamic-sale-report-table col:nth-child(6) { width: 12%; }
    #dynamic-sale-report-table col:nth-child(7) { width: 15%; }
    #dynamic-sale-report-table th:nth-child(n+4),
    #dynamic-sale-report-table td.col-num {
        text-align: right !important;
    }
    #dynamic-sale-report-table tbody td.col-text {
        text-align: center;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    #dynamic-sale-report-table tbody td.col-num {
        white-space: nowrap;
        word-break: keep-all;
    }
    #dynamic-sale-report-table .invoice-info td {
        background: #f5f5f5;
        font-weight: 600;
        text-align: left !important;
        padding: 6px 8px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    #dynamic-sale-report-table .subtotal td,
    #dynamic-sale-report-table .grand-total td {
        font-weight: 700;
    }
    #dynamic-sale-report-table .subtotal td.col-label,
    #dynamic-sale-report-table .grand-total td.col-label {
        text-align: left !important;
        white-space: nowrap;
    }
    #dynamic-sale-report-table .subtotal td.col-num,
    #dynamic-sale-report-table .grand-total td.col-num {
        text-align: right !important;
        white-space: nowrap;
        word-break: keep-all;
    }
    #cpny-footer {
        max-width: 270mm;
        width: 100%;
        margin: 20px auto 0 auto;
        font-size: 12px;
    }
`;

const calcGroupedAvgRate = (subtotal) =>
    subtotal.Carats > 0 ? subtotal.Amount / subtotal.Carats : 0;

const getTableTotals = (table) => {
    const rows = table.getFilteredRowModel().rows.map((r) => r.original);
    let parentPcs = 0;
    let parentIssueCarat = 0;
    let parentCarat = 0;
    let parentAmt = 0;
    let parentINR = 0;
    let parentUSD = 0;

    rows.forEach((r) => {
        if (r?.isParent) {
            parentPcs += Number(getRowVal(r, "Pcs", "pcs") || 0);
            parentIssueCarat += Number(getRowVal(r, "IssueCarats", "issueCarats") || 0);
            parentCarat += Number(getRowVal(r, "Carats", "carats") || 0);
            parentAmt += Number(getRowVal(r, "Amount", "amount") || 0);
            parentINR += Number(getRowVal(r, "MasterCurrencyAmount", "masterCurrencyAmount") || 0);
            parentUSD += Number(getRowVal(r, "StockCurrencyAmount", "stockCurrencyAmount") || 0);
        }
    });

    return { parentPcs, parentIssueCarat, parentCarat, parentAmt, parentINR, parentUSD };
};

const mapDropdownItems = (list) => {
    if (!Array.isArray(list)) return [];
    return list.map((item) => ({
        value: String(item.id ?? item.ID ?? item.name ?? item.Name ?? ""),
        label: String(item.name ?? item.Name ?? item.id ?? item.ID ?? "").toUpperCase()
    }));
};

const MixSaleReport = () => {
    const { t } = useTranslation();
    const { caratFormat } = useCaratFormat();
    const { fromDate, toDate, getDates, mergeDates } = useSettingReportDates({ includePrintDates: true });
    const { masterSymbol, stockSymbol } = useCompanyCurrencySymbols();
    const masterAmtHeader = masterSymbol ? `${masterSymbol} Amount` : t("Master Amount");
    const stockAmtHeader = stockSymbol ? `${stockSymbol} Amount` : t("Stock Amount");

    const [loadingDropdowns, setLoadingDropdowns] = useState(false);
    const [loading, setLoading] = useState(false);
    const [hasSearched, setHasSearched] = useState(false);
    const [viewType, setViewType] = useState("table");

    const [dropdownData, setDropdownData] = useState({});
    const [companyInfo, setCompanyInfo] = useState(() => getCachedReportCompany());
    const [expandedInvnos, setExpandedInvnos] = useState(() => new Set());
    const [reportRows, setReportRows] = useState([]);

    const [partyInput, setPartyInput] = useState("");
    const [partyOptions, setPartyOptions] = useState([]);
    const [loadingParties, setLoadingParties] = useState(false);

    const [brokerInput, setBrokerInput] = useState("");
    const [brokerOptions, setBrokerOptions] = useState([]);
    const [loadingBrokers, setLoadingBrokers] = useState(false);

    const [salesPersonOptions, setSalesPersonOptions] = useState([]);
    const [loadingSalesPersons, setLoadingSalesPersons] = useState(false);

    const [filters, setFilters] = useState({
        fromDate,
        toDate,
        currency: "",
        invNo: "",
        party: "",
        broker: "",
        salesPerson: "",
        lotNo: "",
        shape: [],
        size: [],
        color: [],
        clarity: [],
        sieve: [],
        fromRChkBox: false,
        rDate: fromDate,
        rToDate: toDate,
        groupBy: "InvNo"
    });

    const groupByOptions = useMemo(
        () => [
            { value: "InvNo", label: t("Group by Inv No") },
            { value: "PartyName", label: t("Group by Party Name") }
        ],
        [t]
    );

    const customStyles = useMemo(
        () => ({
            control: (provided) => ({
                ...provided,
                backgroundColor: "var(--vz-secondary-bg, #fff)",
                borderColor: "var(--vz-border-color, #ced4da)",
                color: "var(--vz-body-color, #495057)",
                minHeight: "35px",
                height: "auto"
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
                padding: "0px"
            }),
            indicatorSeparator: () => ({ display: "none" }),
            indicatorsContainer: (provided) => ({
                ...provided,
                minHeight: "35px",
                alignSelf: "flex-start"
            }),
            menu: (provided) => ({
                ...provided,
                backgroundColor: "var(--vz-secondary-bg, #fff)",
                color: "var(--vz-body-color, #495057)",
                border: "1px solid var(--vz-border-color, #dee2e6)",
                zIndex: 20
            }),
            option: (provided, state) => ({
                ...provided,
                backgroundColor: state.isFocused ? "#3b5de7" : "transparent",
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
            })
        }),
        []
    );

    const getOptions = useCallback(
        (dropdownKey) => {
            const keyVariants = {
                shape: ["shape", "Shape"],
                size: ["size", "Size"],
                color: ["color", "Color"],
                clarity: ["clarity", "Clarity"],
                sieve: ["sieve", "Sieve"],
                currency: ["currency", "Currency"]
            };
            const aliases = keyVariants[dropdownKey] || [dropdownKey];

            let list = [];
            for (const alias of aliases) {
                if (Array.isArray(dropdownData?.[alias]) && dropdownData[alias].length) {
                    list = dropdownData[alias];
                    break;
                }
            }
            if (list.length && list[0]?.value !== undefined) return list;
            return mapDropdownItems(list);
        },
        [dropdownData]
    );

    const handleAccountSearch = async (term, setOptions, setLoadingState) => {
        setLoadingState(true);
        try {
            const response = await getAccGrpMasters(term || "");
            const data = response?.data || response?.Data || (Array.isArray(response) ? response : []);
            setOptions(
                data.map((item) => ({
                    value: item.accGrpName || item.AccGrpName || item.accGrpCode || item.AccGrpCode,
                    label: item.accGrpName || item.AccGrpName
                }))
            );
        } catch (err) {
            console.error("Account search error:", err);
        } finally {
            setLoadingState(false);
        }
    };

    const loadSalesPersons = async () => {
        setLoadingSalesPersons(true);
        try {
            const response = await getUserDropdown();
            const data = response?.data || response?.Data || (Array.isArray(response) ? response : []);
            setSalesPersonOptions(
                (data || [])
                    .map((item) => {
                        const name =
                            item.userName ||
                            item.UserName ||
                            item.name ||
                            item.Name ||
                            item.salesPerson ||
                            item.SalesPerson ||
                            "";
                        return name
                            ? {
                                value: name,
                                label: String(name)
                            }
                            : null;
                    })
                    .filter(Boolean)
            );
        } catch (err) {
            console.error("Salesperson load error:", err);
        } finally {
            setLoadingSalesPersons(false);
        }
    };

    useEffect(() => {
        const loadDropdowns = async () => {
            setLoadingDropdowns(true);
            try {
                const res = await getMixSaleReportDropdowns();
                if (res?.success || res?.Success) {
                    setDropdownData(res.data || res.Data || {});
                }
            } catch (err) {
                console.error(err);
                toast.error(t("Failed to load dropdown data."));
            } finally {
                setLoadingDropdowns(false);
            }
        };

        loadDropdowns();
        loadSalesPersons();
        handleAccountSearch("", setPartyOptions, setLoadingParties);
        handleAccountSearch("", setBrokerOptions, setLoadingBrokers);
    }, [t]);

    useEffect(() => {
        const loadCompanySettings = async () => {
            const company = await getReportCompanySettings({ forceRefresh: true });
            setCompanyInfo(company);
        };
        const handleCompanyRefresh = () => setCompanyInfo(getCachedReportCompany());
        loadCompanySettings();
        window.addEventListener(REPORT_COMPANY_SETTINGS_EVENT, handleCompanyRefresh);
        window.addEventListener("companyNameUpdated", handleCompanyRefresh);
        window.addEventListener("companyLogoUpdated", handleCompanyRefresh);
        return () => {
            window.removeEventListener(REPORT_COMPANY_SETTINGS_EVENT, handleCompanyRefresh);
            window.removeEventListener("companyNameUpdated", handleCompanyRefresh);
            window.removeEventListener("companyLogoUpdated", handleCompanyRefresh);
        };
    }, []);

    useEffect(() => {
        setFilters((prev) => mergeDates(prev));
    }, [fromDate, toDate, mergeDates]);

    useEffect(() => {
        const timer = setTimeout(() => {
            handleAccountSearch(partyInput, setPartyOptions, setLoadingParties);
        }, 300);
        return () => clearTimeout(timer);
    }, [partyInput]);

    useEffect(() => {
        const timer = setTimeout(() => {
            handleAccountSearch(brokerInput, setBrokerOptions, setLoadingBrokers);
        }, 300);
        return () => clearTimeout(timer);
    }, [brokerInput]);

    const handleMultiChange = (name, selected) => {
        setFilters((prev) => ({
            ...prev,
            [name]: selected ? selected.map((x) => x.value) : []
        }));
    };

    const handleClear = async () => {
        const d = await getDates();
        setHasSearched(false);
        setViewType("table");
        setExpandedInvnos(new Set());
        setReportRows([]);
        setPartyInput("");
        setBrokerInput("");
        handleAccountSearch("", setPartyOptions, setLoadingParties);
        handleAccountSearch("", setBrokerOptions, setLoadingBrokers);
        setFilters(
            mergeDates(
                {
                    currency: "",
                    invNo: "",
                    party: "",
                    broker: "",
                    salesPerson: "",
                    lotNo: "",
                    shape: [],
                    size: [],
                    color: [],
                    clarity: [],
                    sieve: [],
                    fromRChkBox: false,
                    groupBy: "InvNo"
                },
                d
            )
        );
    };

    const buildPayload = () => ({
        FromDate: filters.fromDate,
        ToDate: filters.toDate,
        Currency: filters.currency || null,
        InvNo: filters.invNo || null,
        Party: filters.party || null,
        Broker: filters.broker || null,
        SalesPerson: filters.salesPerson || null,
        LotNo: filters.lotNo || null,
        Shape: filters.shape,
        Color: filters.color,
        Clarity: filters.clarity,
        Size: filters.size,
        Sieve: filters.sieve,
        FromRChkBox: filters.fromRChkBox,
        RDate: filters.rDate || null,
        RToDate: filters.rToDate || null
    });

    const loadReportData = async (mode) => {
        setLoading(true);
        try {
            const response = await getMixSaleReport(buildPayload());
            const ok = response?.success || response?.Success;
            if (ok) {
                const data = response.Data || response.data || [];
                setReportRows(data);
                setHasSearched(true);
                setViewType(mode);
                setExpandedInvnos(new Set());
                toast.success(t("Report loaded successfully."));
            } else {
                toast.warning(response?.Data || response?.data || response?.Message || t("Failed to load report."));
            }
        } catch (err) {
            console.error(err);
            toast.error(t("Server Connection Problem.."));
        } finally {
            setLoading(false);
        }
    };

    const handleReport = () => loadReportData("table");

    const handleGroupedReport = () => loadReportData("grouped");

    const groupedReportData = useMemo(
        () => buildGroupedReportSections(reportRows, filters.groupBy || "InvNo"),
        [reportRows, filters.groupBy]
    );

    const companyLogoUrl = useMemo(() => resolveCompanyLogoUrl(companyInfo?.companyLogo), [companyInfo?.companyLogo]);

    const handlePrintGroupedReport = () => {
        const { sections, grandTotal } = groupedReportData;
        if (!sections.length) return;

        const logoHtml = companyLogoUrl
            ? `<img src="${escapeHtml(companyLogoUrl)}" alt="Company Logo" />`
            : "";

        const headerHtml = `
            <div id="header">
                <div class="company-block">
                    ${logoHtml}
                    <div class="company-text">
                        <div><strong>${escapeHtml(companyInfo?.companyName)}</strong></div>
                        <div>${escapeHtml(companyInfo?.companyAddress)}</div>
                        ${companyInfo?.companyAddress1 ? `<div>${escapeHtml(companyInfo.companyAddress1)}</div>` : ""}
                        ${companyInfo?.companyAddress2 ? `<div>${escapeHtml(companyInfo.companyAddress2)}</div>` : ""}
                        ${companyInfo?.companyPhone ? `<div><strong>${escapeHtml(t("Tel"))}:</strong> ${escapeHtml(companyInfo.companyPhone)}</div>` : ""}
                        ${companyInfo?.companyEmail ? `<div><strong>${escapeHtml(t("Email"))}:</strong> ${escapeHtml(companyInfo.companyEmail)}</div>` : ""}
                    </div>
                </div>
                <div>
                    <div class="report-title">${escapeHtml(t("Mix Sale Report"))}</div>
                    <div id="report-date-range">
                        <div><strong>${escapeHtml(t("From"))}:</strong> ${escapeHtml(filters.fromDate)}</div>
                        <div><strong>${escapeHtml(t("To"))}:</strong> ${escapeHtml(filters.toDate)}</div>
                    </div>
                </div>
            </div>
        `;

        let bodyRows = "";
        sections.forEach((section) => {
            const infoText =
                filters.groupBy === "PartyName"
                    ? `<strong>${escapeHtml(t("Party"))}:</strong> ${escapeHtml(section.groupKey)} &nbsp;|&nbsp; <strong>${escapeHtml(t("Date"))}:</strong> ${escapeHtml(formatReportDisplayDate(getRowDueDateRaw(section.first)))}`
                    : `<strong>${escapeHtml(t("Party"))}:</strong> ${escapeHtml(getRowVal(section.first, "Party", "party"))} &nbsp;|&nbsp; <strong>${escapeHtml(t("Inv No"))}:</strong> ${escapeHtml(section.groupKey)} &nbsp;|&nbsp; <strong>${escapeHtml(t("Date"))}:</strong> ${escapeHtml(formatReportDisplayDate(getRowDueDateRaw(section.first)))}`;

            bodyRows += `<tr class="invoice-info"><td colspan="8">${infoText}</td></tr>`;

            section.rows.forEach((row) => {
                bodyRows += `
                    <tr>
                        <td class="col-text">${escapeHtml(getRowVal(row, "BillNo", "billNo", "billno") || "")}</td>
                        <td class="col-text">${escapeHtml(getGroupedInvNo(row))}</td>
                        <td class="col-text">${escapeHtml(getGroupedLotNo(row))}</td>
                        <td class="col-num">${escapeHtml(formatGroupedMetric(getGroupedNumeric(row, "Pcs"), "Pcs", caratFormat))}</td>
                        <td class="col-num">${escapeHtml(formatGroupedMetric(getGroupedNumeric(row, "Carats"), "Carats", caratFormat))}</td>
                        <td class="col-num">${escapeHtml(formatGroupedMetric(getGroupedNumeric(row, "ReturnCarats"), "ReturnCarats", caratFormat))}</td>
                        <td class="col-num">${escapeHtml(fmtFixed(getRowVal(row, "Rate", "rate"), 2))}</td>
                        <td class="col-num">${escapeHtml(fmtFixed(getGroupedNumeric(row, "Amount"), GROUPED_DECIMALS.Amount))}</td>
                    </tr>
                `;
            });

            // Print: colspan covers Sale No + InvNo, then LotNo + numeric cols
            bodyRows += `
                <tr class="subtotal">
                    <td colspan="2" class="col-label" style="padding-left:24px;"><strong>${escapeHtml(t("Total"))}</strong></td>
                    <td></td>
                    <td class="col-num"><strong>${escapeHtml(formatGroupedMetric(section.subtotal.Pcs, "Pcs", caratFormat))}</strong></td>
                    <td class="col-num"><strong>${escapeHtml(formatGroupedMetric(section.subtotal.Carats, "Carats", caratFormat))}</strong></td>
                    <td class="col-num"><strong>${escapeHtml(formatGroupedMetric(section.subtotal.ReturnCarats, "ReturnCarats", caratFormat))}</strong></td>
                    <td class="col-num"><strong>${escapeHtml(fmtFixed(calcGroupedAvgRate(section.subtotal), 2))}</strong></td>
                    <td class="col-num"><strong>${escapeHtml(fmtFixed(section.subtotal.Amount, GROUPED_DECIMALS.Amount))}</strong></td>
                </tr>
            `;
        });

        bodyRows += `
            <tr class="grand-total">
                <td colspan="2" class="col-label" style="padding-left:24px;"><strong>${escapeHtml(t("Grand Total"))}</strong></td>
                <td></td>
                <td class="col-num"><strong>${escapeHtml(formatGroupedMetric(grandTotal.Pcs, "Pcs", caratFormat))}</strong></td>
                <td class="col-num"><strong>${escapeHtml(formatGroupedMetric(grandTotal.Carats, "Carats", caratFormat))}</strong></td>
                <td class="col-num"><strong>${escapeHtml(formatGroupedMetric(grandTotal.ReturnCarats, "ReturnCarats", caratFormat))}</strong></td>
                <td class="col-num"><strong>${escapeHtml(fmtFixed(calcGroupedAvgRate(grandTotal), 2))}</strong></td>
                <td class="col-num"><strong>${escapeHtml(fmtFixed(grandTotal.Amount, GROUPED_DECIMALS.Amount))}</strong></td>
            </tr>
        `;

        const tableHtml = `
            <table id="dynamic-sale-report-table">
                <colgroup>
                    <col /><col /><col /><col /><col /><col /><col /><col />
                </colgroup>
                <thead>
                    <tr>
                        <th>${escapeHtml(t("Sale No"))}</th>
                        <th>InvNo</th>
                        <th>${escapeHtml(t("LotNo"))}</th>
                        <th>${escapeHtml(t("Pcs"))}</th>
                        <th>${escapeHtml(t("Carats"))}</th>
                        <th>${escapeHtml(t("Return"))}</th>
                        <th>${escapeHtml(t("Rate"))}</th>
                        <th>${escapeHtml(t("Amount"))}</th>
                    </tr>
                </thead>
                <tbody>${bodyRows}</tbody>
            </table>
        `;

        const footerHtml = companyInfo?.companyFooter
            ? `<div id="cpny-footer">${escapeHtml(companyInfo.companyFooter)}</div>`
            : `<div id="cpny-footer"></div>`;

        const printWindow = window.open("", "", "height=1000,width=1200");
        if (!printWindow) return;

        printWindow.document.write(`<!DOCTYPE html><html><head><title>${escapeHtml(t("Mix Sale Report"))}</title>`);
        printWindow.document.write(`<style>${GROUPED_PRINT_STYLES}</style>`);
        printWindow.document.write("</head><body>");
        printWindow.document.write(headerHtml);
        printWindow.document.write(tableHtml);
        printWindow.document.write(footerHtml);
        printWindow.document.write("</body></html>");
        printWindow.document.close();
        printWindow.focus();
        printWindow.print();
    };

    const renderGroupedValue = (row, key) => {
        if (CARAT_GROUP_KEYS.has(key) || GROUPED_DECIMALS[key] !== undefined) {
            return formatGroupedMetric(getGroupedNumeric(row, key), key, caratFormat);
        }
        return dashText(getRowVal(row, "Rate", "rate"));
    };

    const groupedVisibleRows = useMemo(() => {
        const grouped = {};
        (reportRows || []).forEach((r) => {
            const invNoVal = getRowVal(r, "Invno", "invno", "InvNo", "invNo");
            const key = invNoVal !== "" ? String(invNoVal) : "UNKNOWN";
            if (!grouped[key]) grouped[key] = [];
            grouped[key].push(r);
        });

        const out = [];
        Object.keys(grouped).forEach((invnoKey) => {
            const rows = grouped[invnoKey] || [];
            const first = rows[0];

            const totalPcs = rows.reduce((s, r) => s + Number(getRowVal(r, "Pcs", "pcs") || 0), 0);
            const totalIssueCarat = rows.reduce((s, r) => s + Number(getRowVal(r, "IssueCarats", "issueCarats") || 0), 0);
            const totalCarat = rows.reduce((s, r) => s + Number(getRowVal(r, "Carats", "carats") || 0), 0);
            const totalAmount = rows.reduce((s, r) => s + Number(getRowVal(r, "Amount", "amount") || 0), 0);
            const totalINR = rows.reduce(
                (s, r) => s + Number(getRowVal(r, "MasterCurrencyAmount", "masterCurrencyAmount") || 0),
                0
            );
            const totalUSD = rows.reduce(
                (s, r) => s + Number(getRowVal(r, "StockCurrencyAmount", "stockCurrencyAmount") || 0),
                0
            );

            // Parent row fields match MVC GeneralSaleReport FillDataTable
            out.push({
                isParent: true,
                Invno: invnoKey,
                ConDATE: getRowDateRaw(first),
                BillNo: getRowVal(first, "BillNo", "billNo", "billno"),
                Party: getRowVal(first, "Party", "party"),
                Broker: getRowVal(first, "Broker", "broker"),
                Less1: getRowVal(first, "Less1", "less1"),
                Less2: getRowVal(first, "Less2", "less2"),
                Less3: getRowVal(first, "Less3", "less3"),
                StockType: getRowVal(first, "StockType", "stockType"),
                Item: "Total",
                ShapeId: "",
                ColorId: "",
                ClarityId: "",
                SizeId: "",
                SieveId: "",
                Pcs: totalPcs,
                IssueCarats: totalIssueCarat,
                Discount: "",
                ReturnCarats: "",
                Rate: "",
                Carats: totalCarat,
                Amount: totalAmount,
                MasterCurrencyAmount: totalINR,
                StockCurrencyAmount: totalUSD,
                SalesPerson: getRowVal(first, "SalesPerson", "salesPerson"),
                childRecords: rows
            });
        });

        out.sort((a, b) => {
            const ak = getReportDateSortKey(getRowDateRaw(a));
            const bk = getReportDateSortKey(getRowDateRaw(b));
            if (ak !== bk) return ak < bk ? -1 : 1;
            return String(a.Invno ?? "").localeCompare(String(b.Invno ?? ""), undefined, { numeric: true });
        });

        return out;
    }, [reportRows]);

    const renderSubRows = useCallback(
        (row) => {
            const parent = row.original;
            const invnoKey = String(parent.Invno ?? "");
            if (!expandedInvnos.has(invnoKey)) return null;

            const children = parent.childRecords || [];
            return children.map((child, index) => {
                const childRow = { ...child, isParent: false, invnoKey };
                return (
                    <tr key={`child-${invnoKey}-${index}`} className="child-row">
                        {row.getVisibleCells().map((cell) => {
                            const column = cell.column;
                            return (
                                <td key={cell.id}>
                                    {column.columnDef.cell
                                        ? flexRender(column.columnDef.cell, {
                                            ...cell.getContext(),
                                            row: { ...row, original: childRow }
                                        })
                                        : dashText(childRow[column.columnDef.accessorKey])}
                                </td>
                            );
                        })}
                    </tr>
                );
            });
        },
        [expandedInvnos]
    );

    const columns = useMemo(
        () => [
            {
                header: "",
                accessorKey: "isParent",
                enableColumnFilter: false,
                enableSorting: false,
                cell: ({ row }) => {
                    const r = row.original;
                    if (!r?.isParent) return "";

                    const invnoKey = String(r.Invno ?? "");
                    const expanded = expandedInvnos.has(invnoKey);
                    return (
                        <i
                            className={expanded ? "bx bx-chevron-down" : "bx bx-chevron-right"}
                            style={{ cursor: "pointer", color: "#2c7be5", fontSize: "18px", verticalAlign: "middle" }}
                            onClick={() => {
                                setExpandedInvnos((prev) => {
                                    // Accordion: only one invoice expanded at a time
                                    if (prev.has(invnoKey)) return new Set();
                                    return new Set([invnoKey]);
                                });
                            }}
                        />
                    );
                }
            },
            {
                header: t("View"),
                accessorKey: "Code",
                enableColumnFilter: false,
                enableSorting: false,
                cell: ({ row }) => {
                    const r = row.original;
                    if (r?.isParent) return "";
                    const code = getRowVal(r, "Code", "code");
                    if (!code) return "";
                    return (
                        <div className="report-action">
                            <a
                                href="#"
                                onClick={(e) => {
                                    e.preventDefault();
                                    const url = `../mix/edit-mixdata?Id=${code}&Mode=view`;
                                    const win = window.open(url, "_blank");
                                    if (win) win.focus();
                                }}
                            >
                                <i className="bx bx-show-alt"></i>
                            </a>
                        </div>
                    );
                },
                footer: () => <span className="fw-bold">{t("Total")}:</span>
            },
            {
                header: t("Date"),
                id: "ConDATE",
                accessorFn: (row) => formatReportDisplayDate(getRowDateRaw(row)),
                sortingFn: (rowA, rowB) => {
                    const a = getReportDateSortKey(getRowDateRaw(rowA.original));
                    const b = getReportDateSortKey(getRowDateRaw(rowB.original));
                    return a < b ? -1 : a > b ? 1 : 0;
                },
                filterFn: (row, columnId, filterValue) => {
                    const search = String(filterValue ?? "").trim().toLowerCase();
                    if (!search) return true;
                    const display = String(row.getValue(columnId) ?? "").toLowerCase();
                    return display.includes(search);
                },
                cell: ({ getValue }) => safeText(getValue())
            },
            { header: t("Inv No"), accessorKey: "Invno", cell: ({ row }) => safeText(getRowVal(row.original, "Invno", "invno", "InvNo", "invNo")) },
            { header: t("Bill No"), accessorKey: "BillNo", cell: ({ row }) => safeText(getRowVal(row.original, "BillNo", "billNo", "billno")) },
            { header: t("Party"), accessorKey: "Party", cell: ({ row }) => safeText(getRowVal(row.original, "Party", "party")) },
            {
                header: t("Item"),
                accessorKey: "Item",
                cell: ({ row }) => {
                    const val = getRowVal(row.original, "Item", "item");
                    if (row.original?.isParent) return <strong>{val}</strong>;
                    return safeText(val);
                }
            },
            { header: t("Shape"), accessorKey: "ShapeId", cell: ({ row }) => safeText(getRowVal(row.original, "ShapeId", "shapeId")) },
            { header: t("Color"), accessorKey: "ColorId", cell: ({ row }) => safeText(getRowVal(row.original, "ColorId", "colorId")) },
            { header: t("Clarity"), accessorKey: "ClarityId", cell: ({ row }) => safeText(getRowVal(row.original, "ClarityId", "clarityId")) },
            { header: t("Size"), accessorKey: "SizeId", cell: ({ row }) => safeText(getRowVal(row.original, "SizeId", "sizeId")) },
            { header: t("Sieve"), accessorKey: "SieveId", cell: ({ row }) => safeText(getRowVal(row.original, "SieveId", "sieveId")) },
            {
                header: t("Pcs"),
                accessorKey: "Pcs",
                className: "text-end",
                cell: ({ row }) => Math.round(Number(getRowVal(row.original, "Pcs", "pcs") || 0)),
                footer: ({ table }) => {
                    const { parentPcs } = getTableTotals(table);
                    return <span className="fw-bold text-end d-block">{Math.round(Number(parentPcs || 0))}</span>;
                }
            },
            {
                header: t("Issue Carats"),
                accessorKey: "IssueCarats",
                className: "text-end",
                cell: ({ row }) => formatCarat(getRowVal(row.original, "IssueCarats", "issueCarats"), caratFormat),
                footer: ({ table }) => {
                    const { parentIssueCarat } = getTableTotals(table);
                    return <span className="fw-bold text-end d-block">{formatCarat(parentIssueCarat, caratFormat)}</span>;
                }
            },
            {
                header: t("Reje P"),
                accessorKey: "Discount",
                className: "text-end",
                cell: ({ row }) => safeFixed(getRowVal(row.original, "Discount", "discount"), 2)
            },
            {
                header: t("Rejection"),
                accessorKey: "ReturnCarats",
                className: "text-end",
                cell: ({ row }) => formatCarat(getRowVal(row.original, "ReturnCarats", "returnCarats"), caratFormat)
            },
            {
                header: t("Selection Carats"),
                accessorKey: "Carats",
                className: "text-end",
                cell: ({ row }) => formatCarat(getRowVal(row.original, "Carats", "carats"), caratFormat),
                footer: ({ table }) => {
                    const { parentCarat } = getTableTotals(table);
                    return <span className="fw-bold text-end d-block">{formatCarat(parentCarat, caratFormat)}</span>;
                }
            },
            {
                header: t("Rate"),
                accessorKey: "Rate",
                className: "text-end",
                cell: ({ row }) => {
                    if (row.original?.isParent) return "";
                    return safeFixed(getRowVal(row.original, "Rate", "rate"), 2);
                },
                footer: ({ table }) => {
                    const { parentCarat, parentAmt } = getTableTotals(table);
                    return <span className="fw-bold text-end d-block">{fmtFixed(parentCarat > 0 ? parentAmt / parentCarat : 0, 2)}</span>;
                }
            },
            {
                header: t("Amount"),
                accessorKey: "Amount",
                className: "text-end",
                cell: ({ row }) => safeFixed(getRowVal(row.original, "Amount", "amount"), 2),
                footer: ({ table }) => {
                    const { parentAmt } = getTableTotals(table);
                    return <span className="fw-bold text-end d-block">{fmtFixed(parentAmt, 2)}</span>;
                }
            },
            { header: t("Broker"), accessorKey: "Broker", cell: ({ row }) => safeText(getRowVal(row.original, "Broker", "broker")) },
            { header: t("Less 1"), accessorKey: "Less1", cell: ({ row }) => safeText(getRowVal(row.original, "Less1", "less1")) },
            { header: t("Less 2"), accessorKey: "Less2", cell: ({ row }) => safeText(getRowVal(row.original, "Less2", "less2")) },
            { header: t("Less 3"), accessorKey: "Less3", cell: ({ row }) => safeText(getRowVal(row.original, "Less3", "less3")) },
            {
                header: masterAmtHeader,
                accessorKey: "MasterCurrencyAmount",
                className: "text-end",
                cell: ({ row }) => safeFixed(getRowVal(row.original, "MasterCurrencyAmount", "masterCurrencyAmount"), 2),
                footer: ({ table }) => {
                    const { parentINR } = getTableTotals(table);
                    return <span className="fw-bold text-end d-block">{fmtFixed(parentINR, 2)}</span>;
                }
            },
            {
                header: stockAmtHeader,
                accessorKey: "StockCurrencyAmount",
                className: "text-end",
                cell: ({ row }) => safeFixed(getRowVal(row.original, "StockCurrencyAmount", "stockCurrencyAmount"), 2),
                footer: ({ table }) => {
                    const { parentUSD } = getTableTotals(table);
                    return <span className="fw-bold text-end d-block">{fmtFixed(parentUSD, 2)}</span>;
                }
            },
            { header: t("Stock Type"), accessorKey: "StockType", cell: ({ row }) => safeText(getRowVal(row.original, "StockType", "stockType")) },
            { header: t("Sales Person"), accessorKey: "SalesPerson", cell: ({ row }) => safeText(getRowVal(row.original, "SalesPerson", "salesPerson")) }
        ],
        [expandedInvnos, t, masterAmtHeader, stockAmtHeader, caratFormat]
    );

    const handleExcel = async () => {
        if (!reportRows || reportRows.length === 0) {
            toast.warning(t("No data available to export."));
            return;
        }

        const headers = [
            "Date",
            "Inv No",
            "Bill No",
            "Party",
            "Item",
            "Shape",
            "Color",
            "Clarity",
            "Size",
            "Sieve",
            "Pcs",
            "Issue Carats",
            "Reje P",
            "Rejection",
            "Selection Carats",
            "Rate",
            "Amount",
            "Broker",
            "Less 1",
            "Less 2",
            "Less 3",
            masterAmtHeader,
            stockAmtHeader,
            "Stock Type",
            "Sales Person"
        ];

        const rows = reportRows.map((row) => [
            formatReportDisplayDate(getRowDateRaw(row)),
            safeText(getRowVal(row, "Invno", "invno", "InvNo", "invNo")),
            safeText(getRowVal(row, "BillNo", "billNo", "billno")),
            safeText(getRowVal(row, "Party", "party")),
            safeText(getRowVal(row, "Item", "item")),
            safeText(getRowVal(row, "ShapeId", "shapeId")),
            safeText(getRowVal(row, "ColorId", "colorId")),
            safeText(getRowVal(row, "ClarityId", "clarityId")),
            safeText(getRowVal(row, "SizeId", "sizeId")),
            safeText(getRowVal(row, "SieveId", "sieveId")),
            Math.round(Number(getRowVal(row, "Pcs", "pcs") || 0)),
            formatCarat(getRowVal(row, "IssueCarats", "issueCarats"), caratFormat),
            safeFixed(getRowVal(row, "Discount", "discount"), 2),
            formatCarat(getRowVal(row, "ReturnCarats", "returnCarats"), caratFormat),
            formatCarat(getRowVal(row, "Carats", "carats"), caratFormat),
            safeFixed(getRowVal(row, "Rate", "rate"), 2),
            safeFixed(getRowVal(row, "Amount", "amount"), 2),
            safeText(getRowVal(row, "Broker", "broker")),
            safeText(getRowVal(row, "Less1", "less1")),
            safeText(getRowVal(row, "Less2", "less2")),
            safeText(getRowVal(row, "Less3", "less3")),
            safeFixed(getRowVal(row, "MasterCurrencyAmount", "masterCurrencyAmount"), 2),
            safeFixed(getRowVal(row, "StockCurrencyAmount", "stockCurrencyAmount"), 2),
            safeText(getRowVal(row, "StockType", "stockType")),
            safeText(getRowVal(row, "SalesPerson", "salesPerson"))
        ]);

        const totalPcs = reportRows.reduce((s, r) => s + Number(getRowVal(r, "Pcs", "pcs") || 0), 0);
        const totalIssueCarat = reportRows.reduce((s, r) => s + Number(getRowVal(r, "IssueCarats", "issueCarats") || 0), 0);
        const totalCarat = reportRows.reduce((s, r) => s + Number(getRowVal(r, "Carats", "carats") || 0), 0);
        const totalAmount = reportRows.reduce((s, r) => s + Number(getRowVal(r, "Amount", "amount") || 0), 0);
        const totalINR = reportRows.reduce((s, r) => s + Number(getRowVal(r, "MasterCurrencyAmount", "masterCurrencyAmount") || 0), 0);
        const totalUSD = reportRows.reduce((s, r) => s + Number(getRowVal(r, "StockCurrencyAmount", "stockCurrencyAmount") || 0), 0);
        const totalRate = totalCarat > 0 ? totalAmount / totalCarat : 0;

        rows.push([
            "Total:",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            Math.round(totalPcs),
            formatCarat(totalIssueCarat, caratFormat),
            "",
            "",
            formatCarat(totalCarat, caratFormat),
            fmtFixed(totalRate, 2),
            fmtFixed(totalAmount, 2),
            "",
            "",
            "",
            "",
            fmtFixed(totalINR, 2),
            fmtFixed(totalUSD, 2),
            "",
            ""
        ]);

        const res = await exportToExcel(headers, rows, "Generalsale-report", "Generalsale-report");
        if (!res?.success) toast.error(t("Excel export failed."));
    };

    document.title = `${t("Mix Sale Report")} | ${t("Reports")}`;

    return (
        <React.Fragment>
            <ToastContainer />

            <div className="page-content">
                <Container fluid>
                    <BreadCrumb title={t("Mix Sale Report")} pageTitle={t("Parcel Reports")} />

                    <div className="card stock-search-header-bar d-flex flex-column flex-sm-row align-items-start align-items-sm-center justify-content-between mb-3 p-3 rounded-3 shadow-sm border gap-2">
                        <h5 className="mb-0 fw-bold text-primary d-flex align-items-center gap-2">
                            <i className={hasSearched ? "ri-database-2-line fs-20 text-primary" : "ri-search-eye-line fs-20 text-primary"}></i>
                            {hasSearched ? t("Mix Sale Report Results") : t("Mix Sale Report Filters")}
                        </h5>

                        <div className="d-flex flex-wrap gap-2">
                            {!hasSearched ? (
                                <>
                                    <Button color="primary" className="btn-sm rounded-2 px-3 py-1" onClick={handleReport} disabled={loading}>
                                        {loading ? t("Loading...") : t("Report")}
                                    </Button>
                                    <Button color="primary" className="btn-sm rounded-2 px-3 py-1" onClick={handleGroupedReport} disabled={loading}>
                                        {loading ? t("Loading...") : t("View Grouped Invoices")}
                                    </Button>
                                    <Button color="soft-secondary" className="btn-sm rounded-2 px-3 py-1" onClick={handleClear} disabled={loading}>
                                        {t("Clear")}
                                    </Button>
                                </>
                            ) : (
                                <>
                                    <Button
                                        color="primary"
                                        className="btn-sm rounded-2 px-3 py-1"
                                        onClick={() => {
                                            setHasSearched(false);
                                            setViewType("table");
                                            setReportRows([]);
                                            setExpandedInvnos(new Set());
                                        }}
                                        disabled={loading}
                                    >
                                        {t("New Search")}
                                    </Button>
                                    {viewType === "grouped" && (
                                        <Button
                                            color="primary"
                                            className="btn-sm rounded-2 px-3 py-1"
                                            onClick={handlePrintGroupedReport}
                                            disabled={reportRows.length === 0}
                                        >
                                            <i className="ri-printer-line align-middle me-1" />
                                            {t("print")}
                                        </Button>
                                    )}
                                    {viewType === "table" && (
                                        <Button color="success" className="btn-sm rounded-2 px-3 py-1" onClick={handleExcel} disabled={reportRows.length === 0}>
                                            {t("Excel")}
                                        </Button>
                                    )}
                                </>
                            )}
                        </div>
                    </div>

                    {!hasSearched && (
                        <Card className="shadow-lg border-0 rounded-3 mb-4">
                            <CardBody className="bg-light-subtle">
                                <Row className="g-3">
                                    <Col xs={12} lg={10}>
                                        <Row className="g-2 mb-2">
                                            <Col xs={12} sm={6} md={4} lg={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Date")}</Label>
                                                    <input
                                                        type="date"
                                                        className="form-control form-control-sm"
                                                        style={{ height: "35px" }}
                                                        value={filters.fromDate}
                                                        onChange={(e) => setFilters((prev) => ({ ...prev, fromDate: e.target.value }))}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col xs={12} sm={6} md={4} lg={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("To Date")}</Label>
                                                    <input
                                                        type="date"
                                                        className="form-control form-control-sm"
                                                        style={{ height: "35px" }}
                                                        value={filters.toDate}
                                                        onChange={(e) => setFilters((prev) => ({ ...prev, toDate: e.target.value }))}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col xs={12} sm={6} md={4} lg={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Currency")}</Label>
                                                    <Select
                                                        classNamePrefix="react-select"
                                                        styles={customStyles}
                                                        isClearable
                                                        options={getOptions("currency")}
                                                        value={getOptions("currency").find((o) => o.value === filters.currency) || null}
                                                        onChange={(sel) => setFilters((prev) => ({ ...prev, currency: sel?.value || "" }))}
                                                        placeholder={t("Select Currency")}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col xs={12} sm={6} md={4} lg={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Invoice No")}</Label>
                                                    <Input
                                                        type="text"
                                                        className="form-control form-control-sm"
                                                        style={{ height: "35px" }}
                                                        value={filters.invNo}
                                                        placeholder={t("InvNo")}
                                                        onChange={(e) => setFilters((prev) => ({ ...prev, invNo: e.target.value }))}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col xs={12} sm={6} md={4} lg={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Party")}</Label>
                                                    <Select
                                                        classNamePrefix="react-select"
                                                        styles={customStyles}
                                                        isClearable
                                                        options={partyOptions}
                                                        value={filters.party ? { value: filters.party, label: filters.party } : null}
                                                        onMenuOpen={() => {
                                                            setPartyInput("");
                                                            handleAccountSearch("", setPartyOptions, setLoadingParties);
                                                        }}
                                                        onInputChange={(val, { action }) => {
                                                            if (action === "input-change") setPartyInput(val);
                                                        }}
                                                        onChange={(sel) => {
                                                            setFilters((prev) => ({ ...prev, party: sel?.value || "" }));
                                                            if (!sel) {
                                                                setPartyInput("");
                                                                handleAccountSearch("", setPartyOptions, setLoadingParties);
                                                            }
                                                        }}
                                                        placeholder={t("Search Party")}
                                                        isLoading={loadingParties}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col xs={12} sm={6} md={4} lg={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Broker")}</Label>
                                                    <Select
                                                        classNamePrefix="react-select"
                                                        styles={customStyles}
                                                        isClearable
                                                        options={brokerOptions}
                                                        value={filters.broker ? { value: filters.broker, label: filters.broker } : null}
                                                        onMenuOpen={() => {
                                                            setBrokerInput("");
                                                            handleAccountSearch("", setBrokerOptions, setLoadingBrokers);
                                                        }}
                                                        onInputChange={(val, { action }) => {
                                                            if (action === "input-change") setBrokerInput(val);
                                                        }}
                                                        onChange={(sel) => {
                                                            setFilters((prev) => ({ ...prev, broker: sel?.value || "" }));
                                                            if (!sel) {
                                                                setBrokerInput("");
                                                                handleAccountSearch("", setBrokerOptions, setLoadingBrokers);
                                                            }
                                                        }}
                                                        placeholder={t("Search Broker")}
                                                        isLoading={loadingBrokers}
                                                    />
                                                </FormGroup>
                                            </Col>
                                        </Row>

                                        <Row className="g-2">
                                            <Col xs={12} sm={6} md={4} lg={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Shape")}</Label>
                                                    <Select
                                                        isMulti
                                                        classNamePrefix="react-select"
                                                        styles={customStyles}
                                                        options={getOptions("shape")}
                                                        value={getOptions("shape").filter((o) => filters.shape.includes(o.value))}
                                                        onChange={(sel) => handleMultiChange("shape", sel)}
                                                        isLoading={loadingDropdowns}
                                                        placeholder={t("Shape")}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col xs={12} sm={6} md={4} lg={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Color")}</Label>
                                                    <Select
                                                        isMulti
                                                        classNamePrefix="react-select"
                                                        styles={customStyles}
                                                        options={getOptions("color")}
                                                        value={getOptions("color").filter((o) => filters.color.includes(o.value))}
                                                        onChange={(sel) => handleMultiChange("color", sel)}
                                                        isLoading={loadingDropdowns}
                                                        placeholder={t("Color")}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col xs={12} sm={6} md={4} lg={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Clarity")}</Label>
                                                    <Select
                                                        isMulti
                                                        classNamePrefix="react-select"
                                                        styles={customStyles}
                                                        options={getOptions("clarity")}
                                                        value={getOptions("clarity").filter((o) => filters.clarity.includes(o.value))}
                                                        onChange={(sel) => handleMultiChange("clarity", sel)}
                                                        isLoading={loadingDropdowns}
                                                        placeholder={t("Clarity")}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col xs={12} sm={6} md={4} lg={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Size")}</Label>
                                                    <Select
                                                        isMulti
                                                        classNamePrefix="react-select"
                                                        styles={customStyles}
                                                        options={getOptions("size")}
                                                        value={getOptions("size").filter((o) => filters.size.includes(o.value))}
                                                        onChange={(sel) => handleMultiChange("size", sel)}
                                                        isLoading={loadingDropdowns}
                                                        placeholder={t("Size")}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col xs={12} sm={6} md={4} lg={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Sieve")}</Label>
                                                    <Select
                                                        isMulti
                                                        classNamePrefix="react-select"
                                                        styles={customStyles}
                                                        options={getOptions("sieve")}
                                                        value={getOptions("sieve").filter((o) => filters.sieve.includes(o.value))}
                                                        onChange={(sel) => handleMultiChange("sieve", sel)}
                                                        isLoading={loadingDropdowns}
                                                        placeholder={t("Sieve")}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col xs={12} sm={6} md={4} lg={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Salesperson")}</Label>
                                                    <Select
                                                        classNamePrefix="react-select"
                                                        styles={customStyles}
                                                        isClearable
                                                        options={salesPersonOptions}
                                                        value={salesPersonOptions.find((o) => o.value === filters.salesPerson) || null}
                                                        onChange={(sel) => setFilters((prev) => ({ ...prev, salesPerson: sel?.value || "" }))}
                                                        placeholder={t("Select Salesperson")}
                                                        isLoading={loadingSalesPersons}
                                                    />
                                                </FormGroup>
                                            </Col>
                                        </Row>

                                        {/* MVC GeneralSaleReport: Print Date / Print To Date / Group By */}
                                        <Row className="g-2 mt-2">
                                            <Col xs={12} sm={6} md={4} lg={2}>
                                                <FormGroup className="mb-0">
                                                    <div className="d-flex align-items-center gap-1 mb-1">
                                                        <input
                                                            type="checkbox"
                                                            id="fromRChkBox"
                                                            checked={filters.fromRChkBox}
                                                            onChange={(e) => setFilters((prev) => ({ ...prev, fromRChkBox: e.target.checked }))}
                                                        />
                                                        <Label htmlFor="fromRChkBox" className="fw-medium mb-0 small">
                                                            {t("Print Date")}
                                                        </Label>
                                                    </div>
                                                    <Input
                                                        type="date"
                                                        className="form-control form-control-sm"
                                                        style={{ height: "35px" }}
                                                        value={filters.rDate}
                                                        onChange={(e) => setFilters((prev) => ({ ...prev, rDate: e.target.value }))}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col xs={12} sm={6} md={4} lg={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Print To Date")}</Label>
                                                    <Input
                                                        type="date"
                                                        className="form-control form-control-sm"
                                                        style={{ height: "35px" }}
                                                        value={filters.rToDate}
                                                        onChange={(e) => setFilters((prev) => ({ ...prev, rToDate: e.target.value }))}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col xs={12} sm={6} md={4} lg={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Group By")}</Label>
                                                    <Select
                                                        classNamePrefix="react-select"
                                                        styles={customStyles}
                                                        options={groupByOptions}
                                                        value={groupByOptions.find((o) => o.value === filters.groupBy) || groupByOptions[0]}
                                                        onChange={(sel) => setFilters((prev) => ({ ...prev, groupBy: sel?.value || "InvNo" }))}
                                                        placeholder={t("Group By")}
                                                    />
                                                </FormGroup>
                                            </Col>
                                        </Row>
                                    </Col>

                                    <Col xs={12} lg={2}>
                                        <FormGroup className="mb-0">
                                            <Label className="fw-medium mb-1 small">{t("Enter Lot No")}</Label>
                                            <Input
                                                type="textarea"
                                                rows={5}
                                                placeholder={t("Search by lot no")}
                                                value={filters.lotNo}
                                                onChange={(e) => setFilters((prev) => ({ ...prev, lotNo: e.target.value }))}
                                            />
                                        </FormGroup>
                                    </Col>
                                </Row>
                            </CardBody>
                        </Card>
                    )}

                    {hasSearched && viewType === "table" && (
                        <Card className="shadow-lg border-0 rounded-3 mb-0">
                            <CardBody className="p-2 px-sm-3 py-sm-2">
                                <div className="d-flex justify-content-end gap-4 mb-2 small fw-semibold">
                                    <span>
                                        {t("Showing")}: {groupedVisibleRows.length} {t("rows")}
                                    </span>
                                </div>

                                {groupedVisibleRows.length === 0 ? (
                                    <div className="text-center py-4 text-muted">{t("No data available.")}</div>
                                ) : (
                                    <TableContainer
                                        columns={columns}
                                        data={groupedVisibleRows}
                                        isGlobalFilter={true}
                                        customPageSize={500}
                                        customPageSizes={[500, 1000, 1500]}
                                        divClass="table-responsive table-card mb-0"
                                        tableClass="align-middle table-nowrap mb-0 table-hover table-striped"
                                        theadClass="table-light"
                                        SearchPlaceholder={t("SEARCH:")}
                                        getRowClass={(row) => (row.original?.isParent ? "parent-row fw-bold" : "child-row")}
                                        renderSubRows={renderSubRows}
                                    />
                                )}
                            </CardBody>
                        </Card>
                    )}

                    {hasSearched && viewType === "grouped" && (
                        <Card className="shadow-lg border-0 rounded-3 mb-0">
                            <CardBody className="p-2 px-sm-3 py-sm-2">
                                <style>{`
                                    #dynamic-sale-report-table th {
                                        white-space: nowrap;
                                    }
                                    #dynamic-sale-report-table .invoice-info td {
                                        background: #f5f5f5;
                                        font-weight: 600;
                                    }
                                    [data-bs-theme="dark"] #dynamic-sale-report-table th,
                                    [data-bs-theme="dark"] #dynamic-sale-report-table td {
                                        border-color: rgba(255, 255, 255, 0.15) !important;
                                        color: var(--vz-body-color, #e9ecef);
                                    }
                                    [data-bs-theme="dark"] #dynamic-sale-report-table thead th {
                                        background: #262a2f !important;
                                        color: var(--vz-body-color, #e9ecef) !important;
                                    }
                                    [data-bs-theme="dark"] #dynamic-sale-report-table .invoice-info td {
                                        background: #2c3238 !important;
                                        color: var(--vz-body-color, #e9ecef) !important;
                                    }
                                    [data-bs-theme="dark"] #dynamic-sale-report-table .subtotal td,
                                    [data-bs-theme="dark"] #dynamic-sale-report-table .grand-total td {
                                        background: #262a2f !important;
                                        color: var(--vz-body-color, #e9ecef) !important;
                                    }
                                `}</style>
                                <div className="mb-2 pb-2 border-bottom">
                                    <div className="row align-items-start g-2">
                                        <div className="col-12 col-sm-9 d-flex align-items-start">
                                            {companyLogoUrl ? (
                                                <div className="pe-3">
                                                    <img src={companyLogoUrl} alt="Company Logo" style={{ maxHeight: "64px", width: "76px", objectFit: "contain" }} />
                                                </div>
                                            ) : null}
                                            <div style={{ fontSize: "13px", lineHeight: 1.4 }}>
                                                <div className="fw-bold">{companyInfo?.companyName}</div>
                                                <div>{companyInfo?.companyAddress}</div>
                                                {companyInfo?.companyAddress1 ? <div>{companyInfo.companyAddress1}</div> : null}
                                                {companyInfo?.companyAddress2 ? <div>{companyInfo.companyAddress2}</div> : null}
                                                {companyInfo?.companyPhone ? (
                                                    <div>
                                                        <strong>{t("Tel")}:</strong> {companyInfo.companyPhone}
                                                    </div>
                                                ) : null}
                                                {companyInfo?.companyEmail ? (
                                                    <div>
                                                        <strong>{t("Email")}:</strong> {companyInfo.companyEmail}
                                                    </div>
                                                ) : null}
                                            </div>
                                        </div>
                                        <div className="col-12 col-sm-3 text-sm-end">
                                            <div className="fs-5 fw-bold">{t("Mix Sale Report")}</div>
                                            <div className="small text-muted">
                                                <div>
                                                    <strong>{t("From")}:</strong> {filters.fromDate}
                                                </div>
                                                <div>
                                                    <strong>{t("To")}:</strong> {filters.toDate}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {groupedReportData.sections.length === 0 ? (
                                    <div className="text-center py-4 text-muted">{t("No data available.")}</div>
                                ) : (
                                    <ViewportScrollBox
                                        className="table-responsive mix-sale-grouped-table-wrap"
                                        deps={[groupedReportData.sections.length, companyInfo?.companyFooter, companyLogoUrl]}
                                    >
                                        <table className="table table-bordered align-middle mb-0" id="dynamic-sale-report-table" style={{ tableLayout: "fixed", minWidth: "860px" }}>
                                            <colgroup>
                                                <col style={{ width: "48px" }} />
                                                <col style={{ width: "56px" }} />
                                                <col style={{ width: "70px" }} />
                                                <col style={{ width: "110px" }} />
                                                <col style={{ width: "75px" }} />
                                                <col style={{ width: "100px" }} />
                                                <col style={{ width: "90px" }} />
                                                <col style={{ width: "90px" }} />
                                                <col style={{ width: "100px" }} />
                                            </colgroup>
                                            <thead>
                                                <tr className="table-light text-center">
                                                    <th>{t("View")}</th>
                                                    <th>{t("Sale No")}</th>
                                                    <th>InvNo</th>
                                                    <th>{t("LotNo")}</th>
                                                    <th className="text-end">{t("Pcs")}</th>
                                                    <th className="text-end">{t("Carats")}</th>
                                                    <th className="text-end">{t("Return")}</th>
                                                    <th className="text-end">{t("Rate")}</th>
                                                    <th className="text-end">{t("Amount")}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {groupedReportData.sections.map((section) => (
                                                    <React.Fragment key={section.groupKey}>
                                                        <tr className="invoice-info">
                                                            <td colSpan={9} className="text-start">
                                                                {filters.groupBy === "PartyName" ? (
                                                                    <>
                                                                        <strong>{t("Party")}:</strong> {dashText(section.groupKey)} &nbsp;|&nbsp;
                                                                        <strong>{t("Date")}:</strong>{" "}
                                                                        {dashText(formatReportDisplayDate(getRowDueDateRaw(section.first)))}
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <strong>{t("Party")}:</strong> {dashText(getRowVal(section.first, "Party", "party"))} &nbsp;|&nbsp;
                                                                        <strong>{t("Inv No")}:</strong> {dashText(section.groupKey)} &nbsp;|&nbsp;
                                                                        <strong>{t("Date")}:</strong>{" "}
                                                                        {dashText(formatReportDisplayDate(getRowDueDateRaw(section.first)))}
                                                                    </>
                                                                )}
                                                            </td>
                                                        </tr>
                                                        {section.rows.map((row, rowIndex) => {
                                                            const code = getRowVal(row, "Code", "code");
                                                            return (
                                                                <tr key={`${section.groupKey}-${rowIndex}`}>
                                                                    <td className="text-center">
                                                                        {code ? (
                                                                            <div className="report-action">
                                                                                <a
                                                                                    href={`/MixSale/edit-MixSale?Id=${code}&Mode=view`}
                                                                                    target="_blank"
                                                                                    rel="noreferrer"
                                                                                >
                                                                                    <i className="bx bx-show-alt" />
                                                                                </a>
                                                                            </div>
                                                                        ) : (
                                                                            ""
                                                                        )}
                                                                    </td>
                                                                    <td className="text-center">
                                                                        {dashText(getRowVal(row, "BillNo", "billNo", "billno"))}
                                                                    </td>
                                                                    <td className="text-center">{dashText(getGroupedInvNo(row))}</td>
                                                                    <td className="text-center">{dashText(getGroupedLotNo(row))}</td>
                                                                    <td className="text-end">{renderGroupedValue(row, "Pcs")}</td>
                                                                    <td className="text-end">{renderGroupedValue(row, "Carats")}</td>
                                                                    <td className="text-end">{renderGroupedValue(row, "ReturnCarats")}</td>
                                                                    <td className="text-end">{fmtFixed(getRowVal(row, "Rate", "rate"), 2)}</td>
                                                                    <td className="text-end">{renderGroupedValue(row, "Amount")}</td>
                                                                </tr>
                                                            );
                                                        })}
                                                        <tr className="subtotal">
                                                            <td />
                                                            <td colSpan={2} className="text-start ps-5">
                                                                <strong>{t("Total")}</strong>
                                                            </td>
                                                            <td />
                                                            <td className="text-end">
                                                                <strong>{formatGroupedMetric(section.subtotal.Pcs, "Pcs", caratFormat)}</strong>
                                                            </td>
                                                            <td className="text-end">
                                                                <strong>{formatGroupedMetric(section.subtotal.Carats, "Carats", caratFormat)}</strong>
                                                            </td>
                                                            <td className="text-end">
                                                                <strong>{formatGroupedMetric(section.subtotal.ReturnCarats, "ReturnCarats", caratFormat)}</strong>
                                                            </td>
                                                            <td className="text-end">
                                                                <strong>{fmtFixed(calcGroupedAvgRate(section.subtotal), 2)}</strong>
                                                            </td>
                                                            <td className="text-end">
                                                                <strong>{fmtFixed(section.subtotal.Amount, GROUPED_DECIMALS.Amount)}</strong>
                                                            </td>
                                                        </tr>
                                                    </React.Fragment>
                                                ))}
                                                <tr className="grand-total">
                                                    <td />
                                                    <td colSpan={2} className="text-start ps-5">
                                                        <strong>{t("Grand Total")}</strong>
                                                    </td>
                                                    <td />
                                                    <td className="text-end">
                                                        <strong>{formatGroupedMetric(groupedReportData.grandTotal.Pcs, "Pcs", caratFormat)}</strong>
                                                    </td>
                                                    <td className="text-end">
                                                        <strong>{formatGroupedMetric(groupedReportData.grandTotal.Carats, "Carats", caratFormat)}</strong>
                                                    </td>
                                                    <td className="text-end">
                                                        <strong>{formatGroupedMetric(groupedReportData.grandTotal.ReturnCarats, "ReturnCarats", caratFormat)}</strong>
                                                    </td>
                                                    <td className="text-end">
                                                        <strong>{fmtFixed(calcGroupedAvgRate(groupedReportData.grandTotal), 2)}</strong>
                                                    </td>
                                                    <td className="text-end">
                                                        <strong>{fmtFixed(groupedReportData.grandTotal.Amount, GROUPED_DECIMALS.Amount)}</strong>
                                                    </td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </ViewportScrollBox>
                                )}

                                {companyInfo?.companyFooter ? (
                                    <div className="mt-2 mb-0 small text-muted">{companyInfo.companyFooter}</div>
                                ) : null}
                            </CardBody>
                        </Card>
                    )}
                </Container>
            </div>
        </React.Fragment>
    );
};

export default MixSaleReport;