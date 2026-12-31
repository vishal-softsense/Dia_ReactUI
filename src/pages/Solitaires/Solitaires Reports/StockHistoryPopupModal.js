import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Modal, ModalBody, ModalHeader, Spinner, Table } from "reactstrap";
import { toast } from "react-toastify";

import { exportToExcel } from "../../../helpers/excel_helper";
import {
  getSolitaireStockHistoryReport,
  getParcelStockHistoryReport,
  getSolitaireStockSearchHistory,
  getJewelleryStockHistoryReport,
  getSolitaireItemMasters
} from "../../../helpers/fakebackend_helper";
import { useSettingReportDates } from "../../../Components/Hooks/useSettingReportDates";
import { formatCarat } from "../../../helpers/caratFormatDefaults";
import { useCaratFormat } from "../../../Components/Hooks/useCaratFormat";

const formatDateToDMY = (dateVal) => {
  if (!dateVal) return "";
  const s = String(dateVal).split("T")[0].split(" ")[0].trim();
  const parts = s.split("-");
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      return `${parts[2].padStart(2, "0")}-${parts[1].padStart(2, "0")}-${parts[0]}`;
    }
    return s;
  }
  const slashParts = s.split("/");
  if (slashParts.length === 3) {
    if (slashParts[2].length === 4) {
      return `${slashParts[0].padStart(2, "0")}-${slashParts[1].padStart(2, "0")}-${slashParts[2]}`;
    }
  }
  return s;
};

const fmtFixed = (value, decimals = 2) => {
  if (value === null || value === undefined || value === "") return "";
  const num = Number(value);
  if (Number.isNaN(num)) return "";
  return num.toFixed(decimals);
};

const findRowKeyInsensitive = (row, key) => {
  if (!row || typeof row !== "object") return null;
  const target = String(key).toLowerCase();
  return Object.keys(row).find((k) => k.toLowerCase() === target) || null;
};

const getRowVal = (row, ...keys) => {
  if (!row) return "";
  for (const key of keys) {
    const val = row[key];
    if (val !== undefined && val !== null && val !== "") return val;
    const matchedKey = findRowKeyInsensitive(row, key);
    if (matchedKey) {
      const mVal = row[matchedKey];
      if (mVal !== undefined && mVal !== null && mVal !== "") return mVal;
    }
  }
  return "";
};

const hasRowField = (rows, key) =>
  Array.isArray(rows) && rows.some((r) => Boolean(findRowKeyInsensitive(r, key)));

const getInvNoVal = (row, trnType) => {
  if (trnType === "OpStk" || trnType === "JewTrn") return "";
  const val = getRowVal(row, "invNo", "invno", "Invno", "InvNo", "docNo", "DocNo");
  return val === "-" ? "" : val;
};

const getNumVal = (row, ...keys) => {
  for (const key of keys) {
    const val = row?.[key];
    if (val !== undefined && val !== null && val !== "") {
      const num = Number(val);
      if (!Number.isNaN(num)) return num;
    }
  }
  return 0;
};

