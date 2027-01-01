import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button, Card, CardBody, CardHeader, Col, Container, Row } from "reactstrap";
import { toast, ToastContainer } from "react-toastify";

import BreadCrumb from "../../../../Components/Common/BreadCrumb";
import TableContainer from "../../../../Components/Common/TableContainer";
import DeleteModal from "../../../../Components/Common/DeleteModal";
import { exportToExcel } from "../../../../helpers/excel_helper";
import {
  deleteJewelleryQuotation,
  getJewelleryQuotationList
} from "../../../../helpers/fakebackend_helper";
import useCompanyCurrencySymbols from "../../../../Components/Hooks/useCompanyCurrencySymbols";
import useCaratFormat from "../../../../Components/Hooks/useCaratFormat";

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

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

const fmtDate = (value) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const dd = String(d.getDate()).padStart(2, "0");
  return `${dd} ${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`;
};

const fmtNum = (value, decimals = 2) => {
  const n = Number(value);
  return Number.isNaN(n) ? (0).toFixed(decimals) : n.toFixed(decimals);
};

const stripHtml = (value) => {
  if (value == null || value === "") return "";
  let text = String(value).trim();
  if (!text.includes("<")) return text;
  const open = text.indexOf(">");
  const close = text.lastIndexOf("<");
  if (open >= 0 && close > open) text = text.substring(open + 1, close);
  return text.replace(/<[^>]+>/g, "").trim();
};

