import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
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
import Select from "react-select";
import { toast, ToastContainer } from "react-toastify";

import BreadCrumb from "../../../../Components/Common/BreadCrumb";
import { exportToExcel, loadXlsx } from "../../../../helpers/excel_helper";
import {
  addJewelleryQuotation,
  editJewelleryQuotation,
  getAccGrpMasters,
  getCurrencyRates,
  getJewelleryQuotationDetail,
  getJewelleryQuotationItemFromList,
  getJewelleryQuotationItemRates,
  getJewelleryQuotationLotDetail,
  getJewelleryQuotationPageData,
  getJewelleryQuotationStockList
} from "../../../../helpers/fakebackend_helper";
import { fetchPartyDueDays } from "../../../../helpers/partyDueDaysHelper";
import useCompanyCurrencySymbols from "../../../../Components/Hooks/useCompanyCurrencySymbols";
import { calcCommissionPerFromAmount, formatCommissionDisplay } from "../../../../helpers/commissionAmount";
import { resolveJewMediaUrl } from "../../../StockAccount/JewStockMaster/JewStockMediaPreview";

const DIAMOND_COST_OPTIONS = [
  { value: "AskingRate", label: "AskingRate" },
  { value: "PurchaseRate", label: "PurchaseRate" },
  { value: "ActualRate", label: "ActualRate" },
  { value: "B2BRate", label: "B2BRate" },
  { value: "B2CRate", label: "B2CRate" },
  { value: "BottomRate", label: "BottomRate" }
];

const FIELD_HEIGHT = 34;
const INPUT_STYLE = { height: FIELD_HEIGHT, fontSize: 13 };
const LABEL_STYLE = {
  fontSize: 12,
  fontWeight: 600,
  minHeight: 20,
  lineHeight: "20px",
  marginBottom: 4,
  display: "flex",
  alignItems: "center",
  gap: 6
};

const SELECT_STYLES = {
  control: (base, state) => ({
    ...base,
    minHeight: FIELD_HEIGHT,
    height: FIELD_HEIGHT,
    fontSize: 13,
    borderColor: state.isFocused ? "#86b7fe" : "var(--vz-input-border-custom, #ced4da)",
    boxShadow: state.isFocused ? "0 0 0 0.15rem rgba(13,110,253,.15)" : "none"
  }),
  valueContainer: (base) => ({
    ...base,
    height: FIELD_HEIGHT - 2,
    padding: "0 8px",
    display: "flex",
    alignItems: "center"
  }),
  input: (base) => ({ ...base, margin: 0, padding: 0, fontSize: 13 }),
  indicatorsContainer: (base) => ({ ...base, height: FIELD_HEIGHT - 2 }),
  dropdownIndicator: (base) => ({ ...base, padding: "0 6px" }),
  clearIndicator: (base) => ({ ...base, padding: "0 4px" }),
  singleValue: (base) => ({ ...base, fontSize: 13 }),
  placeholder: (base) => ({ ...base, fontSize: 13 }),
  menuPortal: (base) => ({ ...base, zIndex: 9999 }),
  menu: (base) => ({ ...base, zIndex: 9999, fontSize: 13, marginTop: 2 })
};

const todayIso = () => new Date().toISOString().substr(0, 10);

const toLocalDateStr = (val) => {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const addDaysIso = (isoDate, days) => {
  if (!isoDate) return todayIso();
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return todayIso();
  d.setDate(d.getDate() + (parseInt(days, 10) || 0));
  return toLocalDateStr(d);
};

const toNum = (v, fallback = 0) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
};

const round2 = (v) => Math.round(toNum(v) * 100) / 100;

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

const calcItemAmount = (pcs, rate, less1, less2, less3) => {
  let amount = toNum(pcs) * toNum(rate);
  if (toNum(less1) !== 0) amount = (amount * (100 + toNum(less1))) / 100;
  if (toNum(less2) !== 0) amount = (amount * (100 + toNum(less2))) / 100;
  if (toNum(less3) !== 0) amount = (amount * (100 + toNum(less3))) / 100;
  return round2(amount);
};

/** Compute Diamond / Gold / Labour breakdown from SP_H_GetItemRatesPivot rows (MVC parity). */
const computeRateBreakdown = (rateRows, costType, goldPrice) => {
  if (!Array.isArray(rateRows) || rateRows.length === 0) return null;

  let diamondAmt = 0;
  for (let i = 0; i < rateRows.length; i++) {
    const row = rateRows[i];
    const rType = getVal(row, "RateType", "rateType");
    if (String(rType).toLowerCase() === String(costType).toLowerCase()) {
      const nextDia = rateRows
        .slice(i + 1)
        .find((x) => String(getVal(x, "RateType", "rateType")).toLowerCase() === "diamondcarats");
      const price = toNum(getVal(row, "Price", "price"));
      const carats = toNum(getVal(nextDia, "Price", "price"));
      diamondAmt += price * carats;
    }
  }

  const netWtRow = rateRows.find(
    (x) => String(getVal(x, "RateType", "rateType")).toLowerCase() === "netweight"
  );
  const labourRow = rateRows.find(
    (x) => String(getVal(x, "RateType", "rateType")).toLowerCase() === "totalmakingcharges"
  );

  const goldWt = toNum(getVal(netWtRow, "Price", "price"));
  const labour = toNum(getVal(labourRow, "Price", "price"));
  const goldAmt = toNum(goldPrice) * goldWt;
  const totalRate = round2(diamondAmt + goldAmt + labour);

  return {
    diamondAmt: round2(diamondAmt),
    goldAmt: round2(goldAmt),
    labour: round2(labour),
    totalRate
  };
};

const EMPTY_ITEM = {
  lotNo: "",
  itemName: "",
  pcs: "1",
  rate: "",
  less1: "0",
  less2: "0",
  less3: "0",
  amount: "",
  imagePath: ""
};

