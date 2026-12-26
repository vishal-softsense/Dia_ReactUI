const toNum = (v, d = 0) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : d;
};

const round2 = (v) => Number((toNum(v, 0)).toFixed(2));

/**
 * Normalize TabCurrencyMaster rows returned by /api/Payment/pagedata (CurrencyDetails)
 * or /api/AllMaster/currency-master fallback.
 */
export const normalizeCurrencyDetails = (rawList = [], mCurId = 0, sCurId = 0) =>
  (rawList || [])
    .map((x) => {
      const id = String(x?.id ?? x?.ID ?? "").trim();
      const symbol = String(x?.symbol ?? x?.Symbol ?? x?.name ?? x?.Name ?? id).trim();
      const name = String(x?.name ?? x?.Name ?? symbol).trim();
      const mOp = String(x?.masterCurrencyOperator ?? x?.MasterCurrencyOperator ?? "*").trim() || "*";
      const sOp = String(x?.stockCurrencyOperator ?? x?.StockCurrencyOperator ?? "*").trim() || "*";
      const mRate = toNum(x?.masterCurrencyRate ?? x?.MasterCurrencyRate, 0);
      const sRate = toNum(x?.stockCurrencyRate ?? x?.StockCurrencyRate, 0);
      const isMaster = (mCurId ? id === String(mCurId) : false) || mRate === 1;
      const isStock = (sCurId ? id === String(sCurId) : false) || sRate === 1;
      return { id, name, symbol, mOp, sOp, mRate, sRate, isMaster, isStock };
    })
    .filter((c) => c.id && c.symbol);

/** Any active currency beyond Master (rate=1) and Stock (rate=1), e.g., AED. */
export const getExtraCurrencies = (currencyDetails = []) =>
  (currencyDetails || []).filter((c) => !c.isMaster && !c.isStock);

/** Determine whether the selected payment currency is stock, master, or an extra currency. */
export const getActivePaymentMode = (currencyId, currencyDetails = [], mBaseRate = 0, sBaseRate = 0) => {
  const cur = (currencyDetails || []).find((c) => String(c.id) === String(currencyId));
  if (cur) {
    if (cur.isStock || toNum(sBaseRate) === 1) return { kind: "stock", cur, extraCur: null };
    if (cur.isMaster || toNum(mBaseRate) === 1) return { kind: "master", cur, extraCur: null };
    return { kind: "extra", cur, extraCur: cur };
  }
  if (toNum(sBaseRate) === 1) return { kind: "stock", cur: null, extraCur: null };
  if (toNum(mBaseRate) === 1) return { kind: "master", cur: null, extraCur: null };
  return { kind: "master", cur: null, extraCur: null };
};

/**
 * Determine which currency columns to show in the pending invoice table:
 * - Always show Stock currency (e.g., USD).
 * - When an extra currency is selected (e.g., AED or INR), show ONLY Stock + that selected currency.
 * - Avoid duplicating USD twice when Master and Stock point to the same currency.
 */
export const getTableCurrencyDisplay = (
  currencyId,
  currencyDetails = [],
  mBaseRate = 0,
  sBaseRate = 0,
  masterSymbol = "",
  stockSymbol = ""
) => {
  const mode = getActivePaymentMode(currencyId, currencyDetails, mBaseRate, sBaseRate);
  const sameMasterStock =
    (Boolean(masterSymbol) &&
      Boolean(stockSymbol) &&
      masterSymbol.trim().toUpperCase() === stockSymbol.trim().toUpperCase()) ||
    Boolean(mode.cur?.isMaster && mode.cur?.isStock) ||
    (currencyDetails || []).some((c) => c.isMaster && c.isStock);

  if (mode.kind === "extra" && mode.extraCur) {
    return {
      mode,
      sameMasterStock,
      showMasterCols: false,
      visibleExtraCurs: [mode.extraCur]
    };
  }

  return {
    mode,
    sameMasterStock,
    showMasterCols: !sameMasterStock,
    visibleExtraCurs: []
  };
};

