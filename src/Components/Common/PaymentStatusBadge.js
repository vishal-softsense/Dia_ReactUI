import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import ReactDOM from "react-dom";
import { useTranslation } from "react-i18next";
import useCompanyCurrencySymbols from "../Hooks/useCompanyCurrencySymbols";

const getField = (obj, ...keys) => {
  if (!obj) return undefined;
  let lowerKeys = null;
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null && obj[key] !== "") return obj[key];
    const camel = key.charAt(0).toLowerCase() + key.slice(1);
    const pascal = key.charAt(0).toUpperCase() + key.slice(1);
    if (obj[camel] !== undefined && obj[camel] !== null && obj[camel] !== "") return obj[camel];
    if (obj[pascal] !== undefined && obj[pascal] !== null && obj[pascal] !== "") return obj[pascal];
    if (!lowerKeys) lowerKeys = Object.keys(obj);
    const target = key.toLowerCase();
    for (const rk of lowerKeys) {
      if (rk.toLowerCase() === target && obj[rk] !== undefined && obj[rk] !== null && obj[rk] !== "") {
        return obj[rk];
      }
    }
  }
  return undefined;
};

const stripHtml = (value) => {
  if (value == null || value === "") return "";
  const raw = String(value).trim();
  if (!raw.includes("<")) return raw;
  return raw.replace(/<[^>]+>/g, "").trim();
};

const fmtMoney = (value) => {
  const n = Number(value);
  const safe = Number.isFinite(n) ? n : 0;
  return safe.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

const fmtDateShort = (val) => {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime()) || d.getFullYear() <= 1900) return "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dd = String(d.getDate()).padStart(2, "0");
  return `${dd} ${months[d.getMonth()]} ${d.getFullYear()}`;
};

const getDueDaysDelta = (val) => {
  if (!val) return null;
  const due = new Date(val);
  if (Number.isNaN(due.getTime()) || due.getFullYear() <= 1900) return null;
  const now = new Date();
  const dueMid = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const nowMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((dueMid.getTime() - nowMid.getTime()) / 86400000);
};

