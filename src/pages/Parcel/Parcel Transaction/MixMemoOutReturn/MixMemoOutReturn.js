import React, { useCallback, useEffect, useMemo, useState } from "react";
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
    Row,
    Table
} from "reactstrap";
import Select from "react-select";
import { toast, ToastContainer } from "react-toastify";

import BreadCrumb from "../../../../Components/Common/BreadCrumb";
import {
    getAccGrpMasters,
    getMixMemoOutReturnList,
    getMixMemoOutReturnPageData,
    returnMixMemoOutReturn
} from "../../../../helpers/fakebackend_helper";

const todayIso = () => new Date().toISOString().substr(0, 10);

const pickRaw = (row, ...keys) => {
    if (!row) return undefined;
    const map = {};
    Object.keys(row).forEach((k) => {
        map[String(k).toLowerCase()] = row[k];
    });
    for (const key of keys) {
        if (key == null || key === "") continue;
        const val = map[String(key).toLowerCase()];
        if (val !== undefined && val !== null && val !== "") return val;
    }
    return undefined;
};

const getVal = (row, ...keys) => {
    const v = pickRaw(row, ...keys);
    return v == null ? "" : v;
};

const getNumVal = (row, ...keys) => {
    if (!row) return 0;
    const map = {};
    Object.keys(row).forEach((k) => {
        map[String(k).toLowerCase()] = row[k];
    });
    for (const key of keys) {
        if (key == null || key === "") continue;
        const val = map[String(key).toLowerCase()];
        if (val === undefined || val === null || val === "") continue;
        const n = parseFloat(val);
        if (Number.isFinite(n)) return n;
    }
    for (const key of keys) {
        if (key == null || key === "") continue;
        const val = map[String(key).toLowerCase()];
        if (val === 0 || val === "0") return 0;
    }
    return 0;
};

const toNum = (v, d = 0) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : d;
};

const fix3 = (val) => Math.round((toNum(val) + Number.EPSILON) * 1000) / 1000;

const fmt = (v, decimals = 3) => toNum(v).toFixed(decimals);

const fmtDate = (value) => {
    if (!value) return "-";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d
        .toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
        .replace(/ /g, "\u00A0");
};

const DEFAULT_TYPE_OPTIONS = [
    { value: "External", label: "External" },
    { value: "Internal", label: "Internal" },
    { value: "Local", label: "Local" }
];

const mapRowFromApi = (row, idx) => {
    const spCode = getNumVal(row, "SPCode", "spCode", "SpCode", "sPCode");
    const sptCode = getNumVal(row, "SPTCode", "sptCode", "SptCode", "sPTCode");
    const balance = getNumVal(row, "Balance");
    const carats = getNumVal(row, "carats", "Carats");
    const sale = getNumVal(row, "Sale", "sale");
    const returnQty = getNumVal(row, "Return", "return", "ReturnCarats");
    const maxAllowed = fix3(carats - (sale + returnQty));
    // MVC: checked rows set New Return = Balance, Balance display = 0.000
    const originalBalance = fix3(balance || maxAllowed);
    return {
        key: `${sptCode}-${spCode}-${idx}`,
        checked: true,
        date: getVal(row, "Date"),
        memoNo: getVal(row, "MemoNo", "memoNo"),
        party: getVal(row, "Party"),
        broker: getVal(row, "Broker"),
        item: getVal(row, "Item"),
        pcs: Math.round(getNumVal(row, "Pcs", "pcs")),
        carats,
        price: getNumVal(row, "Price"),
        sale,
        returnQty,
        nReturn: originalBalance,
        originalBalance,
        balance: 0,
        spCode,
        sptCode,
        itemCode: getNumVal(row, "ItemCode", "itemCode"),
        itemName: getVal(row, "ItemName", "itemName"),
        mNoBillNo: getVal(row, "MNo_BillNo", "mNo_BillNo", "MNoBillNo", "BillNo"),
        curCode: getNumVal(row, "CurCode", "curCode"),
        stockType: getVal(row, "StockType", "stockType")
    };
};

const stickyHead = {
    position: "sticky",
    top: 0,
    zIndex: 3,
    background: "var(--vz-secondary-bg, #f3f6f9)"
};

const stickyFoot = {
    position: "sticky",
    bottom: 0,
    zIndex: 2,
    background: "var(--vz-secondary-bg, #f3f6f9)",
    borderTop: "2px solid var(--vz-border-color, #dee2e6)"
};

