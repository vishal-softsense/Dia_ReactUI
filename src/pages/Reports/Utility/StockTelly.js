import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import Select from "react-select";
import {
    Button,
    Card,
    CardBody,
    Col,
    Container,
    Input,
    Label,
    Modal,
    ModalBody,
    ModalFooter,
    ModalHeader,
    Row,
    Spinner,
    Table
} from "reactstrap";
import { toast, ToastContainer } from "react-toastify";

import BreadCrumb from "../../../Components/Common/BreadCrumb";
import { exportToExcel } from "../../../helpers/excel_helper";
import { formatCarat } from "../../../helpers/caratFormatDefaults";
import { useCaratFormat } from "../../../Components/Hooks/useCaratFormat";
import {
    getStockTellyPermission,
    getStockTellyReport,
    importStockTellyFile,
    saveStockTelly
} from "../../../helpers/fakebackend_helper";

const TABLE_COLUMNS = [
    { key: "ItemCode", label: "Code", align: "text-start", isTotalLabel: true },
    { key: "LotNo", label: "Lot No", align: "text-start" },
    { key: "Pcs", label: "Pcs", align: "text-end" },
    { key: "carats", label: "Carats", align: "text-end", isCarat: true, totalKey: "carats" },
    { key: "OnHand", label: "On Hand", align: "text-end", isCarat: true, totalKey: "onHand" },
    { key: "MemoOut", label: "Memo Out", align: "text-end", isCarat: true, totalKey: "memoOut" },
    { key: "Rate", label: "Asking Price", align: "text-end", decimals: 2 },
    { key: "Amount", label: "Amount", align: "text-end", decimals: 3, totalKey: "amount", totalDecimals: 2 }
];

const EXPORT_COLUMNS = TABLE_COLUMNS.filter(col => col.key !== "ItemCode");

