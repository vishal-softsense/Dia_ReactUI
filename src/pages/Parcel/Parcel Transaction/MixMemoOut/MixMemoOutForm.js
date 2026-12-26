import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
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
  Modal,
  ModalBody,
  Row,
  Table
} from "reactstrap";
import Select from "react-select";
import CreatableSelect from "react-select/creatable";
import { toast, ToastContainer } from "react-toastify";

import BreadCrumb from "../../../../Components/Common/BreadCrumb";
import DocumentEmailModal from "../../../../Components/Common/DocumentEmailModal";
import PrintFormatDropdownButton from "../../../../Components/Common/PrintFormatDropdownButton";
import {
  addMixMemoOut,
  editMixMemoOut,
  getAccGrpMasters,
  getCurrencyRates,
  getMixMemoOutDetail,
  getMixMemoOutItemFromList,
  getMixMemoOutLotDetail,
  getMixMemoOutLots,
  getMixMemoOutPageData,
  getMixMemoOutShipVia
} from "../../../../helpers/fakebackend_helper";
import { usePartyDueDays } from "../../../../helpers/partyDueDaysHelper";
import StockHistoryPopupModal from "../../../Solitaires/Solitaires Reports/StockHistoryPopupModal";
import {
  getCachedReportCompany,
  getReportCompanySettings,
  REPORT_COMPANY_SETTINGS_EVENT
} from "../../../../helpers/reportCompanyDefaults";
import {
  formatCarat,
  sanitizeCaratInput,
  truncateCaratNumber,
  getCachedCaratFormat
} from "../../../../helpers/caratFormatDefaults";
import { useCaratFormat } from "../../../../Components/Hooks/useCaratFormat";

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

const getVal = (row, ...keys) => {
  if (!row) return "";
  for (const key of keys) {
    const variants = [
      key,
      key.charAt(0).toLowerCase() + key.slice(1),
      key.charAt(0).toUpperCase() + key.slice(1),
      key.toLowerCase(),
      key.toUpperCase()
    ];
    for (const k of variants) {
      if (row[k] !== undefined && row[k] !== null && row[k] !== "") return row[k];
    }
  }
  return "";
};

const getNumVal = (row, ...keys) => {
  if (!row) return 0;
  let zero = null;
  for (const key of keys) {
    const variants = [
      key,
      key.charAt(0).toLowerCase() + key.slice(1),
      key.charAt(0).toUpperCase() + key.slice(1),
      key.toLowerCase(),
      key.toUpperCase()
    ];
    for (const k of variants) {
      if (row[k] === undefined || row[k] === null || row[k] === "") continue;
      const n = parseFloat(row[k]);
      if (!Number.isFinite(n)) continue;
      if (n !== 0) return n;
      if (zero === null) zero = 0;
    }
  }
  return zero ?? 0;
};

const getStrVal = (row, ...keys) => {
  const v = getVal(row, ...keys);
  return v == null ? "" : String(v);
};

const toNum = (v, d = 0) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : d;
};

const fmt = (v, decimals = 2) => toNum(v).toFixed(decimals);

const INV_TYPE_OPTS = [
  { value: "External", label: "External" },
  { value: "Internal", label: "Internal" },
  { value: "Local", label: "Local" },
  { value: "Pend Sale", label: "Pend Sale" },
  { value: "HOLD", label: "HOLD" },
  { value: "LAB", label: "LAB" }
];

const calcItemAmount = (weight, rate, less1, less2, less3, pcs = 1, stockType = "Diamond") => {
  let amount =
    String(stockType || "").toLowerCase() === "jewellery"
      ? toNum(pcs) * toNum(rate)
      : toNum(weight) * toNum(rate);
  if (toNum(less1) !== 0) amount = (amount * (100 + toNum(less1))) / 100;
  if (toNum(less2) !== 0) amount = (amount * (100 + toNum(less2))) / 100;
  if (toNum(less3) !== 0) amount = (amount * (100 + toNum(less3))) / 100;
  return Math.round(amount * 100) / 100;
};

/** Unique row id so duplicate LotNo entries stay separate in React state/DOM. */
let mixMemoRowSeq = 0;
const nextRowId = () => `memo-row-${Date.now()}-${++mixMemoRowSeq}`;

const roundCts = (v, fmtStr) => truncateCaratNumber(v, fmtStr || getCachedCaratFormat());