/** Effective Stock <-> Extra conversion rate for an invoice row. */
export const getExtraRateForRow = (extraCur, row) => {
  if (!extraCur) return 0;
  const rowSym = String(row?.Symbol ?? row?.symbol ?? "").trim().toUpperCase();
  const invStockRate = toNum(row?.StockCurrencyRate ?? row?.stockCurrencyRate, 0);
  if (rowSym && rowSym === extraCur.symbol.toUpperCase() && invStockRate > 0) {
    return invStockRate;
  }
  if (extraCur.sRate > 0) return extraCur.sRate;
  return extraCur.mRate;
};

/** Convert Stock currency (e.g., USD) -> Extra currency (e.g., AED) using TabCurrencyMaster inverse operator. */
export const convertStockToExtra = (stockAmt, extraCur, row = null) => {
  const amt = toNum(stockAmt, 0);
  if (!extraCur || amt === 0) return 0;

  const rate = getExtraRateForRow(extraCur, row);
  if (extraCur.sRate > 0 && rate > 0) {
    // TabCurrencyMaster: sOp converts Extra -> Stock, so Stock -> Extra is the inverse.
    return round2(extraCur.sOp === "/" ? amt * rate : amt / rate);
  }

  const base = toNum(row?.BaseRate ?? row?.baseRate, 0);
  if (extraCur.mRate > 0 && base > 0) {
    const masterAmt = amt * base;
    return round2(extraCur.mOp === "*" ? masterAmt / extraCur.mRate : masterAmt * extraCur.mRate);
  }
  return 0;
};

/** Convert Extra currency (e.g., AED) -> Stock currency (e.g., USD). */
export const convertExtraToStock = (extraAmt, extraCur, row = null) => {
  const amt = toNum(extraAmt, 0);
  if (!extraCur || amt === 0) return 0;

  const rate = getExtraRateForRow(extraCur, row);
  if (extraCur.sRate > 0 && rate > 0) {
    return round2(extraCur.sOp === "/" ? amt / rate : amt * rate);
  }

  const base = toNum(row?.BaseRate ?? row?.baseRate, 0);
  if (extraCur.mRate > 0 && base > 0) {
    const masterAmt = extraCur.mOp === "*" ? amt * extraCur.mRate : amt / extraCur.mRate;
    return round2(masterAmt / base);
  }
  return 0;
};

/** Convert Master currency (e.g., INR) -> Extra currency (e.g., AED). */
export const convertMasterToExtra = (masterAmt, extraCur, row = null) => {
  const amt = toNum(masterAmt, 0);
  if (!extraCur || amt === 0) return 0;

  const base = toNum(row?.BaseRate ?? row?.baseRate, 0);
  if (extraCur.sRate > 0 && base > 0) {
    return convertStockToExtra(amt / base, extraCur, row);
  }
  if (extraCur.mRate > 0) {
    return round2(extraCur.mOp === "*" ? amt / extraCur.mRate : amt * extraCur.mRate);
  }
  return 0;
};

/** Invoice remaining amount expressed in the extra currency. */
export const getExtraInvoiceAmt = (row, extraCur) => {
  const sCur = toNum(row?.SCurAmt ?? row?.sCurAmt, 0);
  if (sCur !== 0) return convertStockToExtra(sCur, extraCur, row);
  const mCur = toNum(row?.MCurAmt ?? row?.mCurAmt, 0);
  if (mCur !== 0) return convertMasterToExtra(mCur, extraCur, row);
  return 0;
};

/** Initialize AdExtraAmts and RemExtraAmts on a pending invoice row (for Add mode). */
export const attachExtraAmountsToPendingRow = (row, extraCurrencies = []) => {
  const AdExtraAmts = {};
  const RemExtraAmts = {};
  for (const cur of extraCurrencies) {
    const invExtra = getExtraInvoiceAmt(row, cur);
    AdExtraAmts[cur.id] = 0;
    RemExtraAmts[cur.id] = invExtra;
  }
  return { ...row, AdExtraAmts, RemExtraAmts };
};