const resolveTransactionUrl = (trnType, invcode) => {
  if (!trnType || invcode === null || invcode === undefined || invcode === "") return "";
  const lower = String(trnType).trim().toLowerCase();
  const id = encodeURIComponent(invcode);

  switch (lower) {
    case "pur":
      return `/purchase/edit-purchase?Id=${id}&Mode=view`;
    case "sale":
      return `/sale/edit-sale?Id=${id}&Mode=view`;
    case "memoin":
      return `/consignment/edit-consignment?Id=${id}&Mode=view`;
    case "memoout":
      return `/memo/edit-memo?Id=${id}&Mode=view`;
    case "purrtn":
      return `/purchasereturn/edit-purchasereturn?Id=${id}&Mode=view`;
    case "salertn":
      return `/salereturn/edit-salereturn?Id=${id}&Mode=view`;
    case "ppur":
      return `/purchaseparcel/edit-purchaseparcel?Id=${id}&Mode=view`;
    case "psale":
      return `/saleParcel/edit-saleParcel?Id=${id}&Mode=view`;
    case "pmemoin":
      return `/ConsignmentParcel/edit-ConsignmentParcel?Id=${id}&Mode=view`;
    case "pmemoout":
      return `/memoparcel/edit-memoparcel?Id=${id}&Mode=view`;
    case "psalertn":
      return `/SaleReturnPartial/edit-salereturnParcel?Id=${id}&Mode=view`;
    case "ppurrtn":
      return `/PurchaseParcelReturn/edit-ppurchasertnview?Id=${id}&Mode=view`;
    case "cpur":
      return `/mix-purchase/edit-mixpur?Id=${id}&Mode=view`;
    case "csale":
      return `/mix/edit-mixdata?Id=${id}&Mode=view`;
    case "cpurrtn":
      return `/MixPurchaseReturn/edit-mixpurchasertndata?Id=${id}&Mode=view`;
    case "csalertn":
      return `/MixSaleReturn/edit-mixsalereturnParcel?Id=${id}&Mode=view`;
    case "cmemoout":
      return `/mix-memo/edit-mixmemo?Id=${id}&Mode=view`;
    case "cmemoin":
      return `/MixConsignment/edit-MixConsignment?Id=${id}&Mode=view`;
    case "pjew":
      return `/jewpurchase/edit-jew-purchase?Id=${id}&Mode=view`;
    case "sjew":
      return `/jewsale/edit-jew-sale?Id=${id}&Mode=view`;
    case "jmemoin":
      return `/JewConsignmentIn/edit-Con?Id=${id}&Mode=view`;
    case "jmemoout":
      return `/jewMemo/edit-jew-Memo?Id=${id}&Mode=view`;
    case "partyhold":
    case "partyholdrtn":
      return `/PartyHold/edit-PartyHold?Id=${id}&Mode=view`;
    case "jewtrn":
      return `/master/edit-Mounting-stock?ID=${id}&Mode=view`;
    default:
      return "";
  }
};

const getParticulars = (row) => {
  const value = getRowVal(
    row,
    "relatedRemark",
    "RelatedRemark",
    "perticulors",
    "Perticulors",
    "particulars",
    "Particulars",
    "partyName",
    "PartyName",
    "accName",
    "AccName"
  );
  if (value) return value;
  const trnType = getRowVal(row, "trntype", "Trntype", "trnType", "TrnType");
  return trnType === "OpStk" ? "Opening Stock" : "";
};