/** Read first present finite number (including 0 or negative) without skipping 0. */
const getPresentNumVal = (row, ...keys) => {
  if (!row) return null;
  for (const key of keys) {
    const variants = [
      key,
      key.charAt(0).toLowerCase() + key.slice(1),
      key.charAt(0).toUpperCase() + key.slice(1),
      key.toLowerCase(),
      key.toUpperCase()
    ];
    for (const k of variants) {
      if (row[k] === undefined || row[k] === null || row[k] === "") continue;
      const n = parseFloat(row[k]);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
};

/** MVC MixMemo returns OnHandCarats3Dec as Weight; never fall back to BalanceCarats3Dec. */
const getLotAvailableCarats = (lot) => {
  const raw = getPresentNumVal(lot, "Weight", "OnHandCarats3Dec", "Carats");
  const onHand = roundCts(raw ?? 0);
  return onHand > 0 ? onHand : 0;
};

const memoExceedsStockMessage = (memoCts, available, lotNo) => {
  const lot = lotNo ? ` for lot ${lotNo}` : "";
  return `Memo carats (${roundCts(memoCts)}) exceed available stock (${roundCts(available)})${lot}. Do you want to continue?`;
};

const isMemoCaratsInvalid = (memoCts, available) => {
  const memo = roundCts(memoCts);
  const avail = roundCts(available);
  return memo > 0 && memo > avail;
};

const emptyItem = () => ({
  rowId: nextRowId(),
  lotNo: "",
  itemName: "",
  weight: "",
  availableCarats: "",
  pcs: "",
  mrp: "",
  back: "",
  rate: "",
  less1: "0",
  less2: "0",
  less3: "0",
  amount: "",
  status: "",
  spCarats: "",
  returnCarats: "",
  stockType: "Diamond",
  invDescription: "",
  shape: "",
  color: "",
  clarity: "",
  size: "",
  sieve: ""
});

const mapBasic = (list = []) =>
  (list || []).map((x) => ({
    value: String(getVal(x, "ID", "Id", "id") || getVal(x, "Name")),
    label: getVal(x, "Name", "TextName", "textName") || String(getVal(x, "ID", "Id", "id"))
  }));

const mapBasicWithNameAsValue = (list = []) =>
  (list || []).map((x) => ({
    value: String(getVal(x, "Name", "TextName", "textName") || getVal(x, "ID", "Id", "id")),
    label: getVal(x, "Name", "TextName", "textName") || String(getVal(x, "ID", "Id", "id")),
    id: String(getVal(x, "ID", "Id", "id") || "")
  }));

const resolveSelectValue = (options = [], rawValue, ...fallbacks) => {
  const raw = rawValue ?? fallbacks.find((x) => x != null && x !== "");
  if (raw == null || raw === "") return "";
  const needle = String(raw).trim().toLowerCase();
  const matched = (options || []).find((o) => {
    const v = String(o?.value ?? "").trim().toLowerCase();
    const l = String(o?.label ?? "").trim().toLowerCase();
    const id = String(o?.id ?? "").trim().toLowerCase();
    return v === needle || l === needle || (id && id === needle);
  });
  return matched ? matched.value : String(raw);
};

const getSpecOption = (options = [], rawValue) => {
  if (rawValue == null || rawValue === "") return null;
  const val = String(rawValue).trim();
  if (!val) return null;
  const needle = val.toLowerCase();
  return (
    (options || []).find((o) => {
      const v = String(o?.value ?? "").trim().toLowerCase();
      const l = String(o?.label ?? "").trim().toLowerCase();
      return v === needle || l === needle;
    }) || { value: val, label: val }
  );
};

const mapItemFromApi = (r, idx) => ({
  rowId: getStrVal(r, "rowId", "RowId") || nextRowId(),
  srNo: idx + 1,
  lotNo: getStrVal(r, "LotNo"),
  itemName: getStrVal(r, "ItemName"),
  shape: getStrVal(r, "PShape", "Shape", "ShapeId"),
  color: getStrVal(r, "PColor", "Color", "ColorId"),
  clarity: getStrVal(r, "PClarity", "Clarity", "ClarityId"),
  size: getStrVal(r, "PSize", "Size", "SizeId"),
  sieve: getStrVal(r, "PSieve", "Sieve", "SieveId"),
  weight: getNumVal(r, "Weight", "Carats"),
  availableCarats: getLotAvailableCarats(r) || getNumVal(r, "Weight", "Carats"),
  pcs: getNumVal(r, "Pcs") || 0,
  mrp: getNumVal(r, "MRP"),
  back: getNumVal(r, "Back", "PMRPDown"),
  rate: getNumVal(r, "Rate"),
  less1: getNumVal(r, "Less1"),
  less2: getNumVal(r, "Less2"),
  less3: getNumVal(r, "Less3"),
  amount: getNumVal(r, "Amount", "PurAmount"),
  status: getStrVal(r, "Status"),
  spCarats: getNumVal(r, "SpCarats"),
  returnCarats: getNumVal(r, "ReturnCarats"),
  stockType: getStrVal(r, "StockType") || "Diamond",
  invDescription: getStrVal(r, "InvDescription", "invDescription")
});

const mapItemsForApi = (rows) =>
  rows.map((r, i) => ({
    SrNo: i + 1,
    LotNo: r.lotNo,
    ItemName: r.itemName,
    Shape: r.shape || "",
    ShapeId: r.shape || "",
    PShape: r.shape || "",
    Color: r.color || "",
    ColorId: r.color || "",
    PColor: r.color || "",
    Clarity: r.clarity || "",
    ClarityId: r.clarity || "",
    PClarity: r.clarity || "",
    Size: r.size || "",
    PSize: r.size || "",
    Sieve: r.sieve || "",
    SieveId: r.sieve || "",
    PSieve: r.sieve || "",
    Weight: toNum(r.weight),
    Pcs: toNum(r.pcs),
    MRP: toNum(r.mrp),
    Back: toNum(r.back),
    Rate: toNum(r.rate),
    Less1: toNum(r.less1),
    Less2: toNum(r.less2),
    Less3: toNum(r.less3),
    Amount: toNum(r.amount),
    Status: r.status || "",
    SpCarats: toNum(r.spCarats),
    ReturnCarats: toNum(r.returnCarats),
    StockType: r.stockType || "Diamond",
    InvDescription: r.invDescription || ""
  }));

const getRowStatusStyle = (status) => {
  const s = String(status || "").trim();
  if (s === "Return") return { color: "red" };
  if (s === "Sold") return { color: "purple" };
  if (s === "Sold+Return") return { color: "green" };
  return {};
};

const ITEM_COLUMNS = [
  { key: "lotNo", label: "LotNo" },
  { key: "itemName", label: "ItemName" },
  { key: "shape", label: "Shape" },
  { key: "color", label: "Color" },
  { key: "clarity", label: "Clarity" },
  { key: "size", label: "Size" },
  { key: "sieve", label: "Sieve" },
  { key: "weight", label: "Weight", align: "end", isCarat: true, footer: "weight" },
  { key: "pcs", label: "Pcs", align: "end", footer: "pcs" },
  { key: "rate", label: "Rate", align: "end", decimals: 2, footer: "avgRate" },
  { key: "less1", label: "Less1", align: "end", decimals: 2 },
  { key: "less2", label: "Less2", align: "end", decimals: 2 },
  { key: "less3", label: "Less3", align: "end", decimals: 2 },
  { key: "amount", label: "Amount", align: "end", decimals: 2, footer: "totAmount" },
  { key: "status", label: "Status" },
  { key: "spCarats", label: "SpCarats", align: "end", isCarat: true },
  { key: "returnCarats", label: "ReturnCarats", align: "end", isCarat: true },
  { key: "stockType", label: "StockType" },
  { key: "invDescription", label: "ItemDescription" }
];

const getItemFooterValue = (footerKey, totals, itemRows, caratFormat) => {
  switch (footerKey) {
    case "weight":
      return formatCarat(totals.totCts, caratFormat);
    case "pcs":
      return itemRows.reduce((s, r) => s + toNum(r.pcs), 0);
    case "avgRate":
      return fmt(totals.avgRate, 2);
    case "totAmount":
      return fmt(totals.totAmount);
    default:
      return "";
  }
};

const renderItemCell = (row, col, caratFormat) => {
  const v = row[col.key];
  if (col.isCarat) {
    if (v === "" || v == null) return v === 0 || v === "0" ? formatCarat(0, caratFormat) : "";
    return formatCarat(v, caratFormat);
  }
  if (col.decimals != null) {
    if (v === "" || v == null) return v === 0 || v === "0" ? fmt(0, col.decimals) : "";
    return fmt(v, col.decimals);
  }
  if (typeof v === "number") return v === 0 ? "0" : String(v);
  return v ?? "";
};

const WarningModal = ({
  open,
  title,
  message,
  confirmText,
  isConfirm = false,
  yesText = "Yes",
  noText = "No",
  onConfirm,
  onCancel,
  onClose
}) => {
  const handleDismiss = onCancel || onClose;
  const noBtnRef = useRef(null);
  const okBtnRef = useRef(null);

  const focusDefaultButton = () => {
    if (isConfirm) {
      noBtnRef.current?.focus();
    } else {
      okBtnRef.current?.focus();
    }
  };

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => focusDefaultButton());
    return () => cancelAnimationFrame(raf);
  }, [open, isConfirm]);

  return (
    <Modal isOpen={open} toggle={handleDismiss} centered={true} autoFocus={false} onOpened={focusDefaultButton} contentClassName="border-0 shadow-lg" style={{ maxWidth: "400px" }}>
      <ModalBody className="py-4 px-5 text-center">
        <div className="mt-2">
          <div className="d-flex justify-content-center align-items-center mb-4">
            <div
              className="d-flex justify-content-center align-items-center"
              style={{
                width: "90px",
                height: "90px",
                borderRadius: "50%",
                border: "4px solid #f27474",
              }}
            >
              <svg
                width="40"
                height="40"
                viewBox="0 0 40 40"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M10 10L30 30"
                  stroke="#f27474"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <path
                  d="M30 10L10 30"
                  stroke="#f27474"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>
          <h3 className="mb-2 fw-semibold" style={{ color: "var(--vz-heading-color, var(--vz-body-color, #495057))", fontSize: "24px" }}>
            {title || "Warning!"}
          </h3>
          <p className="text-muted mb-4 fs-14" style={{ lineHeight: "1.6" }}>
            {message}
          </p>
          <div className="d-flex justify-content-center gap-2">
            {isConfirm ? (
              <>
                <button
                  type="button"
                  className="btn px-4 py-2 fw-semibold text-white"
                  style={{
                    backgroundColor: "#13d17c",
                    borderColor: "#13d17c",
                    fontSize: "15px",
                    borderRadius: "5px",
                    minWidth: "90px",
                  }}
                  onClick={onConfirm}
                >
                  {yesText}
                </button>
                <button
                  ref={noBtnRef}
                  type="button"
                  className="btn px-4 py-2 fw-semibold text-white"
                  style={{
                    backgroundColor: "#f27474",
                    borderColor: "#f27474",
                    fontSize: "15px",
                    borderRadius: "5px",
                    minWidth: "90px",
                  }}
                  onClick={handleDismiss}
                >
                  {noText}
                </button>
              </>
            ) : (
              <button
                ref={okBtnRef}
                type="button"
                className="btn px-4 py-2 fw-semibold text-white"
                style={{
                  backgroundColor: "#13d17c",
                  borderColor: "#13d17c",
                  fontSize: "15px",
                  borderRadius: "5px",
                  minWidth: "90px",
                }}
                onClick={onClose}
              >
                {confirmText || "OK"}
              </button>
            )}
          </div>
        </div>
      </ModalBody>
    </Modal>
  );
};