/** Recalculate all currency columns (Stock, Master, and all Extra currencies) for a row edit. */
export const recalcPendingRowCurrencies = (row, field, value, extraCurrencies = [], extraCurId = null) => {
  const next = {
    ...row,
    AdExtraAmts: { ...(row.AdExtraAmts || {}) },
    RemExtraAmts: { ...(row.RemExtraAmts || {}) }
  };
  const num = toNum(value, 0);
  const sCur = toNum(next.SCurAmt ?? next.sCurAmt, 0);
  const mCur = toNum(next.MCurAmt ?? next.mCurAmt, 0);
  const base = toNum(next.BaseRate ?? next.baseRate, 0) || 1;
  next.PayINRRate = base;

  if (field === "AdUSDAmount") {
    next.AdUSDAmount = num;
    next.AdINRCurAmt = round2(num * base);
    next.RemUSDAmount = round2(sCur - num);
    next.RemINRCurAmt = round2(mCur - next.AdINRCurAmt);
  } else if (field === "AdINRCurAmt") {
    next.AdINRCurAmt = num;
    next.AdUSDAmount = base ? round2(num / base) : 0;
    next.RemINRCurAmt = round2(mCur - num);
    next.RemUSDAmount = round2(sCur - next.AdUSDAmount);
  } else if (field === "AdExtraAmt" && extraCurId) {
    const targetCur = (extraCurrencies || []).find((c) => String(c.id) === String(extraCurId));
    const stockAdj = targetCur ? convertExtraToStock(num, targetCur, next) : 0;
    next.AdUSDAmount = stockAdj;
    next.AdINRCurAmt = round2(stockAdj * base);
    next.RemUSDAmount = round2(sCur - stockAdj);
    next.RemINRCurAmt = round2(mCur - next.AdINRCurAmt);
    for (const cur of extraCurrencies) {
      const invExtra = getExtraInvoiceAmt(next, cur);
      const adj = String(cur.id) === String(extraCurId) ? num : convertStockToExtra(stockAdj, cur, next);
      next.AdExtraAmts[cur.id] = adj;
      next.RemExtraAmts[cur.id] = round2(invExtra - adj);
    }
    return next;
  } else {
    next[field] = num;
  }

  for (const cur of extraCurrencies) {
    const invExtra = getExtraInvoiceAmt(next, cur);
    const adj = convertStockToExtra(next.AdUSDAmount, cur, next);
    next.AdExtraAmts[cur.id] = adj;
    next.RemExtraAmts[cur.id] = round2(invExtra - adj);
  }

  return next;
};

/**
 * Normalize an Edit Payment row loaded from GetPaymentDetails_Edit_Dynamic:
 * sync Stock, Master, and Extra currency adjustments cleanly.
 */