const MvcSwalResult = ({ open, type, title, text, skippedLots = [], confirmText, onClose }) => {
    const isSuccess = type === "success";
    const isWarning = type === "warning";
    const hasSkipped = Array.isArray(skippedLots) && skippedLots.length > 0;
    const iconColor = isSuccess ? "#0ab39c" : isWarning ? "#f7b84b" : "#f06548";
    const iconBorder = isSuccess ? "rgba(10, 179, 156, 0.3)" : isWarning ? "rgba(247, 184, 75, 0.45)" : "#f06548";

    return (
        <Modal
            isOpen={open}
            toggle={onClose}
            centered
            className="modal-dialog-centered"
            contentClassName="border-0 shadow"
            style={{ maxWidth: hasSkipped ? 580 : 440 }}
        >
            <ModalBody className="p-4 text-center">
                <div
                    className="mx-auto mb-3 d-flex align-items-center justify-content-center"
                    style={{
                        width: 80,
                        height: 80,
                        borderRadius: "50%",
                        border: `4px solid ${iconBorder}`,
                        color: iconColor,
                        fontSize: isSuccess ? 42 : 48,
                        fontWeight: 600,
                        lineHeight: 1
                    }}
                    aria-hidden="true"
                >
                    {isSuccess ? "✓" : "!"}
                </div>
                <h2 className="fw-semibold mb-2" style={{ fontSize: 22, color: "#495057" }}>{title}</h2>
                {text ? <p className="text-muted mb-3 fs-16" style={{ whiteSpace: "pre-line" }}>{text}</p> : <div className="mb-3" />}
                {hasSkipped ? (
                    <div
                        className="alert alert-warning text-start mb-4 p-3"
                        style={{ maxHeight: 240, overflowY: "auto", fontSize: 13 }}
                    >
                        <div className="fw-semibold mb-2">
                            Not Imported Lots ({skippedLots.length}):
                        </div>
                        <ul className="mb-0 ps-3">
                            {skippedLots.map((item, idx) => {
                                const rowNo = item.RowNo ?? item.rowNo;
                                const lotNo = item.LotNo ?? item.lotNo ?? "";
                                const reason = item.Reason ?? item.reason ?? "";
                                return (
                                    <li key={`${rowNo}-${lotNo}-${idx}`} className="mb-1">
                                        {rowNo ? <span className="fw-semibold">Row {rowNo}: </span> : null}
                                        <span className="fw-semibold">{lotNo}</span>
                                        {reason ? <span className="text-muted"> — {reason}</span> : null}
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                ) : null}
                <button type="button" className="btn btn-success" onClick={onClose}>{confirmText}</button>
            </ModalBody>
        </Modal>
    );
};

const formatLocalDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
};

const getRowValue = (row, key) => {
    if (row?.[key] !== undefined && row?.[key] !== null) return row[key];
    const pascal = key.charAt(0).toUpperCase() + key.slice(1);
    return row?.[pascal];
};

const formatNumber = (value, decimals = 2) => {
    const num = Number(value);
    if (Number.isNaN(num)) return (0).toFixed(decimals);
    return num.toFixed(decimals);
};

const mapDropdownOptions = (items = []) =>
    items.map(item => ({
        value: item.ID ?? item.id ?? item.Name ?? item.name,
        label: item.ID ?? item.id ?? item.Name ?? item.name
    }));

const parseLotTerms = (lotNoText) =>
    String(lotNoText || "")
        .split(/[\r\n,]+/)
        .map(item => item.trim())
        .filter(item => item.length > 0);

const matchesLikeTerm = (lotNo, term) => {
    if (!term) return false;
    if (!term.includes("%")) {
        return lotNo.toLowerCase().includes(term.toLowerCase());
    }
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*");
    return new RegExp(`^${escaped}$`, "i").test(lotNo);
};

const filterRowsByLot = (rows, filterType, lotNoText) => {
    if (!filterType) return rows;
    const terms = parseLotTerms(lotNoText);
    return rows.filter(row => {
        const lot = String(getRowValue(row, "LotNo") || "").trim();
        if (!lot) return false;
        if (filterType === "LotNo") {
            return terms.length > 0 && terms.some(t => t.toUpperCase() === lot.toUpperCase());
        }
        if (filterType === "LotNo Not") {
            return terms.length === 0 || !terms.some(t => t.toUpperCase() === lot.toUpperCase());
        }
        if (filterType === "LotNo Like") {
            return terms.length > 0 && terms.some(t => matchesLikeTerm(lot, t));
        }
        if (filterType === "LotNo Not Like") {
            return terms.length === 0 || !terms.some(t => matchesLikeTerm(lot, t));
        }
        return true;
    });
};

const filterRows = (rows, filters) =>
    rows.filter(row =>
        TABLE_COLUMNS.every(col => {
            const filterValue = (filters[col.key] || "").trim().toLowerCase();
            if (!filterValue) return true;
            return String(getRowValue(row, col.key) ?? "").toLowerCase().includes(filterValue);
        })
    );

const computeTotals = (rows) =>
    TABLE_COLUMNS.reduce((acc, col) => {
        if (!col.totalKey) return acc;
        acc[col.totalKey] = rows.reduce((sum, row) => sum + (Number(getRowValue(row, col.key)) || 0), 0);
        return acc;
    }, {});

const StockTellyTable = ({ title, rows, filters, onFilterChange, emptyText }) => {
    const { t } = useTranslation();
    const { caratFormat } = useCaratFormat();
    const filteredRows = useMemo(() => filterRows(rows, filters), [rows, filters]);
    const totals = useMemo(() => computeTotals(filteredRows), [filteredRows]);
    const totalFiltered = filteredRows.length;
    const totalCount = rows.length;

    return (
        <div>
            {title ? <h6 className="fw-semibold text-primary mb-2">{title}</h6> : null}
            <div className="table-responsive viewport-table-scroll" style={{ maxHeight: "clamp(200px, 38vh, 400px)" }}>
                <Table bordered size="sm" className="mb-0 text-nowrap align-middle">
                    <thead className="table-light sticky-top" style={{ position: "sticky", top: 0, zIndex: 3, backgroundColor: "var(--vz-table-head-bg, var(--vz-tertiary-bg, #f3f6f9))", color: "var(--vz-table-color, inherit)" }}>
                        <tr>
                            {TABLE_COLUMNS.map(col => (
                                <th key={col.key} className={col.align} style={{ position: "sticky", top: 0, backgroundColor: "var(--vz-table-head-bg, var(--vz-tertiary-bg, #f3f6f9))", color: "var(--vz-table-color, inherit)", zIndex: 3 }}>
                                    {t(col.label)}
                                </th>
                            ))}
                        </tr>
                        <tr className="export-exclude">
                            {TABLE_COLUMNS.map(col => (
                                <th key={`filter-${col.key}`} className="p-1" style={{ position: "sticky", top: 33, backgroundColor: "var(--vz-table-head-bg, var(--vz-tertiary-bg, #f3f6f9))", color: "var(--vz-table-color, inherit)", zIndex: 3 }}>
                                    <Input
                                        bsSize="sm"
                                        placeholder={t(col.label)}
                                        value={filters[col.key] || ""}
                                        onChange={e => onFilterChange(col.key, e.target.value)}
                                    />
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {filteredRows.length === 0 ? (
                            <tr>
                                <td colSpan={TABLE_COLUMNS.length} className="text-center text-muted py-4">
                                    {emptyText}
                                </td>
                            </tr>
                        ) : (
                            filteredRows.map((row, index) => (
                                <tr key={`${getRowValue(row, "ItemCode")}-${getRowValue(row, "LotNo")}-${index}`}>
                                    {TABLE_COLUMNS.map(col => (
                                        <td key={col.key} className={col.align}>
                                            {col.isCarat
                                                ? formatCarat(getRowValue(row, col.key), caratFormat)
                                                : col.decimals !== undefined
                                                    ? formatNumber(getRowValue(row, col.key), col.decimals)
                                                    : (getRowValue(row, col.key) ?? "")}
                                        </td>
                                    ))}
                                </tr>
                            ))
                        )}
                    </tbody>
                    <tfoot className="table-light fw-bold" style={{ position: "sticky", bottom: 0, zIndex: 2, backgroundColor: "var(--vz-table-head-bg, var(--vz-tertiary-bg, #f3f6f9))", color: "var(--vz-table-color, inherit)" }}>
                        <tr>
                            {TABLE_COLUMNS.map(col => {
                                const stickyFooterStyle = { position: "sticky", bottom: 0, backgroundColor: "var(--vz-table-head-bg, var(--vz-tertiary-bg, #f3f6f9))", color: "var(--vz-table-color, inherit)" };
                                if (col.isTotalLabel) {
                                    return <td key={`total-${col.key}`} className="fw-bold" style={stickyFooterStyle}>{t("Total:") || "Total:"}</td>;
                                }
                                if (col.totalKey) {
                                    const totalVal = totals[col.totalKey] ?? 0;
                                    const formattedTotal = col.isCarat
                                        ? formatCarat(totalVal, caratFormat)
                                        : formatNumber(totalVal, col.totalDecimals ?? col.decimals ?? 2);
                                    return <td key={`total-${col.key}`} className={`${col.align} fw-bold`} style={stickyFooterStyle}>{formattedTotal}</td>;
                                }
                                return <td key={`total-${col.key}`} style={stickyFooterStyle} />;
                            })}
                        </tr>
                    </tfoot>
                </Table>
            </div>
            <div className="d-flex align-items-center justify-content-between mt-2 px-1">
                <div className="text-muted fs-13">
                    {t("Showing")} <span className="fw-semibold">{totalFiltered > 0 ? 1 : 0}</span> {t("to")}{" "}
                    <span className="fw-semibold">{totalFiltered}</span> {t("of")}{" "}
                    <span className="fw-semibold">{totalCount}</span> {t("entries")}
                </div>
            </div>
        </div>
    );
};

const StockTelly = () => {
    const { t } = useTranslation();
    const [loading, setLoading] = useState(true);
    const [authorized, setAuthorized] = useState(true);
    const [busy, setBusy] = useState(false);
    const [trnDate, setTrnDate] = useState(formatLocalDate(new Date()));
    const [dropdowns, setDropdowns] = useState({ Shape: [], Color: [], Size: [], Clarity: [] });
    const [shape, setShape] = useState([]);
    const [color, setColor] = useState([]);
    const [size, setSize] = useState([]);
    const [clarity, setClarity] = useState([]);
    const [lotFilterType, setLotFilterType] = useState("");
    const [lotNoInput, setLotNoInput] = useState("");
    const [appliedLotFilter, setAppliedLotFilter] = useState({ filters: "", lotNo: "" });
    const [stockRows, setStockRows] = useState([]);
    const [importRows, setImportRows] = useState([]);
    const [stockFilters, setStockFilters] = useState({});
    const [importFilters, setImportFilters] = useState({});
    const [importModalOpen, setImportModalOpen] = useState(false);
    const [file, setFile] = useState(null);
    const [resultModal, setResultModal] = useState({ open: false, type: "success", title: "", text: "", skippedLots: [], reloadOnClose: false });

    const selectStyles = {
        control: (provided, state) => ({
            ...provided,
            minHeight: 38,
            backgroundColor: "var(--vz-input-bg, var(--vz-secondary-bg, #fff))",
            borderColor: state.isFocused ? "#80bdff" : "var(--vz-border-color, #ced4da)",
            color: "var(--vz-body-color, #495057)",
            boxShadow: "none"
        }),
        valueContainer: (provided) => ({
            ...provided,
            padding: "0 8px"
        }),
        input: (provided) => ({
            ...provided,
            color: "var(--vz-body-color, #495057)"
        }),
        singleValue: (provided) => ({
            ...provided,
            color: "var(--vz-body-color, #495057)"
        }),
        multiValue: (provided) => ({
            ...provided,
            backgroundColor: "var(--vz-light, #f3f6f9)",
            color: "var(--vz-body-color, #495057)"
        }),
        multiValueLabel: (provided) => ({
            ...provided,
            color: "var(--vz-body-color, #495057)"
        }),
        menu: (provided) => ({
            ...provided,
            backgroundColor: "var(--vz-secondary-bg, #fff)",
            color: "var(--vz-body-color, #495057)",
            border: "1px solid var(--vz-border-color, #dee2e6)",
            zIndex: 9999
        }),
        option: (provided, state) => ({
            ...provided,
            fontSize: "13px",
            backgroundColor: state.isSelected
                ? "#405189"
                : state.isFocused
                ? "var(--vz-light, #f3f6f9)"
                : "transparent",
            color: state.isSelected
                ? "#fff"
                : "var(--vz-body-color, #495057)",
            cursor: "pointer"
        }),
        placeholder: (provided) => ({
            ...provided,
            color: "var(--vz-secondary-color, #878a99)"
        })
    };

    const loadPage = useCallback(async () => {
        setLoading(true);
        try {
            const response = await getStockTellyPermission();
            if (response?.success === false) {
                setAuthorized(false);
                toast.error(response?.message || t("You are not authorized to perform this task."));
                return;
            }
            setAuthorized(true);
            const pageDropdowns = response?.Dropdowns || response?.dropdowns || {};
            setDropdowns({
                Shape: pageDropdowns.Shape || pageDropdowns.shape || [],
                Color: pageDropdowns.Color || pageDropdowns.color || [],
                Size: pageDropdowns.Size || pageDropdowns.size || [],
                Clarity: pageDropdowns.Clarity || pageDropdowns.clarity || []
            });
        } catch (err) {
            const status = err?.response?.status || err?.status;
            setAuthorized(status !== 403);
            toast.error(status === 403 ? t("You are not authorized to perform this task.") : (err?.message || t("Error loading Stock Tally.")));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => {
        loadPage();
    }, [loadPage]);

    const extractErrorMessage = (err, fallbackMsg) =>
        err?.Data || err?.data || err?.message || err?.response?.data?.Data || err?.response?.data?.message || fallbackMsg;

    const validateLotFilter = () => {
        const trimmedLot = (lotNoInput || "").trim();
        if (trimmedLot && !lotFilterType) {
            toast.warning(t("Please select Option in Enter Lot No."));
            return false;
        }
        if (lotFilterType && !trimmedLot) {
            toast.warning(t("Please enter lot number(s)."));
            return false;
        }
        return true;
    };

    const visibleStockRows = useMemo(
        () => filterRowsByLot(stockRows, appliedLotFilter.filters, appliedLotFilter.lotNo),
        [stockRows, appliedLotFilter]
    );

    const visibleImportRows = useMemo(
        () => filterRowsByLot(importRows, appliedLotFilter.filters, appliedLotFilter.lotNo),
        [importRows, appliedLotFilter]
    );

    const handleReport = async () => {
        if (!validateLotFilter()) return;

        setBusy(true);
        try {
            const payload = {
                Date: trnDate,
                Shape: shape.map(item => item.value),
                Color: color.map(item => item.value),
                Size: size.map(item => item.value),
                Clarity: clarity.map(item => item.value),
                Filters: lotFilterType || "",
                LotNo: (lotNoInput || "").trim()
            };
            const response = await getStockTellyReport(payload);
            if (response?.success === true || response?.Success === true) {
                setStockRows(response?.Data || response?.data || []);
                setAppliedLotFilter({ filters: lotFilterType || "", lotNo: (lotNoInput || "").trim() });
                setStockFilters({});
            } else {
                toast.error(extractErrorMessage(response, t("Operation failed.")));
            }
        } catch (err) {
            toast.error(extractErrorMessage(err, t("Error loading report.")));
        } finally {
            setBusy(false);
        }
    };

    const handleImport = async () => {
        if (!file) {
            toast.error(t("Please select an Excel file to import."));
            return;
        }
        if (!validateLotFilter()) return;

        setBusy(true);
        try {
            const activeFilters = lotFilterType || "";
            const activeLotNo = (lotNoInput || "").trim();
            const response = await importStockTellyFile(file, {
                Filters: activeFilters,
                LotNo: activeLotNo
            });
            if (response?.success === true || response?.Success === true) {
                const importedList = response?.Data || response?.data || [];
                const skippedLots = response?.SkippedLots || response?.skippedLots || [];
                setImportRows(importedList);
                setAppliedLotFilter({ filters: activeFilters, lotNo: activeLotNo });
                setImportFilters({});
                setImportModalOpen(false);
                setFile(null);
                setResultModal({
                    open: true,
                    type: skippedLots.length > 0 ? "warning" : "success",
                    title: skippedLots.length > 0 ? t("Excel Import Completed with Alert") : t("Excel Import Success!"),
                    text:
                        skippedLots.length > 0
                            ? `${importedList.length} ${importedList.length === 1 ? t("record") : t("records")} ${t("imported successfully.")}\n${skippedLots.length} ${skippedLots.length === 1 ? t("lot was") : t("lots were")} ${t("not imported.")}`
                            : `${importedList.length} ${importedList.length === 1 ? t("record") : t("records")} ${t("imported successfully.")}`,
                    skippedLots
                });
            } else {
                setResultModal({
                    open: true,
                    type: "error",
                    title: t("Warning"),
                    text: extractErrorMessage(response, t("Import failed.")),
                    skippedLots: []
                });
            }
        } catch (err) {
            setResultModal({
                open: true,
                type: "error",
                title: t("Warning"),
                text: extractErrorMessage(err, t("Import failed.")),
                skippedLots: []
            });
        } finally {
            setBusy(false);
        }
    };

    const buildOnHandSaveRow = (row, itemCode, onHandQty, rate) => ({
        ItemCode: Number(itemCode) || 0,
        Fromlotno: getRowValue(row, "LotNo"),
        Tolotno: getRowValue(row, "LotNo"),
        Pcs: Number(getRowValue(row, "Pcs")) || 0,
        Carats: onHandQty,
        OnHand: onHandQty,
        Rate: rate,
        Amount: parseFloat((onHandQty * rate).toFixed(2)),
        FromPrice: rate,
        ToPrice: rate,
        TrnDate: trnDate
    });

    const handleSubmit = async () => {
        if (!validateLotFilter()) return;

        const currentFilter = lotFilterType || "";
        const currentLot = (lotNoInput || "").trim();
        if (currentFilter !== appliedLotFilter.filters || currentLot !== appliedLotFilter.lotNo) {
            toast.warning(t("Lot filter changed. Please click Report to refresh Stock List before submitting."));
            return;
        }

        if (!visibleImportRows.length) {
            toast.error(t("Please import Stock Tally data first."));
            return;
        }

        const reverseLotMap = {};
        visibleImportRows.forEach(row => {
            const lotNo = String(getRowValue(row, "LotNo") || "").trim();
            if (lotNo) reverseLotMap[lotNo.toUpperCase()] = row;
        });

        const matchedForward = visibleStockRows.filter(row => {
            const lotNo = String(getRowValue(row, "LotNo") || "").trim();
            return lotNo && Object.prototype.hasOwnProperty.call(reverseLotMap, lotNo.toUpperCase());
        });

        if (!matchedForward.length) {
            toast.error(t("No matching LotNo found between Stock List and Tally Data."));
            return;
        }

        const matchedLotSet = new Set(
            matchedForward
                .map(fwd => String(getRowValue(fwd, "LotNo") || "").trim().toUpperCase())
                .filter(Boolean)
        );

        const spList = matchedForward.map(fwd => {
            const onHandQty = Number(getRowValue(fwd, "OnHand")) || 0;
            const rate = Number(getRowValue(fwd, "Rate")) || 0;
            return buildOnHandSaveRow(fwd, getRowValue(fwd, "ItemCode"), onHandQty, rate);
        });

        const spList1 = visibleImportRows
            .filter(rev => {
                const lotNo = String(getRowValue(rev, "LotNo") || "").trim().toUpperCase();
                return lotNo && matchedLotSet.has(lotNo);
            })
            .map(rev => {
                const lotNo = String(getRowValue(rev, "LotNo") || "").trim().toUpperCase();
                const matchedFwd = visibleStockRows.find(
                    fwd => String(getRowValue(fwd, "LotNo") || "").trim().toUpperCase() === lotNo
                );
                const itemCode = Number(getRowValue(rev, "ItemCode")) || (matchedFwd ? Number(getRowValue(matchedFwd, "ItemCode")) : 0);
                const onHandQty = Number(getRowValue(rev, "OnHand")) || 0;
                const rate = Number(getRowValue(rev, "Rate")) || (matchedFwd ? Number(getRowValue(matchedFwd, "Rate")) : 0) || 0;
                return buildOnHandSaveRow(rev, itemCode, onHandQty, rate);
            });

        setBusy(true);
        try {
            const response = await saveStockTelly({
                spList,
                spList1,
                Filters: appliedLotFilter.filters,
                LotNo: appliedLotFilter.lotNo
            });
            if (response?.success === true || response?.Success === true) {
                setResultModal({
                    open: true,
                    type: "success",
                    title: t("Success"),
                    text: response?.message || response?.Message || t("Stock transactions saved successfully."),
                    reloadOnClose: true
                });
            } else {
                setResultModal({
                    open: true,
                    type: "error",
                    title: t("Error"),
                    text: response?.message || response?.Message || t("Operation failed.")
                });
            }
        } catch (err) {
            setResultModal({
                open: true,
                type: "error",
                title: t("Error"),
                text: extractErrorMessage(err, t("Server error occurred."))
            });
        } finally {
            setBusy(false);
        }
    };

    const handleExport = async () => {
        if (!visibleStockRows.length) {
            toast.error(t("Please run report first."));
            return;
        }

        const filteredRows = filterRows(visibleStockRows, stockFilters);
        const headers = EXPORT_COLUMNS.map(col => col.label);
        const rows = filteredRows.map(row =>
            EXPORT_COLUMNS.map(col => {
                const value = getRowValue(row, col.key);
                if (col.isCarat) return formatNumber(value, 3);
                if (col.decimals !== undefined) return formatNumber(value, col.decimals);
                return value ?? "";
            })
        );

        const result = await exportToExcel(headers, rows, "Sheet 1", "StockTallyData");
        if (!result?.success) {
            toast.error(t("Export failed."));
        }
    };

    const downloadTemplate = async (e) => {
        e.preventDefault();
        try {
            // Generate template in-browser (public/excelfolder/ImportStockTakingData.xlsx is not bundled)
            // Columns support both legacy 6-col and current 7-col format (with MemoOut)
            const result = await exportToExcel(
                ["LotNo", "Pcs", "Carats", "OnHand", "MemoOut", "Rate", "Amount"],
                [],
                "ImportStockTakingData",
                "ImportStockTakingData"
            );
            if (!result?.success) {
                toast.error(t("Template download failed."));
            }
        } catch {
            toast.error(t("Template download failed."));
        }
    };

    document.title = `${t("Stock Tally")} | DiaJewSoft`;

    return (
        <React.Fragment>
            <ToastContainer position="top-right" autoClose={2500} />

            <div className="page-content">
                <Container fluid>
                    <BreadCrumb title={t("Stock Tally")} pageTitle={t("Utility")} />

                    <div className="card stock-search-header-bar d-flex flex-column flex-sm-row align-items-start align-items-sm-center justify-content-between mb-3 p-3 rounded-3 shadow-sm border gap-2">
                        <h5 className="mb-0 fw-bold text-primary d-flex align-items-center gap-2">
                            <i className="ri-scales-3-line fs-20 text-primary" />
                            {t("Stock Tally")}
                        </h5>
                        <div className="d-flex flex-wrap gap-2">
                            <Button color="primary" outline disabled={busy || !authorized} onClick={handleExport}>
                                {t("Export Excel")}
                            </Button>
                            <Button color="primary" disabled={busy || !authorized} onClick={handleSubmit}>
                                {busy ? <Spinner size="sm" /> : t("Submit")}
                            </Button>
                        </div>
                    </div>

                    {loading ? (
                        <div className="text-center py-5"><Spinner color="primary" /></div>
                    ) : !authorized ? (
                        <Card className="shadow-sm border-0">
                            <CardBody className="text-center text-danger py-5">
                                {t("You are not authorized to perform this task.")}
                            </CardBody>
                        </Card>
                    ) : (
                        <Card className="shadow-sm border-0">
                            <CardBody>
                                <Row className="g-3 align-items-end mb-3">
                                    <Col lg={2} md={4} sm={6}>
                                        <Label className="form-label">{t("Date")}</Label>
                                        <Input type="date" value={trnDate} onChange={e => setTrnDate(e.target.value)} />
                                    </Col>
                                    <Col lg={2} md={4} sm={6}>
                                        <Label className="form-label fw-semibold">{t("Shape")}</Label>
                                        <Select
                                            isMulti
                                            classNamePrefix="react-select"
                                            placeholder={t("Shape")}
                                            options={mapDropdownOptions(dropdowns.Shape)}
                                            value={shape}
                                            onChange={setShape}
                                            styles={selectStyles}
                                        />
                                    </Col>
                                    <Col lg={2} md={4} sm={6}>
                                        <Label className="form-label fw-semibold">{t("Color")}</Label>
                                        <Select
                                            isMulti
                                            classNamePrefix="react-select"
                                            placeholder={t("Color")}
                                            options={mapDropdownOptions(dropdowns.Color)}
                                            value={color}
                                            onChange={setColor}
                                            styles={selectStyles}
                                        />
                                    </Col>
                                    <Col lg={3} md={6} sm={6}>
                                        <Label className="form-label fw-semibold">{t("Size")}</Label>
                                        <Select
                                            isMulti
                                            classNamePrefix="react-select"
                                            placeholder={t("Size")}
                                            options={mapDropdownOptions(dropdowns.Size)}
                                            value={size}
                                            onChange={setSize}
                                            styles={selectStyles}
                                        />
                                    </Col>
                                    <Col lg={3} md={6} sm={6}>
                                        <Label className="form-label fw-semibold">{t("Clarity")}</Label>
                                        <Select
                                            isMulti
                                            classNamePrefix="react-select"
                                            placeholder={t("Clarity")}
                                            options={mapDropdownOptions(dropdowns.Clarity)}
                                            value={clarity}
                                            onChange={setClarity}
                                            styles={selectStyles}
                                        />
                                    </Col>
                                    <Col lg={2} md={4} sm={6}>
                                        <Label className="form-label fw-semibold">{t("Enter Lot No")}</Label>
                                        <Input
                                            type="select"
                                            value={lotFilterType}
                                            onChange={e => setLotFilterType(e.target.value)}
                                        >
                                            <option value="">{t("Select Option")}</option>
                                            <option value="LotNo">{t("Lot Number")}</option>
                                            <option value="LotNo Not">{t("Exclude Lot No")}</option>
                                            <option value="LotNo Like">{t("Include Lot No Like")}</option>
                                            <option value="LotNo Not Like">{t("Exclude Lot No Like")}</option>
                                        </Input>
                                    </Col>
                                    <Col lg={4} md={8} sm={6}>
                                        <Label className="form-label fw-semibold">{t("Lot Number")}</Label>
                                        <Input
                                            type="textarea"
                                            rows={2}
                                            placeholder={
                                                lotFilterType === "LotNo Like" || lotFilterType === "LotNo Not Like"
                                                    ? t("Search by lot no sequence (e.g. LM or LM%, %LM)")
                                                    : t("Search by lot no")
                                            }
                                            value={lotNoInput}
                                            onChange={e => setLotNoInput(e.target.value)}
                                        />
                                    </Col>
                                    <Col lg={2} md={4} sm={6}>
                                        <Button color="primary" className="w-100" disabled={busy} onClick={handleReport}>
                                            {busy ? <Spinner size="sm" /> : t("Report")}
                                        </Button>
                                    </Col>
                                    <Col lg={2} md={4} sm={6}>
                                        <Button
                                            color="primary"
                                            outline
                                            className="w-100"
                                            disabled={busy}
                                            onClick={() => {
                                                if (!validateLotFilter()) return;
                                                setImportModalOpen(true);
                                            }}
                                        >
                                            {t("Import Stock Tally Data")}
                                        </Button>
                                    </Col>
                                </Row>

                                <Row className="g-3">
                                    <Col lg={6}>
                                        <StockTellyTable
                                            title={t("Stock List")}
                                            rows={visibleStockRows}
                                            filters={stockFilters}
                                            onFilterChange={(key, value) => setStockFilters(prev => ({ ...prev, [key]: value }))}
                                            emptyText={t("Run report to load stock data.")}
                                        />
                                    </Col>
                                    <Col lg={6}>
                                        <StockTellyTable
                                            title={t("Imported Stock Tally")}
                                            rows={visibleImportRows}
                                            filters={importFilters}
                                            onFilterChange={(key, value) => setImportFilters(prev => ({ ...prev, [key]: value }))}
                                            emptyText={t("Import Excel data to compare stock.")}
                                        />
                                    </Col>
                                </Row>
                            </CardBody>
                        </Card>
                    )}
                </Container>
            </div>

            {busy ? (
                <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center" style={{ background: "rgba(255,255,255,0.55)", zIndex: 1055 }}>
                    <Spinner color="primary" />
                </div>
            ) : null}

            <Modal isOpen={importModalOpen} toggle={() => setImportModalOpen(false)} centered>
                <ModalHeader toggle={() => setImportModalOpen(false)} className="bg-primary">
                    <span className="text-white">{t("Import File")}</span>
                </ModalHeader>
                <ModalBody>
                    <Label className="form-label">{t("Select File To Import")}</Label>
                    <Input
                        type="file"
                        accept=".xls,.xlsx"
                        onChange={e => setFile(e.target.files?.[0] || null)}
                    />
                    {file ? <div className="text-muted fs-12 mt-1">{file.name}</div> : null}
                    <div className="mt-3">
                        <Label className="form-label d-block">{t("Download Stock Tally File Format")}</Label>
                        <Button color="primary" type="button" onClick={downloadTemplate}>
                            <i className="ri-download-cloud-2-line me-1" />
                            {t("Download")}
                        </Button>
                    </div>
                </ModalBody>
                <ModalFooter>
                    <Button color="light" onClick={() => setImportModalOpen(false)}>{t("Close")}</Button>
                    <Button color="primary" disabled={busy} onClick={handleImport}>{t("Accept")}</Button>
                </ModalFooter>
            </Modal>

            <MvcSwalResult
                open={resultModal.open}
                type={resultModal.type}
                title={resultModal.title}
                text={resultModal.text}
                skippedLots={resultModal.skippedLots}
                confirmText={t("OK")}
                onClose={() => {
                    const shouldReload = resultModal.reloadOnClose;
                    setResultModal({ open: false, type: "success", title: "", text: "", skippedLots: [], reloadOnClose: false });
                    if (shouldReload) {
                        setStockRows([]);
                        setImportRows([]);
                        setStockFilters({});
                        setImportFilters({});
                    }
                }}
            />
        </React.Fragment>
    );
};

export default StockTelly;