const StockHistoryPopupModal = ({ isOpen, toggle, stockId, isParcel = false, stockType = "" }) => {
  const { t } = useTranslation();
  const { caratFormat } = useCaratFormat(isParcel ? "parcel" : "solitaire");
  const { getDates } = useSettingReportDates();
  const [rows, setRows] = useState([]);
  const [historySource, setHistorySource] = useState("");
  const [loading, setLoading] = useState(false);
  const [historyFromDate, setHistoryFromDate] = useState("");

  useEffect(() => {
    if (!isOpen || !stockId) {
      setRows([]);
      setHistorySource("");
      setHistoryFromDate("");
      return;
    }

    let cancelled = false;

    const loadHistory = async () => {
      setLoading(true);
      setRows([]);
      setHistorySource("");

      try {
        const { fromDate, toDate } = await getDates();
        if (!cancelled) {
          setHistoryFromDate(formatDateToDMY(fromDate));
        }

        const solPayload = {
          FromDate: fromDate,
          ToDate: toDate,
          LotNo: String(stockId).trim(),
          SelectedTypes: ["ALL"],
          SalpurAvg: true
        };

        const parcelPayload = {
          FromDate: fromDate,
          ToDate: toDate,
          LotNo: String(stockId).trim(),
          SelectedTypes: ["ALL"],
          selectedTypes: ["ALL"],
          selectedTypesTrn: ["ALL"],
          SalpurAvg: false,
          COGS: true,
          RadioValue: "COGS",
          StkEff: true
        };

        const searchPayload = {
          FromDate: fromDate,
          ToDate: toDate,
          LotNo: String(stockId).trim(),
          SelectedTypes: ["ALL"],
          StkEff: true
        };

        // SP_JewStockRegisterReport's COGS branch queries ViewStockRegisterReport (Parcel) instead of ViewJewStockRegisterReport,
        // so Jewellery history must use sale-pur-avg-price (matching JewelleryStockHistoryReport).
        const jewPayload = {
          FromDate: fromDate,
          ToDate: toDate,
          Shape: [],
          Color: [],
          Clarity: [],
          Size: [],
          LotNo: String(stockId).trim(),
          selectedTypes: ["ALL"],
          selectedTypesTrn: ["ALL"],
          SalpurAvg: true,
          RadioValue: "sale-pur-avg-price",
          StkEff: true
        };

        const isJewelleryType = String(stockType || "").trim().toLowerCase() === "jewellery";
        const attempts = isJewelleryType
          ? [
              { source: "jewellery", run: () => getJewelleryStockHistoryReport(jewPayload) },
              { source: "parcel", run: () => getParcelStockHistoryReport(parcelPayload) },
              { source: "solitaire", run: () => getSolitaireStockHistoryReport(solPayload) },
              { source: "solitaire", run: () => getSolitaireStockSearchHistory(searchPayload) }
            ]
          : isParcel
            ? [
                { source: "parcel", run: () => getParcelStockHistoryReport(parcelPayload) },
                { source: "solitaire", run: () => getSolitaireStockHistoryReport(solPayload) },
                { source: "solitaire", run: () => getSolitaireStockSearchHistory(searchPayload) },
                { source: "jewellery", run: () => getJewelleryStockHistoryReport(jewPayload) }
              ]
            : [
                { source: "solitaire", run: () => getSolitaireStockHistoryReport(solPayload) },
                { source: "parcel", run: () => getParcelStockHistoryReport(parcelPayload) },
                { source: "solitaire", run: () => getSolitaireStockSearchHistory(searchPayload) },
                { source: "jewellery", run: () => getJewelleryStockHistoryReport(jewPayload) }
              ];

        let data = [];
        let matchedSource = "";
        for (const attempt of attempts) {
          try {
            const res = await attempt.run();
            const raw = res?.Data || res?.data || res?.reportData;
            if (Array.isArray(raw) && raw.length > 0) {
              data = raw;
              matchedSource = attempt.source;
              break;
            }
          } catch (e) {
            // fallback to next history source
          }
        }

        if (cancelled) return;

        if (Array.isArray(data) && data.length > 0) {
          setRows(data);
          setHistorySource(matchedSource);
        } else {
          setRows([]);
          setHistorySource("");
        }
      } catch (err) {
        if (!cancelled) {
          console.error(err);
          toast.error(t("Error loading stock history."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadHistory();

    return () => {
      cancelled = true;
    };
  }, [isOpen, stockId, isParcel, stockType, t, getDates]);

  const showInvNo = useMemo(() => {
    if (historySource === "parcel" || historySource === "jewellery" || historySource === "solitaire") return true;
    return hasRowField(rows, "invno");
  }, [historySource, rows]);

  const showCOGS = useMemo(() => {
    if (historySource === "parcel") return true;
    return rows.some((r) => Number(r?.cogs ?? r?.COGS ?? 0) !== 0);
  }, [historySource, rows]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, item) => {
        acc.stockIn += getNumVal(item, "inCts", "InCts", "stockIn", "StockIn");
        acc.stockInPrice += getNumVal(item, "inRate", "InRate", "stockInPrice", "StockInPrice");
        acc.stockInAmount += getNumVal(item, "inAmount", "InAmount", "stockInAmount", "StockInAmount");
        acc.stockOut += getNumVal(item, "outCts", "OutCts", "stockOut", "StockOut");
        acc.stockOutPrice += getNumVal(item, "outRate", "OutRate", "stockOutPrice", "StockOutPrice");
        acc.stockOutAmount += getNumVal(item, "outAmount", "OutAmount", "stockOutAmount", "StockOutAmount");
        acc.cogs += getNumVal(item, "cogs", "COGS");
        return acc;
      },
      { stockIn: 0, stockInPrice: 0, stockInAmount: 0, stockOut: 0, stockOutPrice: 0, stockOutAmount: 0, cogs: 0 }
    );
  }, [rows]);

  const handleExcel = async () => {
    if (!rows.length) {
      toast.warning(t("No data available to export."));
      return;
    }

    const columns = [
      "Trn Date",
      "Trn Type",
      ...(showInvNo ? ["Inv No"] : []),
      "Particulars",
      "Stock In",
      "Stock In Price",
      "Stock In Amount",
      "Stock Out",
      "Stock Out Price",
      "Stock Out Amount",
      ...(showCOGS ? ["COGS"] : []),
      "Balance Stock",
      "Balance Price",
      "Balance Amount"
    ];

    const emptyTrailing = (count) => Array(Math.max(0, count)).fill("");
    const excelRows = [[`Stock ID: ${stockId}`, ...emptyTrailing(columns.length - 1)]];

    rows.forEach((item) => {
      const trnType = getRowVal(item, "trntype", "Trntype", "trnType", "TrnType");
      let trnDate = getRowVal(item, "trnDate", "TrnDate", "trndate", "Trndate");
      trnDate =
        trnType === "OpStk" && (!trnDate || trnDate.startsWith("01-01-1900") || trnDate.startsWith("1900"))
          ? historyFromDate
          : formatDateToDMY(trnDate);

      const invNo = getInvNoVal(item, trnType);

      const stockIn = getNumVal(item, "inCts", "InCts", "stockIn", "StockIn");
      const stockInPrice = getNumVal(item, "inRate", "InRate", "stockInPrice", "StockInPrice");
      const stockInAmount = getNumVal(item, "inAmount", "InAmount", "stockInAmount", "StockInAmount");

      const stockOut = getNumVal(item, "outCts", "OutCts", "stockOut", "StockOut");
      const stockOutPrice = getNumVal(item, "outRate", "OutRate", "stockOutPrice", "StockOutPrice");
      const stockOutAmount = getNumVal(item, "outAmount", "OutAmount", "stockOutAmount", "StockOutAmount");
      const cogs = getNumVal(item, "cogs", "COGS");

      const balanceStock = getNumVal(item, "balCts", "BalCts", "balanceStock", "BalanceStock");
      const balancePrice = getNumVal(item, "balRate", "BalRate", "balancePrice", "BalancePrice");
      const balanceAmount = getNumVal(item, "balAmount", "BalAmount", "balanceAmount", "BalanceAmount");

      excelRows.push([
        trnDate,
        trnType,
        ...(showInvNo ? [invNo] : []),
        getParticulars(item),
        formatCarat(stockIn, caratFormat),
        fmtFixed(stockInPrice, 2),
        fmtFixed(stockInAmount, 2),
        formatCarat(stockOut, caratFormat),
        fmtFixed(stockOutPrice, 2),
        fmtFixed(stockOutAmount, 2),
        ...(showCOGS ? [fmtFixed(cogs, 2)] : []),
        formatCarat(balanceStock, caratFormat),
        fmtFixed(balancePrice, 2),
        fmtFixed(balanceAmount, 2)
      ]);
    });

    const buildSummaryRow = (label) => [
      label,
      "",
      ...(showInvNo ? [""] : []),
      "",
      formatCarat(totals.stockIn, caratFormat),
      totals.stockInPrice.toFixed(2),
      totals.stockInAmount.toFixed(2),
      formatCarat(totals.stockOut, caratFormat),
      totals.stockOutPrice.toFixed(2),
      totals.stockOutAmount.toFixed(2),
      ...(showCOGS ? [totals.cogs.toFixed(2)] : []),
      "",
      "",
      ""
    ];

    excelRows.push(buildSummaryRow("Total:"));
    excelRows.push(buildSummaryRow("Grand Total:"));

    await exportToExcel(columns, excelRows, `StockHistory_${stockId}`, "Stock-History");
  };

  const labelColSpan = showInvNo ? 3 : 2;
  const canOpenItemMaster =
    !isParcel && String(stockType || "").trim().toLowerCase() !== "jewellery" && historySource === "solitaire";

  const handleOpenItemMaster = async () => {
    if (!canOpenItemMaster || !stockId) return;
    const directItemCode = rows
      .map((r) => getRowVal(r, "itemCode", "ItemCode", "itemcode", "Itemcode"))
      .find((v) => v !== "" && Number(v) > 0);
    if (directItemCode) {
      window.open(`/masters/edit-solitaire-item-master?id=${encodeURIComponent(directItemCode)}`, "_blank");
      return;
    }
    try {
      const res = await getSolitaireItemMasters(stockId);
      const list = res?.data || res?.Data || [];
      const exact = Array.isArray(list)
        ? list.find((x) => String(x?.lotNo ?? x?.LotNo ?? "").trim().toLowerCase() === String(stockId).trim().toLowerCase()) || list[0]
        : null;
      const foundId = exact?.itemCode ?? exact?.ItemCode ?? exact?.id ?? exact?.ID;
      if (foundId) {
        window.open(`/masters/edit-solitaire-item-master?id=${encodeURIComponent(foundId)}`, "_blank");
      } else {
        toast.warning(t("Item master record not found for this Lot No."));
      }
    } catch {
      toast.error(t("Failed to open item master."));
    }
  };

  return (
    <Modal isOpen={isOpen} toggle={toggle} centered size="xl" backdrop="static" style={{ maxWidth: "1320px", width: "95%" }}>
      <ModalHeader toggle={toggle} className="border-bottom">
        <div className="d-flex align-items-center justify-content-between w-100 pe-4">
          <span className="fw-semibold">{t("Stock History")}</span>
          <span className="fw-bold text-primary mx-3">
            {t("Stock ID")}:{" "}
            {canOpenItemMaster ? (
              <span
                className="text-decoration-underline"
                style={{ cursor: "pointer" }}
                onClick={handleOpenItemMaster}
              >
                {stockId}
              </span>
            ) : (
              stockId
            )}
          </span>
          <Button
            color="success"
            size="sm"
            className="d-flex align-items-center gap-1"
            onClick={handleExcel}
            disabled={loading || !rows.length}
          >
            <i className="ri-file-excel-2-line" />
            {t("Excel")}
          </Button>
        </div>
      </ModalHeader>
      <ModalBody className="p-3">
        {loading ? (
          <div className="text-center py-5">
            <Spinner color="primary" />
            <p className="text-muted mt-2 mb-0">{t("Loading history...")}</p>
          </div>
        ) : rows.length === 0 ? (
          <div className="text-center py-5 text-muted">{t("No history found.")}</div>
        ) : (
          <div className="table-responsive">
            <Table bordered hover size="sm" className="align-middle mb-0" style={{ fontSize: "12px" }}>
              <thead className="table-light">
                <tr>
                  <th className="text-start" style={{ padding: "6px 8px" }}>Trn Date</th>
                  <th className="text-start" style={{ padding: "6px 8px" }}>Trn Type</th>
                  {showInvNo && <th className="text-start" style={{ padding: "6px 8px" }}>Inv No</th>}
                  <th className="text-start" style={{ padding: "6px 8px" }}>Particulars</th>
                  <th className="text-start" style={{ padding: "6px 8px" }}>Stock In</th>
                  <th className="text-start" style={{ padding: "6px 8px" }}>Stock In Price</th>
                  <th className="text-start" style={{ padding: "6px 8px" }}>Stock In Amount</th>
                  <th className="text-start" style={{ padding: "6px 8px" }}>Stock Out</th>
                  <th className="text-start" style={{ padding: "6px 8px" }}>Stock Out Price</th>
                  <th className="text-start" style={{ padding: "6px 8px" }}>Stock Out Amount</th>
                  {showCOGS && <th className="text-start" style={{ padding: "6px 8px" }}>COGS</th>}
                  <th className="text-start" style={{ padding: "6px 8px" }}>Balance Stock</th>
                  <th className="text-start" style={{ padding: "6px 8px" }}>Balance Price</th>
                  <th className="text-start" style={{ padding: "6px 8px" }}>Balance Amount</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((item, idx) => {
                  const trnType = getRowVal(item, "trntype", "Trntype", "trnType", "TrnType");
                  let trnDate = getRowVal(item, "trnDate", "TrnDate", "trndate", "Trndate");
                  trnDate =
                    trnType === "OpStk" && (!trnDate || trnDate.startsWith("01-01-1900") || trnDate.startsWith("1900"))
                      ? historyFromDate
                      : formatDateToDMY(trnDate);

                  const invNo = getInvNoVal(item, trnType);
                  const invcode = getRowVal(item, "invcode", "Invcode", "invCode", "InvCode");
                  const trnUrl = trnType !== "OpStk" ? resolveTransactionUrl(trnType, invcode) : "";
                  const isClickable = Boolean(trnUrl);

                  const stockIn = getNumVal(item, "inCts", "InCts", "stockIn", "StockIn");
                  const stockInPrice = getNumVal(item, "inRate", "InRate", "stockInPrice", "StockInPrice");
                  const stockInAmount = getNumVal(item, "inAmount", "InAmount", "stockInAmount", "StockInAmount");

                  const stockOut = getNumVal(item, "outCts", "OutCts", "stockOut", "StockOut");
                  const stockOutPrice = getNumVal(item, "outRate", "OutRate", "stockOutPrice", "StockOutPrice");
                  const stockOutAmount = getNumVal(item, "outAmount", "OutAmount", "stockOutAmount", "StockOutAmount");
                  const cogs = getNumVal(item, "cogs", "COGS");

                  const balanceStock = getNumVal(item, "balCts", "BalCts", "balanceStock", "BalanceStock");
                  const balancePrice = getNumVal(item, "balRate", "BalRate", "balancePrice", "BalancePrice");
                  const balanceAmount = getNumVal(item, "balAmount", "BalAmount", "balanceAmount", "BalanceAmount");

                  return (
                    <tr key={idx}>
                      <td className="text-nowrap" style={{ textAlign: "right" }}>{trnDate}</td>
                      <td
                        className="text-nowrap"
                        style={{
                          textAlign: "right",
                          cursor: isClickable ? "pointer" : "default",
                          textDecoration: isClickable ? "underline" : "none",
                          color: isClickable ? "#007bff" : "inherit"
                        }}
                        onClick={() => {
                          if (isClickable) window.open(trnUrl, "_blank");
                        }}
                      >
                        {trnType}
                      </td>
                      {showInvNo && <td className="text-center text-nowrap">{invNo}</td>}
                      <td className="text-center">{getParticulars(item)}</td>
                      <td className="text-end text-nowrap">{formatCarat(stockIn, caratFormat)}</td>
                      <td className="text-end text-nowrap">{fmtFixed(stockInPrice, 2)}</td>
                      <td className="text-end text-nowrap">{fmtFixed(stockInAmount, 2)}</td>
                      <td className="text-end text-nowrap">{formatCarat(stockOut, caratFormat)}</td>
                      <td className="text-end text-nowrap">{fmtFixed(stockOutPrice, 2)}</td>
                      <td className="text-end text-nowrap">{fmtFixed(stockOutAmount, 2)}</td>
                      {showCOGS && <td className="text-end text-nowrap">{fmtFixed(cogs, 2)}</td>}
                      <td className="text-end text-nowrap">{formatCarat(balanceStock, caratFormat)}</td>
                      <td className="text-end text-nowrap">{fmtFixed(balancePrice, 2)}</td>
                      <td className="text-end text-nowrap">{fmtFixed(balanceAmount, 2)}</td>
                    </tr>
                  );
                })}
                <tr className="fw-bold table-light border-top">
                  <td colSpan={labelColSpan} className="text-start ps-3">{`${t("Total")}:`}</td>
                  <td />
                  <td className="text-end text-nowrap">{formatCarat(totals.stockIn, caratFormat)}</td>
                  <td className="text-end text-nowrap">{totals.stockInPrice.toFixed(2)}</td>
                  <td className="text-end text-nowrap">{totals.stockInAmount.toFixed(2)}</td>
                  <td className="text-end text-nowrap">{formatCarat(totals.stockOut, caratFormat)}</td>
                  <td className="text-end text-nowrap">{totals.stockOutPrice.toFixed(2)}</td>
                  <td className="text-end text-nowrap">{totals.stockOutAmount.toFixed(2)}</td>
                  {showCOGS && <td className="text-end text-nowrap">{totals.cogs.toFixed(2)}</td>}
                  <td colSpan={3} />
                </tr>
                <tr className="fw-bold table-light border-top">
                  <td colSpan={labelColSpan} className="text-start ps-3">{`${t("Grand Total")}:`}</td>
                  <td />
                  <td className="text-end text-nowrap">{formatCarat(totals.stockIn, caratFormat)}</td>
                  <td className="text-end text-nowrap">{totals.stockInPrice.toFixed(2)}</td>
                  <td className="text-end text-nowrap">{totals.stockInAmount.toFixed(2)}</td>
                  <td className="text-end text-nowrap">{formatCarat(totals.stockOut, caratFormat)}</td>
                  <td className="text-end text-nowrap">{totals.stockOutPrice.toFixed(2)}</td>
                  <td className="text-end text-nowrap">{totals.stockOutAmount.toFixed(2)}</td>
                  {showCOGS && <td className="text-end text-nowrap">{totals.cogs.toFixed(2)}</td>}
                  <td colSpan={3} />
                </tr>
              </tbody>
            </Table>
            <div className="text-muted small mt-2">
              {t("Showing")} 1 {t("to")} {rows.length} {t("of")} {rows.length} {t("entries")}
            </div>
          </div>
        )}
      </ModalBody>
    </Modal>
  );
};

export default StockHistoryPopupModal;