export const syncEditPendingRowCurrencies = (row, payMode, extraCurrencies = []) => {
  const base = toNum(row.BaseRate) || toNum(row.PayINRRate) || 1;
  const sCur = toNum(row.SCurAmt);
  const mCur = toNum(row.MCurAmt);
  const adjUsd = toNum(row.AdUSDAmount);
  const adjInr = toNum(row.AdINRCurAmt);
  const nearlyEqual = (a, b) => Math.abs(toNum(a) - toNum(b)) < 0.02;

  let synced = { ...row, PayINRRate: base };

  if (adjUsd > 0 || adjInr > 0) {
    if (payMode?.kind === "extra" && payMode.extraCur) {
      // GetPaymentDetails_Edit_Dynamic puts PR.Amount (paid in extra currency) into AdUSDAmount.
      const extraAdj = adjUsd > 0 ? adjUsd : convertMasterToExtra(adjInr, payMode.extraCur, synced);
      return recalcPendingRowCurrencies(synced, "AdExtraAmt", extraAdj, extraCurrencies, payMode.extraCur.id);
    }
    if (payMode?.kind === "master") {
      const masterAdj = adjInr > 0 ? adjInr : round2(adjUsd * base);
      const stockAdj = base ? round2(masterAdj / base) : 0;
      if (!nearlyEqual(adjUsd, stockAdj) || !nearlyEqual(adjInr, masterAdj)) {
        synced = {
          ...synced,
          AdINRCurAmt: masterAdj,
          AdUSDAmount: stockAdj,
          RemUSDAmount: round2(sCur - stockAdj),
          RemINRCurAmt: round2(mCur - masterAdj)
        };
      }
    } else {
      const stockAdj = adjUsd > 0 ? adjUsd : base ? round2(adjInr / base) : 0;
      const masterAdj = round2(stockAdj * base);
      if (!nearlyEqual(adjUsd, stockAdj) || !nearlyEqual(adjInr, masterAdj)) {
        synced = {
          ...synced,
          AdUSDAmount: stockAdj,
          AdINRCurAmt: masterAdj,
          RemUSDAmount: round2(sCur - stockAdj),
          RemINRCurAmt: round2(mCur - masterAdj)
        };
      }
    }
  }

  const AdExtraAmts = {};
  const RemExtraAmts = {};
  for (const cur of extraCurrencies) {
    const invExtra = getExtraInvoiceAmt(synced, cur);
    const adj = convertStockToExtra(synced.AdUSDAmount, cur, synced);
    AdExtraAmts[cur.id] = adj;
    RemExtraAmts[cur.id] = round2(invExtra - adj);
  }
  return { ...synced, AdExtraAmts, RemExtraAmts };
};

/**
 * Automatically distribute the remaining header payment amount across pending invoice rows
 * for whichever currency mode (stock, master, or extra) is active.
 */
export const autoAdjustPendingRows = (rows = [], totalAmount = 0, payMode = null, extraCurrencies = []) => {
  const total = toNum(totalAmount, 0);
  if (!Array.isArray(rows) || rows.length === 0 || total <= 0) return rows;

  const isExtra = payMode?.kind === "extra" && payMode.extraCur;
  const isMaster = !isExtra && payMode?.kind === "master";
  const field = isExtra ? "AdExtraAmt" : isMaster ? "AdINRCurAmt" : "AdUSDAmount";
  const extraCurId = isExtra ? payMode.extraCur.id : null;

  const getRowAdj = (row) =>
    isExtra
      ? toNum(row?.AdExtraAmts?.[extraCurId], 0)
      : isMaster
        ? toNum(row?.AdINRCurAmt, 0)
        : toNum(row?.AdUSDAmount, 0);

  const getRowMax = (row) =>
    isExtra
      ? getExtraInvoiceAmt(row, payMode.extraCur)
      : isMaster
        ? toNum(row?.MCurAmt ?? row?.mCurAmt, 0)
        : toNum(row?.SCurAmt ?? row?.sCurAmt, 0);

  const alreadyAdjusted = rows.reduce((sum, r) => sum + getRowAdj(r), 0);
  let remaining = round2(total - alreadyAdjusted);
  if (remaining <= 0) return rows;

  return rows.map((row) => {
    if (remaining <= 0 || getRowAdj(row) > 0) return row;
    const invoiceMax = Math.max(0, getRowMax(row));
    const fillAmt = round2(Math.min(remaining, invoiceMax));
    if (fillAmt <= 0) return row;
    remaining = round2(remaining - fillAmt);
    return recalcPendingRowCurrencies(row, field, fillAmt, extraCurrencies, extraCurId);
  });
};

/**
 * Fill a single clicked/double-clicked pending invoice row with the remaining unapplied payment amount,
 * capped at the row's invoice amount. Supports empty (0) rows and topping up partially adjusted rows.
 */