export const resolvePaymentSummary = (row, statusOverride, perOverride) => {
  const rawStatus = statusOverride ?? getField(row, "Status");
  const rawPer = perOverride ?? getField(row, "per");
  let statusUpper = String(rawStatus || "").trim().toUpperCase();

  const totalMaster = Math.max(0, Number(getField(row, "MasterCurrencyAmount")) || 0);
  const stockMaster = Math.max(0, Number(getField(row, "StockCurrencyAmount")) || 0);
  const rawPaid = getField(row, "InvoicePaidAmount");
  const hasPaidField = rawPaid !== undefined && rawPaid !== null && Number.isFinite(Number(rawPaid));
  const paidFromApi = hasPaidField ? Math.max(0, Number(rawPaid)) : null;
  const returnedRaw = Math.max(0, Number(getField(row, "ReturnedAmount")) || 0);
  const returnedCarats = Math.max(0, Number(getField(row, "ReturnedCarats")) || 0);
  const perNum = Math.max(0, Math.min(100, Number(rawPer) || 0));

  let returnedAmt = returnedRaw;
  let netPayable = Math.max(0, totalMaster - returnedAmt);
  let paidAmt = paidFromApi !== null ? paidFromApi : 0;
  let remainingAmt = 0;
  let roundingAdjAmt = 0;
  let refundDueAmt = 0;

  if (statusUpper === "RETURNED") {
    if (returnedAmt <= 0) returnedAmt = totalMaster;
    netPayable = 0;
    remainingAmt = 0;
  } else if (statusUpper === "RETURNED_PAID") {
    if (returnedAmt <= 0) returnedAmt = totalMaster;
    netPayable = 0;
    remainingAmt = 0;
    refundDueAmt = paidAmt > 0 ? paidAmt : totalMaster;
  } else if (statusUpper === "PAID" || statusUpper === "PAID_PARTIALRETURN") {
    if (paidFromApi === null || paidAmt <= 0) {
      paidAmt = netPayable;
    } else if (netPayable > paidAmt && netPayable - paidAmt > 0.005) {
      roundingAdjAmt = netPayable - paidAmt;
    }
    remainingAmt = 0;
  } else {
    if (paidFromApi === null) {
      paidAmt = (netPayable * perNum) / 100;
    }
    remainingAmt = Math.max(0, netPayable - paidAmt);
    if (remainingAmt <= 0.005) remainingAmt = 0;

    // Align with OutstandingReportService (`RemainAmount > 1` in Stock Currency USD):
    // For higher-rate Master Currencies (e.g. THB ~33), SP's flat `<= 5` check misses small FX/rounding gaps.
    const masterPerStock = stockMaster > 0 && totalMaster > 0 ? totalMaster / stockMaster : 1;
    const effectiveTolerance = Math.max(5, masterPerStock * 1.0);
    if (
      (statusUpper === "PARTIALPAID" || statusUpper === "PARTIALPAID_PARTIALRETURN") &&
      paidAmt > 5 &&
      remainingAmt >= 0 &&
      remainingAmt <= effectiveTolerance
    ) {
      statusUpper = statusUpper === "PARTIALPAID_PARTIALRETURN" ? "PAID_PARTIALRETURN" : "PAID";
      if (remainingAmt > 0.005) roundingAdjAmt = remainingAmt;
      remainingAmt = 0;
    }
  }

  const effectivePct =
    statusUpper === "PAID" || statusUpper === "PAID_PARTIALRETURN" || remainingAmt === 0
      ? 100
      : statusUpper === "UNPAID"
        ? 0
        : netPayable > 0
          ? Math.min(99, Math.max(0, Math.floor((paidAmt / netPayable) * 100)))
          : Math.min(99, Math.floor(perNum));

  return {
    statusUpper,
    perDisplay: statusUpper === "PAID" || statusUpper === "PAID_PARTIALRETURN" ? "100" : String(rawPer ?? ""),
    totalMaster,
    returnedAmt,
    returnedCarats,
    netPayable,
    paidAmt,
    remainingAmt,
    roundingAdjAmt,
    refundDueAmt,
    effectivePct
  };
};

/**
 * Displays the Payment Status badge and opens a clean hover popup card
 * with Total, Returned, Paid, Remaining/Pending amounts, progress, and due info.
 */
