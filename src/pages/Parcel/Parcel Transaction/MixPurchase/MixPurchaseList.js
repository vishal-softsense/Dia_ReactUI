import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useLocation } from "react-router-dom";
import {
  Button,
  Card,
  CardBody,
  Col,
  Container,
  Modal,
  ModalBody,
  ModalFooter,
  Row
} from "reactstrap";
import { toast, ToastContainer } from "react-toastify";

import BreadCrumb from "../../../../Components/Common/BreadCrumb";
import TableContainer from "../../../../Components/Common/TableContainer";
import { exportToExcel } from "../../../../helpers/excel_helper";
import {
  deleteMixPurchase,
  getMixPurchaseList
} from "../../../../helpers/fakebackend_helper";
import useCompanyCurrencySymbols from "../../../../Components/Hooks/useCompanyCurrencySymbols";
import useCaratFormat from "../../../../Components/Hooks/useCaratFormat";

const getVal = (row, ...keys) => {
  if (!row) return "";
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null && row[key] !== "") return row[key];
    const camel = key.charAt(0).toLowerCase() + key.slice(1);
    const pascal = key.charAt(0).toUpperCase() + key.slice(1);
    if (row[camel] !== undefined && row[camel] !== null && row[camel] !== "") return row[camel];
    if (row[pascal] !== undefined && row[pascal] !== null && row[pascal] !== "") return row[pascal];
  }
  return "";
};

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const fmtDate = (value) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const dd = d.getDate();
  return `${dd < 10 ? "0" : ""}${dd} ${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`;
};

// In-memory stale-while-revalidate cache (per company) so opening/returning to Purchase List is instant
const mixPurchaseListCache = new Map();
const getMixPurchaseCacheKey = () => {
  try {
    const raw = sessionStorage.getItem("authUser") || localStorage.getItem("authUser");
    if (raw) {
      const u = JSON.parse(raw);
      return String(u?.companyId || u?.CompanyId || u?.data?.companyId || u?.userId || "default");
    }
  } catch {
    // ignore
  }
  return "default";
};

const fmtNum = (value, decimals = 2) => {
  const n = Number(value);
  if (Number.isNaN(n)) return (0).toFixed(decimals);
  return n.toFixed(decimals);
};

const customStringFilterFn = (row, columnId, filterValue) => {
  const val = row.getValue(columnId);
  if (val == null) return false;
  return String(val).toLowerCase().includes(String(filterValue).toLowerCase());
};

/** SP may return InvNo as HTML anchor — show clean invoice # */
const stripHtml = (value) => {
  if (value == null || value === "") return "";
  let text = String(value).trim();
  if (!text.includes("<")) return text;
  const open = text.indexOf(">");
  const close = text.lastIndexOf("<");
  if (open >= 0 && close > open) text = text.substring(open + 1, close);
  text = text.replace(/<[^>]+>/g, "");
  if (typeof document !== "undefined") {
    const el = document.createElement("textarea");
    el.innerHTML = text;
    return el.value.trim();
  }
  return text.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
};

const getInvNo = (row) => {
  const raw = getVal(row, "Inv") || getVal(row, "InvNo");
  return stripHtml(raw);
};