export const autoFillPendingRow = (
  rows = [],
  idx = -1,
  totalAmount = 0,
  field = "AdUSDAmount",
  extraCurrencies = [],
  extraCurId = null,
  allowTopUp = false
) => {
  const row = rows?.[idx];
  const total = toNum(totalAmount, 0);
  if (!row || total <= 0) return rows;

  const isExtra = field === "AdExtraAmt" && extraCurId;
  const isMaster = field === "AdINRCurAmt";
  const getRowAdj = (r) =>
    isExtra
      ? toNum(r?.AdExtraAmts?.[extraCurId], 0)
      : isMaster
        ? toNum(r?.AdINRCurAmt, 0)
        : toNum(r?.AdUSDAmount, 0);

  const currentVal = getRowAdj(row);
  if (!allowTopUp && currentVal > 0) return rows;
  const currentAdjusted = rows.reduce((s, r) => s + getRowAdj(r), 0);
  const remaining = round2(total - currentAdjusted);
  if (remaining <= 0) return rows;

  let invoiceMax = 0;
  if (isExtra) {
    const targetCur = (extraCurrencies || []).find((c) => String(c.id) === String(extraCurId));
    invoiceMax = targetCur ? getExtraInvoiceAmt(row, targetCur) : 0;
  } else if (isMaster) {
    invoiceMax = toNum(row?.MCurAmt ?? row?.mCurAmt, 0);
  } else {
    invoiceMax = toNum(row?.SCurAmt ?? row?.sCurAmt, 0);
  }

  const roomLeft = Math.max(0, round2(invoiceMax - currentVal));
  const addAmt = round2(Math.min(remaining, roomLeft));
  if (addAmt <= 0) return rows;

  const next = [...rows];
  next[idx] = recalcPendingRowCurrencies(row, field, round2(currentVal + addAmt), extraCurrencies, extraCurId);
  return next;
};

/** Ensure light pastel highlight backgrounds always use dark readable text in light and dark themes. */
export const highlightCellStyle = (active, bgColor, baseStyle = {}) => ({
  ...baseStyle,
  ...(active
    ? {
        backgroundColor: bgColor,
        color: "#212529",
        WebkitTextFillColor: "#212529",
        fontWeight: 500
      }
    : {})
});

/** Shared React-Select theme-aware styles for Payment and PayWithExDiff screens. */
export const paymentSelectStyles = {
  control: (p, s) => ({
    ...p,
    backgroundColor: s.isDisabled
      ? "var(--vz-input-disabled-bg, var(--vz-secondary-bg, #eff2f7))"
      : "var(--vz-secondary-bg, #fff)",
    borderColor: "var(--vz-border-color, #ced4da)",
    color: s.isDisabled ? "var(--vz-secondary-color, #878a99)" : "var(--vz-body-color, #495057)",
    minHeight: "31px",
    height: "31px",
    opacity: s.isDisabled ? 0.85 : 1
  }),
  valueContainer: (p) => ({ ...p, padding: "0 8px", height: "31px" }),
  indicatorsContainer: (p) => ({ ...p, height: "31px" }),
  input: (p) => ({ ...p, margin: 0, padding: 0, color: "var(--vz-body-color, #495057)" }),
  menu: (p) => ({
    ...p,
    backgroundColor: "var(--vz-secondary-bg, #fff)",
    color: "var(--vz-body-color, #495057)",
    border: "1px solid var(--vz-border-color, #dee2e6)",
    zIndex: 30
  }),
  menuPortal: (p) => ({ ...p, zIndex: 9999 }),
  option: (p, s) => ({
    ...p,
    backgroundColor: s.isFocused ? "#3b5de7" : s.isSelected ? "rgba(59, 93, 231, 0.16)" : "transparent",
    color: s.isFocused ? "#fff" : "var(--vz-body-color, #495057)",
    fontSize: "12px",
    cursor: "pointer",
    ":active": { backgroundColor: "#3b5de7", color: "#fff" }
  }),
  placeholder: (p) => ({ ...p, color: "var(--vz-secondary-color, #878a99)", fontSize: "11px" }),
  singleValue: (p, s) => ({
    ...p,
    fontSize: "12px",
    color: s.isDisabled ? "var(--vz-secondary-color, #878a99)" : "var(--vz-body-color, #495057)"
  }),
  noOptionsMessage: (p) => ({ ...p, color: "var(--vz-secondary-color, #878a99)", fontSize: "12px" }),
  loadingMessage: (p) => ({ ...p, color: "var(--vz-secondary-color, #878a99)", fontSize: "12px" })
};
