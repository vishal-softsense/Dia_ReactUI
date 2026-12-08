import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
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
import Swal from "sweetalert2";

import BreadCrumb from "../../../../Components/Common/BreadCrumb";
import {
  editPayment,
  getAccGrpMasters,
  getCurrencyMasters,
  getCurrencyRates,
  getPaymentDetail,
  getPaymentEditDetails,
  getPaymentPageData
} from "../../../../helpers/fakebackend_helper";
import {
  getActivePaymentMode,
  getExtraCurrencies,
  getExtraInvoiceAmt,
  getExtraRateForRow,
  normalizeCurrencyDetails,
  recalcPendingRowCurrencies,
  syncEditPendingRowCurrencies
} from "./paymentCurrencyUtils";
import {
  getCachedReportCompany,
  getReportCompanySettings,
  REPORT_COMPANY_SETTINGS_EVENT
} from "../../../../helpers/reportCompanyDefaults";
import { formatCarat } from "../../../../helpers/caratFormatDefaults";
import { useCaratFormat } from "../../../../Components/Hooks/useCaratFormat";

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

const toNum = (v, d = 0) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : d;
};

const fmtNum = (value, decimals = 2) => {
  const n = Number(value);
  if (Number.isNaN(n)) return (0).toFixed(decimals);
  return n.toFixed(decimals);
};

const fmtDate = (value) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
};

