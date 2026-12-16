import React, { useCallback, useEffect, useMemo, useState } from "react";
import { flexRender } from "@tanstack/react-table";
import { useTranslation } from "react-i18next";
import { Button, Card, CardBody, Col, Container, FormGroup, Input, Label, Row } from "reactstrap";
import Select from "react-select";
import { toast, ToastContainer } from "react-toastify";

import BreadCrumb from "../../../Components/Common/BreadCrumb";
import TableContainer from "../../../Components/Common/TableContainer";
import ViewportScrollBox from "../../../Components/Common/ViewportScrollBox";
import { exportToExcel } from "../../../helpers/excel_helper";
import {
    getAccGrpMasters,
    getMixConsignmentReport,
    getMixConsignmentReportDropdowns,
    getMixConsignmentSummaryReport
} from "../../../helpers/fakebackend_helper";
import {
    getCachedReportCompany,
    getReportCompanySettings,
    REPORT_COMPANY_SETTINGS_EVENT,
    resolveCompanyLogoUrl
} from "../../../helpers/reportCompanyDefaults";
import { useSettingReportDates } from "../../../Components/Hooks/useSettingReportDates";
import { formatCarat, getCachedCaratFormat } from "../../../helpers/caratFormatDefaults";
import { useCaratFormat } from "../../../Components/Hooks/useCaratFormat";

const dashText = (value) => {
    if (value === null || value === undefined || value === "") return "-";
    return String(value);
};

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

/** Display date in DD-MMM-YYYY format (e.g. 19-Nov-2025) */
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

const fmtFixed = (value, decimals) => {
    if (value === null || value === undefined || value === "" || Number.isNaN(Number(value))) {
        return (0).toFixed(decimals);
    }
    return Number(value).toFixed(decimals);
};

const getRowVal = (row, ...keys) => {
    for (const key of keys) {
        if (row?.[key] !== undefined && row?.[key] !== null && row?.[key] !== "") return row[key];
    }
    return "";
};

const getRowDateRaw = (row) => getRowVal(row, "TrnDate", "trnDate", "ConDATE", "conDATE", "condate", "Date", "date");
const getRowDueDateRaw = (row) => getRowVal(row, "ConDATE", "conDATE", "condate");

const GROUPED_SUM_COLUMNS = ["Pcs", "Carats", "Estimate", "Return", "Balance", "Price", "BalanceAmt"];
const GROUPED_DECIMALS = {
    Pcs: 0,
    Carats: 3,
    Estimate: 2,
    Return: 3,
    Balance: 2,
    Price: 2,
    BalanceAmt: 2
};

const getGroupedNumeric = (row, key) => {
    const aliases = {
        Pcs: ["Pcs", "pcs"],
        Carats: ["Carats", "carats"],
        Estimate: ["Estimate", "estimate"],
        Return: ["Return", "return"],
        Balance: ["Balance", "balance"],
        Price: ["Price", "price"],
        BalanceAmt: ["BalanceAmt", "balanceAmt"]
    };
    return Number(getRowVal(row, ...(aliases[key] || [key])) || 0);
};

const formatGroupedSumCell = (colKey, totals, caratFmt) => {
    if (colKey === "Pcs") {
        return String(Math.round(Number(totals?.Pcs || 0)));
    }
    if (colKey === "Price") {
        const carats = Number(totals?.Carats) || 0;
        const amount = Number(totals?.BalanceAmt) || 0;
        return fmtFixed(carats > 0 ? amount / carats : 0, GROUPED_DECIMALS.Price);
    }
    if (["Carats", "Return", "Balance"].includes(colKey)) {
        return formatCarat(totals[colKey], caratFmt);
    }
    return fmtFixed(totals[colKey], GROUPED_DECIMALS[colKey]);
};

const buildGroupedReportSections = (rows, groupBy) => {
    const grouped = {};

    (rows || []).forEach((item) => {
        const key =
            groupBy === "PartyName"
                ? String(getRowVal(item, "Party", "party") || "Unknown Party")
                : String(getRowVal(item, "MemoNo", "memoNo") || "Unknown Memo");
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(item);
    });

    // Match MVC mixconsignment-report.js: client-side Sr No (not SP RowIndex).
    // MemoNo group → one Sr No per memo (shared by all lines).
    // PartyName group → one Sr No per distinct MemoNo, global counter across parties.
    let srNo = 1;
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

        let rowsWithSrNo;
        if (groupBy === "PartyName") {
            const invSrMap = {};
            rowsWithSrNo = groupRows.map((item) => {
                const invKey = String(getRowVal(item, "MemoNo", "memoNo", "InvNo", "invNo") || "");
                if (!(invKey in invSrMap)) {
                    invSrMap[invKey] = srNo++;
                }
                return { ...item, _srNo: invSrMap[invKey] };
            });
        } else {
            const currentSrNo = srNo++;
            rowsWithSrNo = groupRows.map((item) => ({ ...item, _srNo: currentSrNo }));
        }

        return { groupKey, first, rows: rowsWithSrNo, subtotal };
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
    #dynamic-mixconsignment-report-table {
        border-collapse: collapse;
        table-layout: fixed;
        width: 100%;
        max-width: 270mm;
        margin: 16px auto 0 auto;
    }
    #dynamic-mixconsignment-report-table th,
    #dynamic-mixconsignment-report-table td {
        padding: 2px;
        font-size: 10px;
        border: 1px solid #000;
        vertical-align: middle;
        word-break: break-word;
        white-space: normal;
    }
    #dynamic-mixconsignment-report-table thead th {
        background: #f2f2f2;
        text-align: center;
        font-weight: 600;
        white-space: nowrap;
    }
    /* Match MVC print widths (View omitted): Sr No → Amount */
    #dynamic-mixconsignment-report-table col:nth-child(1) { width: 15mm; }
    #dynamic-mixconsignment-report-table col:nth-child(2) { width: 15mm; }
    #dynamic-mixconsignment-report-table col:nth-child(3) { width: 55mm; }
    #dynamic-mixconsignment-report-table col:nth-child(4) { width: 80mm; }
    #dynamic-mixconsignment-report-table col:nth-child(5) { width: 20mm; }
    #dynamic-mixconsignment-report-table col:nth-child(6) { width: 20mm; }
    #dynamic-mixconsignment-report-table col:nth-child(7) { width: 20mm; }
    #dynamic-mixconsignment-report-table col:nth-child(8) { width: 20mm; }
    #dynamic-mixconsignment-report-table col:nth-child(9) { width: 20mm; }
    #dynamic-mixconsignment-report-table col:nth-child(10) { width: 20mm; }
    #dynamic-mixconsignment-report-table th:nth-child(n+5),
    #dynamic-mixconsignment-report-table td.col-num {
        text-align: right !important;
    }
    #dynamic-mixconsignment-report-table tbody td.col-product {
        word-break: break-word;
        text-align: center;
    }
    #dynamic-mixconsignment-report-table tbody td.col-text {
        text-align: center;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    #dynamic-mixconsignment-report-table tbody td.col-num {
        white-space: nowrap;
        word-break: keep-all;
    }
    #dynamic-mixconsignment-report-table .memo-info td {
        background: #f5f5f5;
        font-weight: 600;
        text-align: left !important;
        padding: 6px 8px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    #dynamic-mixconsignment-report-table .subtotal td,
    #dynamic-mixconsignment-report-table .grand-total td {
        font-weight: 700;
    }
    #dynamic-mixconsignment-report-table .subtotal td.col-label,
    #dynamic-mixconsignment-report-table .grand-total td.col-label {
        text-align: left !important;
        white-space: nowrap;
    }
    #dynamic-mixconsignment-report-table .subtotal td.col-num,
    #dynamic-mixconsignment-report-table .grand-total td.col-num {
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