const MixMemoOutForm = ({ mode = "add" }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isEdit = mode === "edit";
  const editId = searchParams.get("Id") || searchParams.get("id") || "";
  const isView = String(searchParams.get("Mode") || searchParams.get("mode") || "").toLowerCase() === "view";
  const readOnly = isView;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [emailModal, setEmailModal] = useState({
    open: false,
    docId: ""
  });
  const [subTypeOpts, setSubTypeOpts] = useState([]);
  const [categoryOpts, setCategoryOpts] = useState([]);
  const [currencyOpts, setCurrencyOpts] = useState([]);
  const [shapeOpts, setShapeOpts] = useState([]);
  const [colorOpts, setColorOpts] = useState([]);
  const [clarityOpts, setClarityOpts] = useState([]);
  const [sizeOpts, setSizeOpts] = useState([]);
  const [sieveOpts, setSieveOpts] = useState([]);

  const [partyInput, setPartyInput] = useState("");
  const [partyOpts, setPartyOpts] = useState([]);
  const [partyLoading, setPartyLoading] = useState(false);
  const [party, setParty] = useState(null);

  const [shipViaInput, setShipViaInput] = useState("");
  const [shipViaOpts, setShipViaOpts] = useState([]);
  const [shipViaLoading, setShipViaLoading] = useState(false);
  const [shipVia, setShipVia] = useState(null);

  const [brokerInput, setBrokerInput] = useState("");
  const [brokerOpts, setBrokerOpts] = useState([]);
  const [brokerLoading, setBrokerLoading] = useState(false);
  const [broker, setBroker] = useState(null);

  const [lotInput, setLotInput] = useState("");
  const [lotOpts, setLotOpts] = useState([]);
  const [lotLoading, setLotLoading] = useState(false);
  const [lotSel, setLotSel] = useState(null);
  const lotSelectRef = useRef(null);
  const addItemBtnRef = useRef(null);
  const stockTypeInputRef = useRef(null);
  /** Keep menu open while we force focus after Add Item (blocks premature onMenuClose). */
  const keepLotMenuOpenRef = useRef(false);
  /** Controlled menu — forced open after Add Item like MVC select2('open'). */
  const [lotMenuOpen, setLotMenuOpen] = useState(false);
  /** Remount CreatableSelect after Add Item so internal focus/menu state resets cleanly. */
  const [lotSelectKey, setLotSelectKey] = useState(0);
  /** Bumped after successful Add Item so focus runs after React commit (table + clear). */
  const [lotFocusToken, setLotFocusToken] = useState(0);

  /**
   * MVC mixmemo AddItem end: $('#mix-memo-lotno').focus(); $('#mix-memo-lotno').select2('open');
   * Opens LotNo dropdown and focuses the search input so the next lot can be typed immediately.
   */
  const focusLotNoField = useCallback(() => {
    keepLotMenuOpenRef.current = true;
    setLotMenuOpen(true);

    const applyFocus = () => {
      setLotMenuOpen(true);
      try {
        lotSelectRef.current?.focus?.();
      } catch {
        /* ignore if select unmounted mid-remount */
      }

      const root = document.querySelector(".mix-memo-lot");
      const byId = document.getElementById("mix-memo-lotno-input");
      const prefixInput =
        root?.querySelector(".mix-memo-lot__input input") ||
        root?.querySelector(".mix-memo-lot__input");
      const searchInput =
        byId ||
        (prefixInput?.tagName === "INPUT" ? prefixInput : null) ||
        [...(root?.querySelectorAll("input") || [])].find(
          (el) => el.type !== "checkbox" && !el.classList.contains("form-check-input")
        );

      if (searchInput && typeof searchInput.focus === "function") {
        searchInput.focus({ preventScroll: true });
      }
    };

    window.requestAnimationFrame(() => {
      applyFocus();
      window.setTimeout(applyFocus, 0);
      window.setTimeout(applyFocus, 50);
      window.setTimeout(applyFocus, 150);
      window.setTimeout(() => {
        keepLotMenuOpenRef.current = false;
      }, 500);
    });
  }, []);

  // After item added + fields cleared: auto-open LotNo (MVC focus + select2 open)
  useEffect(() => {
    if (!lotFocusToken) return;
    const timer = window.setTimeout(() => focusLotNoField(), 0);
    return () => window.clearTimeout(timer);
  }, [lotFocusToken, focusLotNoField]);

  const { caratFormat } = useCaratFormat();
  const [mOp, setMOp] = useState("*");
  const [sOp, setSOp] = useState("*");
  const [editIndex, setEditIndex] = useState(-1);
  const [items, setItems] = useState([]);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [selectedHistoryLot, setSelectedHistoryLot] = useState("");
  const [selectedHistoryStockType, setSelectedHistoryStockType] = useState("");

  const handleOpenStockHistory = (lotNo, stockType = "") => {
    const lot = String(lotNo || "").trim();
    if (!lot) return;
    setSelectedHistoryLot(lot);
    setSelectedHistoryStockType(String(stockType || "").trim());
    setHistoryModalOpen(true);
  };
  const [entry, setEntry] = useState(emptyItem());
  /** MVC #cleardata — when checked, Clearall() after Add Item */
  const [clearData, setClearData] = useState(false);
  const [bulkLotNos, setBulkLotNos] = useState("");
  const [warningModal, setWarningModal] = useState({
    open: false,
    message: "",
    isConfirm: false,
    onConfirm: null,
    onCancel: null
  });
  const overStockConfirmedRef = useRef("");
  const showWarning = useCallback(
    (message) =>
      setWarningModal({
        open: true,
        message,
        isConfirm: false,
        onConfirm: null,
        onCancel: null
      }),
    []
  );
  const closeWarning = useCallback(
    () =>
      setWarningModal({
        open: false,
        message: "",
        isConfirm: false,
        onConfirm: null,
        onCancel: null
      }),
    []
  );
  const showStockConfirm = useCallback(
    (message, onConfirm, onCancel) =>
      setWarningModal({
        open: true,
        message,
        isConfirm: true,
        onConfirm,
        onCancel
      }),
    []
  );

  const [masterSymbol, setMasterSymbol] = useState("");
  const [stockSymbol, setStockSymbol] = useState("");

  const [header, setHeader] = useState({
    code: 0,
    trnDate: todayIso(),
    invNo: "",
    billNo: "",
    invType: "",
    subType: "",
    category: "",
    dueDays: 0,
    dueDate: todayIso(),
    curCode: "",
    baseRate: 1,
    sBaseRate: 1,
    description: "",
    plusMinusAmount: 0,
    roundDate: todayIso(),
    tracking: "",
    salesPerson: ""
  });

  const fieldH = { height: 31 };

  const customStyles = useMemo(
    () => ({
      control: (p, s) => ({
        ...p,
        backgroundColor: s.isDisabled
          ? "var(--vz-input-disabled-bg, var(--vz-secondary-bg, #eff2f7))"
          : "var(--vz-secondary-bg, #fff)",
        borderColor: "var(--vz-border-color, #ced4da)",
        color: s.isDisabled
          ? "var(--vz-secondary-color, #878a99)"
          : "var(--vz-body-color, #495057)",
        minHeight: "31px",
        height: "31px",
        opacity: s.isDisabled ? 0.85 : 1
      }),
      valueContainer: (p) => ({ ...p, padding: "0 8px", height: "31px" }),
      indicatorsContainer: (p) => ({ ...p, height: "31px" }),
      input: (p) => ({
        ...p,
        margin: 0,
        padding: 0,
        color: "var(--vz-body-color, #495057)"
      }),
      menuPortal: (p) => ({ ...p, zIndex: 9999 }),
      menu: (p) => ({
        ...p,
        backgroundColor: "var(--vz-secondary-bg, #fff)",
        color: "var(--vz-body-color, #495057)",
        border: "1px solid var(--vz-border-color, #dee2e6)",
        zIndex: 20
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

  useEffect(() => {
    const loadSymbols = async () => {
      const company = await getReportCompanySettings({ forceRefresh: false });
      const cached = getCachedReportCompany();
      const sSym = company?.stockSymbol || cached.stockSymbol || "";
      const auth = JSON.parse(sessionStorage.getItem("authUser") || localStorage.getItem("authUser") || "{}");
      const mSym =
        auth?.MSymbol ||
        auth?.mSymbol ||
        auth?.data?.MSymbol ||
        company?.masterSymbol ||
        cached.masterSymbol ||
        "";
      if (sSym) setStockSymbol(sSym);
      if (mSym) setMasterSymbol(mSym);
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
    const tmr = setTimeout(() => searchAccounts(partyInput, setPartyOpts, setPartyLoading), 400);
    return () => clearTimeout(tmr);
  }, [partyInput, searchAccounts]);

  useEffect(() => {
    const tmr = setTimeout(() => searchAccounts(brokerInput, setBrokerOpts, setBrokerLoading), 400);
    return () => clearTimeout(tmr);
  }, [brokerInput, searchAccounts]);

  useEffect(() => {
    if (!shipViaInput || shipViaInput.trim().length < 2) {
      setShipViaOpts([]);
      return;
    }
    const tmr = setTimeout(async () => {
      setShipViaLoading(true);
      try {
        const res = await getMixMemoOutShipVia(shipViaInput);
        const raw = res?.Data || res?.data || [];
        setShipViaOpts(
          (Array.isArray(raw) ? raw : []).map((item) => ({
            value: String(item.text || item.id || ""),
            label: String(item.text || item.id || "")
          }))
        );
      } catch {
        /* ignore */
      } finally {
        setShipViaLoading(false);
      }
    }, 400);
    return () => clearTimeout(tmr);
  }, [shipViaInput]);

  useEffect(() => {
    if (!lotInput || lotInput.trim().length < 1) {
      setLotOpts([]);
      return;
    }
    const tmr = setTimeout(async () => {
      setLotLoading(true);
      try {
        const res = await getMixMemoOutLots(lotInput);
        if (!(res?.success || res?.Success) && res?.Data && typeof res.Data === "string") {
          setLotOpts([]);
          return;
        }
        const raw = Array.isArray(res) ? res : res?.data || res?.Data || [];
        setLotOpts(
          (Array.isArray(raw) ? raw : []).map((item) => {
            // MVC: id = LotNo, text = "LOTNO SHAPE COLOR CLARITY CTS"
            const val = String(item.id || item.name || item.Name || item.ID || "").trim();
            const lbl = String(
              item.text || item.TextName || item.textName || item.name || item.Name || val || ""
            )
              .trim()
              .toUpperCase();
            return { value: val, label: lbl || val };
          }).filter((o) => o.value)
        );
      } catch {
        setLotOpts([]);
      } finally {
        setLotLoading(false);
      }
    }, 300);
    return () => clearTimeout(tmr);
  }, [lotInput]);

  // MVC Edit: GetCurDetail loads operators/symbols only — keeps invoice BaseRate/SBaseRate.
  // Live master rates apply on Add and when the user changes Currency.
  const applyCurrencyRates = async (curCode, options = {}) => {
    if (!curCode) return;
    const preserveRates = !!(options.preserveRates ?? (options.overwriteRates === false));
    try {
      const res = await getCurrencyRates(curCode);
      if (res?.success || res?.Success) {
        const raw = res?.data || res?.Data || res;
        const target = Array.isArray(raw) ? raw[0] : (raw?.data && Array.isArray(raw.data) ? raw.data[0] : raw) || {};
        const base = toNum(target.baseRate ?? target.BaseRate ?? target.MasterCurrencyRate, 1);
        const sBase = toNum(target.sBaseRate ?? target.SBaseRate ?? target.StockCurrencyRate, 1);
        const opM = getVal(target, "MasterCurrencyOperator", "masterCurrencyOperator") || "*";
        const opS = getVal(target, "StockCurrencyOperator", "stockCurrencyOperator") || "*";
        const mSym = getVal(target, "MasterSymbol", "masterSymbol");
        const sSym = getVal(target, "StockSymbol", "stockSymbol");
        setMOp(opM);
        setSOp(opS);
        if (mSym) setMasterSymbol(mSym);
        if (sSym) setStockSymbol(sSym);
        if (!preserveRates) {
          setHeader((prev) => ({
            ...prev,
            baseRate: base,
            sBaseRate: sBase
          }));
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadPageData = async () => {
    const res = await getMixMemoOutPageData();
    if (!(res?.success || res?.Success)) {
      toast.error(res?.Data || res?.data || t("Failed to load page data."));
      return null;
    }
    const d = res.Data || res.data || {};
    const subs = mapBasicWithNameAsValue(d.SubType || d.subType);
    const cats = mapBasicWithNameAsValue(d.Category || d.category);
    const curs = mapBasic(d.CurrencyList || d.currencyList);
    const shapes = mapBasicWithNameAsValue(d.Shape || d.shape);
    const colors = mapBasicWithNameAsValue(d.Color || d.color);
    const clarities = mapBasicWithNameAsValue(d.Clarity || d.clarity);
    const sizes = mapBasicWithNameAsValue(d.Size || d.size);
    const sieves = mapBasicWithNameAsValue(d.Sieve || d.sieve);
    setSubTypeOpts(subs);
    setCategoryOpts(cats);
    setCurrencyOpts(curs);
    setShapeOpts(shapes);
    setColorOpts(colors);
    setClarityOpts(clarities);
    setSizeOpts(sizes);
    setSieveOpts(sieves);
    return {
      types: INV_TYPE_OPTS,
      subs,
      cats,
      curs,
      shapes,
      colors,
      clarities,
      sizes,
      sieves,
      defaultCurrencyCode: d.DefaultCurrencyCode || d.defaultCurrencyCode
    };
  };

  const loadDetail = async (pageData = null) => {
    if (!editId) return;
    const res = await getMixMemoOutDetail(editId);
    if (!(res?.success || res?.Success)) {
      toast.error(res?.Data || res?.data || t("Mix Memo Out not found."));
      return;
    }
    const data = res.Data || res.data || {};
    const h = data.Header || data.header || {};
    const rows = data.Items || data.items || [];

    setParty(
      getVal(h, "PartyCode")
        ? { value: String(getVal(h, "PartyCode")), label: getVal(h, "PartyName") || String(getVal(h, "PartyCode")) }
        : null
    );
    setBroker(
      getVal(h, "BrokerCode")
        ? { value: String(getVal(h, "BrokerCode")), label: getVal(h, "BrokerName") || String(getVal(h, "BrokerCode")) }
        : null
    );

    const shipViaText = getVal(h, "ShipVia");
    setShipVia(shipViaText ? { value: shipViaText, label: shipViaText } : null);

    setHeader({
      code: toNum(getVal(h, "Code")),
      trnDate: toLocalDateStr(getVal(h, "TrnDate")) || todayIso(),
      invNo: getVal(h, "InvNo"),
      billNo: getVal(h, "BillNo"),
      invType: resolveSelectValue(INV_TYPE_OPTS, getVal(h, "InvType")) || "External",
      subType: resolveSelectValue(pageData?.subs || subTypeOpts, getVal(h, "SubType")),
      category: resolveSelectValue(pageData?.cats || categoryOpts, getVal(h, "Category")),
      dueDays: toNum(getVal(h, "DueDays")),
      dueDate: toLocalDateStr(getVal(h, "DueDate")) || todayIso(),
      curCode: String(getVal(h, "CurCode") || ""),
      // MVC Edit binds MasterCurrencyRate / StockCurrencyRate; API also exposes BaseRate / SBaseRate
      baseRate: toNum(getVal(h, "MasterCurrencyRate", "BaseRate"), 1),
      sBaseRate: toNum(getVal(h, "StockCurrencyRate", "SBaseRate"), 1),
      description: getVal(h, "Description", "InvDisc"),
      plusMinusAmount: toNum(getVal(h, "PlusMinusAmount")),
      roundDate: toLocalDateStr(getVal(h, "RoundDate")) || todayIso(),
      tracking: getVal(h, "Tracking"),
      salesPerson: getVal(h, "SalesPerson")
    });

    setItems(rows.map((r, idx) => mapItemFromApi(r, idx)));
    // Only load currency operators on Edit — do not overwrite saved BaseRate/SBaseRate with live master rates
    const loadedCur = String(getVal(h, "CurCode") || "");
    if (loadedCur) await applyCurrencyRates(loadedCur, { preserveRates: true });
  };

  // MVC AddMixMemoOut: fill #txtLotNo from sessionStorage.selectedLotNumbers (Parcel Stock → Memo)
  useEffect(() => {
    if (isEdit || isView) return;
    try {
      const raw = sessionStorage.getItem("selectedLotNumbers");
      if (!raw) return;
      const arr = JSON.parse(raw);
      sessionStorage.removeItem("selectedLotNumbers");
      if (!Array.isArray(arr)) return;
      const lots = arr.map((x) => String(x || "").trim()).filter(Boolean);
      if (lots.length) setBulkLotNos(lots.join(","));
    } catch {
      /* ignore */
    }
  }, [isEdit, isView]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const page = await loadPageData();
      if (isEdit) {
        await loadDetail(page);
      } else if (page?.curs?.length) {
        const defaultCur = page.defaultCurrencyCode
          ? page.curs.find((c) => String(c.value) === String(page.defaultCurrencyCode))
          : null;
        const selectedCur = defaultCur || page.curs[0];
        setHeader((prev) => ({
          ...prev,
          invType: INV_TYPE_OPTS[0]?.value || "External",
          subType: "",
          category: page.cats[0]?.value || "",
          curCode: selectedCur.value,
          roundDate: todayIso()
        }));
        await applyCurrencyRates(selectedCur.value);
      }
      setLoading(false);
    })();
  }, [isEdit, editId]);

  useEffect(() => {
    const days = toNum(header.dueDays, 0);
    if (!header.trnDate) return;
    const d = new Date(header.trnDate);
    if (Number.isNaN(d.getTime())) return;
    d.setDate(d.getDate() + days);
    setHeader((prev) => ({ ...prev, dueDate: d.toISOString().substr(0, 10) }));
  }, [header.trnDate, header.dueDays]);

  const setHeaderField = (key, value) => setHeader((prev) => ({ ...prev, [key]: value }));
  const handlePartyChange = usePartyDueDays({ setParty, setState: setHeader, readOnly });

  const recalcEntryAmount = (next) => ({
    ...next,
    amount: fmt(calcItemAmount(next.weight, next.rate, next.less1, next.less2, next.less3, next.pcs, next.stockType))
  });

  const onEntryChange = (key, value) => {
    if (key === "weight") overStockConfirmedRef.current = "";
    const cleanVal = key === "weight" ? sanitizeCaratInput(value, caratFormat) : value;
    setEntry((prev) => {
      const next = { ...prev, [key]: cleanVal };
      // Jewellery tracks stock in Carats = Pcs; keep Weight synced when Pcs is typed
      if (key === "pcs" && String(next.stockType || "").toLowerCase() === "jewellery") {
        next.weight = sanitizeCaratInput(String(value ?? ""), caratFormat);
      }
      return recalcEntryAmount(next);
    });
  };

  const fetchLotOnHand = async (lotNo) => {
    if (!lotNo) return null;
    try {
      const res = await getMixMemoOutLotDetail({
        lotNo,
        curCode: toNum(header.curCode),
        sBaseRate: toNum(header.sBaseRate, 1)
      });
      if (!(res?.success || res?.Success)) return null;
      const rows = res.Data || res.data || [];
      const lot = Array.isArray(rows) ? rows[0] : rows;
      return lot ? getLotAvailableCarats(lot) : null;
    } catch {
      return null;
    }
  };

  const resolveAvailableCarats = async (lotNo, fallback, rowCts = 0) => {
    let onHand = toNum(fallback);
    try {
      const live = await fetchLotOnHand(lotNo);
      if (live !== null) onHand = live;
    } catch (err) {
      console.error(err);
    }
    if (isEdit && editIndex >= 0) return roundCts(onHand + toNum(rowCts));
    return roundCts(onHand);
  };

  const getStockExceedMessage = (lotNo, memoCts, available) => {
    if (available <= 0) {
      const lot = lotNo ? ` for lot ${lotNo}` : "";
      return `${t("Not enough stock in hand to make sale or memo.")}${lot ? ` (${lot.trim()})` : ""} ${t("Do you want to continue?")}`;
    }
    return memoExceedsStockMessage(memoCts, available, lotNo);
  };

  const resetWeightToAvailable = (available) => {
    overStockConfirmedRef.current = "";
    const nextW = available > 0 ? truncateCaratNumber(available, caratFormat) : "";
    setEntry((prev) => recalcEntryAmount({ ...prev, weight: nextW, availableCarats: available }));
  };

  const handleCaratsBlur = async () => {
    if (readOnly) return;
    const lotNo = (lotSel?.value || entry.lotNo || "").toString().trim();
    const memoCts = roundCts(toNum(entry.weight));
    if (!lotNo || memoCts <= 0) return;
    if (String(entry.stockType).toLowerCase() === "jewellery") return;
    const available = await resolveAvailableCarats(
      lotNo,
      entry.availableCarats,
      editIndex >= 0 ? toNum(items[editIndex]?.weight) : 0
    );
    setEntry((prev) => ({ ...prev, availableCarats: available }));
    const confirmKey = `${lotNo}|${memoCts}`;
    if ((available <= 0 || isMemoCaratsInvalid(memoCts, available)) && overStockConfirmedRef.current !== confirmKey) {
      showStockConfirm(
        getStockExceedMessage(lotNo, memoCts, available),
        () => {
          overStockConfirmedRef.current = confirmKey;
          closeWarning();
        },
        () => {
          resetWeightToAvailable(available);
          closeWarning();
        }
      );
    }
  };

  const fillFromLot = async (lotNo) => {
    if (!lotNo) return;
    overStockConfirmedRef.current = "";
    try {
      const res = await getMixMemoOutLotDetail({
        lotNo,
        curCode: toNum(header.curCode),
        sBaseRate: toNum(header.sBaseRate, 1)
      });
      if (!(res?.success || res?.Success)) {
        toast.warning(res?.Data || res?.data || t("Lot detail not found."));
        return;
      }
      const lot = (Array.isArray(res.Data || res.data) ? (res.Data || res.data)[0] : res.Data || res.data) || null;
      if (!lot) return;

      const rawWeight = getPresentNumVal(lot, "Weight", "OnHandCarats3Dec", "Carats");
      const weight = roundCts(rawWeight ?? 0);
      const availableCarats = weight > 0 ? weight : 0;
      // MVC: $('#Pcs').val(jsonData[0].Pcs) — parcel lots typically return 0.
      const pcs = getNumVal(lot, "Pcs");
      const rate = getNumVal(lot, "Rate");

      if (!weight || weight <= 0) {
        showWarning(t("Not enough stock in hand to make sale or memo."));
      }

      const resolvedStockType = getStrVal(lot, "StockType") || "Diamond";
      const isJewellery = resolvedStockType.toLowerCase() === "jewellery";

      setEntry((prev) =>
        recalcEntryAmount({
          ...prev,
          lotNo: getStrVal(lot, "LotNo") || lotNo,
          itemName: getStrVal(lot, "ItemName"),
          weight,
          availableCarats,
          pcs,
          mrp: 0,
          back: 0,
          rate,
          less1: prev.less1 === "" || prev.less1 == null ? "0" : prev.less1,
          less2: prev.less2 === "" || prev.less2 == null ? "0" : prev.less2,
          less3: prev.less3 === "" || prev.less3 == null ? "0" : prev.less3,
          shape: isJewellery ? "" : resolveSelectValue(shapeOpts, getStrVal(lot, "Shape", "ShapeId")),
          color: isJewellery ? "" : resolveSelectValue(colorOpts, getStrVal(lot, "Color", "ColorId")),
          clarity: isJewellery ? "" : resolveSelectValue(clarityOpts, getStrVal(lot, "Clarity", "ClarityId")),
          size: isJewellery ? "" : resolveSelectValue(sizeOpts, getStrVal(lot, "Size", "SizeId")),
          sieve: isJewellery ? "" : resolveSelectValue(sieveOpts, getStrVal(lot, "Sieve", "SieveId")),
          stockType: resolvedStockType,
          invDescription: getStrVal(lot, "InvDescription")
        })
      );
    } catch (err) {
      console.error(err);
      toast.error(t("Failed to load lot detail."));
    }
  };

  const commitAddItem = (lotNo, weight, rate, availableCaratsOverride) => {
    // MVC AddMixMemoItem: duplicate LotNo is allowed — always append a new row (unless editing)
    const row = {
      ...entry,
      rowId: editIndex >= 0 && entry.rowId ? entry.rowId : nextRowId(),
      lotNo,
      itemName: entry.itemName || lotNo,
      weight: truncateCaratNumber(weight, caratFormat),
      availableCarats: toNum(availableCaratsOverride ?? entry.availableCarats),
      pcs: toNum(entry.pcs, 0),
      mrp: 0,
      back: 0,
      rate,
      less1: toNum(entry.less1),
      less2: toNum(entry.less2),
      less3: toNum(entry.less3),
      amount: calcItemAmount(weight, rate, entry.less1, entry.less2, entry.less3, entry.pcs, entry.stockType),
      status: entry.status || "",
      spCarats: toNum(entry.spCarats),
      returnCarats: toNum(entry.returnCarats),
      stockType: entry.stockType || "Diamond"
    };

    // Commit table + clear entry before focusing LotNo (MVC runs focus/open after AddItem work)
    keepLotMenuOpenRef.current = true;
    flushSync(() => {
      setItems((prev) => {
        if (editIndex >= 0 && editIndex < prev.length) {
          const copy = [...prev];
          copy[editIndex] = row;
          return copy;
        }
        return [...prev, row];
      });

      setEditIndex(-1);
      overStockConfirmedRef.current = "";
      // MVC: Clearall only when #cleardata is checked
      if (clearData) {
        setLotSel(null);
        setLotInput("");
        setLotOpts([]);
        setEntry(emptyItem());
      }
      setLotMenuOpen(true);
      setLotSelectKey((k) => k + 1);
    });

    // Defer focus/open until after React commit (table + remounted select ready)
    setLotFocusToken((n) => n + 1);
  };

  const handleAddItem = async () => {
    const lotNo = (lotSel?.value || entry.lotNo || "").toString().trim();
    const isJewellery = String(entry.stockType || "").toLowerCase() === "jewellery";
    const rawWeight = toNum(entry.weight);
    const weight = isJewellery && rawWeight <= 0 && toNum(entry.pcs) > 0 ? toNum(entry.pcs) : rawWeight;
    const rate = toNum(entry.rate);

    if (!lotNo) return showWarning(t("Lot Number is required."));
    if (weight <= 0) return showWarning(t("Carat or Rate can not be 0"));
    if (rate === 0) return showWarning(t("Carat or Rate can not be 0"));

    if (!isJewellery) {
      const available = await resolveAvailableCarats(
        lotNo,
        entry.availableCarats,
        editIndex >= 0 ? toNum(items[editIndex]?.weight) : 0
      );
      const memoCts = roundCts(weight);
      const confirmKey = `${lotNo}|${memoCts}`;
      if ((available <= 0 || isMemoCaratsInvalid(memoCts, available)) && overStockConfirmedRef.current !== confirmKey) {
        showStockConfirm(
          getStockExceedMessage(lotNo, memoCts, available),
          () => {
            overStockConfirmedRef.current = confirmKey;
            closeWarning();
            commitAddItem(lotNo, weight, rate, available);
          },
          () => {
            resetWeightToAvailable(available);
            closeWarning();
          }
        );
        return;
      }
    }

    commitAddItem(lotNo, weight, rate);
  };

  const handleEditRow = async (idx) => {
    const r = items[idx];
    if (!r) return;
    overStockConfirmedRef.current = "";
    setEditIndex(idx);
    setLotSel({ value: r.lotNo, label: r.lotNo });
    let availableCarats = toNum(r.availableCarats);
    if (r.lotNo && String(r.stockType).toLowerCase() !== "jewellery") {
      try {
        const onHand = await fetchLotOnHand(r.lotNo);
        if (onHand !== null) {
          availableCarats = isEdit ? roundCts(onHand + toNum(r.weight)) : onHand;
        }
      } catch (err) {
        console.error(err);
      }
    }
    setEntry({ ...emptyItem(), ...r, availableCarats: availableCarats || r.availableCarats || "" });
  };

  const handleDeleteRow = (idx) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
    if (editIndex === idx) {
      setEditIndex(-1);
      setEntry(emptyItem());
      setLotSel(null);
    }
  };

  const handleGetItemFromList = async () => {
    if (!bulkLotNos.trim()) {
      toast.warning(t("Please enter lot number(s)."));
      return;
    }
    try {
      const formattedLotNos = bulkLotNos
        .split(/[\n,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .join(",");

      const payload = {
        lotNo: formattedLotNos || bulkLotNos.trim(),
        less1: toNum(entry.less1),
        less2: toNum(entry.less2),
        less3: toNum(entry.less3),
        curCode: toNum(header.curCode),
        sBaseRate: toNum(header.sBaseRate, 1)
      };
      const res = await getMixMemoOutItemFromList(payload);
      if (!(res?.success || res?.Success)) {
        toast.warning(res?.Data || res?.data || t("Failed to load items."));
        return;
      }
      const data = res.Data || res.data || {};
      const rows = Array.isArray(data)
        ? data
        : data.ExcelData || data.excelData || data.items || data.Items || [];
      const newItems = rows.map((r, idx) => mapItemFromApi(r, idx));

      // MVC allows duplicate LotNo — append each loaded lot as its own row (do not merge/replace)
      setItems((prevItems) => {
        const result = [
          ...prevItems,
          ...newItems.map((r) => {
            const availableCarats = getLotAvailableCarats(r) || r.weight;
            return { ...r, rowId: r.rowId || nextRowId(), availableCarats };
          })
        ];
        return result.map((r, idx) => ({ ...r, srNo: idx + 1 }));
      });

      if (data.Alert || data.alert) toast.warning(data.Alert || data.alert);
      else toast.success(t("Items loaded."));
    } catch (err) {
      console.error(err);
      toast.error(t("Failed to load items."));
    }
  };

  const totals = useMemo(() => {
    let totCts = 0;
    let totAmount = 0;
    let totMrp = 0;
    let totWithoutLess = 0;
    items.forEach((r) => {
      const w = toNum(r.weight);
      totCts += w;
      totAmount += toNum(r.amount);
      totMrp += w * toNum(r.mrp);
      totWithoutLess += w * toNum(r.rate);
    });
    return {
      totCts: truncateCaratNumber(totCts, caratFormat),
      totAmount: Math.round(totAmount * 100) / 100,
      avgMrp: totCts === 0 ? 0 : totMrp / totCts,
      avgRate: totCts === 0 ? 0 : totWithoutLess / totCts,
      avgBack: totMrp === 0 ? 0 : (totWithoutLess / totMrp) * 100 - 100
    };
  }, [items, caratFormat]);

  const summary = useMemo(() => {
    const netAmount = totals.totAmount;
    const baseRate = toNum(header.baseRate, 1) || 1;
    const plusMinus = toNum(header.plusMinusAmount);
    const taxableAmount = netAmount + plusMinus;
    const mCurAmount = mOp === "/" ? taxableAmount / baseRate : taxableAmount * baseRate;
    const finalMAmount = mCurAmount;

    return {
      taxableAmount,
      netAmount: fmt(taxableAmount),
      netMAmount: fmt(mCurAmount),
      finalMAmount: fmt(finalMAmount)
    };
  }, [totals.totAmount, header.baseRate, header.plusMinusAmount, mOp]);

  const buildPayload = () => {
    const auth = JSON.parse(sessionStorage.getItem("authUser") || localStorage.getItem("authUser") || "{}");
    const companyId = toNum(auth?.CompanyID || auth?.companyID || auth?.data?.CompanyID);

    return {
      SalePur: {
        Code: toNum(header.code),
        TrnDate: header.trnDate,
        DueDays: toNum(header.dueDays),
        DueDate: header.dueDate,
        InvNo: header.invNo,
        BillNo: header.billNo,
        InvType: header.invType,
        SubType: header.subType,
        Category: header.category,
        CurCode: toNum(header.curCode),
        BaseRate: toNum(header.baseRate),
        SBaseRate: toNum(header.sBaseRate),
        PartyCode: toNum(party?.value),
        PartyName: party?.label || "",
        BrokerCode: broker?.value ? toNum(broker.value) : null,
        BrokerName: broker?.label || "",
        InvDisc: header.description,
        Description: header.description,
        TotCts: totals.totCts,
        TotAmount: totals.totAmount,
        PlusMinusAmount: toNum(header.plusMinusAmount),
        NetAmount: summary.taxableAmount,
        NetMAmount: toNum(summary.netMAmount),
        RoundAmount: 0,
        FinalMAmount: toNum(summary.finalMAmount),
        FinalMPayRecAmount: summary.taxableAmount,
        ShipVia: shipVia?.label || shipVia?.value || "",
        Tracking: header.tracking,
        SalesPerson: header.salesPerson,
        RoundDate: header.roundDate,
        CompanyID: companyId
      },
      Items: mapItemsForApi(items)
    };
  };

  const handleSubmit = async () => {
    if (readOnly) return;
    if (!party?.value) return toast.warning(t("Please select Party."));
    if (!items.length) return toast.warning(t("Please add at least one item."));
    setSaving(true);
    try {
      const payload = buildPayload();
      const res = isEdit ? await editMixMemoOut(payload) : await addMixMemoOut(payload);
      if (res?.success || res?.Success) {
        const savedMsg = res?.Data || res?.data || t("Saved successfully.");
        toast.success(savedMsg);
        navigate("/mixmemoform/mixmemoformlist", {
          state: { successMessage: savedMsg }
        });
      } else {
        toast.warning(res?.Data || res?.data || t("Save failed."));
      }
    } catch (err) {
      console.error(err);
      toast.error(t("Save failed."));
    } finally {
      setSaving(false);
    }
  };

  const handleOpenEmail = () => {
    const docId = header.code || editId || header.invNo;
    if (!docId) {
      toast.warning(t("Invoice number is required."));
      return;
    }
    setEmailModal({
      open: true,
      docId: String(docId)
    });
  };

  const handleCloseEmail = () => {
    setEmailModal({ open: false, docId: "" });
  };

  const handleCheckPrintMemo = () => {
    if (!header.code && !header.invNo) {
      toast.warning(t("Invoice number is required."));
      return false;
    }
    return true;
  };

  const handleConfirmPrintMemo = (formatName) => {
    if (!header.code && !header.invNo) return;
    const qs = `ID=${encodeURIComponent(header.code || "")}&InvNo=${encodeURIComponent(header.invNo || "")}&format=${encodeURIComponent(formatName)}`;
    window.open(`/mix-memo/MixMemoOutPrintInv?${qs}`, "_blank");
  };

  /** MVC: PrintMemoParcelInvCurrent → mixmemoform/parcelmixprintinvcurrent */
  const handlePrintMemoCurrentStatus = () => {
    if (!header.code && !header.invNo) {
      toast.warning(t("Invoice number is required."));
      return;
    }
    const qs = `ID=${encodeURIComponent(header.code || "")}&InvNo=${encodeURIComponent(header.invNo || "")}&currentStatus=1`;
    window.open(`/mixmemoform/parcelmixprintinvcurrent?${qs}`, "_blank");
  };

  const title = isView ? t("View Mix Memo Out") : isEdit ? t("Edit Mix Memo Out") : t("Add Mix Memo Out");
  document.title = `${title} | DiaJewSoft`;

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
          <BreadCrumb title={title} pageTitle={t("Mix Memo")} />

          <Row className="align-items-start g-3 mb-3">
            <Col xs={12}>
              <Card className="shadow-sm border-0 rounded-3 mb-0">
                <CardHeader className="bg-transparent border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2">
                  <h5 className="mb-0 fw-bold text-primary d-flex align-items-center gap-2">
                    <i className="ri-file-list-3-line fs-20" />
                    {title}
                  </h5>
                  <div className="d-flex gap-2 flex-wrap">
                    <Link to="/mixmemoform/mixmemoformlist" className="btn btn-soft-secondary btn-sm">
                      {t("Back")}
                    </Link>
                    {isEdit && (
                      <>
                        <Link to="/mixmemoform/add-mixmemo" className="btn btn-primary btn-sm" target="_blank">
                          {t("Create Mix Memo")}
                        </Link>
                        <PrintFormatDropdownButton
                          moduleKey="mixMemo"
                          label={t("Print Mix Memo")}
                          color="primary"
                          size="sm"
                          beforeOpen={handleCheckPrintMemo}
                          onSelectFormat={handleConfirmPrintMemo}
                        />
                        <Button color="info" size="sm" onClick={handleOpenEmail}>
                          <i className="ri-mail-send-line me-1 align-middle" />
                          {t("Email")}
                        </Button>
                        <Button color="primary" outline size="sm" onClick={handlePrintMemoCurrentStatus}>
                          {t("Print Memo Current Status")}
                        </Button>
                      </>
                    )}
                    {!readOnly && (
                      <Button color="primary" size="sm" disabled={saving} onClick={handleSubmit}>
                        {saving ? t("Saving...") : t("Submit")}
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardBody className="pb-2">
                  <fieldset disabled={readOnly} className="border-0 m-0 p-0" style={{ minWidth: 0 }}>
                    <Row className="g-2">
                      <Col md={2} sm={4}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1">{t("Date")}</Label>
                          <Input type="date" className="form-control-sm" style={fieldH} value={header.trnDate} onChange={(e) => setHeaderField("trnDate", e.target.value)} readOnly={readOnly} />
                        </FormGroup>
                      </Col>
                      <Col md={2} sm={4}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1">{t("Invoice Number")}</Label>
                          <Input className="form-control-sm custom-readonly-input" style={fieldH} value={header.invNo} readOnly={true} onChange={(e) => setHeaderField("invNo", e.target.value)} />
                        </FormGroup>
                      </Col>
                      <Col md={2} sm={4}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1">{t("Bill No")}</Label>
                          <Input className="form-control-sm" style={fieldH} value={header.billNo} onChange={(e) => setHeaderField("billNo", e.target.value)} />
                        </FormGroup>
                      </Col>
                      <Col md={2} sm={4}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1">{t("Type")}</Label>
                          <Select styles={customStyles} options={INV_TYPE_OPTS} value={INV_TYPE_OPTS.find((o) => String(o.value) === String(header.invType)) || null} onChange={(o) => setHeaderField("invType", o?.value || "")} placeholder={t("Type")} isDisabled={readOnly} />
                        </FormGroup>
                      </Col>
                      <Col md={2} sm={4}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1">{t("SubType")}</Label>
                          <Select styles={customStyles} options={subTypeOpts} value={subTypeOpts.find((o) => String(o.value) === String(header.subType)) || null} onChange={(o) => setHeaderField("subType", o?.value || "")} placeholder={t("SubType")} isDisabled={readOnly} />
                        </FormGroup>
                      </Col>
                      <Col md={2} sm={4}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1">{t("Category")}</Label>
                          <Select styles={customStyles} options={categoryOpts} value={categoryOpts.find((o) => String(o.value) === String(header.category)) || null} onChange={(o) => setHeaderField("category", o?.value || "")} placeholder={t("Category")} isClearable isDisabled={readOnly} />
                        </FormGroup>
                      </Col>

                      <Col md={3} sm={6}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1">
                            {t("Party")}
                            {!readOnly && (
                              <Link to="/account/add-accountgroup" className="ms-1 border border-primary text-primary px-1 rounded" style={{ fontSize: "10px", textDecoration: "none" }} target="_blank">
                                {t("NEW")}
                              </Link>
                            )}
                          </Label>
                          <Select styles={customStyles} options={partyOpts} value={party} onChange={handlePartyChange} onInputChange={(v, meta) => { if (meta.action === "input-change") setPartyInput(v); else if (meta.action === "input-blur" || meta.action === "menu-close") { setPartyInput(""); setPartyOpts([]); } }} isLoading={partyLoading} placeholder={t("Search Party...")} isClearable isDisabled={readOnly} />
                        </FormGroup>
                      </Col>
                      <Col md={1} sm={3}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1">{t("Due Days")}</Label>
                          <Input type="number" className="form-control-sm" style={fieldH} value={header.dueDays} onChange={(e) => setHeaderField("dueDays", e.target.value)} />
                        </FormGroup>
                      </Col>
                      <Col md={2} sm={3}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1">{t("Due Date")}</Label>
                          <Input type="date" className="form-control-sm custom-readonly-input" style={fieldH} value={header.dueDate} readOnly={true} onChange={(e) => setHeaderField("dueDate", e.target.value)} />
                        </FormGroup>
                      </Col>
                      <Col md={2} sm={4}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1">{t("Currency")}</Label>
                          <Select styles={customStyles} options={currencyOpts} value={currencyOpts.find((o) => o.value === String(header.curCode)) || null} onChange={async (o) => { const code = o?.value || ""; setHeaderField("curCode", code); await applyCurrencyRates(code); }} placeholder={t("Currency")} isDisabled={readOnly} />
                        </FormGroup>
                      </Col>
                      <Col md={2} sm={4}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1 text-uppercase">
                            <span style={{ color: "cornflowerblue" }}>{masterSymbol || "\u00A0"}</span>{" "}
                            <span className="text-danger" style={{ color: "red" }}>{mOp}</span>
                          </Label>
                          <Input type="number" className="form-control-sm" style={fieldH} value={header.baseRate} onChange={(e) => setHeaderField("baseRate", e.target.value)} />
                        </FormGroup>
                      </Col>
                      <Col md={2} sm={4}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1 text-uppercase">
                            <span style={{ color: "cornflowerblue" }}>{stockSymbol || "\u00A0"}</span>{" "}
                            <span className="text-danger" style={{ color: "red" }}>{sOp}</span>
                          </Label>
                          <Input type="number" className="form-control-sm" style={fieldH} value={header.sBaseRate} onChange={(e) => setHeaderField("sBaseRate", e.target.value)} />
                        </FormGroup>
                      </Col>

                      <Col md={3} sm={6}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1">{t("Broker")}</Label>
                          <Select
                            styles={customStyles}
                            options={brokerOpts}
                            value={broker}
                            onChange={setBroker}
                            onInputChange={(v, meta) => {
                              if (meta.action === "input-change") setBrokerInput(v);
                              else if (meta.action === "input-blur" || meta.action === "menu-close") {
                                setBrokerInput("");
                                setBrokerOpts([]);
                              }
                            }}
                            isLoading={brokerLoading}
                            placeholder={t("Search...")}
                            isClearable
                            isDisabled={readOnly}
                          />
                        </FormGroup>
                      </Col>
                      <Col md={3} sm={6}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1">{t("ShipVia")}</Label>
                          <CreatableSelect
                            styles={customStyles}
                            options={shipViaOpts}
                            value={shipVia}
                            onChange={setShipVia}
                            onInputChange={(v, meta) => {
                              if (meta.action === "input-change") setShipViaInput(v);
                              else if (meta.action === "input-blur" || meta.action === "menu-close") {
                                setShipViaInput("");
                                setShipViaOpts([]);
                              }
                            }}
                            isLoading={shipViaLoading}
                            placeholder={t("Search ShipVia...")}
                            isClearable
                            isDisabled={readOnly}
                          />
                        </FormGroup>
                      </Col>
                      <Col md={3} sm={6}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1">{t("Tracking No")}</Label>
                          <Input className="form-control-sm" style={fieldH} value={header.tracking} onChange={(e) => setHeaderField("tracking", e.target.value)} />
                        </FormGroup>
                      </Col>
                      <Col md={3} sm={6}>
                        <FormGroup className="mb-2">
                          <Label className="form-label mb-1">{t("SalesPerson")}</Label>
                          <Input className="form-control-sm" style={fieldH} value={header.salesPerson} onChange={(e) => setHeaderField("salesPerson", e.target.value)} />
                        </FormGroup>
                      </Col>
                    </Row>
                  </fieldset>
                </CardBody>
              </Card>
            </Col>
          </Row>

          <Row>
            <Col xs={12} lg={9}>
              <Card className="shadow-sm border-0 rounded-3 mb-3">
                <CardBody className="p-3">
                  {!readOnly && (
                    <div className="mb-3">
                      {/* MVC AddMixMemoOut Row 1: Lot No (4) · Item Name (2) · ItemDescription (2) · Add Item (2) */}
                      <Row className="g-2 align-items-end mb-2">
                        <Col xs={12} sm={6} lg={4} className="mix-memo-lot">
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>
                              {t("LOT NUMBER")}{" "}
                              <Link
                                to="/parcel/add-ParcelItemMaster"
                                target="_blank"
                                rel="noreferrer"
                                className="ms-1 border border-primary text-primary px-1 rounded"
                                style={{ fontSize: "10px", textDecoration: "none" }}
                              >
                                {t("ADD ITEM")}
                              </Link>
                              {/* MVC #cleardata beside Lot No */}
                              <Input
                                type="checkbox"
                                className="form-check-input ms-2"
                                id="mix-memo-cleardata"
                                checked={clearData}
                                onChange={(e) => setClearData(e.target.checked)}
                                style={{ width: 16, height: 16, marginTop: 0, verticalAlign: "middle", cursor: "pointer" }}
                                title={t("Clear data after Add Item")}
                              />
                            </Label>
                            <CreatableSelect
                              key={lotSelectKey}
                              ref={lotSelectRef}
                              inputId="mix-memo-lotno-input"
                              classNamePrefix="mix-memo-lot"
                              openMenuOnFocus
                              menuIsOpen={lotMenuOpen}
                              styles={{
                                ...customStyles,
                                control: (base, state) => ({
                                  ...customStyles.control(base, state),
                                  borderColor:
                                    state.isFocused || lotMenuOpen
                                      ? "#3b5de7"
                                      : "var(--vz-border-color, #ced4da)",
                                  boxShadow:
                                    state.isFocused || lotMenuOpen
                                      ? "0 0 0 1px #3b5de7"
                                      : "none"
                                }),
                                menuPortal: (base) => ({ ...base, zIndex: 9999 })
                              }}
                              options={lotOpts}
                              value={lotSel}
                              onMenuOpen={() => setLotMenuOpen(true)}
                              onMenuClose={() => {
                                // After Add Item, react-select may fire close during clear/remount — ignore briefly
                                if (keepLotMenuOpenRef.current) {
                                  setLotMenuOpen(true);
                                  return;
                                }
                                setLotMenuOpen(false);
                              }}
                              onChange={(o) => {
                                keepLotMenuOpenRef.current = false;
                                setLotMenuOpen(false);
                                setLotSel(o);
                                if (o?.value) {
                                  // Pcs = 0 immediately on LotNo select (MVC fills from lot detail Pcs, typically 0)
                                  setEntry((prev) => ({ ...prev, lotNo: o.value, pcs: "0" }));
                                  fillFromLot(o.value);
                                } else {
                                  onEntryChange("lotNo", "");
                                }
                              }}
                              onInputChange={(v, meta) => {
                                if (meta.action === "input-change") setLotInput(v);
                              }}
                              isLoading={lotLoading}
                              placeholder={t("Lot No")}
                              isClearable
                              isSearchable
                              filterOption={null}
                              menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                              menuPosition="fixed"
                            />
                          </FormGroup>
                        </Col>
                        <Col xs={12} sm={6} lg={3}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>{t("ITEM NAME")}</Label>
                            <Input
                              className="form-control-sm"
                              style={fieldH}
                              placeholder={t("Name")}
                              value={entry.itemName}
                              onChange={(e) => onEntryChange("itemName", e.target.value)}
                            />
                          </FormGroup>
                        </Col>
                        <Col xs={12} sm={6} lg={3}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>{t("ITEMDESCRIPTION")}</Label>
                            <Input
                              className="form-control-sm"
                              style={fieldH}
                              placeholder={t("ItemDescription")}
                              value={entry.invDescription || ""}
                              onChange={(e) => onEntryChange("invDescription", e.target.value)}
                            />
                          </FormGroup>
                        </Col>
                        <Col xs={12} sm={6} lg={2}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 d-none d-lg-block" style={{ fontSize: "11px" }}>&nbsp;</Label>
                            <Button
                              innerRef={addItemBtnRef}
                              type="button"
                              tabIndex={-1}
                              color="primary"
                              size="sm"
                              className="w-100 text-nowrap"
                              style={fieldH}
                              onMouseDown={(e) => e.preventDefault()}
                              onKeyDown={(e) => {
                                if (e.key === "Tab" && e.shiftKey) {
                                  e.preventDefault();
                                  stockTypeInputRef.current?.focus();
                                }
                              }}
                              onClick={handleAddItem}
                            >
                              {editIndex >= 0 ? t("Update Item") : t("Add Item")}
                            </Button>
                          </FormGroup>
                        </Col>
                      </Row>

                      {/* Row 2: Sieve & 4C/Size descriptions */}
                      <Row className="g-2 mb-2 align-items-end">
                        <Col xs={6} sm={4} md={2}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>{t("SHAPE")}</Label>
                            <Select
                              styles={customStyles}
                              options={shapeOpts}
                              value={getSpecOption(shapeOpts, entry.shape)}
                              onChange={(o) => onEntryChange("shape", o?.value || "")}
                              placeholder={t("Shape")}
                              isClearable
                              menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                              menuPosition="fixed"
                            />
                          </FormGroup>
                        </Col>
                        <Col xs={6} sm={4} md={2}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>{t("COLOR")}</Label>
                            <Select
                              styles={customStyles}
                              options={colorOpts}
                              value={getSpecOption(colorOpts, entry.color)}
                              onChange={(o) => onEntryChange("color", o?.value || "")}
                              placeholder={t("Color")}
                              isClearable
                              menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                              menuPosition="fixed"
                            />
                          </FormGroup>
                        </Col>
                        <Col xs={6} sm={4} md={2}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>{t("CLARITY")}</Label>
                            <Select
                              styles={customStyles}
                              options={clarityOpts}
                              value={getSpecOption(clarityOpts, entry.clarity)}
                              onChange={(o) => onEntryChange("clarity", o?.value || "")}
                              placeholder={t("Clarity")}
                              isClearable
                              menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                              menuPosition="fixed"
                            />
                          </FormGroup>
                        </Col>
                        <Col xs={6} sm={4} md={3}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>{t("SIZE")}</Label>
                            <Select
                              styles={customStyles}
                              options={sizeOpts}
                              value={getSpecOption(sizeOpts, entry.size)}
                              onChange={(o) => onEntryChange("size", o?.value || "")}
                              placeholder={t("Size")}
                              isClearable
                              menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                              menuPosition="fixed"
                            />
                          </FormGroup>
                        </Col>
                        <Col xs={6} sm={4} md={3}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>{t("SIEVE")}</Label>
                            <Select
                              styles={customStyles}
                              options={sieveOpts}
                              value={getSpecOption(sieveOpts, entry.sieve)}
                              onChange={(o) => onEntryChange("sieve", o?.value || "")}
                              placeholder={t("Sieve")}
                              isClearable
                              menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                              menuPosition="fixed"
                            />
                          </FormGroup>
                        </Col>
                      </Row>

                      {/* MVC AddMixMemoOut Row 2: Weight(1) Pcs(1) Rate(2) Less1-3(1) Amount(2) StockType(2) */}
                      <Row className="g-2 align-items-end">
                        <Col xs={6} sm={4} lg={1}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>{t("WEIGHT")}</Label>
                            <Input
                              type="text"
                              inputMode="decimal"
                              className="form-control-sm"
                              style={fieldH}
                              value={entry.weight}
                              onChange={(e) => onEntryChange("weight", e.target.value)}
                              onBlur={handleCaratsBlur}
                            />
                          </FormGroup>
                        </Col>
                        <Col xs={6} sm={4} lg={1}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>{t("PCS")}</Label>
                            <Input
                              type="number"
                              className="form-control-sm"
                              style={fieldH}
                              value={entry.pcs}
                              onChange={(e) => onEntryChange("pcs", e.target.value)}
                            />
                          </FormGroup>
                        </Col>
                        <Col xs={6} sm={4} lg={2}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>{t("RATE")}</Label>
                            <Input
                              type="number"
                              className="form-control-sm"
                              style={fieldH}
                              value={entry.rate}
                              onChange={(e) => onEntryChange("rate", e.target.value)}
                            />
                          </FormGroup>
                        </Col>
                        <Col xs={6} sm={4} lg={1}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>{t("LESS1")}</Label>
                            <Input
                              type="number"
                              className="form-control-sm"
                              style={fieldH}
                              value={entry.less1}
                              onChange={(e) => onEntryChange("less1", e.target.value)}
                            />
                          </FormGroup>
                        </Col>
                        <Col xs={6} sm={4} lg={1}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>{t("LESS2")}</Label>
                            <Input
                              type="number"
                              className="form-control-sm"
                              style={fieldH}
                              value={entry.less2}
                              onChange={(e) => onEntryChange("less2", e.target.value)}
                            />
                          </FormGroup>
                        </Col>
                        <Col xs={6} sm={4} lg={1}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>{t("LESS3")}</Label>
                            <Input
                              type="number"
                              className="form-control-sm"
                              style={fieldH}
                              value={entry.less3}
                              onChange={(e) => onEntryChange("less3", e.target.value)}
                            />
                          </FormGroup>
                        </Col>
                        <Col xs={6} sm={4} lg={2}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>{t("AMOUNT")}</Label>
                            <Input className="form-control-sm" style={fieldH} value={entry.amount} readOnly />
                          </FormGroup>
                        </Col>
                        <Col xs={6} sm={4} lg={2}>
                          <FormGroup className="mb-2 mb-sm-0">
                            <Label className="form-label mb-1 text-uppercase fw-semibold" style={{ fontSize: "11px" }}>{t("STOCKTYPE")}</Label>
                            <Input
                              innerRef={stockTypeInputRef}
                              className="form-control-sm bg-light"
                              style={fieldH}
                              placeholder={t("StockType")}
                              value={entry.stockType || "Diamond"}
                              readOnly
                              onKeyDown={(e) => {
                                if (e.key === "Tab" && !e.shiftKey && addItemBtnRef.current && addItemBtnRef.current.offsetParent !== null) {
                                  e.preventDefault();
                                  addItemBtnRef.current.focus();
                                }
                              }}
                            />
                          </FormGroup>
                        </Col>
                      </Row>
                    </div>
                  )}

                  {items.length > 0 && (
                    <div className="table-responsive table-card mt-3 mb-0" style={{ overflowX: "auto" }}>
                      <Table className="table table-bordered table-hover table-sm align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <th style={{ minWidth: 70 }}>{t("Action")}</th>
                            {ITEM_COLUMNS.map((col) => (
                              <th key={col.key} className={col.align === "end" ? "text-end" : ""} style={{ whiteSpace: "nowrap" }}>
                                {t(col.label)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((r, idx) => (
                            <tr key={r.rowId || `${r.lotNo}-${idx}`} style={getRowStatusStyle(r.status)}>
                              <td>
                                {!readOnly ? (
                                  <div className="d-flex gap-1">
                                    <button type="button" className="btn btn-soft-primary btn-sm p-1" onClick={() => handleEditRow(idx)}>
                                      <i className="ri-pencil-line" />
                                    </button>
                                    <button type="button" className="btn btn-soft-danger btn-sm p-1" onClick={() => handleDeleteRow(idx)}>
                                      <i className="ri-delete-bin-line" />
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-muted">-</span>
                                )}
                              </td>
                              {ITEM_COLUMNS.map((col) => (
                                <td key={col.key} className={col.align === "end" ? "text-end" : ""} style={{ whiteSpace: "nowrap" }}>
                                  {col.key === "lotNo" ? (
                                    <span
                                      role="button"
                                      className="text-primary text-decoration-underline fw-medium cursor-pointer"
                                      style={{ cursor: "pointer" }}
                                      onClick={() => handleOpenStockHistory(r.lotNo, r.stockType)}
                                      title={t("View Stock History")}
                                    >
                                      {r.lotNo}
                                    </span>
                                  ) : (
                                    renderItemCell(r, col, caratFormat)
                                  )}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="table-light fw-semibold">
                          <tr>
                            <td colSpan={3}>{t("Total")}</td>
                            {ITEM_COLUMNS.slice(2).map((col) => (
                              <td key={col.key} className={col.align === "end" ? "text-end" : ""}>
                                {col.footer ? getItemFooterValue(col.footer, totals, items, caratFormat) : ""}
                              </td>
                            ))}
                          </tr>
                        </tfoot>
                      </Table>
                    </div>
                  )}
                  {items.length > 0 && (
                    <div className="mt-2 text-muted small">
                      {t("Showing")} 1 {t("to")} {items.length} {t("of")} {items.length} {t("entries")}
                    </div>
                  )}
                </CardBody>
              </Card>
            </Col>

            <Col xs={12} lg={3}>
              <Card className="shadow-sm border-0 rounded-3 mb-3">
                <CardHeader className="bg-transparent border-bottom">
                  <h6 className="mb-0 fw-semibold">{t("Summary")}</h6>
                </CardHeader>
                <CardBody className="pt-2 pb-3 pe-3">
                  <fieldset disabled={readOnly} className="border-0 m-0 p-0" style={{ minWidth: 0 }}>
                    <FormGroup className="mb-2">
                      <Label className="form-label mb-1">{t("+/- Amount")}</Label>
                      <Input type="number" className="form-control-sm" style={fieldH} value={header.plusMinusAmount} onChange={(e) => setHeaderField("plusMinusAmount", e.target.value)} />
                    </FormGroup>
                    <div className="d-flex justify-content-between mb-2">
                      <span className="text-muted">{t("Net Amount")}</span>
                      <strong>{summary.netAmount}</strong>
                    </div>
                    <div className="d-flex justify-content-between mb-2">
                      <span className="text-muted">{t("M.Cur Net Amount")}</span>
                      <strong>{summary.netMAmount}</strong>
                    </div>
                    <hr className="mb-2" />
                    <div className="d-flex justify-content-between mb-2 gap-2">
                      <span className="text-primary fw-semibold small">
                        {masterSymbol ? `${masterSymbol} ${t("Final Amount")}` : t("Final Amount")}
                      </span>
                      <strong className="text-end text-primary">{summary.finalMAmount}</strong>
                    </div>
                    <FormGroup className="mb-0">
                      <Label className="form-label mb-1">{t("Description")}</Label>
                      <Input className="form-control-sm" style={fieldH} value={header.description} onChange={(e) => setHeaderField("description", e.target.value)} />
                    </FormGroup>
                  </fieldset>
                </CardBody>
              </Card>

              {!readOnly && (
                <Card className="shadow-sm border-0 rounded-3">
                  <CardHeader className="bg-transparent border-bottom">
                    <h6 className="mb-0 fw-semibold text-uppercase">{t("Enter Lot No")}</h6>
                  </CardHeader>
                  <CardBody>
                    <FormGroup className="mb-2">
                      <Input type="textarea" rows={4} placeholder={t("Add by lot no")} value={bulkLotNos} onChange={(e) => setBulkLotNos(e.target.value)} />
                    </FormGroup>
                    <Button color="primary" size="sm" className="w-100 mb-3" onClick={handleGetItemFromList}>
                      {t("Get Item From List")}
                    </Button>
                    <FormGroup className="mb-2">
                      <Label className="form-label mb-1">{t("Print Inv Date")}</Label>
                      <Input type="date" className="form-control-sm" style={fieldH} value={header.roundDate} onChange={(e) => setHeaderField("roundDate", e.target.value)} />
                    </FormGroup>
                  </CardBody>
                </Card>
              )}
            </Col>
          </Row>
        </Container>
        <StockHistoryPopupModal
          isOpen={historyModalOpen}
          toggle={() => setHistoryModalOpen(false)}
          stockId={selectedHistoryLot}
          isParcel={true}
          stockType={selectedHistoryStockType}
        />
        <WarningModal
          open={warningModal.open}
          title={t("Warning!")}
          message={warningModal.message}
          confirmText={t("OK")}
          isConfirm={warningModal.isConfirm}
          yesText={t("Yes")}
          noText={t("No")}
          onConfirm={warningModal.onConfirm}
          onCancel={warningModal.onCancel}
          onClose={closeWarning}
        />
        <DocumentEmailModal
          isOpen={emailModal.open}
          onClose={handleCloseEmail}
          docType="MixMemoOut"
          documentId={emailModal.docId}
        />
        <ToastContainer autoClose={2000} />
      </div>
    </React.Fragment>
  );
};

export default MixMemoOutForm;