const toLocalDateStr = (val) => {
  if (val == null || val === "") return "";
  const s = String(val).trim();
  // Prefer calendar prefix from API string to avoid UTC day shift via toISOString
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = s.match(/^(\d{2})-(\d{2})-(\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const fieldH = { height: 31 };

const selectStyles = {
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
  input: (p) => ({ ...p, margin: 0, padding: 0 }),
  menu: (p) => ({ ...p, zIndex: 30 }),
  option: (p, s) => ({
    ...p,
    backgroundColor: s.isFocused ? "#3b5de7" : "transparent",
    color: s.isFocused ? "#fff" : "var(--vz-body-color, #495057)",
    fontSize: "12px"
  }),
  singleValue: (p, s) => ({
    ...p,
    fontSize: "12px",
    color: s.isDisabled ? "var(--vz-secondary-color, #878a99)" : "var(--vz-body-color, #495057)"
  })
};

const mapCurrency = (list = []) =>
  (list || [])
    .map((x) => ({
      value: String(getVal(x, "ID", "Id", "id") || getVal(x, "Name", "TextName", "textName") || "").trim(),
      label: String(getVal(x, "Name", "TextName", "textName") || getVal(x, "ID", "Id", "id") || "").trim()
    }))
    .filter((o) => o.value && o.label);

/** MVC EditPayment: select by Symbol name OR CurCode when CurCode != 0 */
const resolveCurrencyCode = (currencies, curCode, symbol) => {
  const code = String(curCode ?? "").trim();
  const sym = String(symbol ?? "").trim().toUpperCase();
  if (code && code !== "0") {
    const byId = currencies.find((o) => String(o.value) === code);
    if (byId) return byId.value;
  }
  if (sym) {
    const byName = currencies.find((o) => String(o.label).trim().toUpperCase() === sym);
    if (byName) return byName.value;
    const byContains = currencies.find((o) => String(o.label).trim().toUpperCase().includes(sym) || sym.includes(String(o.label).trim().toUpperCase()));
    if (byContains) return byContains.value;
  }
  if (code && code !== "0") return code;
  return "";
};

const normalizePending = (r) => ({
  Date: getVal(r, "Date", "date"),
  InvNo: getVal(r, "InvNo", "invNo"),
  InvCode: String(getVal(r, "InvCode", "invCode") || ""),
  DueDate: getVal(r, "DueDate", "dueDate"),
  BillNo: getVal(r, "BillNo", "billNo"),
  TotCts: toNum(getVal(r, "TotCts", "totCts")),
  Symbol: getVal(r, "Symbol", "symbol"),
  SCurAmt: toNum(getVal(r, "SCurAmt", "sCurAmt")),
  BaseRate: toNum(getVal(r, "BaseRate", "baseRate")),
  MCurAmt: toNum(getVal(r, "MCurAmt", "mCurAmt")),
  MasterCurrencyRate: toNum(getVal(r, "MasterCurrencyRate", "masterCurrencyRate")),
  StockCurrencyRate: toNum(getVal(r, "StockCurrencyRate", "stockCurrencyRate")),
  AdUSDAmount: toNum(getVal(r, "AdUSDAmount", "adUSDAmount")),
  PayINRRate: toNum(getVal(r, "PayINRRate", "payINRRate")),
  AdINRCurAmt: toNum(getVal(r, "AdINRCurAmt", "adINRCurAmt")),
  RemUSDAmount: toNum(getVal(r, "RemUSDAmount", "remUSDAmount")),
  RemINRCurAmt: toNum(getVal(r, "RemINRCurAmt", "remINRCurAmt")),
  TrnType: getVal(r, "TrnType", "trnType")
});

/**
 * MVC AdjustInr/AdjustUsd: on edit load, derive the cross-currency Adj from the
 * payment-currency Adj using invoice BaseRate (Pay INR Rate), not header rate.
 * Only rewrites rows where Adj amounts are inconsistent (e.g. AdjUSD stored 1:1 with AdjINR).
 */
const syncAdjFromPayCurrency = (row, { payIsMaster }) => {
  const base = toNum(row.BaseRate) || toNum(row.PayINRRate) || 1;
  const sCur = toNum(row.SCurAmt);
  const mCur = toNum(row.MCurAmt);
  const adjUsd = toNum(row.AdUSDAmount);
  const adjInr = toNum(row.AdINRCurAmt);
  if (adjUsd <= 0 && adjInr <= 0) {
    return { ...row, PayINRRate: base || toNum(row.PayINRRate) };
  }

  const nearlyEqual = (a, b) => Math.abs(toNum(a) - toNum(b)) < 0.02;

  if (payIsMaster) {
    // Payment in master (e.g. INR): AdjINR is source → AdjUSD = AdjINR / BaseRate
    const masterAdj = adjInr > 0 ? adjInr : Number((adjUsd * base).toFixed(2));
    const stockAdj = base ? Number((masterAdj / base).toFixed(2)) : 0;
    if (nearlyEqual(adjUsd, stockAdj) && nearlyEqual(adjInr, masterAdj)) {
      return { ...row, PayINRRate: base };
    }
    return {
      ...row,
      PayINRRate: base,
      AdINRCurAmt: masterAdj,
      AdUSDAmount: stockAdj,
      RemUSDAmount: Number((sCur - stockAdj).toFixed(2)),
      RemINRCurAmt: Number((mCur - masterAdj).toFixed(2))
    };
  }

  // Payment in stock (e.g. USD): AdjUSD is source → AdjINR = AdjUSD * BaseRate
  const stockAdj = adjUsd > 0 ? adjUsd : base ? Number((adjInr / base).toFixed(2)) : 0;
  const masterAdj = Number((stockAdj * base).toFixed(2));
  if (nearlyEqual(adjUsd, stockAdj) && nearlyEqual(adjInr, masterAdj)) {
    return { ...row, PayINRRate: base };
  }
  return {
    ...row,
    PayINRRate: base,
    AdUSDAmount: stockAdj,
    AdINRCurAmt: masterAdj,
    RemUSDAmount: Number((sCur - stockAdj).toFixed(2)),
    RemINRCurAmt: Number((mCur - masterAdj).toFixed(2))
  };
};

const PaymentEditForm = () => {
  const { t } = useTranslation();
  const { caratFormat } = useCaratFormat();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get("Id") || searchParams.get("id");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [currencyOpts, setCurrencyOpts] = useState([]);
  const [currencyDetails, setCurrencyDetails] = useState([]);
  const [masterSymbol, setMasterSymbol] = useState("");
  const [stockSymbol, setStockSymbol] = useState("");
  const [mOp, setMOp] = useState("*");
  const [sOp, setSOp] = useState("*");

  const [mainAcc, setMainAcc] = useState(null);
  const [partyAcc, setPartyAcc] = useState(null);
  const [mainInput, setMainInput] = useState("");
  const [partyInput, setPartyInput] = useState("");
  const [mainOpts, setMainOpts] = useState([]);
  const [partyOpts, setPartyOpts] = useState([]);
  const [mainLoading, setMainLoading] = useState(false);
  const [partyLoading, setPartyLoading] = useState(false);

  const [form, setForm] = useState({
    gcode: "",
    transDate: "",
    rec: "0.00",
    paid: "0.00",
    currency: "",
    mBaseRate: "0.00",
    sBaseRate: "0.00",
    desc: "",
    autoAdjust: false,
    payType: "Payment",
    vtype: ""
  });
  const [pendingRows, setPendingRows] = useState([]);
  const [snapshot, setSnapshot] = useState(null);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  useEffect(() => {
    const loadSymbols = async () => {
      const company = await getReportCompanySettings({ forceRefresh: false });
      const cached = getCachedReportCompany();
      setStockSymbol(company?.stockSymbol || cached.stockSymbol || "");
      const auth = JSON.parse(sessionStorage.getItem("authUser") || localStorage.getItem("authUser") || "{}");
      setMasterSymbol(
        auth?.MSymbol ||
          auth?.mSymbol ||
          auth?.data?.MSymbol ||
          company?.masterSymbol ||
          cached.masterSymbol ||
          ""
      );
    };
    loadSymbols();
    const refresh = () => {
      const cached = getCachedReportCompany();
      if (cached.stockSymbol) setStockSymbol(cached.stockSymbol);
      if (cached.masterSymbol) setMasterSymbol(cached.masterSymbol);
    };
    window.addEventListener(REPORT_COMPANY_SETTINGS_EVENT, refresh);
    return () => window.removeEventListener(REPORT_COMPANY_SETTINGS_EVENT, refresh);
  }, []);

  const searchAccounts = useCallback(async (term, setOpts, setLoad) => {
    if (!term || term.length < 2) {
      setOpts([]);
      return;
    }
    setLoad(true);
    try {
      const res = await getAccGrpMasters(term);
      if (res?.success || res?.Success) {
        const d = res.data || res.Data || [];
        setOpts(
          d.map((item) => ({
            value: String(item.accGrpCode || item.AccGrpCode || ""),
            label: item.accGrpName || item.AccGrpName || ""
          }))
        );
      }
    } catch {
      /* ignore */
    } finally {
      setLoad(false);
    }
  }, []);

  useEffect(() => {
    const tmr = setTimeout(() => searchAccounts(mainInput, setMainOpts, setMainLoading), 400);
    return () => clearTimeout(tmr);
  }, [mainInput, searchAccounts]);

  useEffect(() => {
    const tmr = setTimeout(() => searchAccounts(partyInput, setPartyOpts, setPartyLoading), 400);
    return () => clearTimeout(tmr);
  }, [partyInput, searchAccounts]);

  const applyCurrencyRates = async (curCode) => {
    if (!curCode || String(curCode) === "0") return null;
    try {
      const res = await getCurrencyRates(curCode);
      if (res?.success || res?.Success) {
        setMOp(getVal(res, "MasterCurrencyOperator", "masterCurrencyOperator") || "*");
        setSOp(getVal(res, "StockCurrencyOperator", "stockCurrencyOperator") || "*");
        // MVC: MasterSymbol / StockSymbol from get-currency-rate drive labels
        const mSym = getVal(res, "MasterSymbol", "masterSymbol");
        const sSym = getVal(res, "StockSymbol", "stockSymbol");
        if (mSym) setMasterSymbol(mSym);
        if (sSym) setStockSymbol(sSym);
        const m = toNum(res.baseRate ?? res.BaseRate, 0);
        const s = toNum(res.sBaseRate ?? res.SBaseRate, 0);
        if (m > 0 || s > 0) {
          setForm((prev) => ({
            ...prev,
            mBaseRate: m > 0 ? fmtNum(m) : prev.mBaseRate,
            sBaseRate: s > 0 ? fmtNum(s) : prev.sBaseRate
          }));
        }
        return { m, s };
      }
    } catch (err) {
      console.error(err);
    }
    return null;
  };

  const extraCurrencies = useMemo(() => getExtraCurrencies(currencyDetails), [currencyDetails]);
  const activePayMode = useMemo(
    () => getActivePaymentMode(form.currency, currencyDetails, form.mBaseRate, form.sBaseRate),
    [form.currency, currencyDetails, form.mBaseRate, form.sBaseRate]
  );

  const totals = useMemo(() => {
    const carats = pendingRows.reduce((s, r) => s + toNum(r.TotCts), 0);
    const usd = pendingRows.reduce((s, r) => s + toNum(r.SCurAmt), 0);
    const inr = pendingRows.reduce((s, r) => s + toNum(r.MCurAmt), 0);
    const adjUsd = pendingRows.reduce((s, r) => s + toNum(r.AdUSDAmount), 0);
    const adjInr = pendingRows.reduce((s, r) => s + toNum(r.AdINRCurAmt), 0);
    const remUsd = pendingRows.reduce((s, r) => s + toNum(r.RemUSDAmount), 0);
    const remInr = pendingRows.reduce((s, r) => s + toNum(r.RemINRCurAmt), 0);

    const extra = {};
    for (const cur of extraCurrencies) {
      const amt = pendingRows.reduce((s, r) => s + getExtraInvoiceAmt(r, cur), 0);
      const adj = pendingRows.reduce((s, r) => s + toNum(r.AdExtraAmts?.[cur.id]), 0);
      const rem = pendingRows.reduce(
        (s, r) => s + (r.RemExtraAmts?.[cur.id] !== undefined ? toNum(r.RemExtraAmts[cur.id]) : getExtraInvoiceAmt(r, cur) - toNum(r.AdExtraAmts?.[cur.id])),
        0
      );
      const rate = cur.sRate > 0 ? cur.sRate : cur.mRate;
      extra[cur.id] = { amt, adj, rem, rate };
    }

    const pay = toNum(form.rec) > 0 ? toNum(form.rec) : toNum(form.paid);
    const applied =
      activePayMode.kind === "extra" && activePayMode.extraCur
        ? extra[activePayMode.extraCur.id]?.adj ?? 0
        : activePayMode.kind === "master"
          ? adjInr
          : adjUsd;
    const unapplied = Number((pay - applied).toFixed(2));
    return { carats, usd, inr, adjUsd, adjInr, remUsd, remInr, extra, unapplied };
  }, [pendingRows, extraCurrencies, activePayMode, form.rec, form.paid]);

  useEffect(() => {
    if (!editId) {
      toast.error(t("Payment record not found."));
      navigate("/payment/payment-list");
      return;
    }

    (async () => {
      setLoading(true);
      try {
        let currencies = [];
        let normalizedDetails = [];
        const pageRes = await getPaymentPageData();
        if (pageRes?.success || pageRes?.Success) {
          const data = pageRes.Data || pageRes.data || {};
          currencies = mapCurrency(data.CurrencyList || data.currencyList || []);
          setCurrencyOpts(currencies);
          let rawDetails = data.CurrencyDetails || data.currencyDetails || [];
          if (!rawDetails.length) {
            const cmRes = await getCurrencyMasters().catch(() => null);
            rawDetails = cmRes?.data || cmRes?.Data || [];
          }
          normalizedDetails = normalizeCurrencyDetails(
            rawDetails,
            data.MCurId ?? data.mCurId,
            data.SCurId ?? data.sCurId
          );
          setCurrencyDetails(normalizedDetails);
        }

        const detailRes = await getPaymentDetail(editId);
        if (!(detailRes?.success || detailRes?.Success)) {
          toast.error(detailRes?.Data || detailRes?.data || t("Payment record not found."));
          navigate("/payment/payment-list");
          return;
        }
        const d = detailRes.Data || detailRes.data || {};
        const vtype = String(getVal(d, "Vtype", "vtype") || "").toUpperCase();
        const amount = toNum(getVal(d, "Amount", "amount"));
        const adjRaw = String(getVal(d, "AdjustmentType", "adjustmentType") || "").trim();
        const adjType =
          adjRaw.toUpperCase() === "ADAT"
            ? "Adat"
            : adjRaw.toUpperCase() === "BROKERAGE"
              ? "Brokerage"
              : "Payment";
        const main = {
          value: String(getVal(d, "MainAccCode", "mainAccCode") || getVal(d, "mainacc") || ""),
          label: getVal(d, "MainAccName", "mainAccName", "Account", "account")
        };
        const party = {
          value: String(getVal(d, "PartyAccCode", "partyAccCode") || getVal(d, "trnacc") || ""),
          label: getVal(d, "PartyAccName", "partyAccName", "Party", "party")
        };
        const symbol = getVal(d, "Symbol", "symbol");
        const rawCur = getVal(d, "CurCode", "curCode");
        let cur = resolveCurrencyCode(currencies, rawCur, symbol);

        // If Symbol exists but not in list, keep a selectable option (MVC appends Symbol)
        if (!cur && symbol) {
          const synth = {
            value: String(rawCur && Number(rawCur) !== 0 ? rawCur : symbol),
            label: String(symbol)
          };
          currencies = [...currencies, synth];
          setCurrencyOpts(currencies);
          cur = String(synth.value);
        }

        // Fallback: rate=1 markers used by MVC amount logic (INR master / USD stock)
        if (!cur && currencies.length) {
          const mAmtRate = toNum(getVal(d, "MasterCurrencyRate", "masterCurrencyRate"));
          const sAmtRate = toNum(getVal(d, "StockCurrencyRate", "stockCurrencyRate"));
          if (sAmtRate === 1) {
            const usd = currencies.find((o) => String(o.label).trim().toUpperCase() === "USD");
            if (usd) cur = usd.value;
          } else if (mAmtRate === 1) {
            const inr = currencies.find((o) => String(o.label).trim().toUpperCase() === "INR");
            if (inr) cur = inr.value;
          }
        }

        // Ensure selected CurCode appears in dropdown options
        if (cur && !currencies.some((o) => String(o.value) === String(cur))) {
          currencies = [...currencies, { value: String(cur), label: String(symbol || cur) }];
          setCurrencyOpts(currencies);
        }

        let mRate = toNum(getVal(d, "MasterCurrencyRate", "masterCurrencyRate"));
        let sRate = toNum(getVal(d, "StockCurrencyRate", "stockCurrencyRate"));

        if (cur) {
          const rates = await applyCurrencyRates(cur);
          if (mRate <= 0 && rates?.m > 0) mRate = rates.m;
          if (sRate <= 0 && rates?.s > 0) sRate = rates.s;
        }

        const nextForm = {
          gcode: String(getVal(d, "GCODE", "gcode") || editId),
          transDate: toLocalDateStr(getVal(d, "Date", "date")),
          rec: vtype === "IREC" ? fmtNum(amount) : "0.00",
          paid: vtype === "IPAY" ? fmtNum(amount) : "0.00",
          currency: cur ? String(cur) : "",
          mBaseRate: fmtNum(mRate),
          sBaseRate: fmtNum(sRate),
          desc: getVal(d, "disc", "Disc") || "",
          autoAdjust: false,
          payType: adjType,
          vtype,
          symbol: symbol || ""
        };
        setMainAcc(main.value ? main : null);
        setPartyAcc(party.value ? party : null);
        setForm(nextForm);

        const gridRes = await getPaymentEditDetails(String(editId), adjType);
        let rows = [];
        if (gridRes?.success || gridRes?.Success) {
          const loadedExtraCurs = getExtraCurrencies(normalizedDetails);
          const loadedPayMode = getActivePaymentMode(
            nextForm.currency,
            normalizedDetails,
            nextForm.mBaseRate,
            nextForm.sBaseRate
          );
          rows = (gridRes.Data || gridRes.data || [])
            .map(normalizePending)
            .map((r) => syncEditPendingRowCurrencies(r, loadedPayMode, loadedExtraCurs));
          setPendingRows(rows);
        } else {
          toast.warning(gridRes?.Data || gridRes?.data || t("Failed to load invoice details."));
        }

        setSnapshot({
          form: nextForm,
          mainAcc: main.value ? main : null,
          partyAcc: party.value ? party : null,
          pendingRows: rows
        });
        setEditing(false);
      } catch (err) {
        console.error(err);
        toast.error(t("Failed to load payment detail."));
      } finally {
        setLoading(false);
      }
    })();
  }, [editId, navigate, t]);

  const enableEdit = () => {
    setEditing(true);
  };

  const cancelEdit = () => {
    if (!snapshot) {
      window.location.reload();
      return;
    }
    setForm(snapshot.form);
    setMainAcc(snapshot.mainAcc);
    setPartyAcc(snapshot.partyAcc);
    setPendingRows(snapshot.pendingRows);
    setEditing(false);
  };

  const updatePendingRow = (idx, field, value, extraCurId = null) => {
    if (!editing) return;
    const num = toNum(value);
    const row = pendingRows[idx];
    if (!row) return;

    let actual = 0;
    if (field === "AdUSDAmount") {
      actual = toNum(row.SCurAmt);
    } else if (field === "AdINRCurAmt") {
      actual = toNum(row.MCurAmt);
    } else if (field === "AdExtraAmt" && extraCurId) {
      const targetCur = extraCurrencies.find((c) => String(c.id) === String(extraCurId));
      actual = targetCur ? getExtraInvoiceAmt(row, targetCur) : 0;
    }

    if ((field === "AdUSDAmount" || field === "AdINRCurAmt" || field === "AdExtraAmt") && num > actual + 0.0001) {
      Swal.fire({
        title: t("Confirmation"),
        text: t("Entered amount is greater than actual. Are you sure you want to continue?"),
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: t("Yes"),
        cancelButtonText: t("No"),
        allowOutsideClick: false
      }).then((result) => {
        setPendingRows((prev) => {
          const next = [...prev];
          next[idx] = recalcPendingRowCurrencies(
            next[idx],
            field,
            result.isConfirmed ? num : actual,
            extraCurrencies,
            extraCurId
          );
          return next;
        });
      });
      return;
    }

    setPendingRows((prev) => {
      const next = [...prev];
      next[idx] = recalcPendingRowCurrencies(next[idx], field, value, extraCurrencies, extraCurId);
      return next;
    });
  };

  /** MVC AutoFillRow: click adj cell with Auto Adjust checked fills remaining payment amount */
  const autoFillRow = (idx, field, extraCurId = null) => {
    if (!form.autoAdjust || !editing) return;

    setPendingRows((prev) => {
      const row = prev[idx];
      if (!row) return prev;
      const currentVal =
        field === "AdExtraAmt" && extraCurId
          ? toNum(row.AdExtraAmts?.[extraCurId])
          : toNum(row[field]);
      if (currentVal > 0) return prev;

      const totalPayment = toNum(form.rec) > 0 ? toNum(form.rec) : toNum(form.paid);
      if (totalPayment <= 0) return prev;

      const currentAdjusted = prev.reduce((s, r) => {
        if (field === "AdUSDAmount") return s + toNum(r.AdUSDAmount);
        if (field === "AdINRCurAmt") return s + toNum(r.AdINRCurAmt);
        if (field === "AdExtraAmt" && extraCurId) return s + toNum(r.AdExtraAmts?.[extraCurId]);
        return s;
      }, 0);
      const remaining = Number((totalPayment - currentAdjusted).toFixed(2));
      if (remaining <= 0) return prev;

      let invoiceMax = 0;
      if (field === "AdUSDAmount") {
        invoiceMax = toNum(row.SCurAmt);
      } else if (field === "AdINRCurAmt") {
        invoiceMax = toNum(row.MCurAmt);
      } else if (field === "AdExtraAmt" && extraCurId) {
        const targetCur = extraCurrencies.find((c) => String(c.id) === String(extraCurId));
        invoiceMax = targetCur ? getExtraInvoiceAmt(row, targetCur) : 0;
      }

      const fillAmt = Math.min(remaining, invoiceMax);
      if (fillAmt <= 0) return prev;

      const next = [...prev];
      next[idx] = recalcPendingRowCurrencies(row, field, fillAmt, extraCurrencies, extraCurId);
      return next;
    });
  };

  const onRecChange = (val) => {
    const rec = toNum(val);
    setForm((prev) => ({
      ...prev,
      rec: val,
      paid: rec > 0 ? "0.00" : prev.paid
    }));
  };

  const onPaidChange = (val) => {
    const paid = toNum(val);
    setForm((prev) => ({
      ...prev,
      paid: val,
      rec: paid > 0 ? "0.00" : prev.rec
    }));
  };

  const handleUpdateInvoice = async () => {
    if (!mainAcc?.value || !partyAcc?.value) {
      toast.warning(t("Please select Main Account and Transaction Account."));
      return;
    }
    if (String(mainAcc.value) === String(partyAcc.value)) {
      await Swal.fire({
        title: t("Error"),
        text: t("Not Select Same Account."),
        icon: "error"
      });
      return;
    }
    if (toNum(form.rec) > 0 && toNum(form.paid) > 0) {
      await Swal.fire({
        title: t("Error"),
        text: t("Both Receive and Paid cannot be filled together"),
        icon: "error"
      });
      return;
    }

    const totalPayment = toNum(form.rec) > 0 ? toNum(form.rec) : toNum(form.paid);
    if (totalPayment <= 0) {
      await Swal.fire({
        title: t("Error"),
        text: t("Please enter a Receive or Paid amount"),
        icon: "error"
      });
      return;
    }

    const adjUsd = totals.adjUsd;
    const adjInr = totals.adjInr;
    if (adjUsd === 0 && adjInr === 0) {
      await Swal.fire({
        title: t("Error"),
        text: t("Please specified AdjUsdAmount Or InrAmount"),
        icon: "error"
      });
      return;
    }

    // MVC UpdateIncomeExpense: adj must equal header for selected currency (Master, Stock, or Extra e.g. AED)
    const round2 = (v) => Number(toNum(v).toFixed(2));
    const appliedVal =
      activePayMode.kind === "extra" && activePayMode.extraCur
        ? totals.extra[activePayMode.extraCur.id]?.adj ?? 0
        : activePayMode.kind === "master"
          ? adjInr
          : adjUsd;
    const adjVal = round2(appliedVal);
    const totVal = round2(totalPayment);
    if (adjVal > totVal) {
      await Swal.fire({
        title: t("Error"),
        text: `Adjusted amount is greater than total (${adjVal.toFixed(2)} > ${totVal.toFixed(2)})`,
        icon: "error"
      });
      return;
    }
    if (adjVal < totVal) {
      await Swal.fire({
        title: t("Error"),
        text: `Adjusted amount is less than total (${adjVal.toFixed(2)} < ${totVal.toFixed(2)})`,
        icon: "error"
      });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        GCODE: form.gcode,
        TransDate: form.transDate,
        mainacc: toNum(mainAcc.value),
        trnacc: toNum(partyAcc.value),
        Rec: toNum(form.rec),
        Paid: toNum(form.paid),
        CurCode: toNum(form.currency),
        BaseRate: toNum(form.mBaseRate),
        SRate: toNum(form.sBaseRate) || 1,
        Desc: form.desc || "",
        disc: form.desc || "",
        MOp: mOp || "*",
        SOp: sOp || "*",
        adjusdTotalAmt: adjUsd,
        adjinramount: adjInr,
        PayType: form.payType || "Payment",
        isJVMode: false,
        Lines: pendingRows
          .filter(
            (r) =>
              toNum(r.AdUSDAmount) > 0 ||
              toNum(r.AdINRCurAmt) > 0 ||
              Object.values(r.AdExtraAmts || {}).some((v) => toNum(v) > 0)
          )
          .map((r) => ({
            PDate: r.Date,
            InvNo: r.InvNo,
            InvCode: r.InvCode,
            BaseRate: toNum(r.PayINRRate || r.BaseRate),
            AdMCurAmt: toNum(r.AdINRCurAmt),
            AdSCurAmt: toNum(r.AdUSDAmount),
            AdPayAmt:
              activePayMode.kind === "extra" && activePayMode.extraCur
                ? toNum(r.AdExtraAmts?.[activePayMode.extraCur.id])
                : activePayMode.kind === "master"
                  ? toNum(r.AdINRCurAmt)
                  : toNum(r.AdUSDAmount)
          }))
      };
      const res = await editPayment(payload);
      if (res?.success || res?.Success) {
        toast.success(res?.Data || res?.data || t("Payment updated successfully."));
        navigate("/payment/payment-list", { state: { successMessage: res?.Data || res?.data } });
      } else {
        toast.warning(res?.Data || res?.data || t("Save failed."));
      }
    } catch (err) {
      console.error(err);
      toast.error(t("Save failed."));
    } finally {
      setSubmitting(false);
    }
  };

  const accountSelectProps = (opts, value, onChange, setInput, setOpts, loadingFlag, placeholder, disabled) => ({
    styles: selectStyles,
    options: opts,
    value,
    onChange,
    onInputChange: (v, meta) => {
      if (meta.action === "input-change") setInput(v);
      else if (meta.action === "input-blur" || meta.action === "menu-close") {
        setInput("");
        setOpts([]);
      }
    },
    isLoading: loadingFlag,
    placeholder,
    isClearable: false,
    isDisabled: !!disabled
  });

  document.title = `${t("Edit Payment & Receipt")} | ${t("Admin")}`;

  if (loading) {
    return (
      <div className="page-content">
        <Container fluid>
          <div className="text-center py-5 text-muted">{t("Loading...")}</div>
        </Container>
      </div>
    );
  }

  return (
    <React.Fragment>
      <div className="page-content">
        <Container fluid>
          <BreadCrumb title={t("Edit Payment")} pageTitle={t("Payment")} />

          <Card className="shadow-sm border-0 rounded-3 mb-3">
            <CardHeader className="d-flex justify-content-between align-items-center border-bottom-0 bg-transparent">
              <h5 className="mb-0 fw-bold text-primary d-flex align-items-center gap-2">
                <i className="ri-bank-card-line fs-20" />
                {t("Edit Payment")}
              </h5>
              <Button color="light" size="sm" onClick={() => navigate("/payment/payment-list")}>
                <i className="ri-arrow-left-line me-1" />
                {t("Back to List")}
              </Button>
            </CardHeader>
            <CardBody className="pt-0">
              <Row className="g-2 mb-2">
                <Col lg={4} md={6}>
                  <FormGroup className="mb-2">
                    <Label className="form-label mb-1 fw-semibold">{t("Main Account")}</Label>
                    <Select
                      {...accountSelectProps(
                        mainOpts,
                        mainAcc,
                        setMainAcc,
                        setMainInput,
                        setMainOpts,
                        mainLoading,
                        t("Main Account"),
                        !editing
                      )}
                    />
                  </FormGroup>
                </Col>
              </Row>

              <Row className="g-2 align-items-end">
                <Col sm={2}>
                  <FormGroup className="mb-2">
                    <Label className="form-label mb-1 fw-semibold">{t("Transaction Date")}</Label>
                    <Input
                      type="date"
                      className="form-control-sm"
                      style={fieldH}
                      value={form.transDate}
                      disabled={!editing}
                      onChange={(e) => setField("transDate", e.target.value)}
                    />
                  </FormGroup>
                </Col>
                <Col sm={3}>
                  <FormGroup className="mb-2">
                    <Label className="form-label mb-1 fw-semibold">{t("Transaction Account")}</Label>
                    <Select
                      {...accountSelectProps(
                        partyOpts,
                        partyAcc,
                        setPartyAcc,
                        setPartyInput,
                        setPartyOpts,
                        partyLoading,
                        t("Transaction Account"),
                        true
                      )}
                    />
                  </FormGroup>
                </Col>
                <Col sm={2}>
                  <FormGroup className="mb-2">
                    <Label className="form-label mb-1">
                      {t("Received.[Dr.]")} <span className="text-danger">*</span>
                    </Label>
                    <Input
                      type="number"
                      className="form-control-sm text-end"
                      style={fieldH}
                      value={form.rec}
                      readOnly={!editing || toNum(form.paid) > 0}
                      onChange={(e) => onRecChange(e.target.value)}
                    />
                  </FormGroup>
                </Col>
                <Col sm={2}>
                  <FormGroup className="mb-2">
                    <Label className="form-label mb-1">
                      {t("Paid.[Cr.]")} <span className="text-danger">*</span>
                    </Label>
                    <Input
                      type="number"
                      className="form-control-sm text-end"
                      style={fieldH}
                      value={form.paid}
                      readOnly={!editing || toNum(form.rec) > 0}
                      onChange={(e) => onPaidChange(e.target.value)}
                    />
                  </FormGroup>
                </Col>
                <Col sm={1}>
                  <FormGroup className="mb-2">
                    <Label className="form-label mb-1">{t("Currency")}</Label>
                    <Select
                      styles={selectStyles}
                      options={currencyOpts}
                      value={
                        currencyOpts.find((o) => String(o.value) === String(form.currency || "")) || null
                      }
                      placeholder={t("Select...")}
                      isDisabled={!editing}
                      onChange={async (o) => {
                        const code = o?.value || "";
                        setField("currency", code);
                        await applyCurrencyRates(code);
                      }}
                    />
                  </FormGroup>
                </Col>
                <Col sm={1}>
                  <FormGroup className="mb-2">
                    <Label className="form-label mb-1">
                      <span style={{ color: "cornflowerblue" }}>{masterSymbol}</span>{" "}
                      <span className="text-danger">{mOp}</span>
                    </Label>
                    <Input
                      type="number"
                      className="form-control-sm"
                      style={fieldH}
                      value={form.mBaseRate}
                      readOnly={!editing}
                      onChange={(e) => setField("mBaseRate", e.target.value)}
                    />
                  </FormGroup>
                </Col>
                <Col sm={1}>
                  <FormGroup className="mb-2">
                    <Label className="form-label mb-1">
                      <span style={{ color: "cornflowerblue" }}>{stockSymbol}</span>{" "}
                      <span className="text-danger">{sOp}</span>
                    </Label>
                    <Input
                      type="number"
                      className="form-control-sm"
                      style={fieldH}
                      value={form.sBaseRate}
                      readOnly={!editing}
                      onChange={(e) => setField("sBaseRate", e.target.value)}
                    />
                  </FormGroup>
                </Col>
              </Row>

              <Row className="g-2 mt-1">
                <Col sm={4}>
                  <FormGroup className="mb-2">
                    <Label className="form-label mb-1 fw-semibold">{t("Description")}</Label>
                    <Input
                      type="textarea"
                      rows={3}
                      value={form.desc}
                      readOnly={!editing}
                      onChange={(e) => setField("desc", e.target.value)}
                    />
                  </FormGroup>
                </Col>
                <Col sm={8} className="d-flex align-items-end flex-wrap gap-2 pb-2">
                  <div className="form-check me-2 mb-1">
                    <Input
                      type="checkbox"
                      className="form-check-input"
                      id="editAutoAdjust"
                      checked={form.autoAdjust}
                      disabled={!editing}
                      onChange={(e) => setField("autoAdjust", e.target.checked)}
                    />
                    <Label className="form-check-label" htmlFor="editAutoAdjust">
                      {t("Auto Adjust")}
                    </Label>
                  </div>
                  {!editing ? (
                    <Button color="secondary" size="sm" onClick={enableEdit}>
                      {t("Edit")}
                    </Button>
                  ) : (
                    <Button color="outline-secondary" size="sm" onClick={cancelEdit}>
                      {t("Cancel")}
                    </Button>
                  )}
                  <Button
                    color="primary"
                    size="sm"
                    disabled={!editing || submitting}
                    onClick={handleUpdateInvoice}
                  >
                    {submitting ? t("Updating...") : t("Update Invoice")}
                  </Button>
                </Col>
              </Row>
            </CardBody>
          </Card>

          <Card className="shadow-sm border-0 rounded-3">
            <CardBody>
              <div className="table-responsive" style={{ maxHeight: 420, overflow: "auto" }}>
                <Table className="table table-sm table-bordered table-striped align-middle mb-0">
                  <thead className="table-light sticky-top">
                    <tr>
                      <th />
                      <th>
                        <Input
                          className="form-control-sm text-end"
                          style={{ color: "cornflowerblue", ...fieldH }}
                          value={`${t("Total")}:`}
                          readOnly
                        />
                      </th>
                      <th />
                      <th />
                      <th>
                        <Input
                          className="form-control-sm text-end"
                          style={{ color: "cornflowerblue", ...fieldH }}
                          value={formatCarat(totals.carats, caratFormat)}
                          readOnly
                        />
                      </th>
                      <th />
                      <th>
                        <Input
                          className="form-control-sm text-end"
                          style={{ color: "cornflowerblue", ...fieldH }}
                          value={fmtNum(totals.usd)}
                          readOnly
                        />
                      </th>
                      <th>
                        <Input
                          className="form-control-sm text-end"
                          style={{ color: "cornflowerblue", ...fieldH }}
                          value={totals.usd ? fmtNum(totals.inr / totals.usd) : "0.00"}
                          readOnly
                        />
                      </th>
                      <th>
                        <Input
                          className="form-control-sm text-end"
                          style={{ color: "cornflowerblue", ...fieldH }}
                          value={fmtNum(totals.inr)}
                          readOnly
                        />
                      </th>
                      {extraCurrencies.map((c) => (
                        <React.Fragment key={`tot-inv-${c.id}`}>
                          <th>
                            <Input
                              className="form-control-sm text-end"
                              style={{ color: "cornflowerblue", ...fieldH }}
                              value={fmtNum(totals.extra[c.id]?.rate || 0)}
                              readOnly
                            />
                          </th>
                          <th>
                            <Input
                              className="form-control-sm text-end"
                              style={{ color: "cornflowerblue", ...fieldH }}
                              value={fmtNum(totals.extra[c.id]?.amt || 0)}
                              readOnly
                            />
                          </th>
                        </React.Fragment>
                      ))}
                      <th>
                        <Input
                          className="form-control-sm text-end"
                          style={{ color: "cornflowerblue", ...fieldH }}
                          value={fmtNum(totals.adjUsd)}
                          readOnly
                        />
                      </th>
                      <th>
                        <Input
                          className="form-control-sm text-end"
                          style={{ color: "cornflowerblue", ...fieldH }}
                          value={
                            totals.adjUsd ? fmtNum(totals.adjInr / totals.adjUsd) : fmtNum(form.mBaseRate)
                          }
                          readOnly
                        />
                      </th>
                      <th>
                        <Input
                          className="form-control-sm text-end"
                          style={{ color: "cornflowerblue", ...fieldH }}
                          value={fmtNum(totals.adjInr)}
                          readOnly
                        />
                      </th>
                      {extraCurrencies.map((c) => (
                        <th key={`tot-adj-${c.id}`}>
                          <Input
                            className="form-control-sm text-end"
                            style={{ color: "cornflowerblue", ...fieldH }}
                            value={fmtNum(totals.extra[c.id]?.adj || 0)}
                            readOnly
                          />
                        </th>
                      ))}
                      <th>
                        <Input
                          className="form-control-sm text-end"
                          style={{ color: "cornflowerblue", ...fieldH }}
                          value={fmtNum(totals.remUsd)}
                          readOnly
                        />
                      </th>
                      <th>
                        <Input
                          className="form-control-sm text-end"
                          style={{ color: "cornflowerblue", ...fieldH }}
                          value={fmtNum(totals.remInr)}
                          readOnly
                        />
                      </th>
                      {extraCurrencies.map((c) => (
                        <th key={`tot-rem-${c.id}`}>
                          <Input
                            className="form-control-sm text-end"
                            style={{ color: "cornflowerblue", ...fieldH }}
                            value={fmtNum(totals.extra[c.id]?.rem || 0)}
                            readOnly
                          />
                        </th>
                      ))}
                      <th>
                        <Input
                          className="form-control-sm text-end"
                          style={{ color: "red", ...fieldH }}
                          value={fmtNum(totals.unapplied)}
                          readOnly
                        />
                      </th>
                      <th />
                    </tr>
                    <tr>
                      <th>{t("Date")}</th>
                      <th>{t("InvNo")}</th>
                      <th>{t("DueDate")}</th>
                      <th>{t("BillNo")}</th>
                      <th className="text-end">{t("Carats")}</th>
                      <th>{t("Inv.Cur")}</th>
                      <th className="text-end">
                        {stockSymbol} {t("Amount")}
                      </th>
                      <th className="text-end">{t("Base Rate")}</th>
                      <th className="text-end">
                        {masterSymbol} {t("Amount")}
                      </th>
                      {extraCurrencies.map((c) => (
                        <React.Fragment key={`hdr-inv-${c.id}`}>
                          <th className="text-end text-nowrap">
                            {c.symbol} {t("Rate")}
                          </th>
                          <th className="text-end text-nowrap">
                            {c.symbol} {t("Amount")}
                          </th>
                        </React.Fragment>
                      ))}
                      <th className="text-end">
                        {t("Adj")} {stockSymbol} {t("Amt")}
                      </th>
                      <th className="text-end">
                        {t("Pay")} {masterSymbol} {t("Rate")}
                      </th>
                      <th className="text-end">
                        {t("Adj")} {masterSymbol} {t("Amt")}
                      </th>
                      {extraCurrencies.map((c) => (
                        <th key={`hdr-adj-${c.id}`} className="text-end text-nowrap">
                          {t("Adj")} {c.symbol} {t("Amt")}
                        </th>
                      ))}
                      <th className="text-end">
                        {t("Rem")} {stockSymbol} {t("Amt")}
                      </th>
                      <th className="text-end">
                        {t("Rem")} {masterSymbol} {t("Amt")}
                      </th>
                      {extraCurrencies.map((c) => (
                        <th key={`hdr-rem-${c.id}`} className="text-end text-nowrap">
                          {t("Rem")} {c.symbol} {t("Amt")}
                        </th>
                      ))}
                      <th>{t("TrnType")}</th>
                      <th>{t("InvCode")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingRows.length === 0 ? (
                      <tr>
                        <td colSpan={16 + extraCurrencies.length * 4} className="text-center text-muted py-3">
                          {t("No data available in table")}
                        </td>
                      </tr>
                    ) : (
                      pendingRows.map((row, idx) => (
                        <tr key={`${row.InvCode}-${idx}`}>
                          <td className="text-nowrap">{fmtDate(row.Date)}</td>
                          <td>{row.InvNo}</td>
                          <td className="text-nowrap">{fmtDate(row.DueDate)}</td>
                          <td>{row.BillNo}</td>
                          <td className="text-end">{formatCarat(row.TotCts, caratFormat)}</td>
                          <td>{row.Symbol}</td>
                          <td>
                            <Input
                              type="text"
                              className="form-control-sm text-end"
                              style={{
                                ...fieldH,
                                backgroundColor: activePayMode.kind === "stock" ? "#fed49c" : undefined
                              }}
                              value={fmtNum(row.SCurAmt)}
                              readOnly
                            />
                          </td>
                          <td className="text-end">{fmtNum(row.BaseRate)}</td>
                          <td>
                            <Input
                              type="text"
                              className="form-control-sm text-end"
                              style={{
                                ...fieldH,
                                backgroundColor: activePayMode.kind === "master" ? "#fed49c" : undefined
                              }}
                              value={fmtNum(row.MCurAmt)}
                              readOnly
                            />
                          </td>
                          {extraCurrencies.map((c) => {
                            const isActiveExtra =
                              activePayMode.kind === "extra" && String(activePayMode.extraCur?.id) === String(c.id);
                            return (
                              <React.Fragment key={`row-inv-${c.id}`}>
                                <td className="text-end text-nowrap">{fmtNum(getExtraRateForRow(c, row))}</td>
                                <td>
                                  <Input
                                    type="text"
                                    className="form-control-sm text-end"
                                    style={{
                                      ...fieldH,
                                      backgroundColor: isActiveExtra ? "#fed49c" : undefined
                                    }}
                                    value={fmtNum(getExtraInvoiceAmt(row, c))}
                                    readOnly
                                  />
                                </td>
                              </React.Fragment>
                            );
                          })}
                          <td>
                            <Input
                              type="number"
                              className="form-control-sm text-end"
                              style={{
                                ...fieldH,
                                backgroundColor: activePayMode.kind === "stock" ? "#98ecc2" : undefined
                              }}
                              value={row.AdUSDAmount}
                              readOnly={!editing || activePayMode.kind !== "stock"}
                              onClick={() => activePayMode.kind === "stock" && autoFillRow(idx, "AdUSDAmount")}
                              onChange={(e) => updatePendingRow(idx, "AdUSDAmount", e.target.value)}
                            />
                          </td>
                          <td className="text-end">{fmtNum(row.PayINRRate || row.BaseRate)}</td>
                          <td>
                            <Input
                              type="number"
                              className="form-control-sm text-end"
                              style={{
                                ...fieldH,
                                backgroundColor: activePayMode.kind === "master" ? "#98ecc2" : undefined
                              }}
                              value={row.AdINRCurAmt}
                              readOnly={!editing || activePayMode.kind !== "master"}
                              onClick={() => activePayMode.kind === "master" && autoFillRow(idx, "AdINRCurAmt")}
                              onChange={(e) => updatePendingRow(idx, "AdINRCurAmt", e.target.value)}
                            />
                          </td>
                          {extraCurrencies.map((c) => {
                            const isActiveExtra =
                              activePayMode.kind === "extra" && String(activePayMode.extraCur?.id) === String(c.id);
                            return (
                              <td key={`row-adj-${c.id}`}>
                                <Input
                                  type="number"
                                  className="form-control-sm text-end"
                                  style={{
                                    ...fieldH,
                                    backgroundColor: isActiveExtra ? "#98ecc2" : undefined
                                  }}
                                  value={row.AdExtraAmts?.[c.id] ?? 0}
                                  readOnly={!editing || !isActiveExtra}
                                  onClick={() => isActiveExtra && autoFillRow(idx, "AdExtraAmt", c.id)}
                                  onChange={(e) => updatePendingRow(idx, "AdExtraAmt", e.target.value, c.id)}
                                />
                              </td>
                            );
                          })}
                          <td>
                            <Input
                              type="text"
                              className="form-control-sm text-end"
                              style={{
                                ...fieldH,
                                backgroundColor: activePayMode.kind === "stock" ? "#FFCCCB" : undefined
                              }}
                              value={fmtNum(row.RemUSDAmount)}
                              readOnly
                            />
                          </td>
                          <td>
                            <Input
                              type="text"
                              className="form-control-sm text-end"
                              style={{
                                ...fieldH,
                                backgroundColor: activePayMode.kind === "master" ? "#FFCCCB" : undefined
                              }}
                              value={fmtNum(row.RemINRCurAmt)}
                              readOnly
                            />
                          </td>
                          {extraCurrencies.map((c) => {
                            const isActiveExtra =
                              activePayMode.kind === "extra" && String(activePayMode.extraCur?.id) === String(c.id);
                            const remVal =
                              row.RemExtraAmts?.[c.id] !== undefined
                                ? row.RemExtraAmts[c.id]
                                : getExtraInvoiceAmt(row, c) - toNum(row.AdExtraAmts?.[c.id]);
                            return (
                              <td key={`row-rem-${c.id}`}>
                                <Input
                                  type="text"
                                  className="form-control-sm text-end"
                                  style={{
                                    ...fieldH,
                                    backgroundColor: isActiveExtra ? "#FFCCCB" : undefined
                                  }}
                                  value={fmtNum(remVal)}
                                  readOnly
                                />
                              </td>
                            );
                          })}
                          <td>{row.TrnType}</td>
                          <td>{row.InvCode}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </Table>
              </div>
            </CardBody>
          </Card>
        </Container>
        <ToastContainer autoClose={2000} />
      </div>
    </React.Fragment>
  );
};

export default PaymentEditForm;