const MixConsignmentReport = () => {
    const { t } = useTranslation();
    const { caratFormat } = useCaratFormat();
    const { fromDate, toDate, getDates, mergeDates } = useSettingReportDates({ includeReturnDates: true });

    const [loadingDropdowns, setLoadingDropdowns] = useState(false);
    const [loading, setLoading] = useState(false);
    const [hasSearched, setHasSearched] = useState(false);
    const [viewType, setViewType] = useState("table");

    const [dropdownData, setDropdownData] = useState({});
    const [companyInfo, setCompanyInfo] = useState(() => getCachedReportCompany());

    const [expandedMemoNos, setExpandedMemoNos] = useState(() => new Set());
    const [reportRows, setReportRows] = useState([]);
    const [summaryRows, setSummaryRows] = useState([]);
    const [isSummaryMode, setIsSummaryMode] = useState(false);

    const [partyInput, setPartyInput] = useState("");
    const [partyOptions, setPartyOptions] = useState([]);
    const [loadingParties, setLoadingParties] = useState(false);

    const [brokerInput, setBrokerInput] = useState("");
    const [brokerOptions, setBrokerOptions] = useState([]);
    const [loadingBrokers, setLoadingBrokers] = useState(false);

    const [filters, setFilters] = useState({
        fromDate,
        toDate,
        currency: "",
        invNo: "",
        type: "ALL",
        party: "",
        broker: "",
        chkRtnDate: false,
        fromRtnDate: fromDate,
        toRtnDate: toDate,
        clear: false,
        consignmentSummary: false,
        lotNo: "",
        shape: [],
        color: [],
        clarity: [],
        size: [],
        proportion: [],
        polish: [],
        symmetry: [],
        lab: [],
        fluorescence: [],
        milky: [],
        luster: [],
        natts: [],
        mines: [],
        productType: [],
        sieve: [],
        groupBy: "MemoNo"
    });

    const groupByOptions = useMemo(
        () => [
            { value: "MemoNo", label: t("Group by Memo No") },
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
            input: (provided) => ({ ...provided, margin: "0px", padding: "0px" }),
            indicatorSeparator: () => ({ display: "none" }),
            indicatorsContainer: (provided) => ({ ...provided, minHeight: "35px", alignSelf: "flex-start" }),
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
                color: ["color", "Color"],
                clarity: ["clarity", "Clarity"],
                size: ["size", "Size"],
                proportion: ["proportion", "Proportion"],
                polish: ["polish", "Polish"],
                symmetry: ["symmetry", "Symmetry"],
                lab: ["lab", "LAB"],
                fluorescence: ["fluorescence", "Fluorescence"],
                milky: ["milky", "Milky"],
                luster: ["luster", "Luster"],
                natts: ["natts", "Natts"],
                mines: ["mines", "Mines"],
                productType: ["productType", "ProductType"],
                sieve: ["sieve", "Sieve"],
                currency: ["currency", "Currency"],
                type: ["type", "Type"]
            };

            const aliases = keyVariants[dropdownKey] || [dropdownKey];
            let list = [];
            for (const alias of aliases) {
                const candidate = dropdownData?.[alias];
                if (Array.isArray(candidate) && candidate.length) {
                    list = candidate;
                    break;
                }
            }

            return (list || []).map((item) => ({
                value: item?.id ?? item?.ID ?? item?.value ?? "",
                label: String(item?.name ?? item?.Name ?? item?.label ?? "").toUpperCase()
            }));
        },
        [dropdownData]
    );

    const handleAccountSearch = async (term, setOptions, setLoadingState) => {
        setLoadingState(true);
        try {
            const response = await getAccGrpMasters(term || "");
            const data = response?.data || response?.Data || (Array.isArray(response) ? response : []);
            setOptions(
                (data || []).map((item) => ({
                    value: item.accGrpName || item.AccGrpName || item.accGrpCode || item.AccGrpCode || "",
                    label: item.accGrpName || item.AccGrpName || ""
                }))
            );
        } catch (err) {
            console.error(err);
            toast.error(t("Failed to load accounts."));
        } finally {
            setLoadingState(false);
        }
    };

    useEffect(() => {
        const loadDropdowns = async () => {
            setLoadingDropdowns(true);
            try {
                const res = await getMixConsignmentReportDropdowns();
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
        setExpandedMemoNos(new Set());
        setReportRows([]);
        setSummaryRows([]);
        setIsSummaryMode(false);
        setPartyInput("");
        setBrokerInput("");
        handleAccountSearch("", setPartyOptions, setLoadingParties);
        handleAccountSearch("", setBrokerOptions, setLoadingBrokers);

        setFilters(
            mergeDates(
                {
                    currency: "",
                    invNo: "",
                    type: "ALL",
                    party: "",
                    broker: "",
                    chkRtnDate: false,
                    clear: false,
                    consignmentSummary: false,
                    lotNo: "",
                    shape: [],
                    color: [],
                    clarity: [],
                    size: [],
                    proportion: [],
                    polish: [],
                    symmetry: [],
                    lab: [],
                    fluorescence: [],
                    milky: [],
                    luster: [],
                    natts: [],
                    mines: [],
                    productType: [],
                    sieve: [],
                    groupBy: "MemoNo"
                },
                d
            )
        );
    };

    const typeOptions = [
        { value: "ALL", label: "ALL" },
        { value: "External", label: "EXTERNAL" },
        { value: "Internal", label: "INTERNAL" },
        { value: "Local", label: "LOCAL" },
        { value: "LAB", label: "LAB" },
        { value: "Pend Sale", label: "PEND SALE" }
    ];

    const attributeFields = [
        { label: "Shape", key: "shape" },
        { label: "Color", key: "color" },
        { label: "Clarity", key: "clarity" },
        { label: "Size", key: "size" },
        { label: "Proportion", key: "proportion" },
        { label: "Polish", key: "polish" },
        { label: "Symmetry", key: "symmetry" },
        { label: "LAB", key: "lab" },
        { label: "Fluorescence", key: "fluorescence" },
        { label: "Milky", key: "milky" },
        { label: "Luster", key: "luster" },
        { label: "Natts", key: "natts" },
        { label: "Mines", key: "mines" },
        { label: "Product Type", key: "productType" },
        { label: "Sieve", key: "sieve" }
    ];

    const buildPayload = () => ({
        FromDate: filters.fromDate,
        ToDate: filters.toDate,
        Currency: filters.currency || null,
        InvNo: filters.invNo || null,
        Type: filters.type || "ALL",
        Party: filters.party || null,
        Broker: filters.broker || null,
        ChkRtnDate: filters.chkRtnDate,
        FromRtnDate: filters.fromRtnDate,
        ToRtnDate: filters.toRtnDate,
        Clear: filters.clear,
        LotNo: filters.lotNo || null,
        Shape: filters.shape,
        Color: filters.color,
        Clarity: filters.clarity,
        Size: filters.size,
        Proportion: filters.proportion,
        Polish: filters.polish,
        Symmetry: filters.symmetry,
        LAB: filters.lab,
        Fluorescence: filters.fluorescence,
        Milky: filters.milky,
        Luster: filters.luster,
        Natts: filters.natts,
        Mines: filters.mines,
        ProductType: filters.productType,
        Sieve: filters.sieve
    });

    const handleReport = async () => {
        setLoading(true);
        try {
            const payload = buildPayload();
            const summary = !!filters.consignmentSummary;
            const response = summary
                ? await getMixConsignmentSummaryReport(payload)
                : await getMixConsignmentReport(payload);
            const ok = response?.success || response?.Success;
            if (ok) {
                const data = response.Data || response.data || [];
                setIsSummaryMode(summary);
                setViewType("table");
                if (summary) {
                    setSummaryRows(data);
                    setReportRows([]);
                } else {
                    setReportRows(data);
                    setSummaryRows([]);
                }
                setHasSearched(true);
                setExpandedMemoNos(new Set());
                toast.success(t("Report loaded successfully."));
            } else {
                toast.warning(response?.Message || response?.message || t("Failed to load report."));
            }
        } catch (err) {
            console.error(err);
            const msg =
                typeof err === "string"
                    ? err
                    : err?.response?.data?.message || err?.response?.data?.Message || null;
            toast.error(msg || t("Server Connection Problem.."));
        } finally {
            setLoading(false);
        }
    };

    const handleGroupedReport = async () => {
        setLoading(true);
        try {
            const response = await getMixConsignmentReport(buildPayload());
            const ok = response?.success || response?.Success;
            if (ok) {
                setIsSummaryMode(false);
                setSummaryRows([]);
                setReportRows(response.Data || response.data || []);
                setHasSearched(true);
                setViewType("grouped");
                setExpandedMemoNos(new Set());
                toast.success(t("Report loaded successfully."));
            } else {
                toast.warning(response?.Message || response?.message || t("Failed to load report."));
            }
        } catch (err) {
            console.error(err);
            const msg =
                typeof err === "string"
                    ? err
                    : err?.response?.data?.message || err?.response?.data?.Message || null;
            toast.error(msg || t("Server Connection Problem.."));
        } finally {
            setLoading(false);
        }
    };

    const groupedReportData = useMemo(
        () => buildGroupedReportSections(reportRows, filters.groupBy || "MemoNo"),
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
                    <div class="report-title">${escapeHtml(t("Mix Consignment Report"))}</div>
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
                    : `<strong>${escapeHtml(t("Party"))}:</strong> ${escapeHtml(getRowVal(section.first, "Party", "party"))} &nbsp;|&nbsp; <strong>${escapeHtml(t("Memo No"))}:</strong> ${escapeHtml(section.groupKey)} &nbsp;|&nbsp; <strong>${escapeHtml(t("Date"))}:</strong> ${escapeHtml(formatReportDisplayDate(getRowDueDateRaw(section.first)))}`;

            bodyRows += `<tr class="memo-info"><td colspan="11">${infoText}</td></tr>`;

            section.rows.forEach((row) => {
                bodyRows += `
                    <tr>
                        <td class="col-text">${escapeHtml(row._srNo ?? "")}</td>
                        <td class="col-text">${escapeHtml(getRowVal(row, "MemoNo", "memoNo"))}</td>
                        <td class="col-text">${escapeHtml(getRowVal(row, "Lotno", "lotno"))}</td>
                        <td class="col-product">${escapeHtml(getRowVal(row, "ItemName", "itemName"))}</td>
                        <td class="col-num">${escapeHtml(String(Math.round(getGroupedNumeric(row, "Pcs"))))}</td>
                        <td class="col-num">${escapeHtml(formatCarat(getGroupedNumeric(row, "Carats"), caratFormat))}</td>
                        <td class="col-num">${escapeHtml(fmtFixed(getGroupedNumeric(row, "Estimate"), GROUPED_DECIMALS.Estimate))}</td>
                        <td class="col-num">${escapeHtml(formatCarat(getGroupedNumeric(row, "Return"), caratFormat))}</td>
                        <td class="col-num">${escapeHtml(formatCarat(getGroupedNumeric(row, "Balance"), caratFormat))}</td>
                        <td class="col-num">${escapeHtml(fmtFixed(getGroupedNumeric(row, "Price"), GROUPED_DECIMALS.Price))}</td>
                        <td class="col-num">${escapeHtml(fmtFixed(getGroupedNumeric(row, "BalanceAmt"), GROUPED_DECIMALS.BalanceAmt))}</td>
                    </tr>
                `;
            });

            // MVC print (View removed): colspan covers Sr No + MemoNo, then empty LotNo + Product
            bodyRows += `
                <tr class="subtotal">
                    <td colspan="2" class="col-label" style="padding-left:24px;"><strong>${escapeHtml(t("Total"))}</strong></td>
                    <td></td>
                    <td></td>
                    ${GROUPED_SUM_COLUMNS.map(
                        (colKey) =>
                            `<td class="col-num"><strong>${escapeHtml(
                                formatGroupedSumCell(colKey, section.subtotal, caratFormat)
                            )}</strong></td>`
                    ).join("")}
                </tr>
            `;
        });

        bodyRows += `
            <tr class="grand-total">
                <td colspan="2" class="col-label" style="padding-left:24px;"><strong>${escapeHtml(t("Grand Total"))}</strong></td>
                <td></td>
                <td></td>
                ${GROUPED_SUM_COLUMNS.map(
                    (colKey) =>
                        `<td class="col-num"><strong>${escapeHtml(
                            formatGroupedSumCell(colKey, grandTotal, caratFormat)
                        )}</strong></td>`
                ).join("")}
            </tr>
        `;

        const tableHtml = `
            <table id="dynamic-mixconsignment-report-table">
                <colgroup>
                    <col /><col /><col /><col /><col /><col />
                    <col /><col /><col /><col /><col />
                </colgroup>
                <thead>
                    <tr>
                        <th>Sr No</th>
                        <th>MemoNo</th>
                        <th>${escapeHtml(t("LotNo"))}</th>
                        <th>${escapeHtml(t("Product"))}</th>
                        <th>${escapeHtml(t("Pcs"))}</th>
                        <th>${escapeHtml(t("Carats"))}</th>
                        <th>${escapeHtml(t("Purchase"))}</th>
                        <th>${escapeHtml(t("Return"))}</th>
                        <th>${escapeHtml(t("Balance"))}</th>
                        <th>${escapeHtml(t("Price"))}</th>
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

        printWindow.document.write(`<!DOCTYPE html><html><head><title>${escapeHtml(t("Mix Consignment Report"))}</title>`);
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
        if (key === "Pcs") {
            return String(Math.round(getGroupedNumeric(row, key)));
        }
        if (["Carats", "Return", "Balance"].includes(key)) {
            return formatCarat(getGroupedNumeric(row, key), caratFormat);
        }
        if (GROUPED_DECIMALS[key] !== undefined) {
            return fmtFixed(getGroupedNumeric(row, key), GROUPED_DECIMALS[key]);
        }
        return dashText(getRowVal(row, key));
    };

    const groupedVisibleRows = useMemo(() => {
        const grouped = {};

        (reportRows || []).forEach((r) => {
            const key = String(getRowVal(r, "MemoNo", "memoNo") || "UNKNOWN");
            if (!grouped[key]) grouped[key] = [];
            grouped[key].push(r);
        });

        const out = [];
        Object.keys(grouped).forEach((memoNo) => {
            const rows = grouped[memoNo] || [];
            const first = rows[0];

            const totalPcs = rows.reduce((s, r) => s + Number(getRowVal(r, "Pcs", "pcs") || 0), 0);
            const totalCarats = rows.reduce((s, r) => s + Number(getRowVal(r, "Carats", "carats") || 0), 0);
            const totalAmount = rows.reduce((s, r) => s + Number(getRowVal(r, "Amount", "amount") || 0), 0);
            const totalEstimate = rows.reduce((s, r) => s + Number(getRowVal(r, "Estimate", "estimate") || 0), 0);
            const totalReturn = rows.reduce((s, r) => s + Number(getRowVal(r, "Return", "return") || 0), 0);
            const totalBalance = rows.reduce((s, r) => s + Number(getRowVal(r, "Balance", "balance") || 0), 0);
            const totalBalanceAmt = rows.reduce((s, r) => s + Number(getRowVal(r, "BalanceAmt", "balanceAmt") || 0), 0);
            const totalPrice = totalCarats > 0 ? totalAmount / totalCarats : 0;

            out.push({
                ...first,
                isParent: true,
                Code: "",
                TrnDate: getRowVal(first, "TrnDate", "trnDate"),
                ConDATE: getRowDueDateRaw(first),
                MemoNo: memoNo,
                Lotno: "",
                ItemName: "Total",
                Pcs: totalPcs,
                Carats: totalCarats,
                Price: totalPrice,
                Amount: totalAmount,
                Estimate: totalEstimate,
                Return: totalReturn,
                Balance: totalBalance,
                BalanceAmt: totalBalanceAmt,
                childRecords: rows
            });
        });

        out.sort((a, b) => {
            const ak = getReportDateSortKey(getRowDateRaw(a));
            const bk = getReportDateSortKey(getRowDateRaw(b));
            if (ak !== bk) return ak < bk ? -1 : 1;
            return String(a.MemoNo ?? "").localeCompare(String(b.MemoNo ?? ""), undefined, { numeric: true });
        });

        return out;
    }, [reportRows]);

    const getTableTotals = (table) => {
        const rows = table.getFilteredRowModel().rows.map((r) => r.original);
        let totalPcs = 0;
        let totalCarats = 0;
        let totalAmount = 0;
        let totalEstimate = 0;
        let totalReturn = 0;
        let totalBalance = 0;
        let totalBalanceAmt = 0;

        rows.forEach((r) => {
            if (r?.isParent) {
                totalPcs += Number(getRowVal(r, "Pcs", "pcs") || 0);
                totalCarats += Number(getRowVal(r, "Carats", "carats") || 0);
                totalAmount += Number(getRowVal(r, "Amount", "amount") || 0);
                totalEstimate += Number(getRowVal(r, "Estimate", "estimate") || 0);
                totalReturn += Number(getRowVal(r, "Return", "return") || 0);
                totalBalance += Number(getRowVal(r, "Balance", "balance") || 0);
                totalBalanceAmt += Number(getRowVal(r, "BalanceAmt", "balanceAmt") || 0);
            }
        });

        return { totalPcs, totalCarats, totalAmount, totalEstimate, totalReturn, totalBalance, totalBalanceAmt };
    };

    const getSummaryTotals = (table) => {
        const rows = table.getFilteredRowModel().rows.map((r) => r.original);
        let totalPcs = 0;
        let totalCarats = 0;
        let totalPurchased = 0;
        let totalReturn = 0;
        let totalBalance = 0;

        rows.forEach((r) => {
            totalPcs += Number(getRowVal(r, "TotalPcs", "totalPcs") || 0);
            totalCarats += Number(getRowVal(r, "TotalCarats", "totalCarats") || 0);
            totalPurchased += Number(getRowVal(r, "PurchasedCarats", "purchasedCarats") || 0);
            totalReturn += Number(getRowVal(r, "ReturnCarats", "returnCarats") || 0);
            totalBalance += Number(getRowVal(r, "BalanceCarats", "balanceCarats") || 0);
        });

        return { totalPcs, totalCarats, totalPurchased, totalReturn, totalBalance };
    };

    const renderSubRows = useCallback(
        (row) => {
            const parent = row.original;
            const memoKey = String(parent.MemoNo ?? "");
            if (!expandedMemoNos.has(memoKey)) return null;

            const children = parent.childRecords || [];
            return children.map((child, index) => (
                <tr key={`child-${memoKey}-${index}`} className="child-row">
                    {row.getVisibleCells().map((cell) => {
                        const column = cell.column;
                        return (
                            <td key={cell.id} className={column.columnDef.className || ""}>
                                {column.columnDef.cell
                                    ? flexRender(column.columnDef.cell, {
                                        ...cell.getContext(),
                                        row: { ...row, original: { ...child, isParent: false } }
                                    })
                                    : dashText(child[column.columnDef.accessorKey])}
                            </td>
                        );
                    })}
                </tr>
            ));
        },
        [expandedMemoNos]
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
                    const memoKey = String(r.MemoNo ?? "");
                    const expanded = expandedMemoNos.has(memoKey);
                    return (
                        <i
                            className={expanded ? "bx bx-chevron-down" : "bx bx-chevron-right"}
                            style={{ cursor: "pointer", color: "#2c7be5", fontSize: "18px", verticalAlign: "middle" }}
                            onClick={() => {
                                setExpandedMemoNos((prev) => {
                                    if (prev.has(memoKey)) return new Set();
                                    return new Set([memoKey]);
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
                                    window.open(`../MixConsignment/edit-MixConsignment?Id=${code}&Mode=view`, "_blank");
                                }}
                            >
                                <i className="bx bx-show-alt"></i>
                            </a>
                        </div>
                    );
                }
            },
            {
                header: t("Date"),
                id: "TrnDate",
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
                cell: ({ getValue }) => dashText(getValue()),
                footer: () => <span className="fw-bold">{t("Total")}:</span>
            },
            {
                header: t("Due Date"),
                id: "ConDATE",
                accessorFn: (row) => formatReportDisplayDate(getRowDueDateRaw(row)),
                sortingFn: (rowA, rowB) => {
                    const a = getReportDateSortKey(getRowDueDateRaw(rowA.original));
                    const b = getReportDateSortKey(getRowDueDateRaw(rowB.original));
                    return a < b ? -1 : a > b ? 1 : 0;
                },
                filterFn: (row, columnId, filterValue) => {
                    const search = String(filterValue ?? "").trim().toLowerCase();
                    if (!search) return true;
                    const display = String(row.getValue(columnId) ?? "").toLowerCase();
                    return display.includes(search);
                },
                cell: ({ getValue }) => dashText(getValue())
            },
            {
                header: t("Over Due"),
                accessorKey: "DueDays",
                className: "text-end",
                cell: ({ row }) => dashText(getRowVal(row.original, "DueDays", "dueDays"))
            },
            { header: t("Memo Number"), accessorKey: "MemoNo", cell: ({ row }) => dashText(getRowVal(row.original, "MemoNo", "memoNo")) },
            { header: t("Bill No"), accessorKey: "BillNo", cell: ({ row }) => dashText(getRowVal(row.original, "BillNo", "billNo")) },
            { header: t("Party"), accessorKey: "Party", cell: ({ row }) => dashText(getRowVal(row.original, "Party", "party")) },
            { header: t("Lot No"), accessorKey: "Lotno", cell: ({ row }) => dashText(getRowVal(row.original, "Lotno", "lotno")) },
            { header: t("Item Name"), accessorKey: "ItemName", cell: ({ row }) => dashText(getRowVal(row.original, "ItemName", "itemName")) },
            {
                header: t("Pcs"),
                accessorKey: "Pcs",
                className: "text-end",
                cell: ({ row }) => Math.round(Number(getRowVal(row.original, "Pcs", "pcs") || 0)),
                footer: ({ table }) => {
                    const { totalPcs } = getTableTotals(table);
                    return <span className="fw-bold text-end d-block">{Math.round(Number(totalPcs || 0))}</span>;
                }
            },
            {
                header: t("Carats"),
                accessorKey: "Carats",
                className: "text-end",
                cell: ({ row }) => formatCarat(getRowVal(row.original, "Carats", "carats"), caratFormat),
                footer: ({ table }) => {
                    const { totalCarats } = getTableTotals(table);
                    return <span className="fw-bold text-end d-block">{formatCarat(totalCarats, caratFormat)}</span>;
                }
            },
            {
                header: t("Price"),
                accessorKey: "Price",
                className: "text-end",
                cell: ({ row }) => fmtFixed(getRowVal(row.original, "Price", "price"), 2),
                footer: ({ table }) => {
                    const { totalCarats, totalAmount } = getTableTotals(table);
                    const price = totalCarats > 0 ? totalAmount / totalCarats : 0;
                    return <span className="fw-bold text-end d-block">{fmtFixed(price, 2)}</span>;
                }
            },
            {
                header: t("Amount"),
                accessorKey: "Amount",
                className: "text-end",
                cell: ({ row }) => fmtFixed(getRowVal(row.original, "Amount", "amount"), 2),
                footer: ({ table }) => {
                    const { totalAmount } = getTableTotals(table);
                    return <span className="fw-bold text-end d-block">{fmtFixed(totalAmount, 2)}</span>;
                }
            },
            {
                header: t("Sold"),
                accessorKey: "Estimate",
                className: "text-end",
                cell: ({ row }) => fmtFixed(getRowVal(row.original, "Estimate", "estimate"), 2),
                footer: ({ table }) => {
                    const { totalEstimate } = getTableTotals(table);
                    return <span className="fw-bold text-end d-block">{fmtFixed(totalEstimate, 2)}</span>;
                }
            },
            {
                header: t("Return"),
                accessorKey: "Return",
                className: "text-end",
                cell: ({ row }) => formatCarat(getRowVal(row.original, "Return", "return"), caratFormat),
                footer: ({ table }) => {
                    const { totalReturn } = getTableTotals(table);
                    return <span className="fw-bold text-end d-block">{formatCarat(totalReturn, caratFormat)}</span>;
                }
            },
            {
                header: t("Balance"),
                accessorKey: "Balance",
                className: "text-end",
                cell: ({ row }) => formatCarat(getRowVal(row.original, "Balance", "balance"), caratFormat),
                footer: ({ table }) => {
                    const { totalBalance } = getTableTotals(table);
                    return <span className="fw-bold text-end d-block">{formatCarat(totalBalance, caratFormat)}</span>;
                }
            },
            {
                header: t("Balance Amt"),
                accessorKey: "BalanceAmt",
                className: "text-end",
                cell: ({ row }) => fmtFixed(getRowVal(row.original, "BalanceAmt", "balanceAmt"), 2),
                footer: ({ table }) => {
                    const { totalBalanceAmt } = getTableTotals(table);
                    return <span className="fw-bold text-end d-block">{fmtFixed(totalBalanceAmt, 2)}</span>;
                }
            },
            { header: t("Seller"), accessorKey: "Seller", cell: ({ row }) => dashText(getRowVal(row.original, "Seller", "seller")) },
            { header: t("Broker"), accessorKey: "Broker", cell: ({ row }) => dashText(getRowVal(row.original, "Broker", "broker")) },
            { header: t("Memo Type"), accessorKey: "Invtype", cell: ({ row }) => dashText(getRowVal(row.original, "Invtype", "invtype")) },
            { header: t("Sub Type"), accessorKey: "SubType", cell: ({ row }) => dashText(getRowVal(row.original, "SubType", "subType")) },
            { header: t("Category"), accessorKey: "Category", cell: ({ row }) => dashText(getRowVal(row.original, "Category", "category")) },
            { header: t("Iss User"), accessorKey: "IssUser", cell: ({ row }) => dashText(getRowVal(row.original, "IssUser", "issUser")) },
            { header: t("Stock Type"), accessorKey: "StockType", cell: ({ row }) => dashText(getRowVal(row.original, "StockType", "stockType")) }
        ],
        [expandedMemoNos, t, caratFormat]
    );

    const summaryColumns = useMemo(
        () => [
            {
                header: t("Category"),
                accessorKey: "ItemCategory",
                cell: ({ row }) => dashText(getRowVal(row.original, "ItemCategory", "itemCategory")),
                footer: () => <span className="fw-bold">{t("Total")}</span>
            },
            {
                header: t("Pcs"),
                accessorKey: "TotalPcs",
                className: "text-end",
                cell: ({ row }) => (
                    <span style={{ backgroundColor: "rgb(204, 204, 255)", display: "block", padding: "2px 4px" }}>
                        {Math.round(Number(getRowVal(row.original, "TotalPcs", "totalPcs") || 0))}
                    </span>
                ),
                footer: ({ table }) => {
                    const { totalPcs } = getSummaryTotals(table);
                    return <span className="fw-bold text-end d-block">{Math.round(Number(totalPcs || 0))}</span>;
                }
            },
            {
                header: t("Carats"),
                accessorKey: "TotalCarats",
                className: "text-end",
                cell: ({ row }) => (
                    <span style={{ backgroundColor: "rgb(204, 204, 255)", display: "block", padding: "2px 4px" }}>
                        {formatCarat(getRowVal(row.original, "TotalCarats", "totalCarats"), caratFormat)}
                    </span>
                ),
                footer: ({ table }) => {
                    const { totalCarats } = getSummaryTotals(table);
                    return <span className="fw-bold text-end d-block">{formatCarat(totalCarats, caratFormat)}</span>;
                }
            },
            {
                header: t("Purchased"),
                accessorKey: "PurchasedCarats",
                className: "text-end",
                cell: ({ row }) => (
                    <span style={{ backgroundColor: "rgb(204, 255, 201)", display: "block", padding: "2px 4px" }}>
                        {formatCarat(getRowVal(row.original, "PurchasedCarats", "purchasedCarats"), caratFormat)}
                    </span>
                ),
                footer: ({ table }) => {
                    const { totalPurchased } = getSummaryTotals(table);
                    return <span className="fw-bold text-end d-block">{formatCarat(totalPurchased, caratFormat)}</span>;
                }
            },
            {
                header: t("Return"),
                accessorKey: "ReturnCarats",
                className: "text-end",
                cell: ({ row }) => (
                    <span style={{ backgroundColor: "rgb(153, 204, 255)", display: "block", padding: "2px 4px" }}>
                        {formatCarat(getRowVal(row.original, "ReturnCarats", "returnCarats"), caratFormat)}
                    </span>
                ),
                footer: ({ table }) => {
                    const { totalReturn } = getSummaryTotals(table);
                    return <span className="fw-bold text-end d-block">{formatCarat(totalReturn, caratFormat)}</span>;
                }
            },
            {
                header: t("Balance"),
                accessorKey: "BalanceCarats",
                className: "text-end",
                cell: ({ row }) => (
                    <span style={{ backgroundColor: "rgb(255, 204, 153)", display: "block", padding: "2px 4px" }}>
                        {formatCarat(getRowVal(row.original, "BalanceCarats", "balanceCarats"), caratFormat)}
                    </span>
                ),
                footer: ({ table }) => {
                    const { totalBalance } = getSummaryTotals(table);
                    return <span className="fw-bold text-end d-block">{formatCarat(totalBalance, caratFormat)}</span>;
                }
            }
        ],
        [t, caratFormat]
    );

    const handleExcel = async () => {
        if (isSummaryMode) {
            if (!summaryRows || summaryRows.length === 0) {
                toast.warning(t("No data available to export."));
                return;
            }

            const headers = ["Category", "Pcs", "Carats", "Purchased", "Return", "Balance"];
            const rows = summaryRows.map((r) => [
                dashText(getRowVal(r, "ItemCategory", "itemCategory")),
                Math.round(Number(getRowVal(r, "TotalPcs", "totalPcs") || 0)),
                formatCarat(getRowVal(r, "TotalCarats", "totalCarats"), caratFormat),
                formatCarat(getRowVal(r, "PurchasedCarats", "purchasedCarats"), caratFormat),
                formatCarat(getRowVal(r, "ReturnCarats", "returnCarats"), caratFormat),
                formatCarat(getRowVal(r, "BalanceCarats", "balanceCarats"), caratFormat)
            ]);

            const totalPcs = summaryRows.reduce((s, r) => s + Number(getRowVal(r, "TotalPcs", "totalPcs") || 0), 0);
            const totalCarats = summaryRows.reduce((s, r) => s + Number(getRowVal(r, "TotalCarats", "totalCarats") || 0), 0);
            const totalPurchased = summaryRows.reduce(
                (s, r) => s + Number(getRowVal(r, "PurchasedCarats", "purchasedCarats") || 0),
                0
            );
            const totalReturn = summaryRows.reduce((s, r) => s + Number(getRowVal(r, "ReturnCarats", "returnCarats") || 0), 0);
            const totalBalance = summaryRows.reduce(
                (s, r) => s + Number(getRowVal(r, "BalanceCarats", "balanceCarats") || 0),
                0
            );

            rows.push([
                "Total",
                Math.round(totalPcs),
                formatCarat(totalCarats, caratFormat),
                formatCarat(totalPurchased, caratFormat),
                formatCarat(totalReturn, caratFormat),
                formatCarat(totalBalance, caratFormat)
            ]);

            const res = await exportToExcel(headers, rows, "MixConsignmentSummaryReport", "MixConsignmentSummaryReport");
            if (!res?.success) toast.error(t("Excel export failed."));
            return;
        }

        if (!reportRows || reportRows.length === 0) {
            toast.warning(t("No data available to export."));
            return;
        }

        const headers = [
            "Date",
            "Due Date",
            "Over Due",
            "Memo Number",
            "Bill No",
            "Party",
            "Lot No",
            "Item Name",
            "Pcs",
            "Carats",
            "Price",
            "Amount",
            "Sold",
            "Return",
            "Balance",
            "Balance Amt",
            "Seller",
            "Broker",
            "Memo Type",
            "Sub Type",
            "Category",
            "Iss User",
            "Stock Type"
        ];

        const rows = reportRows.map((r) => [
            dashText(formatReportDisplayDate(getRowDateRaw(r))),
            dashText(formatReportDisplayDate(getRowDueDateRaw(r))),
            dashText(getRowVal(r, "DueDays", "dueDays")),
            dashText(getRowVal(r, "MemoNo", "memoNo")),
            dashText(getRowVal(r, "BillNo", "billNo")),
            dashText(getRowVal(r, "Party", "party")),
            dashText(getRowVal(r, "Lotno", "lotno")),
            dashText(getRowVal(r, "ItemName", "itemName")),
            Math.round(Number(getRowVal(r, "Pcs", "pcs") || 0)),
            formatCarat(getRowVal(r, "Carats", "carats"), caratFormat),
            fmtFixed(getRowVal(r, "Price", "price"), 2),
            fmtFixed(getRowVal(r, "Amount", "amount"), 2),
            fmtFixed(getRowVal(r, "Estimate", "estimate"), 2),
            formatCarat(getRowVal(r, "Return", "return"), caratFormat),
            formatCarat(getRowVal(r, "Balance", "balance"), caratFormat),
            fmtFixed(getRowVal(r, "BalanceAmt", "balanceAmt"), 2),
            dashText(getRowVal(r, "Seller", "seller")),
            dashText(getRowVal(r, "Broker", "broker")),
            dashText(getRowVal(r, "Invtype", "invtype")),
            dashText(getRowVal(r, "SubType", "subType")),
            dashText(getRowVal(r, "Category", "category")),
            dashText(getRowVal(r, "IssUser", "issUser")),
            dashText(getRowVal(r, "StockType", "stockType"))
        ]);

        const totalPcs = reportRows.reduce((s, r) => s + Number(getRowVal(r, "Pcs", "pcs") || 0), 0);
        const totalCarats = reportRows.reduce((s, r) => s + Number(getRowVal(r, "Carats", "carats") || 0), 0);
        const totalAmount = reportRows.reduce((s, r) => s + Number(getRowVal(r, "Amount", "amount") || 0), 0);
        const totalEstimate = reportRows.reduce((s, r) => s + Number(getRowVal(r, "Estimate", "estimate") || 0), 0);
        const totalReturn = reportRows.reduce((s, r) => s + Number(getRowVal(r, "Return", "return") || 0), 0);
        const totalBalance = reportRows.reduce((s, r) => s + Number(getRowVal(r, "Balance", "balance") || 0), 0);
        const totalBalanceAmt = reportRows.reduce((s, r) => s + Number(getRowVal(r, "BalanceAmt", "balanceAmt") || 0), 0);
        const totalPrice = totalCarats > 0 ? totalAmount / totalCarats : 0;

        rows.push([
            "Total:",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            Math.round(totalPcs),
            formatCarat(totalCarats, caratFormat),
            fmtFixed(totalPrice, 2),
            fmtFixed(totalAmount, 2),
            fmtFixed(totalEstimate, 2),
            formatCarat(totalReturn, caratFormat),
            formatCarat(totalBalance, caratFormat),
            fmtFixed(totalBalanceAmt, 2),
            "",
            "",
            "",
            "",
            "",
            "",
            ""
        ]);

        const res = await exportToExcel(headers, rows, "MixConsignmentReport", "MixConsignmentReport");
        if (!res?.success) toast.error(t("Excel export failed."));
    };

    const hasResultData = isSummaryMode ? summaryRows.length > 0 : reportRows.length > 0;

    document.title = `${t("Mix Consignment Report")} | ${t("Reports")}`;

    return (
        <React.Fragment>
            <ToastContainer />

            <div className="page-content">
                <Container fluid>
                    <BreadCrumb title={t("Mix Consignment Report")} pageTitle={t("Parcel Reports")} />

                    <div className="card stock-search-header-bar d-flex flex-column flex-sm-row align-items-start align-items-sm-center justify-content-between mb-3 p-3 rounded-3 shadow-sm border gap-2">
                        <h5 className="mb-0 fw-bold text-primary d-flex align-items-center gap-2">
                            <i className={hasSearched ? "ri-database-2-line fs-20 text-primary" : "ri-search-eye-line fs-20 text-primary"} />
                            {hasSearched ? t("Mix Consignment Report Results") : t("Mix Consignment Report Filters")}
                        </h5>

                        <div className="d-flex gap-2">
                            {!hasSearched ? (
                                <>
                                    <Button color="primary" className="btn-sm rounded-2 px-3 py-1" onClick={handleReport} disabled={loading}>
                                        {loading ? t("Loading...") : t("Report")}
                                    </Button>
                                    <Button color="primary" className="btn-sm rounded-2 px-3 py-1" onClick={handleGroupedReport} disabled={loading}>
                                        {loading ? t("Loading...") : t("View Grouped Memos")}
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
                                            setSummaryRows([]);
                                            setExpandedMemoNos(new Set());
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
                                        <Button
                                            color="success"
                                            className="btn-sm rounded-2 px-3 py-1"
                                            onClick={handleExcel}
                                            disabled={!hasResultData}
                                        >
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
                                    <Col md={10}>
                                        <Row className="g-2 mb-2">
                                            <Col sm={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Date")}</Label>
                                                    <input
                                                        type="date"
                                                        className="form-control form-control-sm"
                                                        style={{ height: "35px" }}
                                                        value={filters.fromDate}
                                                        onChange={(e) => setFilters((p) => ({ ...p, fromDate: e.target.value }))}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col sm={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("To Date")}</Label>
                                                    <input
                                                        type="date"
                                                        className="form-control form-control-sm"
                                                        style={{ height: "35px" }}
                                                        value={filters.toDate}
                                                        onChange={(e) => setFilters((p) => ({ ...p, toDate: e.target.value }))}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col sm={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Currency")}</Label>
                                                    <Select
                                                        classNamePrefix="react-select"
                                                        styles={customStyles}
                                                        isClearable
                                                        options={getOptions("currency")}
                                                        value={getOptions("currency").find((o) => o.value === filters.currency) || null}
                                                        onChange={(sel) => setFilters((p) => ({ ...p, currency: sel?.value || "" }))}
                                                        placeholder={t("Select Currency")}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col sm={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Memo No")}</Label>
                                                    <Input
                                                        type="text"
                                                        className="form-control form-control-sm"
                                                        style={{ height: "35px" }}
                                                        value={filters.invNo}
                                                        placeholder={t("MemoNo")}
                                                        onChange={(e) => setFilters((p) => ({ ...p, invNo: e.target.value }))}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col sm={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Type")}</Label>
                                                    <Select
                                                        classNamePrefix="react-select"
                                                        styles={customStyles}
                                                        options={typeOptions}
                                                        value={typeOptions.find((o) => o.value === filters.type) || typeOptions[0]}
                                                        onChange={(sel) => setFilters((p) => ({ ...p, type: sel?.value || "ALL" }))}
                                                        placeholder={t("Select Type")}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col sm={2}>
                                                <FormGroup className="mb-0">
                                                    <div className="d-flex align-items-center gap-1 mb-1">
                                                        <input
                                                            type="checkbox"
                                                            id="consSummaryCheckbox"
                                                            checked={filters.consignmentSummary}
                                                            onChange={(e) => setFilters((p) => ({ ...p, consignmentSummary: e.target.checked }))}
                                                        />
                                                        <Label htmlFor="consSummaryCheckbox" className="mb-0 small text-danger fw-semibold">
                                                            {t("Consignment Summary")}
                                                        </Label>
                                                    </div>
                                                    <div className="d-flex align-items-center gap-1">
                                                        <input
                                                            type="checkbox"
                                                            id="clearMixConsCheckbox"
                                                            checked={filters.clear}
                                                            onChange={(e) => setFilters((p) => ({ ...p, clear: e.target.checked }))}
                                                        />
                                                        <Label htmlFor="clearMixConsCheckbox" className="mb-0 small">
                                                            {t("Show Clear Mix Consignment")}
                                                        </Label>
                                                    </div>
                                                </FormGroup>
                                            </Col>
                                        </Row>

                                        <Row className="g-2">
                                            <Col sm={2}>
                                                <FormGroup className="mb-0">
                                                    <div className="d-flex align-items-center gap-1 mb-1">
                                                        <input
                                                            type="checkbox"
                                                            id="rtnDateCheckbox"
                                                            checked={filters.chkRtnDate}
                                                            onChange={(e) => setFilters((p) => ({ ...p, chkRtnDate: e.target.checked }))}
                                                        />
                                                        <Label htmlFor="rtnDateCheckbox" className="fw-medium mb-0 small">
                                                            {t("Rtn Date")}
                                                        </Label>
                                                    </div>
                                                    <input
                                                        type="date"
                                                        className="form-control form-control-sm"
                                                        style={{ height: "35px" }}
                                                        value={filters.fromRtnDate}
                                                        disabled={!filters.chkRtnDate}
                                                        onChange={(e) => setFilters((p) => ({ ...p, fromRtnDate: e.target.value }))}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col sm={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("To Date")}</Label>
                                                    <input
                                                        type="date"
                                                        className="form-control form-control-sm"
                                                        style={{ height: "35px" }}
                                                        value={filters.toRtnDate}
                                                        disabled={!filters.chkRtnDate}
                                                        onChange={(e) => setFilters((p) => ({ ...p, toRtnDate: e.target.value }))}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col sm={2}>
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
                                                        onChange={(sel) => setFilters((p) => ({ ...p, party: sel?.value || "" }))}
                                                        placeholder={t("Search Party")}
                                                        isLoading={loadingParties}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col sm={2}>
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
                                                        onChange={(sel) => setFilters((p) => ({ ...p, broker: sel?.value || "" }))}
                                                        placeholder={t("Search Broker")}
                                                        isLoading={loadingBrokers}
                                                    />
                                                </FormGroup>
                                            </Col>
                                            <Col sm={2}>
                                                <FormGroup className="mb-0">
                                                    <Label className="fw-medium mb-1 small">{t("Group By")}</Label>
                                                    <Select
                                                        classNamePrefix="react-select"
                                                        styles={customStyles}
                                                        options={groupByOptions}
                                                        value={groupByOptions.find((o) => o.value === filters.groupBy) || groupByOptions[0]}
                                                        onChange={(sel) => setFilters((p) => ({ ...p, groupBy: sel?.value || "MemoNo" }))}
                                                        placeholder={t("Group By")}
                                                    />
                                                </FormGroup>
                                            </Col>
                                        </Row>
                                    </Col>

                                    <Col md={2}>
                                        <FormGroup className="mb-0">
                                            <Label className="fw-medium mb-1 small">{t("Enter Lot No")}</Label>
                                            <Input
                                                type="textarea"
                                                rows={7}
                                                value={filters.lotNo}
                                                placeholder={t("Search by lot no")}
                                                onChange={(e) => setFilters((p) => ({ ...p, lotNo: e.target.value }))}
                                            />
                                        </FormGroup>
                                    </Col>
                                </Row>

                                <hr className="my-3 text-muted opacity-25" />

                                <Row className="g-2">
                                    {attributeFields.map(({ label, key }) => (
                                        <Col sm={2} key={key}>
                                            <FormGroup className="mb-0">
                                                <Label className="fw-medium mb-1 small">{t(label)}</Label>
                                                <Select
                                                    isMulti
                                                    classNamePrefix="react-select"
                                                    styles={customStyles}
                                                    options={getOptions(key)}
                                                    value={getOptions(key).filter((o) => (filters[key] || []).includes(o.value))}
                                                    onChange={(sel) => handleMultiChange(key, sel)}
                                                    isLoading={loadingDropdowns}
                                                    placeholder={t(label)}
                                                />
                                            </FormGroup>
                                        </Col>
                                    ))}
                                </Row>
                            </CardBody>
                        </Card>
                    )}

                    {hasSearched && viewType === "table" && (
                        <Card className="shadow-lg border-0 rounded-3 mb-4">
                            <CardBody>
                                <div className="d-flex justify-content-end gap-4 mb-3 small fw-semibold">
                                    <span>
                                        {t("Showing")}: {isSummaryMode ? summaryRows.length : groupedVisibleRows.length} {t("rows")}
                                    </span>
                                </div>

                                {isSummaryMode ? (
                                    summaryRows.length === 0 ? (
                                        <div className="text-center py-4 text-muted">{t("No data available.")}</div>
                                    ) : (
                                        <TableContainer
                                            columns={summaryColumns}
                                            data={summaryRows}
                                            isGlobalFilter={true}
                                            customPageSize={500}
                                            customPageSizes={[500, 1000, 1500]}
                                            divClass="table-responsive table-card mb-3"
                                            tableClass="align-middle table-nowrap mb-0 table-hover table-striped"
                                            theadClass="table-light"
                                            SearchPlaceholder={t("SEARCH:")}
                                        />
                                    )
                                ) : groupedVisibleRows.length === 0 ? (
                                    <div className="text-center py-4 text-muted">{t("No data available.")}</div>
                                ) : (
                                    <TableContainer
                                        columns={columns}
                                        data={groupedVisibleRows}
                                        isGlobalFilter={true}
                                        customPageSize={500}
                                        customPageSizes={[500, 1000, 1500]}
                                        divClass="table-responsive table-card mb-3"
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
                        <Card className="shadow-lg border-0 rounded-3 mb-4">
                            <CardBody>
                                <style>{`
                                    #dynamic-mixconsignment-report-table th {
                                        white-space: nowrap;
                                    }
                                    #dynamic-mixconsignment-report-table .memo-info td {
                                        background: #f5f5f5;
                                        font-weight: 600;
                                    }
                                    [data-bs-theme="dark"] #dynamic-mixconsignment-report-table th,
                                    [data-bs-theme="dark"] #dynamic-mixconsignment-report-table td {
                                        border-color: rgba(255, 255, 255, 0.15) !important;
                                        color: var(--vz-body-color, #e9ecef);
                                    }
                                    [data-bs-theme="dark"] #dynamic-mixconsignment-report-table thead th {
                                        background: #262a2f !important;
                                        color: var(--vz-body-color, #e9ecef) !important;
                                    }
                                    [data-bs-theme="dark"] #dynamic-mixconsignment-report-table .memo-info td {
                                        background: #2c3238 !important;
                                        color: var(--vz-body-color, #e9ecef) !important;
                                    }
                                    [data-bs-theme="dark"] #dynamic-mixconsignment-report-table .subtotal td,
                                    [data-bs-theme="dark"] #dynamic-mixconsignment-report-table .grand-total td {
                                        background: #262a2f !important;
                                        color: var(--vz-body-color, #e9ecef) !important;
                                    }
                                `}</style>
                                <div className="mb-3">
                                    <div className="row align-items-start">
                                        <div className="col-sm-10 d-flex">
                                            {companyLogoUrl ? (
                                                <div className="pe-3 pt-2">
                                                    <img src={companyLogoUrl} alt="Company Logo" style={{ maxHeight: "90px", width: "96px" }} />
                                                </div>
                                            ) : null}
                                            <div style={{ fontSize: "14px", lineHeight: 1.8, paddingTop: "12px" }}>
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
                                        <div className="col-sm-2 text-end pt-2">
                                            <div className="fs-5 fw-bold">{t("Mix Consignment Report")}</div>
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
                                    <ViewportScrollBox className="table-responsive mix-consignment-grouped-table-wrap">
                                        <table className="table table-bordered align-middle mb-0" id="dynamic-mixconsignment-report-table" style={{ tableLayout: "fixed", minWidth: "1160px" }}>
                                            <colgroup>
                                                <col style={{ width: "48px" }} />
                                                <col style={{ width: "56px" }} />
                                                <col style={{ width: "70px" }} />
                                                <col style={{ width: "110px" }} />
                                                <col style={{ width: "220px" }} />
                                                <col style={{ width: "75px" }} />
                                                <col style={{ width: "90px" }} />
                                                <col style={{ width: "90px" }} />
                                                <col style={{ width: "90px" }} />
                                                <col style={{ width: "90px" }} />
                                                <col style={{ width: "90px" }} />
                                                <col style={{ width: "100px" }} />
                                            </colgroup>
                                            <thead>
                                                <tr className="table-light text-center">
                                                    <th>{t("View")}</th>
                                                    <th>Sr No</th>
                                                    <th>MemoNo</th>
                                                    <th>{t("LotNo")}</th>
                                                    <th>{t("Product")}</th>
                                                    <th className="text-end">{t("Pcs")}</th>
                                                    <th className="text-end">{t("Carats")}</th>
                                                    <th className="text-end">{t("Purchase")}</th>
                                                    <th className="text-end">{t("Return")}</th>
                                                    <th className="text-end">{t("Balance")}</th>
                                                    <th className="text-end">{t("Price")}</th>
                                                    <th className="text-end">{t("Amount")}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {groupedReportData.sections.map((section) => (
                                                    <React.Fragment key={section.groupKey}>
                                                        <tr className="memo-info">
                                                            <td colSpan={12} className="text-start">
                                                                {filters.groupBy === "PartyName" ? (
                                                                    <>
                                                                        <strong>{t("Party")}:</strong> {dashText(section.groupKey)} &nbsp;|&nbsp;
                                                                        <strong>{t("Date")}:</strong>{" "}
                                                                        {dashText(formatReportDisplayDate(getRowDueDateRaw(section.first)))}
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <strong>{t("Party")}:</strong> {dashText(getRowVal(section.first, "Party", "party"))} &nbsp;|&nbsp;
                                                                        <strong>{t("Memo No")}:</strong> {dashText(section.groupKey)} &nbsp;|&nbsp;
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
                                                                                    href={`/MixConsignment/edit-MixConsignment?Id=${code}&Mode=view`}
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
                                                                    <td className="text-center">{row._srNo ?? ""}</td>
                                                                    <td className="text-center">
                                                                        {dashText(getRowVal(row, "MemoNo", "memoNo"))}
                                                                    </td>
                                                                    <td className="text-center">{dashText(getRowVal(row, "Lotno", "lotno"))}</td>
                                                                    <td className="text-center">{dashText(getRowVal(row, "ItemName", "itemName"))}</td>
                                                                    <td className="text-end">{renderGroupedValue(row, "Pcs")}</td>
                                                                    <td className="text-end">{renderGroupedValue(row, "Carats")}</td>
                                                                    <td className="text-end">{renderGroupedValue(row, "Estimate")}</td>
                                                                    <td className="text-end">{renderGroupedValue(row, "Return")}</td>
                                                                    <td className="text-end">{renderGroupedValue(row, "Balance")}</td>
                                                                    <td className="text-end">{renderGroupedValue(row, "Price")}</td>
                                                                    <td className="text-end">{renderGroupedValue(row, "BalanceAmt")}</td>
                                                                </tr>
                                                            );
                                                        })}
                                                        <tr className="subtotal">
                                                            <td />
                                                            <td colSpan={2} className="text-start ps-5">
                                                                <strong>{t("Total")}</strong>
                                                            </td>
                                                            <td />
                                                            <td />
                                                            {GROUPED_SUM_COLUMNS.map((colKey) => (
                                                                <td key={`${section.groupKey}-${colKey}`} className="text-end">
                                                                    <strong>
                                                                        {formatGroupedSumCell(colKey, section.subtotal, caratFormat)}
                                                                    </strong>
                                                                </td>
                                                            ))}
                                                        </tr>
                                                    </React.Fragment>
                                                ))}
                                                <tr className="grand-total">
                                                    <td />
                                                    <td colSpan={2} className="text-start ps-5">
                                                        <strong>{t("Grand Total")}</strong>
                                                    </td>
                                                    <td />
                                                    <td />
                                                    {GROUPED_SUM_COLUMNS.map((colKey) => (
                                                        <td key={`grand-${colKey}`} className="text-end">
                                                            <strong>
                                                                {formatGroupedSumCell(colKey, groupedReportData.grandTotal, caratFormat)}
                                                            </strong>
                                                        </td>
                                                    ))}
                                                </tr>
                                            </tbody>
                                        </table>
                                    </ViewportScrollBox>
                                )}

                                {companyInfo?.companyFooter ? (
                                    <div className="mt-3 mb-1 small">{companyInfo.companyFooter}</div>
                                ) : null}
                            </CardBody>
                        </Card>
                    )}
                </Container>
            </div>
        </React.Fragment>
    );
};

export default MixConsignmentReport;