const MixMemoOutReturn = () => {
    const { t } = useTranslation();

    const [loading, setLoading] = useState(true);
    const [listLoading, setListLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [showTable, setShowTable] = useState(false);

    const [typeOptions, setTypeOptions] = useState(DEFAULT_TYPE_OPTIONS);
    const [invNo, setInvNo] = useState("");
    const [billNo, setBillNo] = useState("");
    const [type, setType] = useState("External");
    const [party, setParty] = useState(null);
    const [partyInput, setPartyInput] = useState("");
    const [partyOpts, setPartyOpts] = useState([]);
    const [partyLoading, setPartyLoading] = useState(false);
    const [clearMemo, setClearMemo] = useState(false);
    const [lotNo, setLotNo] = useState("");
    const [rtnDate, setRtnDate] = useState(todayIso());
    const [rows, setRows] = useState([]);

    const fieldH = { height: 31 };

    const selectStyles = useMemo(
        () => ({
            control: (p, s) => ({
                ...p,
                backgroundColor: s.isDisabled
                    ? "var(--vz-input-disabled-bg, var(--vz-secondary-bg, #eff2f7))"
                    : "var(--vz-secondary-bg, #fff)",
                borderColor: s.isFocused ? "#3b5de7" : "var(--vz-border-color, #ced4da)",
                boxShadow: s.isFocused ? "0 0 0 1px #3b5de7" : "none",
                color: "var(--vz-body-color, #495057)",
                minHeight: "31px",
                height: "31px",
                fontSize: "12px"
            }),
            valueContainer: (p) => ({ ...p, padding: "0 8px", height: "31px" }),
            indicatorsContainer: (p) => ({ ...p, height: "31px" }),
            input: (p) => ({
                ...p,
                margin: 0,
                padding: 0,
                color: "var(--vz-body-color, #495057)"
            }),
            menu: (p) => ({
                ...p,
                backgroundColor: "var(--vz-secondary-bg, #fff)",
                color: "var(--vz-body-color, #495057)",
                border: "1px solid var(--vz-border-color, #dee2e6)",
                boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
                zIndex: 9999
            }),
            menuPortal: (p) => ({
                ...p,
                zIndex: 9999
            }),
            option: (p, s) => ({
                ...p,
                backgroundColor: s.isFocused ? "#3b5de7" : "transparent",
                color: s.isFocused ? "#fff" : "var(--vz-body-color, #495057)",
                fontSize: "12px",
                cursor: "pointer",
                ":active": { backgroundColor: "#3b5de7" }
            }),
            placeholder: (p) => ({ ...p, color: "var(--vz-secondary-color, #878a99)", fontSize: "11px" }),
            singleValue: (p, s) => ({
                ...p,
                fontSize: "12px",
                color: s.isDisabled
                    ? "var(--vz-secondary-color, #878a99)"
                    : "var(--vz-body-color, #495057)"
            })
        }),
        []
    );

    const searchAccounts = useCallback(async (term = "", setOpts = setPartyOpts, setLoad = setPartyLoading) => {
        setLoad(true);
        try {
            const res = await getAccGrpMasters(term || "");
            const raw = res?.data || res?.Data || (Array.isArray(res) ? res : []);
            const list = Array.isArray(raw) ? raw : [];
            setOpts(
                list
                    .map((item) => {
                        const name = item.accGrpName || item.AccGrpName || "";
                        if (!name) return null;
                        return {
                            // Filter sends AccGrpName (MVC: $("#Party").text())
                            value: name,
                            label: name
                        };
                    })
                    .filter(Boolean)
            );
        } catch (err) {
            console.error(err);
            setOpts([]);
        } finally {
            setLoad(false);
        }
    }, []);

    useEffect(() => {
        // Preload parties on page load so click does not show empty "No options"
        searchAccounts("");
    }, [searchAccounts]);

    useEffect(() => {
        const tmr = setTimeout(() => {
            searchAccounts(partyInput);
        }, 300);
        return () => clearTimeout(tmr);
    }, [partyInput, searchAccounts]);

    useEffect(() => {
        const loadPageData = async () => {
            setLoading(true);
            try {
                const res = await getMixMemoOutReturnPageData();
                if (!(res?.success || res?.Success)) {
                    toast.warning(res?.Data || res?.data || t("You are not authorized to perform this task."));
                }
                setTypeOptions(DEFAULT_TYPE_OPTIONS);
            } catch (err) {
                console.error(err);
                toast.error(t("Failed to load page data."));
                setTypeOptions(DEFAULT_TYPE_OPTIONS);
            } finally {
                setLoading(false);
            }
        };
        loadPageData();
    }, [t]);

    const totals = useMemo(
        () =>
            rows.reduce(
                (acc, r) => ({
                    pcs: acc.pcs + toNum(r.pcs),
                    carats: acc.carats + toNum(r.carats),
                    sale: acc.sale + toNum(r.sale),
                    returnQty: acc.returnQty + toNum(r.returnQty),
                    nReturn: acc.nReturn + toNum(r.nReturn),
                    balance: acc.balance + toNum(r.balance)
                }),
                { pcs: 0, carats: 0, sale: 0, returnQty: 0, nReturn: 0, balance: 0 }
            ),
        [rows]
    );

    const allChecked = rows.length > 0 && rows.every((r) => r.checked);
    const someChecked = rows.some((r) => r.checked);

    // MVC ChkAll / row-chk: checked → New Return = Balance, Balance = 0; unchecked → reverse
    const applyCheckState = (row, checked) => {
        const original = fix3(toNum(row.originalBalance));
        if (checked) {
            return { ...row, checked: true, nReturn: original, balance: 0 };
        }
        return { ...row, checked: false, nReturn: 0, balance: original };
    };

    const handleCheckAll = (checked) => {
        setRows((prev) => prev.map((r) => applyCheckState(r, checked)));
    };

    const handleCheckRow = (key, checked) => {
        setRows((prev) => prev.map((r) => (r.key === key ? applyCheckState(r, checked) : r)));
    };

    const handleNReturnChange = (key, value) => {
        setRows((prev) =>
            prev.map((r) => {
                if (r.key !== key) return r;
                let nReturn = toNum(value);
                const maxAllowed = fix3(toNum(r.originalBalance) || toNum(r.carats) - (toNum(r.sale) + toNum(r.returnQty)));
                if (fix3(nReturn) > fix3(maxAllowed)) {
                    toast.warning(t("ReturnCts should not be greater than allowed balance"));
                    nReturn = 0;
                }
                const balance = fix3(maxAllowed - nReturn);
                return { ...r, nReturn, balance, checked: true };
            })
        );
    };

    const handleShowMemo = async () => {
        setListLoading(true);
        setRows([]);
        try {
            const partyName = (party?.label || party?.value || "").trim();
            const payload = {
                InvNo: invNo.trim() || null,
                BillNo: billNo.trim() || null,
                Type: type || null,
                Party: partyName || null,
                LotNo: lotNo.trim() || null,
                ClearMemo: !!clearMemo
            };
            const res = await getMixMemoOutReturnList(payload);
            if (res?.success || res?.Success) {
                const raw = res.data || res.Data || [];
                const data = Array.isArray(raw) ? raw : [];
                setRows(data.map((row, idx) => mapRowFromApi(row, idx)));
                setShowTable(true);
                if (!data.length) toast.info(t("No memo records found."));
            } else {
                setShowTable(true);
                toast.warning(res?.Data || res?.data || t("Failed to load memo list."));
            }
        } catch (err) {
            console.error(err);
            setShowTable(true);
            toast.error(t("Failed to load memo list."));
        } finally {
            setListLoading(false);
        }
    };

    const handleReturnSelected = async () => {
        const selectedRows = rows.filter((r) => r.checked && toNum(r.nReturn) > 0);
        if (!selectedRows.length) {
            toast.warning(t("Please select at least one stone with return carats > 0."));
            return;
        }
        setSaving(true);
        try {
            const payload = {
                RtnDate: rtnDate,
                Items: rows.map((r) => ({
                    Chk: r.checked,
                    LotNo: r.item || "",
                    Price: toNum(r.price),
                    Sale: toNum(r.sale),
                    Return: toNum(r.returnQty),
                    NReturn: toNum(r.nReturn),
                    Balance: toNum(r.balance),
                    SPCode: toNum(r.spCode),
                    SPTCode: toNum(r.sptCode),
                    ItemName: r.itemName || "",
                    CurCode: toNum(r.curCode),
                    StockType: r.stockType || ""
                }))
            };
            const res = await returnMixMemoOutReturn(payload);
            if (res?.success || res?.Success) {
                toast.success(res?.Data || res?.data || t("MixMemoReturn Sucessfull"));
                setShowTable(false);
                setRows([]);
                setInvNo("");
                setBillNo("");
                setParty(null);
                setPartyInput("");
                setLotNo("");
                setClearMemo(false);
                setType("External");
                setRtnDate(todayIso());
            } else {
                toast.warning(res?.Data || res?.data || t("Return failed."));
            }
        } catch (err) {
            console.error(err);
            toast.error(t("Return failed."));
        } finally {
            setSaving(false);
        }
    };

    const title = t("Mix Memo Return");
    document.title = `${title} | ${t("Memo & Consignment")}`;

    if (loading) {
        return (
            <div className="page-content">
                <Container fluid>
                    <div className="text-center text-muted py-5">{t("Loading...")}</div>
                </Container>
            </div>
        );
    }

    return (
        <React.Fragment>
            <div className="page-content">
                <Container fluid>
                    <BreadCrumb title={title} pageTitle={t("Memo & Consignment")} />

                    <Card className="shadow-sm border-0 rounded-3 mb-3">
                        <CardBody className="d-flex flex-column flex-sm-row align-items-start align-items-sm-center justify-content-between gap-3 py-3">
                            <h5 className="mb-0 fw-bold text-primary d-flex align-items-center gap-2">
                                <i className="ri-arrow-go-back-line fs-20" />
                                {title}
                            </h5>
                            <div className="d-flex gap-2 flex-wrap align-items-center">
                                <Button color="primary" size="sm" disabled={listLoading} onClick={handleShowMemo}>
                                    {listLoading ? t("Loading...") : t("Show Memo")}
                                </Button>
                                <Button color="soft-secondary" size="sm" disabled={saving || !rows.length} onClick={handleReturnSelected}>
                                    {saving ? t("Saving...") : t("Return Selected Stone")}
                                </Button>
                                <Input
                                    type="date"
                                    className="form-control form-control-sm"
                                    style={{ ...fieldH, width: 150 }}
                                    value={rtnDate}
                                    onChange={(e) => setRtnDate(e.target.value)}
                                />
                            </div>
                        </CardBody>
                    </Card>

                    <Card className="shadow-sm border-0 rounded-3 mb-3" style={{ overflow: "visible", position: "relative", zIndex: 5 }}>
                        <CardBody className="pb-2" style={{ overflow: "visible" }}>
                            <Row className="g-3 align-items-start">
                                <Col lg={9}>
                                    <Row className="g-2">
                                        <Col xl={2} md={4} sm={6}>
                                            <FormGroup className="mb-2">
                                                <Label className="form-label mb-1">{t("Memo No")}</Label>
                                                <Input className="form-control-sm" style={fieldH} value={invNo} onChange={(e) => setInvNo(e.target.value)} />
                                            </FormGroup>
                                        </Col>
                                        <Col xl={2} md={4} sm={6}>
                                            <FormGroup className="mb-2">
                                                <Label className="form-label mb-1">{t("Bill No")}</Label>
                                                <Input className="form-control-sm" style={fieldH} value={billNo} onChange={(e) => setBillNo(e.target.value)} />
                                            </FormGroup>
                                        </Col>
                                        <Col xl={2} md={4} sm={6}>
                                            <FormGroup className="mb-2">
                                                <Label className="form-label mb-1">{t("Type")}</Label>
                                                <Input type="select" className="form-select form-select-sm" style={fieldH} value={type} onChange={(e) => setType(e.target.value)}>
                                                    {typeOptions.map((opt) => (
                                                        <option key={opt.value} value={opt.value}>
                                                            {opt.label}
                                                        </option>
                                                    ))}
                                                </Input>
                                            </FormGroup>
                                        </Col>
                                        <Col xl={3} md={6} sm={6}>
                                            <FormGroup className="mb-2">
                                                <Label className="form-label mb-1">{t("Party")}</Label>
                                                <Select
                                                    isClearable
                                                    isSearchable
                                                    placeholder={t("Search Party")}
                                                    options={partyOpts}
                                                    value={party}
                                                    onChange={(sel) => {
                                                        setParty(sel);
                                                        // X clear → reset search and reload all parties
                                                        if (!sel) {
                                                            setPartyInput("");
                                                            searchAccounts("");
                                                        }
                                                    }}
                                                    onMenuOpen={() => {
                                                        setPartyInput("");
                                                        searchAccounts("");
                                                    }}
                                                    onInputChange={(val, meta) => {
                                                        if (meta.action === "input-change") setPartyInput(val);
                                                        if (meta.action === "menu-close" || meta.action === "set-value") {
                                                            setPartyInput("");
                                                        }
                                                    }}
                                                    isLoading={partyLoading}
                                                    styles={selectStyles}
                                                    classNamePrefix="select2"
                                                    menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                                                    menuPosition="fixed"
                                                    noOptionsMessage={() => (partyLoading ? t("Loading...") : t("No options"))}
                                                />
                                            </FormGroup>
                                        </Col>
                                        <Col xl={3} md={6} sm={6}>
                                            <FormGroup className="mb-2">
                                                <Label className="form-label mb-1 d-block" style={{ visibility: "hidden" }}>
                                                    &nbsp;
                                                </Label>
                                                <div className="d-flex align-items-center gap-2" style={{ minHeight: 31 }}>
                                                    <Input
                                                        type="checkbox"
                                                        id="chkClearMemoMix"
                                                        className="mt-0 flex-shrink-0"
                                                        style={{ width: 16, height: 16 }}
                                                        checked={clearMemo}
                                                        onChange={(e) => setClearMemo(e.target.checked)}
                                                    />
                                                    <Label for="chkClearMemoMix" className="mb-0 form-label" style={{ lineHeight: "16px", cursor: "pointer" }}>
                                                        {t("Show Clear Memo")}
                                                    </Label>
                                                </div>
                                            </FormGroup>
                                        </Col>
                                    </Row>
                                </Col>
                                <Col lg={3}>
                                    <FormGroup className="mb-2">
                                        <Label className="form-label mb-1">{t("Enter Lot No")}</Label>
                                        <Input
                                            type="textarea"
                                            rows={3}
                                            className="form-control-sm"
                                            placeholder={t("Add by lot no")}
                                            value={lotNo}
                                            onChange={(e) => setLotNo(e.target.value)}
                                            style={{ minHeight: 78, resize: "vertical" }}
                                        />
                                    </FormGroup>
                                </Col>
                            </Row>
                        </CardBody>
                    </Card>

                    {showTable && (
                        <Card className="shadow-sm border-0 rounded-3 mb-3" style={{ position: "relative", zIndex: 1 }}>
                            <CardBody>
                                {listLoading ? (
                                    <div className="text-center text-muted py-5">{t("Loading...")}</div>
                                ) : (
                                    <>
                                        <div className="table-responsive table-card mb-0" style={{ maxHeight: "460px", overflow: "auto" }}>
                                            <Table className="table table-bordered table-hover table-sm align-middle mb-0">
                                                <thead className="table-light">
                                                    <tr>
                                                        <th className="text-center" style={{ minWidth: 42, width: 42, ...stickyHead }}>
                                                            <Input
                                                                type="checkbox"
                                                                checked={allChecked}
                                                                ref={(el) => {
                                                                    if (el) el.indeterminate = someChecked && !allChecked;
                                                                }}
                                                                onChange={(e) => handleCheckAll(e.target.checked)}
                                                            />
                                                        </th>
                                                        <th style={{ minWidth: 100, ...stickyHead }}>{t("Date")}</th>
                                                        <th style={{ minWidth: 80, ...stickyHead }}>{t("Memo Number")}</th>
                                                        <th style={{ minWidth: 140, ...stickyHead }}>{t("Party")}</th>
                                                        <th style={{ minWidth: 100, ...stickyHead }}>{t("Broker")}</th>
                                                        <th style={{ minWidth: 100, ...stickyHead }}>{t("Item")}</th>
                                                        <th className="text-end" style={{ minWidth: 70, ...stickyHead }}>{t("Pcs")}</th>
                                                        <th className="text-end" style={{ minWidth: 90, ...stickyHead }}>{t("Carats")}</th>
                                                        <th className="text-end" style={{ minWidth: 90, ...stickyHead }}>{t("Price")}</th>
                                                        <th className="text-end" style={{ minWidth: 80, ...stickyHead }}>{t("Sale")}</th>
                                                        <th className="text-end" style={{ minWidth: 90, ...stickyHead }}>{t("Return")}</th>
                                                        <th className="text-end" style={{ minWidth: 100, ...stickyHead }}>{t("New Return")}</th>
                                                        <th className="text-end" style={{ minWidth: 90, ...stickyHead }}>{t("Balance")}</th>
                                                        <th style={{ minWidth: 90, ...stickyHead }}>{t("SP Code")}</th>
                                                        <th style={{ minWidth: 90, ...stickyHead }}>{t("SPT Code")}</th>
                                                        <th style={{ minWidth: 90, ...stickyHead }}>{t("Item Code")}</th>
                                                        <th style={{ minWidth: 160, ...stickyHead }}>{t("Item Name")}</th>
                                                        <th style={{ minWidth: 110, ...stickyHead }}>{t("Memo / Bill No")}</th>
                                                        <th style={{ minWidth: 80, ...stickyHead }}>{t("Cur Code")}</th>
                                                        <th style={{ minWidth: 100, ...stickyHead }}>{t("Stock Type")}</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {rows.length === 0 ? (
                                                        <tr>
                                                            <td colSpan={20} className="text-center text-muted py-4">
                                                                {t("No records found.")}
                                                            </td>
                                                        </tr>
                                                    ) : (
                                                        rows.map((r) => (
                                                            <tr key={r.key}>
                                                                <td className="text-center">
                                                                    <Input type="checkbox" checked={r.checked} onChange={(e) => handleCheckRow(r.key, e.target.checked)} />
                                                                </td>
                                                                <td className="text-nowrap">{fmtDate(r.date)}</td>
                                                                <td>
                                                                    <span className="badge border border-danger text-danger bg-transparent" style={{ fontWeight: 600 }}>
                                                                        {r.memoNo || "-"}
                                                                    </span>
                                                                </td>
                                                                <td>{r.party || "-"}</td>
                                                                <td>{r.broker || "-"}</td>
                                                                <td>{r.item || "-"}</td>
                                                                <td className="text-end">{Math.round(toNum(r.pcs))}</td>
                                                                <td className="text-end">{fmt(r.carats, 3)}</td>
                                                                <td className="text-end">{fmt(r.price, 2)}</td>
                                                                <td className="text-end">{fmt(r.sale, 3)}</td>
                                                                <td className="text-end">{fmt(r.returnQty, 3)}</td>
                                                                <td className="text-end" style={{ minWidth: 100 }}>
                                                                    <Input
                                                                        type="number"
                                                                        step="0.001"
                                                                        min="0"
                                                                        className="form-control form-control-sm text-end"
                                                                        style={{ height: 28, fontSize: 12, minWidth: 80 }}
                                                                        value={r.nReturn}
                                                                        onChange={(e) => handleNReturnChange(r.key, e.target.value)}
                                                                    />
                                                                </td>
                                                                <td className="text-end">{fmt(r.balance, 3)}</td>
                                                                <td>{r.spCode}</td>
                                                                <td>{r.sptCode}</td>
                                                                <td>{r.itemCode}</td>
                                                                <td>{r.itemName || "-"}</td>
                                                                <td>{r.mNoBillNo || "-"}</td>
                                                                <td>{r.curCode}</td>
                                                                <td>{r.stockType || "-"}</td>
                                                            </tr>
                                                        ))
                                                    )}
                                                </tbody>
                                                {rows.length > 0 && (
                                                    <tfoot className="fw-semibold">
                                                        <tr>
                                                            <td colSpan={6} className="text-end" style={stickyFoot}>
                                                                {t("TOTAL")}
                                                            </td>
                                                            <td className="text-end" style={stickyFoot}>{Math.round(totals.pcs)}</td>
                                                            <td className="text-end" style={stickyFoot}>{fmt(totals.carats, 3)}</td>
                                                            <td style={stickyFoot} />
                                                            <td className="text-end" style={stickyFoot}>{fmt(totals.sale, 3)}</td>
                                                            <td className="text-end" style={stickyFoot}>{fmt(totals.returnQty, 3)}</td>
                                                            <td className="text-end" style={stickyFoot}>{fmt(totals.nReturn, 3)}</td>
                                                            <td className="text-end" style={stickyFoot}>{fmt(totals.balance, 3)}</td>
                                                            <td colSpan={7} style={stickyFoot} />
                                                        </tr>
                                                    </tfoot>
                                                )}
                                            </Table>
                                        </div>
                                        {rows.length > 0 && (
                                            <div className="mt-2 text-muted small">
                                                {t("Showing")} 1 {t("to")} {rows.length} {t("of")} {rows.length} {t("entries")}
                                            </div>
                                        )}
                                    </>
                                )}
                            </CardBody>
                        </Card>
                    )}
                </Container>
                <ToastContainer autoClose={2000} />
            </div>
        </React.Fragment>
    );
};

export default MixMemoOutReturn;