const MixPurchaseList = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const cacheKey = getMixPurchaseCacheKey();
  const cachedRows = mixPurchaseListCache.get(cacheKey);
  const [rows, setRows] = useState(() => (Array.isArray(cachedRows) ? cachedRows : []));
  const [loading, setLoading] = useState(() => !Array.isArray(cachedRows));
  const [deleteModal, setDeleteModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const { masterSymbol, stockSymbol } = useCompanyCurrencySymbols();
  const { formatCarat } = useCaratFormat();
  const masterAmtHeader = masterSymbol ? `${masterSymbol} Amt` : t("Master Amt");
  const stockAmtHeader = stockSymbol ? `${stockSymbol} Amt` : t("Stock Amt");

  useEffect(() => {
    if (location.state?.successMessage) {
      toast.success(location.state.successMessage);
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  const fetchList = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await getMixPurchaseList();
      if (res?.success || res?.Success) {
        const list = res.Data || res.data || [];
        mixPurchaseListCache.set(getMixPurchaseCacheKey(), list);
        setRows(list);
      } else if (!silent) {
        toast.error(res?.Data || res?.data || res?.message || res?.Message || t("Failed to load mix purchase list."));
      }
    } catch (err) {
      console.error(err);
      if (!silent) {
        const msg =
          err?.response?.data?.Data ||
          err?.response?.data?.data ||
          err?.response?.data?.message ||
          err?.message ||
          t("Failed to load mix purchase list.");
        toast.error(typeof msg === "string" ? msg : t("Failed to load mix purchase list."));
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    const hasCached = Array.isArray(mixPurchaseListCache.get(getMixPurchaseCacheKey()));
    fetchList({ silent: hasCached });
  }, []);

  // Pre-format display fields once per fetch so React Table doesn't recompute on every render/sort/filter
  const tableRows = useMemo(
    () =>
      rows.map((r) => ({
        _raw: r,
        _code: getVal(r, "code"),
        _invNo: getInvNo(r),
        _billNo: getVal(r, "BillNo"),
        _date: fmtDate(getVal(r, "Date")),
        _invType: getVal(r, "InvType"),
        _subType: getVal(r, "Subtype"),
        _category: getVal(r, "Category"),
        _party: getVal(r, "Party"),
        _carats: formatCarat(getVal(r, "Carats")),
        _amount: fmtNum(getVal(r, "Amount")),
        _symbol: getVal(r, "Symbol"),
        _masterAmt: fmtNum(getVal(r, "MasterCurrencyAmount")),
        _stockAmt: fmtNum(getVal(r, "StockCurrencyAmount")),
        _dueDate: fmtDate(getVal(r, "DueDate")),
        _status: getVal(r, "Status"),
        _per: getVal(r, "per")
      })),
    [rows, formatCarat]
  );

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await deleteMixPurchase(deleteTarget.code);
      if (res?.success || res?.Success) {
        toast.success(res?.Data || res?.data || t("Record Deleted."));
        fetchList();
      } else {
        toast.warning(res?.Data || res?.data || t("Delete failed."));
      }
    } catch (err) {
      console.error(err);
      toast.error(t("Delete failed."));
    } finally {
      setDeleteModal(false);
      setDeleteTarget(null);
    }
  };

  const handleExport = async () => {
    if (!rows.length) {
      toast.warning(t("No data available to export"));
      return;
    }
    const headers = [
      "Invoice",
      "BillNo",
      "Date",
      "Party",
      "Type",
      "SubType",
      "Category",
      "Carats",
      "Amount",
      "Symbol",
      masterAmtHeader,
      stockAmtHeader,
      "DueDate",
      "Payment Status"
    ];
    const excelRows = rows.map((r) => [
      getInvNo(r),
      getVal(r, "BillNo"),
      fmtDate(getVal(r, "Date")),
      getVal(r, "Party"),
      getVal(r, "InvType"),
      getVal(r, "Subtype"),
      getVal(r, "Category"),
      formatCarat(getVal(r, "Carats")),
      fmtNum(getVal(r, "Amount")),
      getVal(r, "Symbol"),
      fmtNum(getVal(r, "MasterCurrencyAmount")),
      fmtNum(getVal(r, "StockCurrencyAmount")),
      fmtDate(getVal(r, "DueDate")),
      getVal(r, "Status")
    ]);
    const result = await exportToExcel(headers, excelRows, "MixPurchaseList", "MixPurchaseList");
    if (!result?.success) toast.error(t("Failed to generate Excel file."));
  };

  const statusBadge = (status, per) => {
    const s = String(status || "").trim().toUpperCase();
    if (s === "PAID") return <span className="badge bg-success-subtle text-success">{t("Fully Paid")}</span>;
    if (s === "PAID_PARTIALRETURN") return <span className="badge bg-success-subtle text-success">{t("Paid & Partial Return")}</span>;
    if (s === "RETURNED") return <span className="badge bg-secondary-subtle text-secondary">{t("Fully Returned")}</span>;
    if (s === "RETURNED_PAID") return <span className="badge bg-primary-subtle text-primary">{t("Returned (Refund Due)")}</span>;
    if (s === "PARTIALRETURN") return <span className="badge bg-warning-subtle text-warning">{t("Partial Return")}</span>;
    if (s === "UNPAID") return <span className="badge bg-danger-subtle text-danger">{t("UNPAID")}</span>;
    const pct = Math.floor(Number(per) || 0);
    const label =
      s === "PARTIALPAID_PARTIALRETURN"
        ? `${t("Partial Paid")} (${pct}%) & ${t("Partial Return")}`
        : `${t("Partially Paid")} (${pct}%)`;
    return (
      <div>
        <span className="badge bg-warning-subtle text-warning">{label}</span>
        <div className="progress progress-sm mt-1" style={{ height: 4 }}>
          <div className="progress-bar bg-info" style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  };

  const invBadge = (row) => {
    const inv = getInvNo(row);
    const code = getVal(row, "code");
    const s = String(getVal(row, "Status") || "").trim().toUpperCase();
    const cls =
      s === "PAID" || s === "PAID_PARTIALRETURN"
        ? "bg-success-subtle text-success"
        : s === "RETURNED"
          ? "bg-secondary-subtle text-secondary"
          : s === "RETURNED_PAID"
            ? "bg-primary-subtle text-primary"
            : s === "UNPAID"
              ? "bg-danger-subtle text-danger"
              : "bg-warning-subtle text-warning";
    return (
      <Link
        to={`/mix-purchase/edit-mixpur?Id=${code}&Mode=view`}
        className={`badge rounded-pill ${cls} px-2 py-1 text-decoration-none fw-semibold fs-12`}
        title={t("View")}
      >
        {inv || "-"}
      </Link>
    );
  };

  const columns = useMemo(
    () => [
      {
        header: t("Action"),
        id: "actions",
        enableColumnFilter: false,
        enableSorting: false,
        className: "text-center",
        minWidth: "115px",
        cell: ({ row }) => {
          const code = row.original._code;
          const inv = row.original._invNo;
          return (
            <div className="d-flex gap-1 justify-content-center align-items-center">
              <button
                type="button"
                className="btn btn-soft-primary btn-sm p-1"
                style={{ width: "26px", height: "26px", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                title={t("Print")}
                onClick={() => {
                  if (code == null || code === "") return;
                  window.open(`/Mix_Pur/MixPurPrintInv?ID=${encodeURIComponent(code)}`, "_blank");
                }}
              >
                <i className="ri-printer-line" />
              </button>
              <button
                type="button"
                className="btn btn-soft-primary btn-sm p-1"
                style={{ width: "26px", height: "26px", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                title={t("Edit")}
                onClick={() => navigate(`/mix-purchase/edit-mixpur?Id=${code}`)}
              >
                <i className="ri-pencil-line" />
              </button>
              <button
                type="button"
                className="btn btn-soft-danger btn-sm p-1"
                style={{ width: "26px", height: "26px", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                title={t("Delete")}
                onClick={() => {
                  setDeleteTarget({ code, inv });
                  setDeleteModal(true);
                }}
              >
                <i className="ri-delete-bin-line" />
              </button>
            </div>
          );
        }
      },
      {
        header: t("Invoice"),
        id: "InvNo",
        accessorKey: "_invNo",
        enableColumnFilter: true,
        filterFn: customStringFilterFn,
        minWidth: "130px",
        cell: ({ row }) => invBadge(row.original._raw)
      },
      {
        header: t("BillNo"),
        id: "BillNo",
        accessorKey: "_billNo",
        enableColumnFilter: true,
        filterFn: customStringFilterFn,
        minWidth: "110px"
      },
      {
        header: t("Date"),
        id: "Date",
        accessorKey: "_date",
        enableColumnFilter: true,
        filterFn: customStringFilterFn,
        className: "text-center",
        minWidth: "110px",
        cell: ({ getValue }) => <div className="text-center">{getValue()}</div>
      },
      {
        header: t("Type"),
        id: "InvType",
        accessorKey: "_invType",
        enableColumnFilter: true,
        filterFn: customStringFilterFn,
        minWidth: "105px"
      },
      {
        header: t("SubType"),
        id: "Subtype",
        accessorKey: "_subType",
        enableColumnFilter: true,
        filterFn: customStringFilterFn,
        minWidth: "105px"
      },
      {
        header: t("Category"),
        id: "Category",
        accessorKey: "_category",
        enableColumnFilter: true,
        filterFn: customStringFilterFn,
        minWidth: "110px"
      },
      {
        header: t("Party"),
        id: "Party",
        accessorKey: "_party",
        enableColumnFilter: true,
        filterFn: customStringFilterFn,
        minWidth: "150px"
      },
      {
        header: t("Carats"),
        id: "Carats",
        accessorKey: "_carats",
        enableColumnFilter: true,
        filterFn: customStringFilterFn,
        className: "text-end",
        minWidth: "110px",
        cell: ({ getValue }) => <div className="text-end fw-medium">{getValue()}</div>
      },
      {
        header: t("Amount"),
        id: "Amount",
        accessorKey: "_amount",
        enableColumnFilter: true,
        filterFn: customStringFilterFn,
        className: "text-end",
        minWidth: "125px",
        cell: ({ getValue }) => <div className="text-end fw-medium">{getValue()}</div>
      },
      {
        header: t("Symbol"),
        id: "Symbol",
        accessorKey: "_symbol",
        enableColumnFilter: true,
        filterFn: customStringFilterFn,
        className: "text-center",
        minWidth: "95px",
        cell: ({ getValue }) => <div className="text-center">{getValue()}</div>
      },
      {
        header: masterAmtHeader,
        id: "MasterCurrencyAmount",
        accessorKey: "_masterAmt",
        enableColumnFilter: true,
        filterFn: customStringFilterFn,
        className: "text-end",
        minWidth: "135px",
        cell: ({ getValue }) => <div className="text-end fw-medium">{getValue()}</div>
      },
      {
        header: stockAmtHeader,
        id: "StockCurrencyAmount",
        accessorKey: "_stockAmt",
        enableColumnFilter: true,
        filterFn: customStringFilterFn,
        className: "text-end",
        minWidth: "135px",
        cell: ({ getValue }) => <div className="text-end fw-medium">{getValue()}</div>
      },
      {
        header: t("DueDate"),
        id: "DueDate",
        accessorKey: "_dueDate",
        enableColumnFilter: true,
        filterFn: customStringFilterFn,
        className: "text-center",
        minWidth: "110px",
        cell: ({ getValue }) => <div className="text-center">{getValue()}</div>
      },
      {
        header: t("Payment Status"),
        id: "Status",
        accessorKey: "_status",
        enableColumnFilter: true,
        filterFn: customStringFilterFn,
        className: "text-center",
        minWidth: "140px",
        cell: ({ row }) => statusBadge(row.original._status, row.original._per)
      }
    ],
    [t, masterAmtHeader, stockAmtHeader, navigate]
  );

  document.title = `${t("Purchase List")} | DiaJewSoft`;

  return (
    <React.Fragment>
      <div className="page-content">
        <Container fluid>
          <BreadCrumb title={t("Purchase List")} pageTitle={t("Purchases")} />

          <Card className="shadow-sm border-0 rounded-3 mb-3">
            <CardBody className="d-flex flex-column flex-sm-row align-items-start align-items-sm-center justify-content-between gap-3 p-3">
              <h5 className="mb-0 fw-bold text-primary d-flex align-items-center gap-2 text-nowrap" style={{ fontSize: "clamp(16px, 3vw, 18px)" }}>
                <i className="ri-shopping-bag-3-line fs-20 flex-shrink-0" />
                <span>{t("Purchase List")}</span>
              </h5>
              <div className="d-flex gap-2 flex-wrap align-items-center w-100 w-sm-auto justify-content-start justify-content-sm-end">
                <Button color="soft-success" size="sm" className="btn-sm flex-fill flex-sm-grow-0 text-nowrap" onClick={handleExport}>
                  <i className="ri-file-excel-2-line me-1" />
                  {t("Excel")}
                </Button>
                <Link to="/mix-purchase/Add-MixPurchase" className="btn btn-primary btn-sm flex-fill flex-sm-grow-0 text-nowrap text-center">
                  <i className="ri-add-line me-1" />
                  {t("Create Invoice")}
                </Link>
              </div>
            </CardBody>
          </Card>

          <Card className="shadow-sm border-0 rounded-3">
            <CardBody className="p-2 p-sm-3">
              {loading ? (
                <div className="text-center text-muted py-5">{t("Loading...")}</div>
              ) : (
                <TableContainer
                  columns={columns}
                  data={tableRows}
                  isGlobalFilter
                  isPagination
                  customPageSize={100}
                  customPageSizes={[100, 250, 500, 1000]}
                  SearchPlaceholder={t("Search...")}
                  divClass="table-responsive mb-0"
                  tableClass="table table-bordered table-hover table-sm align-middle mb-0"
                  theadClass="table-light"
                />
              )}
            </CardBody>
          </Card>
        </Container>

        <Modal isOpen={deleteModal} toggle={() => setDeleteModal(false)} centered>
          <div className="modal-header justify-content-between align-items-center py-3 px-4" style={{ backgroundColor: "rgb(238, 94, 70)", borderBottom: "none" }}>
            <h5 className="modal-title m-0 fw-medium" style={{ color: "#212529" }}>{t("Confirm Delete")}</h5>
            <button type="button" className="btn-close" onClick={() => setDeleteModal(false)} aria-label="Close"></button>
          </div>
          <ModalBody className="py-4">
            <div className="text-center">
              <lord-icon
                src="https://cdn.lordicon.com/gsqxdxog.json"
                trigger="loop"
                colors="primary:#f7b84b,secondary:#f06548"
                style={{ width: "100px", height: "100px" }}
              ></lord-icon>
              <div className="mt-4 pt-2 mx-4 mx-sm-5">
                <h3 className="fw-bold mb-3" style={{ color: "#495057" }}>{t("Are You Sure ??")}</h3>
                <p className="text-muted mb-4 fs-16 lh-base">
                  {t("Selected record will be Removed !!")}
                  <br />
                  <strong>{t("Invoice No")} :</strong> {deleteTarget?.inv}
                </p>
              </div>
            </div>
            <div className="d-flex gap-3 justify-content-center mt-4 mb-2">
              <button
                type="button"
                className="btn text-white px-4 py-2 fw-medium"
                style={{ backgroundColor: "#405189", borderColor: "#405189", minWidth: "130px" }}
                onClick={confirmDelete}
              >
                {t("Yes, remove it")}
              </button>
              <button
                type="button"
                className="btn text-white px-4 py-2 fw-medium"
                style={{ backgroundColor: "rgb(238, 94, 70)", borderColor: "rgb(238, 94, 70)", minWidth: "130px" }}
                onClick={() => setDeleteModal(false)}
              >
                {t("Cancel")}
              </button>
            </div>
          </ModalBody>
        </Modal>

        <ToastContainer autoClose={2000} />
      </div>
    </React.Fragment>
  );
};

export default MixPurchaseList;