export default function JewQuotationForm({ mode = "add" }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const editId = Number(searchParams.get("Id") || searchParams.get("id") || searchParams.get("ID") || 0);
  const queryMode = (searchParams.get("Mode") || searchParams.get("mode") || "").toLowerCase();
  const isView = queryMode === "view";
  const isEdit = mode === "edit" && editId > 0;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Dropdown options
  const [typeOptions, setTypeOptions] = useState([]);
  const [subTypeOptions, setSubTypeOptions] = useState([]);
  const [categoryOptions, setCategoryOptions] = useState([]);
  const [currencyOptions, setCurrencyOptions] = useState([]);
  const [bankAddressOptions, setBankAddressOptions] = useState([]);
  const [partyOptions, setPartyOptions] = useState([]);
  const [vatApplicable, setVatApplicable] = useState(false);
  const [gstApplicable, setGstApplicable] = useState(false);

  // Header state
  const [trnDate, setTrnDate] = useState(todayIso());
  const [roundDate, setRoundDate] = useState(todayIso());
  const [invNo, setInvNo] = useState("");
  const [billNo, setBillNo] = useState("");
  const [invType, setInvType] = useState("");
  const [subType, setSubType] = useState("");
  const [category, setCategory] = useState("");
  const [party, setParty] = useState(null);
  const [dueDays, setDueDays] = useState("0");
  const [dueDate, setDueDate] = useState(todayIso());
  const [currency, setCurrency] = useState("");
  const [baseRate, setBaseRate] = useState("1");
  const [sBaseRate, setSBaseRate] = useState("1");
  const [mOp, setMOp] = useState("*");
  const [sOp, setSOp] = useState("*");
  const { masterSymbol, stockSymbol } = useCompanyCurrencySymbols();
  const mSym = masterSymbol || "INR";
  const sSym = stockSymbol || "USD";
  const [commission, setCommission] = useState(null);
  const [commissionPer, setCommissionPer] = useState("0");
  const [commissionAmount, setCommissionAmount] = useState("0.00");
  const [broker, setBroker] = useState(null);
  const [brokerPer, setBrokerPer] = useState("0");
  const [brokerAmount, setBrokerAmount] = useState("0.00");
  const [salesPerson, setSalesPerson] = useState("");
  const [invDisc, setInvDisc] = useState("");
  const [bankAddress, setBankAddress] = useState("");

  // Dynamic Quotation rate fields
  const [goldRate, setGoldRate] = useState("");
  const [diamondCostType, setDiamondCostType] = useState("AskingRate");
  const [diamondAmountDisplay, setDiamondAmountDisplay] = useState("");
  const [goldAmountDisplay, setGoldAmountDisplay] = useState("");
  const [labourCostDisplay, setLabourCostDisplay] = useState("");

  // Totals / Tax fields
  const [plusMinusAmount, setPlusMinusAmount] = useState("0");
  const [vatPer, setVatPer] = useState("0");
  const [vatAmount, setVatAmount] = useState("0");
  const [cgstPer, setCgstPer] = useState("0");
  const [sgstPer, setSgstPer] = useState("0");
  const [igstPer, setIgstPer] = useState("0");

  // Item grid state
  const [items, setItems] = useState([]);
  const [itemForm, setItemForm] = useState(EMPTY_ITEM);
  const [editingIdx, setEditingIdx] = useState(-1);
  const [stockOptions, setStockOptions] = useState([]);
  const [stockSearching, setStockSearching] = useState(false);
  const stockTimerRef = useRef(null);
  const ratesCacheRef = useRef({});

  // Bulk Paste Lots, Excel Import & Image Modal
  const [bulkText, setBulkText] = useState("");
  const [bulkLoading, setBulkLoading] = useState(false);
  const [excelModal, setExcelModal] = useState(false);
  const [excelFile, setExcelFile] = useState(null);
  const [excelLoading, setExcelLoading] = useState(false);
  const [previewImg, setPreviewImg] = useState("");
  const partySearchTimerRef = useRef(null);

  const handleAccountSearch = useCallback((inputValue, { action }) => {
    if (action !== "input-change") return;
    const term = (inputValue || "").trim();
    if (term.length < 2) return;
    if (partySearchTimerRef.current) clearTimeout(partySearchTimerRef.current);
    partySearchTimerRef.current = setTimeout(async () => {
      try {
        const res = await getAccGrpMasters(term);
        const raw = res?.Data || res?.data || res || [];
        if (Array.isArray(raw) && raw.length > 0) {
          const mapped = raw
            .map((a) => ({
              value: String(getVal(a, "AccGrpCode", "accGrpCode", "ID", "id")),
              label: String(getVal(a, "AccGrpName", "accGrpName", "Name", "name"))
            }))
            .filter((a) => a.value && a.label);
          setPartyOptions((prev) => {
            const byId = new Map(prev.map((p) => [p.value, p]));
            mapped.forEach((m) => byId.set(m.value, m));
            return Array.from(byId.values());
          });
        }
      } catch {
        // ignore
      }
    }, 300);
  }, []);

  useEffect(() => {
    document.title = `${t(
      isView ? "View Jewellery Quotation" : isEdit ? "Edit Jewellery Quotation" : "Add Jewellery Quotation"
    )} | DiaJewSoft`;
  }, [isEdit, isView, t]);

  const loadCurrencyRates = useCallback(async (curId, keepRates = false) => {
    if (!curId) return;
    try {
      const res = await getCurrencyRates(curId);
      const list = res?.Data || res?.data;
      const row = Array.isArray(list) ? list[0] : (list && typeof list === "object" ? list : res);
      if (!row) return;
      if (!keepRates) {
        const bRate = getVal(row, "baseRate", "BaseRate", "MasterCurrencyRate", "masterCurrencyRate");
        const sbRate = getVal(row, "sBaseRate", "SBaseRate", "StockCurrencyRate", "stockCurrencyRate");
        if (bRate !== "") setBaseRate(String(bRate));
        if (sbRate !== "") setSBaseRate(String(sbRate));
      }
      const nextMOp = getVal(row, "MasterCurrencyOperator", "masterCurrencyOperator");
      const nextSOp = getVal(row, "StockCurrencyOperator", "stockCurrencyOperator");
      if (nextMOp) setMOp(nextMOp);
      if (nextSOp) setSOp(nextSOp);
    } catch {
      // ignore
    }
  }, []);

  // Load initial page data + accounts + detail (if Edit/View)
  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      setLoading(true);
      try {
        const [pageRes, accRes] = await Promise.all([
          getJewelleryQuotationPageData(),
          getAccGrpMasters()
        ]);
        if (cancelled) return;

        const pd = pageRes?.Data || pageRes?.data || {};
        const toNameOpts = (arr = []) =>
          (arr || []).map((x) => ({
            value: String(getVal(x, "Name", "TextName") || getVal(x, "ID")),
            label: String(getVal(x, "Name", "TextName") || getVal(x, "ID"))
          }));
        const toIdOpts = (arr = []) =>
          (arr || []).map((x) => ({
            value: String(getVal(x, "ID", "Id", "id")),
            label: String(getVal(x, "Name", "TextName") || getVal(x, "ID"))
          }));

        const tOpts = toNameOpts(pd.Type || pd.type);
        const stOpts = toNameOpts(pd.SubType || pd.subType);
        const catOpts = toNameOpts(pd.Category || pd.category);
        const curOpts = toIdOpts(pd.CurrencyList || pd.currencyList);
        const bankOpts = toIdOpts(pd.BankAddressList || pd.bankAddressList);

        setTypeOptions(tOpts);
        setSubTypeOptions(stOpts);
        setCategoryOptions(catOpts);
        setCurrencyOptions(curOpts);
        setBankAddressOptions(bankOpts);
        setVatApplicable(Boolean(pd.VatApplicable ?? pd.vatApplicable));
        setGstApplicable(Boolean(pd.GstApplicable ?? pd.gstApplicable));

        const accRaw = accRes?.Data || accRes?.data || accRes || [];
        const accList = (Array.isArray(accRaw) ? accRaw : [])
          .map((a) => ({
            value: String(getVal(a, "AccGrpCode", "accGrpCode", "ID", "id")),
            label: String(getVal(a, "AccGrpName", "accGrpName", "Name", "name"))
          }))
          .filter((a) => a.value && a.label);
        setPartyOptions(accList);

        if (isEdit) {
          const detRes = await getJewelleryQuotationDetail(editId);
          if (cancelled) return;
          if (!(detRes?.success || detRes?.Success)) {
            toast.error(detRes?.Data || detRes?.data || t("Quotation not found."));
            navigate("/jewquat/jew-quat-list");
            return;
          }
          const detail = detRes.Data || detRes.data || {};
          const h = detail.Header || detail.header || {};
          const detItems = detail.Items || detail.items || [];

          const td = toLocalDateStr(getVal(h, "TrnDate")) || todayIso();
          const rd = toLocalDateStr(getVal(h, "RoundDate")) || td;
          const dd = toLocalDateStr(getVal(h, "DueDate")) || td;

          setTrnDate(td);
          setRoundDate(rd);
          setDueDate(dd);
          setDueDays(String(getVal(h, "DueDays") || "0"));
          setInvNo(String(getVal(h, "InvNo") || ""));
          setBillNo(String(getVal(h, "BillNo") || ""));
          setInvType(String(getVal(h, "InvType") || ""));
          setSubType(String(getVal(h, "SubType") || ""));
          setCategory(String(getVal(h, "Category") || ""));

          const pCode = String(getVal(h, "PartyCode") || "");
          const pName = String(getVal(h, "PartyName") || "");
          if (pCode && pCode !== "0") {
            setParty(accList.find((x) => x.value === pCode) || { value: pCode, label: pName || pCode });
          }

          const aCode = String(getVal(h, "AdatCode") || "");
          const aName = String(getVal(h, "AdatName") || "");
          if (aCode && aCode !== "0") {
            setCommission(accList.find((x) => x.value === aCode) || { value: aCode, label: aName || aCode });
          }
          setCommissionPer(String(getVal(h, "AdatPer") || "0"));
          setCommissionAmount(Number(getVal(h, "AdatAmount") || 0).toFixed(2));

          const bCode = String(getVal(h, "BrokerCode") || "");
          const bName = String(getVal(h, "BrokerName") || "");
          if (bCode && bCode !== "0") {
            setBroker(accList.find((x) => x.value === bCode) || { value: bCode, label: bName || bCode });
          }
          setBrokerPer(String(getVal(h, "BrokerPer") || "0"));
          setBrokerAmount(Number(getVal(h, "BrokerAmount") || 0).toFixed(2));

          setSalesPerson(String(getVal(h, "SalesPerson") || ""));
          setInvDisc(String(getVal(h, "InvDisc") || ""));

          const bId = String(getVal(h, "BankID", "Address") || "");
          if (bId && bId !== "0") setBankAddress(bId);

          const curId = String(getVal(h, "CurCode") || pd.DefaultCurrencyCode || "");
          setCurrency(curId);
          setBaseRate(String(getVal(h, "BaseRate") || "1"));
          setSBaseRate(String(getVal(h, "SBaseRate") || "1"));
          await loadCurrencyRates(curId, true);

          const gRate = getVal(h, "GoldRate");
          setGoldRate(gRate !== "" && Number(gRate) !== 0 ? String(gRate) : "");
          setDiamondCostType(String(getVal(h, "DiamondCostType") || "AskingRate"));
          const lCost = getVal(h, "LabourCost");
          setLabourCostDisplay(lCost !== "" && Number(lCost) !== 0 ? Number(lCost).toFixed(2) : "");

          setPlusMinusAmount(String(getVal(h, "PlusMinusAmount") || "0"));
          setVatPer(String(getVal(h, "VatPer") || "0"));
          setVatAmount(String(getVal(h, "VatAmount") || "0"));
          setCgstPer(String(getVal(h, "CGSTPer") || "0"));
          setSgstPer(String(getVal(h, "SGSTPer") || "0"));
          setIgstPer(String(getVal(h, "IGSTPer") || "0"));

          setItems(
            (detItems || []).map((it) => ({
              lotNo: String(getVal(it, "LotNo") || ""),
              itemName: String(getVal(it, "ItemName") || ""),
              pcs: Number(getVal(it, "Pcs") || 0),
              rate: Number(getVal(it, "Rate") || 0),
              less1: Number(getVal(it, "Less1") || 0),
              less2: Number(getVal(it, "Less2") || 0),
              less3: Number(getVal(it, "Less3") || 0),
              amount: Number(getVal(it, "Amount") || 0),
              imagePath: String(getVal(it, "ImagePath") || "")
            }))
          );
        } else {
          if (tOpts.length > 0) setInvType(tOpts[0].value);
          if (catOpts.length > 0) setCategory(catOpts[0].value);
          if (bankOpts.length > 0) setBankAddress(bankOpts[0].value);
          const defCur = String(pd.DefaultCurrencyCode || pd.defaultCurrencyCode || (curOpts[0]?.value || ""));
          setCurrency(defCur);
          if (defCur) await loadCurrencyRates(defCur, false);
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) toast.error(t("Failed to load quotation data."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    init();
    return () => {
      cancelled = true;
    };
  }, [isEdit, editId, loadCurrencyRates, navigate, t]);

  // Helper: fetch and cache item rates from SP_H_GetItemRatesPivot
  const fetchRatesForStock = useCallback(async (stockId) => {
    const key = String(stockId || "").trim().toUpperCase();
    if (!key) return [];
    if (ratesCacheRef.current[key]) return ratesCacheRef.current[key];
    try {
      const res = await getJewelleryQuotationItemRates(stockId);
      const data = res?.Data || res?.data || [];
      if (Array.isArray(data) && data.length > 0) {
        ratesCacheRef.current[key] = data;
      }
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }, []);

  // Recalculate current item input + all existing rows when Gold Price or Diamond Cost Type changes
  const applyDynamicPricing = useCallback(
    async (nextGoldRate, nextCostType, activeLotNo = null) => {
      const targetLot = activeLotNo !== null ? activeLotNo : itemForm.lotNo;
      if (targetLot) {
        const rateRows = await fetchRatesForStock(targetLot);
        const breakdown = computeRateBreakdown(rateRows, nextCostType, nextGoldRate);
        if (breakdown && breakdown.totalRate > 0) {
          setDiamondAmountDisplay(breakdown.diamondAmt.toFixed(2));
          setGoldAmountDisplay(breakdown.goldAmt.toFixed(2));
          setLabourCostDisplay(breakdown.labour.toFixed(2));
          setItemForm((prev) => {
            if (prev.lotNo !== targetLot) return prev;
            const rateStr = breakdown.totalRate.toFixed(2);
            const amt = calcItemAmount(prev.pcs, rateStr, prev.less1, prev.less2, prev.less3);
            return { ...prev, rate: rateStr, amount: amt.toFixed(2) };
          });
        }
      }

      if (items.length > 0) {
        const updated = await Promise.all(
          items.map(async (row) => {
            const rateRows = await fetchRatesForStock(row.lotNo);
            const breakdown = computeRateBreakdown(rateRows, nextCostType, nextGoldRate);
            if (!breakdown || breakdown.totalRate <= 0) return row;
            const newAmount = calcItemAmount(
              row.pcs,
              breakdown.totalRate,
              row.less1,
              row.less2,
              row.less3
            );
            return { ...row, rate: breakdown.totalRate, amount: newAmount };
          })
        );
        setItems(updated);
      }
    },
    [fetchRatesForStock, itemForm.lotNo, items]
  );

  // Totals calculation
  const summary = useMemo(() => {
    const totalPcs = items.reduce((s, r) => s + toNum(r.pcs), 0);
    const totalRate = items.reduce((s, r) => s + toNum(r.rate), 0);
    const totalAmount = round2(items.reduce((s, r) => s + toNum(r.amount), 0));
    const pm = toNum(plusMinusAmount);
    const netAmount = round2(totalAmount + pm);

    const bRate = toNum(baseRate, 1);
    const sbRate = toNum(sBaseRate, 1);
    const netAmtMCur = round2(mOp === "*" ? netAmount * bRate : bRate !== 0 ? netAmount / bRate : netAmount);

    const vAmt = vatApplicable
      ? toNum(vatPer) !== 0
        ? round2((netAmtMCur * toNum(vatPer)) / 100)
        : round2(vatAmount)
      : 0;
    const cAmt = gstApplicable ? round2((netAmtMCur * toNum(cgstPer)) / 100) : 0;
    const sAmt = gstApplicable ? round2((netAmtMCur * toNum(sgstPer)) / 100) : 0;
    const iAmt = gstApplicable ? round2((netAmtMCur * toNum(igstPer)) / 100) : 0;

    const finalMAmount = round2(netAmtMCur + vAmt + cAmt + sAmt + iAmt);
    const finalSAmount = round2(
      sOp === "*" ? netAmount * sbRate : sbRate !== 0 ? netAmount / sbRate : netAmount
    );
    const finalPayRecAmount = round2(
      mOp === "*" ? (bRate !== 0 ? finalMAmount / bRate : finalMAmount) : finalMAmount * bRate
    );

    return {
      totalPcs,
      totalRate,
      totalAmount,
      netAmount,
      netAmtMCur,
      vAmt,
      cAmt,
      sAmt,
      iAmt,
      finalMAmount,
      finalSAmount,
      finalPayRecAmount
    };
  }, [
    items,
    plusMinusAmount,
    baseRate,
    sBaseRate,
    mOp,
    sOp,
    vatApplicable,
    vatPer,
    vatAmount,
    gstApplicable,
    cgstPer,
    sgstPer,
    igstPer
  ]);

  // Recalculate Commission & Broker amount when Net Amount or % changes
  useEffect(() => {
    const cPer = toNum(commissionPer);
    if (cPer !== 0) {
      setCommissionAmount(round2((summary.netAmount * cPer) / 100).toFixed(2));
    }
    const bPer = toNum(brokerPer);
    if (bPer !== 0) {
      setBrokerAmount(round2((summary.netAmount * bPer) / 100).toFixed(2));
    }
  }, [summary.netAmount, commissionPer, brokerPer]);

  // Stock search
  const handleStockInputChange = (inputValue, { action }) => {
    if (action !== "input-change") return;
    if (stockTimerRef.current) clearTimeout(stockTimerRef.current);
    const q = (inputValue || "").trim();
    if (!q) {
      setStockOptions([]);
      return;
    }
    stockTimerRef.current = setTimeout(async () => {
      setStockSearching(true);
      try {
        const res = await getJewelleryQuotationStockList(q);
        const list = res?.Data || res?.data || [];
        setStockOptions(
          (Array.isArray(list) ? list : []).map((o) => ({
            value: String(o.id || o.text || ""),
            label: String(o.text || o.id || "")
          }))
        );
      } catch {
        setStockOptions([]);
      } finally {
        setStockSearching(false);
      }
    }, 250);
  };

  const handleStockSelect = async (opt) => {
    const lotNo = opt?.value || "";
    if (!lotNo) {
      setItemForm(EMPTY_ITEM);
      setDiamondAmountDisplay("");
      setGoldAmountDisplay("");
      setLabourCostDisplay("");
      return;
    }
    setItemForm((prev) => ({ ...prev, lotNo }));
    try {
      const [lotRes, rateRows] = await Promise.all([
        getJewelleryQuotationLotDetail({
          LotNo: lotNo,
          SBaseRate: toNum(sBaseRate, 1),
          CurCode: parseInt(currency, 10) || 0
        }),
        fetchRatesForStock(lotNo)
      ]);
      const lotList = lotRes?.Data || lotRes?.data || [];
      const lot = Array.isArray(lotList) ? lotList[0] : lotList;
      const breakdown = computeRateBreakdown(rateRows, diamondCostType, goldRate);

      const pcsVal = lot ? toNum(getVal(lot, "Weight", "Pcs"), 1) : 1;
      const fallbackRate = lot ? toNum(getVal(lot, "Rate"), 0) : 0;
      const finalRate = breakdown && breakdown.totalRate > 0 ? breakdown.totalRate : fallbackRate;

      if (breakdown) {
        setDiamondAmountDisplay(breakdown.diamondAmt.toFixed(2));
        setGoldAmountDisplay(breakdown.goldAmt.toFixed(2));
        setLabourCostDisplay(breakdown.labour.toFixed(2));
      }

      const l1 = toNum(itemForm.less1);
      const l2 = toNum(itemForm.less2);
      const l3 = toNum(itemForm.less3);
      const amt = calcItemAmount(pcsVal, finalRate, l1, l2, l3);

      setItemForm((prev) => ({
        ...prev,
        lotNo,
        itemName: String(getVal(lot, "ItemName") || prev.itemName || lotNo),
        pcs: pcsVal > 0 ? String(pcsVal) : "1",
        rate: finalRate > 0 ? finalRate.toFixed(2) : "",
        amount: amt.toFixed(2),
        imagePath: String(getVal(lot, "ImagePath") || "")
      }));
    } catch {
      toast.error(t("Failed to load stock details."));
    }
  };

  const updateItemField = (field, val) => {
    setItemForm((prev) => {
      const next = { ...prev, [field]: val };
      if (["pcs", "rate", "less1", "less2", "less3"].includes(field)) {
        next.amount = calcItemAmount(next.pcs, next.rate, next.less1, next.less2, next.less3).toFixed(2);
      }
      return next;
    });
  };

  const handleAddItem = () => {
    const lotNo = itemForm.lotNo.trim();
    const pcs = toNum(itemForm.pcs);
    const rate = toNum(itemForm.rate);

    if (!lotNo) {
      toast.warning(t("Please select a Stock ID."));
      return;
    }
    if (pcs <= 0 || rate <= 0) {
      toast.warning(t("Pcs and Rate must be greater than 0."));
      return;
    }

    const row = {
      lotNo,
      itemName: itemForm.itemName.trim() || lotNo,
      pcs,
      rate: round2(rate),
      less1: toNum(itemForm.less1),
      less2: toNum(itemForm.less2),
      less3: toNum(itemForm.less3),
      amount: calcItemAmount(pcs, rate, itemForm.less1, itemForm.less2, itemForm.less3),
      imagePath: itemForm.imagePath || ""
    };

    if (editingIdx >= 0) {
      setItems((prev) => prev.map((it, idx) => (idx === editingIdx ? row : it)));
      setEditingIdx(-1);
    } else {
      if (items.some((it) => it.lotNo.toLowerCase() === lotNo.toLowerCase())) {
        toast.warning(`Stock ID ${lotNo} already exists.`);
        return;
      }
      setItems((prev) => [...prev, row]);
    }
    setItemForm(EMPTY_ITEM);
    setDiamondAmountDisplay("");
    setGoldAmountDisplay("");
    setLabourCostDisplay("");
  };

  const handleEditRow = (idx) => {
    const row = items[idx];
    if (!row) return;
    setEditingIdx(idx);
    setItemForm({
      lotNo: row.lotNo,
      itemName: row.itemName,
      pcs: String(row.pcs),
      rate: Number(row.rate || 0).toFixed(2),
      less1: String(row.less1 || 0),
      less2: String(row.less2 || 0),
      less3: String(row.less3 || 0),
      amount: Number(row.amount || 0).toFixed(2),
      imagePath: row.imagePath || ""
    });
  };

  const handleDeleteRow = (idx) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
    if (editingIdx === idx) {
      setEditingIdx(-1);
      setItemForm(EMPTY_ITEM);
    }
  };

  const handleBulkAdd = async () => {
    if (!bulkText.trim()) {
      toast.warning(t("Please enter Stock IDs."));
      return;
    }
    setBulkLoading(true);
    try {
      const res = await getJewelleryQuotationItemFromList({
        LotNo: bulkText,
        Less1: toNum(itemForm.less1),
        Less2: toNum(itemForm.less2),
        Less3: toNum(itemForm.less3),
        SBaseRate: toNum(sBaseRate, 1),
        CurCode: parseInt(currency, 10) || 0,
        Items: items.map((it) => ({
          LotNo: it.lotNo,
          ItemName: it.itemName,
          Pcs: it.pcs,
          Rate: it.rate,
          Less1: it.less1,
          Less2: it.less2,
          Less3: it.less3,
          Amount: it.amount,
          ImagePath: it.imagePath
        }))
      });
      const data = res?.Data || res?.data || {};
      const rows = data.ExcelData || data.excelData || [];
      if (data.Alert || data.alert) {
        toast.warning(data.Alert || data.alert);
      }
      setItems(
        rows.map((it) => ({
          lotNo: String(getVal(it, "LotNo") || ""),
          itemName: String(getVal(it, "ItemName") || ""),
          pcs: Number(getVal(it, "Pcs") || 0),
          rate: Number(getVal(it, "Rate") || 0),
          less1: Number(getVal(it, "Less1") || 0),
          less2: Number(getVal(it, "Less2") || 0),
          less3: Number(getVal(it, "Less3") || 0),
          amount: Number(getVal(it, "Amount") || 0),
          imagePath: String(getVal(it, "ImagePath") || "")
        }))
      );
      setBulkText("");
    } catch {
      toast.error(t("Failed to load stock items."));
    } finally {
      setBulkLoading(false);
    }
  };

  const handleDownloadSampleExcel = async () => {
    const res = await exportToExcel(
      ["LotNo", "MRP", "Back", "Rate"],
      [["STK001", 0, 0, 1200]],
      "GetBackFromExcel",
      "GetBackFromExcel"
    );
    if (!res?.success) toast.error(t("Failed to download sample format."));
  };

  const handleImportExcel = async () => {
    if (!excelFile) {
      toast.warning(t("Please select an Excel file."));
      return;
    }
    setExcelLoading(true);
    try {
      const XLSX = await loadXlsx();
      const buffer = await excelFile.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { defval: "" });

      const rateOverrides = new Map();
      const lotNos = [];
      rows.forEach((r) => {
        const lot = String(
          getVal(r, "LotNo", "lotNo", "Stock_ID", "StockID", "Stock Id", "Lot No") || ""
        ).trim();
        if (!lot) return;
        lotNos.push(lot);
        const rate = toNum(getVal(r, "Rate", "rate"), 0);
        const mrp = toNum(getVal(r, "MRP", "mrp"), 0);
        const back = toNum(getVal(r, "Back", "back"), 0);
        const computedRate = rate > 0 ? rate : (mrp > 0 && back !== 0 ? ((100 + back) * mrp) / 100 : 0);
        if (computedRate > 0) rateOverrides.set(lot.toLowerCase(), computedRate);
      });

      if (lotNos.length === 0) {
        toast.warning(t("No LotNo values found in the Excel file."));
        return;
      }

      const res = await getJewelleryQuotationItemFromList({
        LotNo: lotNos.join(","),
        Less1: toNum(itemForm.less1),
        Less2: toNum(itemForm.less2),
        Less3: toNum(itemForm.less3),
        SBaseRate: toNum(sBaseRate, 1),
        CurCode: parseInt(currency, 10) || 0,
        Items: items.map((it) => ({
          LotNo: it.lotNo,
          ItemName: it.itemName,
          Pcs: it.pcs,
          Rate: it.rate,
          Less1: it.less1,
          Less2: it.less2,
          Less3: it.less3,
          Amount: it.amount,
          ImagePath: it.imagePath
        }))
      });
      const data = res?.Data || res?.data || {};
      const fetched = data.ExcelData || data.excelData || [];
      if (data.Alert || data.alert) {
        toast.warning(data.Alert || data.alert);
      }

      setItems(
        fetched.map((it) => {
          const lot = String(getVal(it, "LotNo") || "");
          const pcs = Number(getVal(it, "Pcs") || 0);
          const l1 = Number(getVal(it, "Less1") || 0);
          const l2 = Number(getVal(it, "Less2") || 0);
          const l3 = Number(getVal(it, "Less3") || 0);
          const override = rateOverrides.get(lot.toLowerCase());
          const rate = override ? round2(override) : Number(getVal(it, "Rate") || 0);
          const amount = override ? calcItemAmount(pcs, rate, l1, l2, l3) : Number(getVal(it, "Amount") || 0);
          return {
            lotNo: lot,
            itemName: String(getVal(it, "ItemName") || ""),
            pcs,
            rate,
            less1: l1,
            less2: l2,
            less3: l3,
            amount,
            imagePath: String(getVal(it, "ImagePath") || "")
          };
        })
      );

      setExcelFile(null);
      setExcelModal(false);
      toast.success(t("Excel items imported."));
    } catch (err) {
      console.error(err);
      toast.error(t("Failed to import Excel file."));
    } finally {
      setExcelLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!party?.value) {
      toast.error(t("Please select Party."));
      return;
    }
    if (items.length === 0) {
      toast.error(t("Please add at least one item."));
      return;
    }

    setSaving(true);
    try {
      const payload = {
        SalePur: {
          Code: isEdit ? editId : 0,
          InvNo: invNo,
          BillNo: billNo.trim(),
          InvType: invType,
          SubType: subType,
          Category: category,
          TrnDate: trnDate,
          RoundDate: roundDate || trnDate,
          DueDays: parseInt(dueDays, 10) || 0,
          DueDate: dueDate || trnDate,
          PartyCode: parseInt(party.value, 10) || 0,
          PartyName: party.label || "",
          AdatCode: commission?.value ? parseInt(commission.value, 10) : 0,
          AdatPer: toNum(commissionPer),
          AdatAmount: toNum(commissionAmount),
          BrokerCode: broker?.value ? parseInt(broker.value, 10) : 0,
          BrokerPer: toNum(brokerPer),
          BrokerAmount: toNum(brokerAmount),
          SalesPerson: salesPerson.trim(),
          InvDisc: invDisc.trim(),
          CurCode: parseInt(currency, 10) || 0,
          BaseRate: toNum(baseRate, 1),
          SBaseRate: toNum(sBaseRate, 1),
          TotCts: summary.totalPcs,
          TotAmount: summary.totalAmount,
          PlusMinusAmount: toNum(plusMinusAmount),
          NetAmount: summary.netAmount,
          NetMAmount: summary.netAmtMCur,
          RoundAmount: 0,
          FinalMAmount: summary.finalMAmount,
          FinalMPayRecAmount: summary.finalPayRecAmount,
          VatPer: vatApplicable ? toNum(vatPer) : 0,
          VatAmount: summary.vAmt,
          CGSTPer: gstApplicable ? toNum(cgstPer) : 0,
          CGSTAmt: summary.cAmt,
          SGSTPer: gstApplicable ? toNum(sgstPer) : 0,
          SGSTAmt: summary.sAmt,
          IGSTPer: gstApplicable ? toNum(igstPer) : 0,
          IGSTAmt: summary.iAmt,
          Address: parseInt(bankAddress, 10) || 0,
          BankID: parseInt(bankAddress, 10) || 0,
          GoldRate: toNum(goldRate),
          DiamondCostType: diamondCostType || "AskingRate",
          LabourCost: toNum(labourCostDisplay)
        },
        Items: items.map((it, idx) => ({
          SrNo: idx + 1,
          LotNo: it.lotNo,
          ItemName: it.itemName,
          Pcs: it.pcs,
          Rate: it.rate,
          Less1: it.less1,
          Less2: it.less2,
          Less3: it.less3,
          Amount: it.amount,
          ImagePath: it.imagePath || ""
        }))
      };

      const res = isEdit
        ? await editJewelleryQuotation(payload)
        : await addJewelleryQuotation(payload);

      if (res?.success || res?.Success) {
        navigate("/jewquat/jew-quat-list", {
          state: {
            successMessage:
              res?.Data || res?.data || (isEdit ? "Jewellery Quotation Updated." : "Jewellery Quotation Saved.")
          }
        });
      } else {
        toast.error(res?.Data || res?.data || t("Failed to save quotation."));
      }
    } catch (err) {
      console.error(err);
      toast.error(t("Failed to save quotation."));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="page-content">
        <Container fluid>
          <div className="text-center py-5">
            <Spinner color="primary" />
          </div>
        </Container>
      </div>
    );
  }

  return (
    <React.Fragment>
      <div className="page-content" style={{ paddingBottom: "180px" }}>
        <Container fluid>
          <BreadCrumb
            title={t(
              isView ? "View Jewellery Quotation" : isEdit ? "Edit Jewellery Quotation" : "Add Jewellery Quotation"
            )}
            pageTitle={t("Jewellery Quotation")}
          />

          <Row className="g-3 mb-3">
            {/* LEFT 9 COLS: HEADER */}
            <Col lg={9}>
              <Card className="shadow-sm border-0 mb-0">
                <CardHeader className="bg-transparent border-bottom d-flex justify-content-between align-items-center py-2">
                  <h5 className="card-title mb-0 fw-bold text-primary">
                    <i className="ri-file-list-3-line me-2" />
                    {t(
                      isView ? "View Jewellery Quotation" : isEdit ? "Edit Jewellery Quotation" : "Add Jewellery Quotation"
                    )}
                  </h5>
                  <div className="d-flex gap-2">
                    {isEdit && invNo && (
                      <Link
                        to={`/jewquat/JewQuatprintinv?InvNo=${encodeURIComponent(invNo)}`}
                        className="btn btn-soft-info btn-sm"
                      >
                        <i className="ri-printer-line me-1" />
                        {t("Print")}
                      </Link>
                    )}
                    <Link to="/jewquat/jew-quat-list" className="btn btn-soft-secondary btn-sm">
                      {t("Back")}
                    </Link>
                    {!isView && (
                      <Button color="primary" size="sm" disabled={saving} onClick={handleSubmit}>
                        {saving && <Spinner size="sm" className="me-1" />}
                        {t("Submit")}
                      </Button>
                    )}
                  </div>
                </CardHeader>

                <CardBody>
                  {/* Row 1 */}
                  <Row className="g-2 mb-2 align-items-end">
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Date")}</Label>
                      <Input
                        type="date"
                        bsSize="sm"
                        style={INPUT_STYLE}
                        disabled={isView}
                        value={trnDate}
                        onChange={(e) => {
                          setTrnDate(e.target.value);
                          setDueDate(addDaysIso(e.target.value, dueDays));
                        }}
                      />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Invoice No")}</Label>
                      <Input type="text" bsSize="sm" style={INPUT_STYLE} value={invNo} disabled />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Bill No")}</Label>
                      <Input
                        type="text"
                        bsSize="sm"
                        style={INPUT_STYLE}
                        disabled={isView}
                        value={billNo}
                        onChange={(e) => setBillNo(e.target.value)}
                      />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Type")}</Label>
                      <Select
                        isDisabled={isView}
                        options={typeOptions}
                        value={typeOptions.find((o) => o.value === invType) || null}
                        onChange={(opt) => setInvType(opt?.value || "")}
                        menuPlacement="bottom"
                        menuPosition="fixed"
                        menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                        styles={SELECT_STYLES}
                      />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("SubType")}</Label>
                      <Select
                        isClearable
                        isDisabled={isView}
                        options={subTypeOptions}
                        value={subTypeOptions.find((o) => o.value === subType) || null}
                        onChange={(opt) => setSubType(opt?.value || "")}
                        placeholder={t("Select SubType")}
                        menuPlacement="bottom"
                        menuPosition="fixed"
                        menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                        styles={SELECT_STYLES}
                      />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Category")}</Label>
                      <Select
                        isDisabled={isView}
                        options={categoryOptions}
                        value={categoryOptions.find((o) => o.value === category) || null}
                        onChange={(opt) => setCategory(opt?.value || "")}
                        menuPlacement="bottom"
                        menuPosition="fixed"
                        menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                        styles={SELECT_STYLES}
                      />
                    </Col>
                  </Row>

                  {/* Row 2: Party, Due Days, Currency */}
                  <Row className="g-2 mb-2 align-items-end">
                    <Col md={4}>
                      <div style={LABEL_STYLE}>
                        <span>{t("Party")}</span>
                        {!isView && (
                          <Link
                            to="/account/add-accountgroup"
                            target="_blank"
                            className="btn btn-outline-primary py-0 px-1"
                            style={{ fontSize: 10, lineHeight: "16px", fontWeight: 600 }}
                          >
                            {t("Add Account/Group")}
                          </Link>
                        )}
                      </div>
                      <Select
                        isClearable
                        isDisabled={isView}
                        options={partyOptions}
                        value={party}
                        onInputChange={handleAccountSearch}
                        onChange={async (opt) => {
                          setParty(opt);
                          if (opt?.value) {
                            const dd = await fetchPartyDueDays(opt.value);
                            if (dd !== null && dd !== undefined) {
                              setDueDays(String(dd));
                              setDueDate(addDaysIso(trnDate, dd));
                            }
                          }
                        }}
                        placeholder={t("Select Party")}
                        menuPlacement="bottom"
                        menuPosition="fixed"
                        menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                        styles={SELECT_STYLES}
                      />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Due Days")}</Label>
                      <Input
                        type="number"
                        bsSize="sm"
                        style={INPUT_STYLE}
                        disabled={isView}
                        value={dueDays}
                        onChange={(e) => {
                          setDueDays(e.target.value);
                          setDueDate(addDaysIso(trnDate, e.target.value));
                        }}
                      />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Due Date")}</Label>
                      <Input type="date" bsSize="sm" style={INPUT_STYLE} value={dueDate} disabled />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Currency")}</Label>
                      <Select
                        isDisabled={isView}
                        options={currencyOptions}
                        value={currencyOptions.find((o) => o.value === currency) || null}
                        onChange={(opt) => {
                          const id = opt?.value || "";
                          setCurrency(id);
                          loadCurrencyRates(id, false);
                        }}
                        menuPlacement="bottom"
                        menuPosition="fixed"
                        menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                        styles={SELECT_STYLES}
                      />
                    </Col>
                    <Col md={1} sm={6}>
                      <Label className="form-label text-primary" style={LABEL_STYLE}>
                        <span>{mSym || "M"}</span> <span className="text-danger">{mOp}</span>
                      </Label>
                      <Input
                        type="number"
                        step="any"
                        bsSize="sm"
                        style={INPUT_STYLE}
                        disabled={isView}
                        value={baseRate}
                        onChange={(e) => setBaseRate(e.target.value)}
                      />
                    </Col>
                    <Col md={1} sm={6}>
                      <Label className="form-label text-primary" style={LABEL_STYLE}>
                        <span>{sSym || "S"}</span> <span className="text-danger">{sOp}</span>
                      </Label>
                      <Input
                        type="number"
                        step="any"
                        bsSize="sm"
                        style={INPUT_STYLE}
                        disabled={isView}
                        value={sBaseRate}
                        onChange={(e) => setSBaseRate(e.target.value)}
                      />
                    </Col>
                  </Row>

                  {/* Row 3: Commission, SalesPerson */}
                  <Row className="g-2 mb-2 align-items-end">
                    <Col md={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Comm. Agent")}</Label>
                      <Select
                        isClearable
                        isDisabled={isView}
                        options={partyOptions}
                        value={commission}
                        onInputChange={handleAccountSearch}
                        onChange={setCommission}
                        placeholder={t("Search Commission")}
                        menuPlacement="bottom"
                        menuPosition="fixed"
                        menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                        styles={SELECT_STYLES}
                      />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Com %")}</Label>
                      <Input
                        type="number"
                        step="any"
                        bsSize="sm"
                        style={INPUT_STYLE}
                        className="text-end"
                        disabled={isView}
                        value={commissionPer}
                        onChange={(e) => setCommissionPer(e.target.value)}
                      />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Com Amount")}</Label>
                      <Input
                        type="number"
                        step="any"
                        bsSize="sm"
                        style={INPUT_STYLE}
                        className="text-end"
                        disabled={isView}
                        value={commissionAmount}
                        onChange={(e) => {
                          setCommissionAmount(e.target.value);
                          const p = calcCommissionPerFromAmount(e.target.value, summary.netAmount);
                          setCommissionPer(formatCommissionDisplay(p));
                        }}
                      />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("SalesPerson")}</Label>
                      <Input
                        type="text"
                        bsSize="sm"
                        style={INPUT_STYLE}
                        disabled={isView}
                        value={salesPerson}
                        onChange={(e) => setSalesPerson(e.target.value)}
                      />
                    </Col>
                  </Row>

                  {/* Row 4: Broker, Description */}
                  <Row className="g-2 mb-2 align-items-end">
                    <Col md={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Broker")}</Label>
                      <Select
                        isClearable
                        isDisabled={isView}
                        options={partyOptions}
                        value={broker}
                        onInputChange={handleAccountSearch}
                        onChange={setBroker}
                        placeholder={t("Search Broker")}
                        menuPlacement="bottom"
                        menuPosition="fixed"
                        menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                        styles={SELECT_STYLES}
                      />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Bro %")}</Label>
                      <Input
                        type="number"
                        step="any"
                        bsSize="sm"
                        style={INPUT_STYLE}
                        className="text-end"
                        disabled={isView}
                        value={brokerPer}
                        onChange={(e) => setBrokerPer(e.target.value)}
                      />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Bro Amount")}</Label>
                      <Input
                        type="number"
                        step="any"
                        bsSize="sm"
                        style={INPUT_STYLE}
                        className="text-end"
                        disabled={isView}
                        value={brokerAmount}
                        onChange={(e) => {
                          setBrokerAmount(e.target.value);
                          const p = calcCommissionPerFromAmount(e.target.value, summary.netAmount);
                          setBrokerPer(formatCommissionDisplay(p));
                        }}
                      />
                    </Col>
                    <Col md={4} sm={12}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Description")}</Label>
                      <Input
                        type="text"
                        bsSize="sm"
                        style={INPUT_STYLE}
                        disabled={isView}
                        value={invDisc}
                        onChange={(e) => setInvDisc(e.target.value)}
                      />
                    </Col>
                  </Row>

                  {/* Row 5: Dynamic Quotation Pricing (Gold Price / Diamond Cost Type / Amounts) */}
                  <Row className="g-2 pt-2 border-top align-items-end">
                    <Col md={2} sm={6}>
                      <Label className="form-label text-primary" style={LABEL_STYLE}>
                        {t("Today's GoldPrice")}
                      </Label>
                      <Input
                        type="number"
                        step="any"
                        bsSize="sm"
                        style={INPUT_STYLE}
                        className="text-end"
                        disabled={isView}
                        placeholder="0.00"
                        value={goldRate}
                        onChange={(e) => {
                          const v = e.target.value;
                          setGoldRate(v);
                          applyDynamicPricing(v, diamondCostType);
                        }}
                      />
                    </Col>
                    <Col md={2} sm={6}>
                      <Label className="form-label text-primary" style={LABEL_STYLE}>
                        {t("Diamond Cost Type")}
                      </Label>
                      <Select
                        isDisabled={isView}
                        options={DIAMOND_COST_OPTIONS}
                        value={DIAMOND_COST_OPTIONS.find((o) => o.value === diamondCostType) || DIAMOND_COST_OPTIONS[0]}
                        onChange={(opt) => {
                          const ct = opt?.value || "AskingRate";
                          setDiamondCostType(ct);
                          applyDynamicPricing(goldRate, ct);
                        }}
                        menuPlacement="bottom"
                        menuPosition="fixed"
                        menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                        styles={SELECT_STYLES}
                      />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Diamond Amount")}</Label>
                      <Input
                        type="text"
                        bsSize="sm"
                        style={INPUT_STYLE}
                        className="text-end bg-light"
                        value={diamondAmountDisplay}
                        readOnly
                      />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Gold Amount")}</Label>
                      <Input
                        type="text"
                        bsSize="sm"
                        style={INPUT_STYLE}
                        className="text-end bg-light"
                        value={goldAmountDisplay}
                        readOnly
                      />
                    </Col>
                    <Col md={2} sm={4}>
                      <Label className="form-label" style={LABEL_STYLE}>{t("Labour Cost")}</Label>
                      <Input
                        type="number"
                        step="any"
                        bsSize="sm"
                        style={INPUT_STYLE}
                        className="text-end"
                        disabled={isView}
                        value={labourCostDisplay}
                        onChange={(e) => setLabourCostDisplay(e.target.value)}
                      />
                    </Col>
                  </Row>
                </CardBody>
              </Card>
            </Col>

            {/* RIGHT 3 COLS: SUMMARY */}
            <Col lg={3}>
              <Card className="shadow-sm border-0 h-100 mb-0">
                <CardBody>
                  <Row className="align-items-center mb-2">
                    <Col xs={5} className="small fw-semibold">{t("+/- Amount")}</Col>
                    <Col xs={7}>
                      <Input
                        type="number"
                        step="any"
                        bsSize="sm"
                        className="text-end"
                        disabled={isView}
                        value={plusMinusAmount}
                        onChange={(e) => setPlusMinusAmount(e.target.value)}
                      />
                    </Col>
                  </Row>

                  <div className="d-flex justify-content-between small mb-2">
                    <span className="fw-semibold">{t("Net Amount")}</span>
                    <span className="fw-bold">{summary.netAmount.toFixed(2)}</span>
                  </div>

                  <div className="d-flex justify-content-between small mb-2">
                    <span className="fw-semibold">{t("M.Cur Net Amount")}</span>
                    <span className="fw-bold">{summary.netAmtMCur.toFixed(2)}</span>
                  </div>

                  {vatApplicable && (
                    <Row className="align-items-center mb-2 g-1">
                      <Col xs={4} className="small fw-semibold">{t("Vat%")}</Col>
                      <Col xs={3}>
                        <Input
                          type="number"
                          step="any"
                          bsSize="sm"
                          className="text-end"
                          disabled={isView}
                          value={vatPer}
                          onChange={(e) => setVatPer(e.target.value)}
                        />
                      </Col>
                      <Col xs={5}>
                        <Input
                          type="number"
                          step="any"
                          bsSize="sm"
                          className="text-end"
                          disabled={isView || toNum(vatPer) !== 0}
                          value={toNum(vatPer) !== 0 ? summary.vAmt.toFixed(2) : vatAmount}
                          onChange={(e) => setVatAmount(e.target.value)}
                        />
                      </Col>
                    </Row>
                  )}

                  {gstApplicable && (
                    <>
                      <Row className="align-items-center mb-2 g-1">
                        <Col xs={4} className="small fw-semibold">{t("CGST%")}</Col>
                        <Col xs={3}>
                          <Input
                            type="number"
                            step="any"
                            bsSize="sm"
                            className="text-end"
                            disabled={isView}
                            value={cgstPer}
                            onChange={(e) => setCgstPer(e.target.value)}
                          />
                        </Col>
                        <Col xs={5}>
                          <Input type="text" bsSize="sm" className="text-end bg-light" value={summary.cAmt.toFixed(2)} readOnly />
                        </Col>
                      </Row>
                      <Row className="align-items-center mb-2 g-1">
                        <Col xs={4} className="small fw-semibold">{t("SGST%")}</Col>
                        <Col xs={3}>
                          <Input
                            type="number"
                            step="any"
                            bsSize="sm"
                            className="text-end"
                            disabled={isView}
                            value={sgstPer}
                            onChange={(e) => setSgstPer(e.target.value)}
                          />
                        </Col>
                        <Col xs={5}>
                          <Input type="text" bsSize="sm" className="text-end bg-light" value={summary.sAmt.toFixed(2)} readOnly />
                        </Col>
                      </Row>
                      <Row className="align-items-center mb-2 g-1">
                        <Col xs={4} className="small fw-semibold">{t("IGST%")}</Col>
                        <Col xs={3}>
                          <Input
                            type="number"
                            step="any"
                            bsSize="sm"
                            className="text-end"
                            disabled={isView}
                            value={igstPer}
                            onChange={(e) => setIgstPer(e.target.value)}
                          />
                        </Col>
                        <Col xs={5}>
                          <Input type="text" bsSize="sm" className="text-end bg-light" value={summary.iAmt.toFixed(2)} readOnly />
                        </Col>
                      </Row>
                    </>
                  )}

                  <hr className="my-2" />

                  <div className="d-flex justify-content-between small mb-2">
                    <span className="fw-semibold text-primary">{`${mSym || "Master"} ${t("Final Amount")}`}</span>
                    <span className="fw-bold">{summary.finalMAmount.toFixed(2)}</span>
                  </div>
                  <div className="d-flex justify-content-between small mb-2">
                    <span className="fw-semibold text-primary">{`${sSym || "Stock"} ${t("Final Amount")}`}</span>
                    <span className="fw-bold">{summary.finalSAmount.toFixed(2)}</span>
                  </div>
                  <div className="d-flex justify-content-between small">
                    <span className="fw-semibold text-primary">{t("Tran Final Amount")}</span>
                    <span className="fw-bold text-primary">{summary.finalPayRecAmount.toFixed(2)}</span>
                  </div>
                </CardBody>
              </Card>
            </Col>
          </Row>

          {/* BOTTOM ROW: ITEM ENTRY + TABLE (LEFT 9) & ENTER LOT NO + ADDRESS (RIGHT 3 — MVC parity) */}
          <Row className="g-3">
            <Col lg={9}>
              <Card className="shadow-sm border-0 mb-0">
                <CardBody>
                  {!isView && (
                    <Row className="g-2 align-items-end mb-3">
                      <Col lg={2} md={4}>
                        <Label className="form-label mb-1 small fw-semibold">{t("Lot Number")}</Label>
                        <Select
                          isClearable
                          isLoading={stockSearching}
                          options={stockOptions}
                          value={itemForm.lotNo ? { value: itemForm.lotNo, label: itemForm.lotNo } : null}
                          onInputChange={handleStockInputChange}
                          onChange={handleStockSelect}
                          placeholder={t("Lot No")}
                          menuPlacement="bottom"
                          menuPosition="fixed"
                          menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                          styles={SELECT_STYLES}
                        />
                      </Col>
                      <Col lg={2} md={4}>
                        <Label className="form-label mb-1 small fw-semibold">{t("Item Name")}</Label>
                        <Input
                          type="text"
                          bsSize="sm"
                          style={{ height: 34 }}
                          placeholder={t("Name")}
                          value={itemForm.itemName}
                          onChange={(e) => updateItemField("itemName", e.target.value)}
                        />
                      </Col>
                      <Col lg={1} md={2}>
                        <Label className="form-label mb-1 small fw-semibold">{t("Pcs / Qty")}</Label>
                        <Input
                          type="number"
                          step="any"
                          bsSize="sm"
                          className="text-end"
                          style={{ height: 34 }}
                          value={itemForm.pcs}
                          onChange={(e) => updateItemField("pcs", e.target.value)}
                        />
                      </Col>
                      <Col lg={2} md={3}>
                        <Label className="form-label mb-1 small fw-semibold">{t("Rate")}</Label>
                        <Input
                          type="number"
                          step="any"
                          bsSize="sm"
                          className="text-end"
                          style={{ height: 34 }}
                          value={itemForm.rate}
                          onChange={(e) => updateItemField("rate", e.target.value)}
                        />
                      </Col>
                      <Col lg={1} md={2}>
                        <Label className="form-label mb-1 small fw-semibold">{t("Less1")}</Label>
                        <Input
                          type="number"
                          step="any"
                          bsSize="sm"
                          className="text-end"
                          style={{ height: 34 }}
                          value={itemForm.less1}
                          onChange={(e) => updateItemField("less1", e.target.value)}
                        />
                      </Col>
                      <Col lg={1} md={2}>
                        <Label className="form-label mb-1 small fw-semibold">{t("Less2")}</Label>
                        <Input
                          type="number"
                          step="any"
                          bsSize="sm"
                          className="text-end"
                          style={{ height: 34 }}
                          value={itemForm.less2}
                          onChange={(e) => updateItemField("less2", e.target.value)}
                        />
                      </Col>
                      <Col lg={1} md={2}>
                        <Label className="form-label mb-1 small fw-semibold">{t("Less3")}</Label>
                        <Input
                          type="number"
                          step="any"
                          bsSize="sm"
                          className="text-end"
                          style={{ height: 34 }}
                          value={itemForm.less3}
                          onChange={(e) => updateItemField("less3", e.target.value)}
                        />
                      </Col>
                      <Col lg={1} md={3}>
                        <Label className="form-label mb-1 small fw-semibold">{t("Amount")}</Label>
                        <Input
                          type="text"
                          bsSize="sm"
                          className="text-end bg-light"
                          style={{ height: 34 }}
                          value={itemForm.amount}
                          readOnly
                        />
                      </Col>
                      <Col lg={1} md={2}>
                        <Button
                          color="primary"
                          size="sm"
                          className="w-100"
                          style={{ height: 34 }}
                          type="button"
                          title={editingIdx >= 0 ? t("Update Item") : t("Add Item")}
                          onClick={handleAddItem}
                        >
                          <i className={editingIdx >= 0 ? "ri-check-line" : "ri-add-line"} />
                        </Button>
                      </Col>
                    </Row>
                  )}

                  <div className="table-responsive">
                    <Table bordered hover size="sm" className="align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          {!isView && <th className="text-center" style={{ width: 70 }}>{t("Action")}</th>}
                          <th className="text-center" style={{ width: 65 }}>{t("Image")}</th>
                          <th>{t("Stock ID")}</th>
                          <th>{t("Item Name")}</th>
                          <th className="text-end">{t("Pcs")}</th>
                          <th className="text-end">{t("Rate")}</th>
                          <th className="text-end">{t("Less1")}</th>
                          <th className="text-end">{t("Less2")}</th>
                          <th className="text-end">{t("Less3")}</th>
                          <th className="text-end">{t("Amount")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.length === 0 ? (
                          <tr>
                            <td colSpan={isView ? 9 : 10} className="text-center text-muted py-3">
                              {t("No items added yet.")}
                            </td>
                          </tr>
                        ) : (
                          items.map((row, idx) => {
                            const imgUrl = resolveJewMediaUrl(row.imagePath);
                            return (
                              <tr key={`${row.lotNo}-${idx}`}>
                                {!isView && (
                                  <td className="text-center">
                                    <button
                                      type="button"
                                      className="btn btn-soft-primary btn-sm p-1 me-1"
                                      onClick={() => handleEditRow(idx)}
                                      title={t("Edit")}
                                    >
                                      <i className="ri-pencil-fill" />
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-soft-danger btn-sm p-1"
                                      onClick={() => handleDeleteRow(idx)}
                                      title={t("Delete")}
                                    >
                                      <i className="ri-delete-bin-fill" />
                                    </button>
                                  </td>
                                )}
                                <td className="text-center">
                                  {imgUrl ? (
                                    <img
                                      src={imgUrl}
                                      alt={row.lotNo}
                                      style={{ maxHeight: 42, maxWidth: 42, cursor: "pointer", objectFit: "contain" }}
                                      onClick={() => setPreviewImg(imgUrl)}
                                    />
                                  ) : (
                                    "-"
                                  )}
                                </td>
                                <td className="fw-semibold">{row.lotNo}</td>
                                <td>{row.itemName}</td>
                                <td className="text-end">{row.pcs}</td>
                                <td className="text-end">{Number(row.rate || 0).toFixed(2)}</td>
                                <td className="text-end">{Number(row.less1 || 0).toFixed(2)}</td>
                                <td className="text-end">{Number(row.less2 || 0).toFixed(2)}</td>
                                <td className="text-end">{Number(row.less3 || 0).toFixed(2)}</td>
                                <td className="text-end fw-semibold">{Number(row.amount || 0).toFixed(2)}</td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      {items.length > 0 && (
                        <tfoot className="table-light fw-bold">
                          <tr>
                            <td colSpan={isView ? 3 : 4}>{t("Total")}:</td>
                            <td className="text-end">{summary.totalPcs}</td>
                            <td className="text-end">{summary.totalRate.toFixed(2)}</td>
                            <td colSpan={3}></td>
                            <td className="text-end">{summary.totalAmount.toFixed(2)}</td>
                          </tr>
                        </tfoot>
                      )}
                    </Table>
                  </div>
                </CardBody>
              </Card>
            </Col>

            {/* RIGHT 3 COLS: ENTER LOT NO + GET ITEM FROM LIST + GET BACK FROM EXCEL + ADDRESS + PRINT INVOICE DATE */}
            <Col lg={3}>
              <Card className="shadow-sm border-0 h-100 mb-0">
                <CardBody>
                  <div className="mb-3">
                    <Label className="form-label mb-1 small fw-semibold">{t("Enter Lot No")}</Label>
                    <Input
                      type="textarea"
                      rows={5}
                      disabled={isView}
                      value={bulkText}
                      onChange={(e) => setBulkText(e.target.value)}
                      placeholder={t("Add by lot no")}
                    />
                  </div>
                  {!isView && (
                    <div className="d-grid gap-2 mb-3">
                      <Button
                        color="primary"
                        size="sm"
                        disabled={bulkLoading}
                        onClick={handleBulkAdd}
                      >
                        {bulkLoading && <Spinner size="sm" className="me-1" />}
                        {t("Get Item From List")}
                      </Button>
                      <Button
                        color="primary"
                        outline
                        size="sm"
                        onClick={() => setExcelModal(true)}
                      >
                        {t("Get Back from Excel")}
                      </Button>
                    </div>
                  )}
                  <div className="mb-3">
                    <Label className="form-label mb-1 small fw-semibold">{t("Address")}</Label>
                    <Select
                      isClearable
                      isDisabled={isView}
                      options={bankAddressOptions}
                      value={bankAddressOptions.find((o) => o.value === bankAddress) || null}
                      onChange={(opt) => setBankAddress(opt?.value || "")}
                      placeholder={t("Select Address")}
                      menuPlacement="bottom"
                      menuPosition="fixed"
                      menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                      styles={SELECT_STYLES}
                    />
                  </div>
                  <div>
                    <Label className="form-label mb-1 small fw-semibold">{t("Print Invoice Date")}</Label>
                    <Input
                      type="date"
                      bsSize="sm"
                      disabled={isView}
                      value={roundDate}
                      onChange={(e) => setRoundDate(e.target.value)}
                    />
                  </div>
                </CardBody>
              </Card>
            </Col>
          </Row>
        </Container>
      </div>

      {/* Get Back from Excel Modal */}
      <Modal isOpen={excelModal} toggle={() => setExcelModal(false)} centered>
        <ModalHeader toggle={() => setExcelModal(false)}>{t("Import File")}</ModalHeader>
        <ModalBody>
          <div className="mb-3">
            <Label className="form-label small fw-semibold">{t("Select File To Import")}</Label>
            <Input
              type="file"
              accept=".xls,.xlsx"
              onChange={(e) => setExcelFile(e.target.files?.[0] || null)}
            />
          </div>
          <div>
            <Label className="form-label small fw-semibold d-block">{t("Download File Format")}</Label>
            <Button color="primary" size="sm" outline onClick={handleDownloadSampleExcel}>
              <i className="ri-download-cloud-line me-1" />
              {t("Download")}
            </Button>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button color="light" size="sm" onClick={() => setExcelModal(false)}>
            {t("Close")}
          </Button>
          <Button color="primary" size="sm" disabled={excelLoading} onClick={handleImportExcel}>
            {excelLoading && <Spinner size="sm" className="me-1" />}
            {t("Accept")}
          </Button>
        </ModalFooter>
      </Modal>

      {/* Image Preview Modal */}
      <Modal isOpen={!!previewImg} toggle={() => setPreviewImg("")} centered>
        <ModalHeader toggle={() => setPreviewImg("")}>{t("Jewellery Image")}</ModalHeader>
        <ModalBody className="text-center">
          {previewImg && <img src={previewImg} alt="Preview" className="img-fluid rounded" />}
        </ModalBody>
      </Modal>

      <ToastContainer closeButton={false} limit={2} />
    </React.Fragment>
  );
}