const JewQuotationList = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [rows, setRows] = useState([]);
  const [filteredRows, setFilteredRows] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deleteModal, setDeleteModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const { masterSymbol, stockSymbol } = useCompanyCurrencySymbols();
  const { formatCarat } = useCaratFormat();

  const masterAmtHeader = masterSymbol ? `${masterSymbol} Amt` : t("Master Amt");
  const stockAmtHeader = stockSymbol ? `${stockSymbol} Amt` : t("Stock Amt");

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getJewelleryQuotationList();
      if (res?.success || res?.Success) {
        const list = res.Data || res.data || [];
        setRows(Array.isArray(list) ? list : []);
      } else {
        toast.error(res?.Data || res?.data || t("Failed to load jewellery quotation list."));
      }
    } catch (err) {
      console.error(err);
      toast.error(t("Failed to load jewellery quotation list."));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (location.state?.successMessage) {
      toast.success(location.state.successMessage);
      window.history.replaceState({}, document.title);
    }
    fetchList();
  }, [location.state, fetchList]);

  const tableRows = useMemo(
    () =>
      (rows || []).map((row) => {
        const code = getVal(row, "code", "Code");
        const invNo = stripHtml(getVal(row, "Inv", "InvNo"));
        return {
          ...row,
          _code: code,
          _invNo: invNo,
          _billNo: getVal(row, "BillNo") || "",
          _dateText: fmtDate(getVal(row, "Date", "Trndate")),
          _printDateText: fmtDate(getVal(row, "RoundDate")),
          _party: getVal(row, "Party") || "",
          _invType: getVal(row, "InvType") || "",
          _subType: getVal(row, "Subtype", "SubType") || "",
          _category: getVal(row, "Category") || "",
          _carats: Number(getVal(row, "Carats") || 0),
          _amount: Number(getVal(row, "Amount") || 0),
          _symbol: getVal(row, "Symbol") || "",
          _masterAmt: Number(getVal(row, "MasterCurrencyAmount") || 0),
          _stockAmt: Number(getVal(row, "StockCurrencyAmount") || 0)
        };
      }),
    [rows]
  );

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      const res = await deleteJewelleryQuotation(deleteTarget._code);
      if (res?.success || res?.Success) {
        toast.success(res?.Data || res?.data || t("Record Deleted."));
        fetchList();
      } else {
        toast.error(res?.Data || res?.data || t("Failed to delete record."));
      }
    } catch (err) {
      console.error(err);
      toast.error(t("Failed to delete record."));
    } finally {
      setDeleteModal(false);
      setDeleteTarget(null);
    }
  };

  const handleExportExcel = async () => {
    const exportSource = Array.isArray(filteredRows) ? filteredRows : tableRows;
    if (exportSource.length === 0) {
      toast.warning(t("No data available to export"));
      return;
    }
    const headers = [
      "Invoice",
      "BillNo",
      "Date",
      "Print Date",
      "Party",
      "Type",
      "SubType",
      "Category",
      "Pcs / Carats",
      "Amount",
      "Currency",
      masterAmtHeader,
      stockAmtHeader
    ];
    const data = exportSource.map((r) => [
      r._invNo,
      r._billNo,
      r._dateText,
      r._printDateText,
      r._party,
      r._invType,
      r._subType,
      r._category,
      formatCarat(r._carats),
      fmtNum(r._amount),
      r._symbol,
      fmtNum(r._masterAmt),
      fmtNum(r._stockAmt)
    ]);

    const res = await exportToExcel(headers, data, "JewelleryQuotationList", "JewelleryQuotationList");
    if (!res.success) toast.error(t("Failed to generate Excel file."));
  };

  const columns = useMemo(
    () => [
      {
        header: t("Action"),
        id: "action",
        enableColumnFilter: false,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="d-flex gap-1">
              <button
                type="button"
                className="btn btn-soft-primary btn-sm border-0 d-inline-flex align-items-center justify-content-center"
                style={{ width: 30, height: 30, padding: 0 }}
                onClick={() => navigate(`/jewquat/edit-jew-quat?Id=${item._code}`)}
                title={t("Edit")}
              >
                <i className="ri-pencil-fill" />
              </button>
              <button
                type="button"
                className="btn btn-soft-info btn-sm border-0 d-inline-flex align-items-center justify-content-center"
                style={{ width: 30, height: 30, padding: 0 }}
                onClick={() => navigate(`/jewquat/JewQuatprintinv?InvNo=${encodeURIComponent(item._invNo)}`)}
                title={t("Print")}
              >
                <i className="ri-printer-line" />
              </button>
              <button
                type="button"
                className="btn btn-soft-danger btn-sm border-0 d-inline-flex align-items-center justify-content-center"
                style={{ width: 30, height: 30, padding: 0 }}
                onClick={() => {
                  setDeleteTarget(item);
                  setDeleteModal(true);
                }}
                title={t("Delete")}
              >
                <i className="ri-delete-bin-fill" />
              </button>
            </div>
          );
        }
      },
      {
        header: t("Invoice"),
        accessorKey: "_invNo",
        enableColumnFilter: true,
        cell: ({ row }) => (
          <Link
            to={`/jewquat/edit-jew-quat?Id=${row.original._code}&Mode=view`}
            className="fw-semibold text-primary"
          >
            {row.original._invNo}
          </Link>
        )
      },
      { header: t("BillNo"), accessorKey: "_billNo", enableColumnFilter: true },
      { header: t("Date"), accessorKey: "_dateText", enableColumnFilter: true },
      { header: t("Print Date"), accessorKey: "_printDateText", enableColumnFilter: true },
      { header: t("Party"), accessorKey: "_party", enableColumnFilter: true },
      { header: t("Type"), accessorKey: "_invType", enableColumnFilter: true },
      { header: t("SubType"), accessorKey: "_subType", enableColumnFilter: true },
      { header: t("Category"), accessorKey: "_category", enableColumnFilter: true },
      {
        header: t("Pcs"),
        accessorKey: "_carats",
        enableColumnFilter: true,
        cell: ({ getValue }) => <span className="d-block text-end">{formatCarat(getValue())}</span>
      },
      {
        header: t("Amount"),
        accessorKey: "_amount",
        enableColumnFilter: true,
        cell: ({ getValue }) => <span className="d-block text-end">{fmtNum(getValue())}</span>
      },
      { header: t("Currency"), accessorKey: "_symbol", enableColumnFilter: true },
      {
        header: masterAmtHeader,
        accessorKey: "_masterAmt",
        enableColumnFilter: true,
        cell: ({ getValue }) => <span className="d-block text-end">{fmtNum(getValue())}</span>
      },
      {
        header: stockAmtHeader,
        accessorKey: "_stockAmt",
        enableColumnFilter: true,
        cell: ({ getValue }) => <span className="d-block text-end">{fmtNum(getValue())}</span>
      }
    ],
    [navigate, t, formatCarat, masterAmtHeader, stockAmtHeader]
  );

  document.title = `${t("Jewellery Quotation List")} | DiaJewSoft`;

  return (
    <React.Fragment>
      <div className="page-content">
        <Container fluid>
          <BreadCrumb title={t("Jewellery Quotation List")} pageTitle={t("Jewellery Transaction")} />
          <Row>
            <Col lg={12}>
              <Card className="shadow-lg border-0 rounded-3 overflow-hidden">
                <CardHeader className="bg-transparent border-bottom d-flex align-items-center py-3">
                  <h5 className="card-title mb-0 flex-grow-1 fw-bold text-primary d-flex align-items-center gap-2">
                    <i className="ri-file-list-3-line fs-20 text-primary" />
                    {t("Jewellery Quotation List")}
                  </h5>
                  <div className="d-flex gap-2">
                    <Link
                      to="/jewquat/add-jew-quat"
                      className="btn btn-primary add-btn rounded-3 d-inline-flex align-items-center gap-1"
                    >
                      <i className="ri-add-line align-bottom" /> {t("Create Jewellery Quotation")}
                    </Link>
                    <Button
                      className="btn-soft-success rounded-3"
                      onClick={handleExportExcel}
                      title={t("Export to Excel")}
                      style={{ height: "37.5px", display: "inline-flex", alignItems: "center" }}
                    >
                      <i className="ri-file-excel-2-line fs-18" />
                    </Button>
                  </div>
                </CardHeader>
                <CardBody>
                  {loading ? (
                    <div className="text-center my-4">
                      <div className="spinner-border text-primary" role="status">
                        <span className="visually-hidden">Loading...</span>
                      </div>
                    </div>
                  ) : (
                    <TableContainer
                      columns={columns}
                      data={tableRows}
                      onFilteredRowsChange={setFilteredRows}
                      isGlobalFilter
                      isPagination
                      customPageSize={100}
                      customPageSizes={[100, 250, 500, 1000]}
                      SearchPlaceholder={t("Search quotation...")}
                      divClass="table-responsive table-card mb-0"
                      tableClass="table table-bordered table-hover table-sm align-middle mb-0"
                      theadClass="table-light"
                    />
                  )}
                </CardBody>
              </Card>
            </Col>
          </Row>
        </Container>
      </div>

      <DeleteModal
        show={deleteModal}
        onDeleteClick={handleDeleteConfirm}
        onCloseClick={() => setDeleteModal(false)}
        recordId={deleteTarget ? `Quotation #${deleteTarget._invNo}` : ""}
      />
      <ToastContainer closeButton={false} limit={2} />
    </React.Fragment>
  );
};

export default JewQuotationList;