const PaymentStatusBadge = ({
  row,
  status: statusProp,
  per: perProp,
  currencySymbol = "",
  showPartialReturnStatuses = true
}) => {
  const { t } = useTranslation();
  const { masterSymbol } = useCompanyCurrencySymbols();
  const triggerRef = useRef(null);
  const popupRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: -9999, left: -9999, ready: false });

  const summary = useMemo(() => {
    const resolved = resolvePaymentSummary(row, statusProp, perProp);
    const invNo = stripHtml(getField(row, "Inv") || getField(row, "InvNo"));
    const party = String(getField(row, "Party") || "").trim();
    const dueDateRaw = getField(row, "DueDate");
    const dueDateText = fmtDateShort(dueDateRaw);
    const dueDelta = getDueDaysDelta(dueDateRaw);
    const cur = String(currencySymbol || masterSymbol || "").trim();

    return {
      ...resolved,
      invNo,
      party,
      dueDateText,
      dueDelta,
      cur
    };
  }, [row, statusProp, perProp, currencySymbol, masterSymbol]);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !popupRef.current) return;

    const triggerRect = triggerRef.current.getBoundingClientRect();
    const popRect = popupRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 8;

    // Prefer opening to the left of the badge (since Payment Status is on the right side of grids)
    let left = triggerRect.left - popRect.width - gap;
    let top = triggerRect.top + triggerRect.height / 2 - popRect.height / 2;

    if (left < 8) {
      // Fallback above or below the badge centered horizontally
      left = triggerRect.left + triggerRect.width / 2 - popRect.width / 2;
      if (triggerRect.top - popRect.height - gap >= 8) {
        top = triggerRect.top - popRect.height - gap;
      } else {
        top = triggerRect.bottom + gap;
      }
    }

    left = Math.max(8, Math.min(left, vw - popRect.width - 8));
    top = Math.max(8, Math.min(top, vh - popRect.height - 8));

    setPos({ top, left, ready: true });
  }, [open, summary]);

  useEffect(() => {
    if (!open) return undefined;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const renderBadgeContent = (hidePartialPaid = false) => {
    const s = summary.statusUpper;
    if (s === "PAID") {
      return <span className="badge bg-success-subtle text-success">{t("Fully Paid")}</span>;
    }
    if (showPartialReturnStatuses && s === "PAID_PARTIALRETURN") {
      return <span className="badge bg-success-subtle text-success">{t("Paid & Partial Return")}</span>;
    }
    if (showPartialReturnStatuses && s === "RETURNED") {
      return <span className="badge bg-secondary-subtle text-secondary">{t("Fully Returned")}</span>;
    }
    if (showPartialReturnStatuses && s === "RETURNED_PAID") {
      return <span className="badge bg-primary-subtle text-primary">{t("Returned (Refund Due)")}</span>;
    }
    if (showPartialReturnStatuses && s === "PARTIALRETURN") {
      return <span className="badge bg-warning-subtle text-warning">{t("Partial Return")}</span>;
    }
    if (s === "UNPAID") {
      return <span className="badge bg-danger-subtle text-danger">{t("UNPAID")}</span>;
    }

    if (hidePartialPaid) {
      if (showPartialReturnStatuses && s === "PARTIALPAID_PARTIALRETURN") {
        return <span className="badge bg-warning-subtle text-warning">{t("Partial Return")}</span>;
      }
      return null;
    }

    const pct = summary.effectivePct;
    const label =
      showPartialReturnStatuses && s === "PARTIALPAID_PARTIALRETURN"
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

  const renderDueTag = () => {
    if (summary.remainingAmt <= 0 || summary.dueDelta === null) return null;
    if (summary.dueDelta < 0) {
      const days = Math.abs(summary.dueDelta);
      return (
        <span className="badge bg-danger-subtle text-danger ms-1" style={{ fontSize: "10px" }}>
          {days}d {t("Overdue")}
        </span>
      );
    }
    if (summary.dueDelta === 0) {
      return (
        <span className="badge bg-warning-subtle text-warning ms-1" style={{ fontSize: "10px" }}>
          {t("Due Today")}
        </span>
      );
    }
    return (
      <span className="badge bg-info-subtle text-info ms-1" style={{ fontSize: "10px" }}>
        {t("Due in")} {summary.dueDelta}d
      </span>
    );
  };

  const hasReturnBreakdown =
    summary.returnedAmt > 0 || summary.statusUpper.includes("RETURN");
  const popupBadge = renderBadgeContent(true);

  return (
    <div
      ref={triggerRef}
      className="d-inline-block"
      style={{ cursor: "pointer" }}
      tabIndex={0}
      onMouseEnter={() => {
        setPos((prev) => ({ ...prev, ready: false }));
        setOpen(true);
      }}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {renderBadgeContent()}

      {open &&
        typeof document !== "undefined" &&
        ReactDOM.createPortal(
          <div
            ref={popupRef}
            role="tooltip"
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              zIndex: 1085,
              pointerEvents: "none",
              opacity: pos.ready ? 1 : 0,
              transition: "opacity 120ms ease-out",
              minWidth: 255,
              maxWidth: 300,
              background: "#ffffff",
              color: "#212529",
              border: "1px solid #dbe2ea",
              borderRadius: 10,
              boxShadow: "0 10px 28px rgba(15, 23, 42, 0.16)",
              padding: "10px 12px",
              fontSize: 12,
              lineHeight: 1.45,
              textAlign: "left"
            }}
          >
            <div
              className="d-flex align-items-center justify-content-between gap-2 pb-2 mb-2"
              style={{ borderBottom: "1px solid #eef2f6" }}
            >
              <div style={{ minWidth: 0 }}>
                <div className="fw-semibold text-dark text-truncate" style={{ fontSize: 12.5 }}>
                  {summary.invNo ? `${t("Invoice")} #${summary.invNo}` : t("Payment Details")}
                </div>
                {summary.party && (
                  <div className="text-muted text-truncate" style={{ fontSize: 11 }}>
                    {summary.party}
                  </div>
                )}
              </div>
              {popupBadge && <div className="flex-shrink-0">{popupBadge}</div>}
            </div>

            <div className="d-flex flex-column gap-1">
              <div className="d-flex justify-content-between align-items-center">
                <span className="text-muted">{t("Invoice Amount")}:</span>
                <span className="fw-medium text-dark">
                  {fmtMoney(summary.totalMaster)}{summary.cur ? ` ${summary.cur}` : ""}
                </span>
              </div>

              {hasReturnBreakdown && (
                <>
                  <div className="d-flex justify-content-between align-items-center">
                    <span className="text-muted">
                      {t("Returned Amount")}
                      {summary.returnedCarats > 0 ? ` (${summary.returnedCarats.toFixed(2)} ct)` : ""}:
                    </span>
                    <span className="fw-medium text-warning">
                      - {fmtMoney(summary.returnedAmt)}{summary.cur ? ` ${summary.cur}` : ""}
                    </span>
                  </div>
                  <div className="d-flex justify-content-between align-items-center">
                    <span className="text-muted">{t("Net Payable")}:</span>
                    <span className="fw-medium text-dark">
                      {fmtMoney(summary.netPayable)}{summary.cur ? ` ${summary.cur}` : ""}
                    </span>
                  </div>
                </>
              )}

              <div className="d-flex justify-content-between align-items-center">
                <span className="text-muted">{t("Paid Amount")}:</span>
                <span className="fw-semibold text-success">
                  {fmtMoney(summary.paidAmt)}{summary.cur ? ` ${summary.cur}` : ""}
                </span>
              </div>

              {summary.roundingAdjAmt > 0 && (
                <div className="d-flex justify-content-between align-items-center" style={{ fontSize: 11 }}>
                  <span className="text-muted">{t("FX / Rounding Adj")}:</span>
                  <span className="text-muted">
                    {fmtMoney(summary.roundingAdjAmt)}{summary.cur ? ` ${summary.cur}` : ""}
                  </span>
                </div>
              )}

              <div
                className="d-flex justify-content-between align-items-center pt-1 mt-1"
                style={{ borderTop: "1px dashed #dee2e6" }}
              >
                {summary.statusUpper === "RETURNED_PAID" ? (
                  <>
                    <span className="fw-semibold text-primary">{t("Refund Due")}:</span>
                    <span className="fw-bold text-primary" style={{ fontSize: 13 }}>
                      {fmtMoney(summary.refundDueAmt)}{summary.cur ? ` ${summary.cur}` : ""}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="fw-semibold text-dark">{t("Pending / Remaining")}:</span>
                    <span
                      className={`fw-bold ${summary.remainingAmt > 0 ? "text-danger" : "text-success"}`}
                      style={{ fontSize: 13 }}
                    >
                      {fmtMoney(summary.remainingAmt)}{summary.cur ? ` ${summary.cur}` : ""}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="mt-2 pt-2" style={{ borderTop: "1px solid #eef2f6" }}>
              <div className="d-flex justify-content-between align-items-center mb-1" style={{ fontSize: 11 }}>
                <span className="text-muted">{t("Settled")}</span>
                <span className="fw-semibold text-dark">{summary.effectivePct}%</span>
              </div>
              <div className="progress" style={{ height: 5, backgroundColor: "#edf2f7" }}>
                <div
                  className={`progress-bar ${summary.remainingAmt === 0 ? "bg-success" : "bg-info"}`}
                  style={{ width: `${summary.effectivePct}%` }}
                />
              </div>

              {summary.dueDateText && (
                <div
                  className="d-flex justify-content-between align-items-center mt-2"
                  style={{ fontSize: 11 }}
                >
                  <span className="text-muted">
                    {t("Due Date")}: <strong className="text-dark">{summary.dueDateText}</strong>
                  </span>
                  {renderDueTag()}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default PaymentStatusBadge;
