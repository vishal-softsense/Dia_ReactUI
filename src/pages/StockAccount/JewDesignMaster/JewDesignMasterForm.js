import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast, ToastContainer } from "react-toastify";
import { Card, CardBody, Button, Col, Row, Spinner, Container } from "reactstrap";
import BreadCrumb from "../../../Components/Common/BreadCrumb";
import Select from "react-select";
import {
  getAddJewDesignData,
  getEditJewDesignData,
  saveJewDesign,
  checkJewDesignIdExists,
  getJewPurity,
  getPureRatio,
  getAllLotNoList,
  getJewLotNoData,
} from "../../../helpers/fakebackend_helper";
import JewStockMediaPreview from "../JewStockMaster/JewStockMediaPreview";
import JewStockDrivePathFields from "../JewStockMaster/JewStockDrivePathFields";
import {
  MAKING_TYPE_OPTIONS,
  computeMakingCharges,
  floorPurityRatio,
  formatAmount,
  formatCarat,
  formatPrice,
  isDiamondStoneType,
  isGemStoneType,
  mapPurityOptions,
  normalizeMakingType,
  roundMoney,
} from "../JewStockMaster/jewStockFormUtils";
import { sanitizeCaratInput, truncateCaratNumber } from "../../../helpers/caratFormatDefaults";
import { useCaratFormat } from "../../../Components/Hooks/useCaratFormat";

function FieldRow({ label, children, wide = false }) {
  return (
    <div className="row mb-2 align-items-center">
      <div className="col-4 fw-semibold" style={{ fontSize: 13 }}>
        {label}
      </div>
      <div className="col-1 px-0">:</div>
      <div className={wide ? "col-7" : "col-6"}>{children}</div>
    </div>
  );
}

const IS = { fontSize: 13, fontWeight: 600 };
const RO = {
  ...IS,
  backgroundColor: "var(--vz-input-disabled-bg, var(--vz-tertiary-bg, #f8f9fa))",
  color: "var(--vz-body-color, #495057)",
};

const DOWN_SELECT_STYLES = {
  control: (base, state) => ({
    ...base,
    minHeight: 31,
    height: 31,
    fontSize: 12,
    fontWeight: 600,
    borderColor: state.isFocused ? "#86b7fe" : "var(--vz-input-border-custom, #ced4da)",
    boxShadow: state.isFocused ? "0 0 0 0.15rem rgba(13,110,253,.15)" : "none",
  }),
  valueContainer: (base) => ({
    ...base,
    height: 29,
    padding: "0 6px",
  }),
  input: (base) => ({
    ...base,
    margin: 0,
    padding: 0,
    fontSize: 12,
  }),
  indicatorsContainer: (base) => ({
    ...base,
    height: 29,
  }),
  dropdownIndicator: (base) => ({
    ...base,
    padding: "0 4px",
  }),
  clearIndicator: (base) => ({
    ...base,
    padding: "0 3px",
  }),
  singleValue: (base) => ({
    ...base,
    fontSize: 12,
    fontWeight: 600,
  }),
  placeholder: (base) => ({
    ...base,
    fontSize: 12,
    fontWeight: 500,
    color: "#6c757d",
  }),
  menuPortal: (base) => ({
    ...base,
    zIndex: 9999,
  }),
  menu: (base) => ({
    ...base,
    zIndex: 9999,
    fontSize: 12,
    marginTop: 2,
  }),
  option: (base) => ({
    ...base,
    padding: "5px 8px",
    fontSize: 12,
  }),
};

function DownSelect({ options = [], value = "", onChange, placeholder = "Select...", isDisabled = false }) {
  const selected = useMemo(() => {
    if (!value) return null;
    const found = options.find((o) => String(o.value) === String(value));
    return found || { value, label: value };
  }, [options, value]);

  return (
    <Select
      isClearable
      isDisabled={isDisabled}
      options={options}
      value={selected}
      onChange={(opt) => onChange?.(opt ? opt.value : "")}
      placeholder={placeholder}
      menuPlacement="bottom"
      menuPosition="fixed"
      menuPortalTarget={typeof document !== "undefined" ? document.body : null}
      maxMenuHeight={220}
      styles={DOWN_SELECT_STYLES}
    />
  );
}

function unwrapApiResponse(response) {
  const success =
    response?.Success ?? response?.success ??
    response?.data?.Success ?? response?.data?.success;
  const data = response?.Data ?? response?.data?.Data ?? response?.data ?? null;
  const message =
    response?.Message || response?.message ||
    response?.data?.Message || response?.data?.message || null;
  return { success, data, message };
}

function getField(item, ...keys) {
  if (!item) return "";
  for (const k of keys) {
    if (item[k] !== undefined && item[k] !== null && item[k] !== "") return item[k];
  }
  return "";
}

function idOnlyOptions(arr, fieldName) {
  const camel = fieldName.charAt(0).toLowerCase() + fieldName.slice(1);
  const lower = fieldName.toLowerCase();
  return (Array.isArray(arr) ? arr : [])
    .map((item) => {
      const id = getField(item, fieldName, camel, lower);
      return { value: String(id), label: String(id) };
    })
    .filter((o) => o.value !== "");
}

function basicDataToOptions(arr) {
  return (Array.isArray(arr) ? arr : [])
    .map((item) => {
      const id = getField(item, "ID", "id", "Id", "Name", "name");
      return { value: String(id), label: String(id) };
    })
    .filter((o) => o.value !== "");
}

function dedupeLotOptions(arr) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const o of arr) {
    const id = String(o.id ?? o.ID ?? o.name ?? o.Name ?? "").trim();
    if (!id || seen.has(id.toLowerCase())) continue;
    seen.add(id.toLowerCase());
    out.push({
      id,
      text: String(o.text ?? o.TextName ?? o.textName ?? id),
    });
  }
  return out;
}

const EMPTY_DIAMOND_ITEM = {
  lotNo: "",
  stoneType: "",
  shape: "",
  size: "",
  sieve: "",
  color: "",
  clarity: "",
  pcs: "",
  carats: "",
  rate: "",
  amount: "",
  lab: "",
};

const EMPTY_SETTING_ITEM = {
  type: "",
  shape: "",
  size: "",
  pcs: "",
  settingType: "",
  price: "",
  amount: "",
};

export default function JewDesignMasterForm({ mode = "add" }) {
  const isEdit = mode === "edit";
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = isEdit ? Number(searchParams.get("id") || searchParams.get("ID") || 0) : 0;
  const { caratFormat } = useCaratFormat();

  useEffect(() => {
    document.title = `${t(isEdit ? "Edit Jewellery Design" : "Add Jewellery Design")} | DiaJewSoft`;
  }, [isEdit, t]);

  const [pageLoading, setPageLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Tabs
  const [leftTab, setLeftTab] = useState("details");
  const [midTab, setMidTab] = useState("metal");

  // Dropdown options
  const [jewCategories, setJewCategories] = useState([]);
  const [jewSubCategories, setJewSubCategories] = useState([]);
  const [metalOptions, setMetalOptions] = useState([]);
  const [jewColorOptions, setJewColorOptions] = useState([]);
  const [purityOptions, setPurityOptions] = useState([]);
  const [stoneTypeOptions, setStoneTypeOptions] = useState([]);
  const [shapeOptions, setShapeOptions] = useState([]);
  const [sizeOptions, setSizeOptions] = useState([]);
  const [sieveOptions, setSieveOptions] = useState([]);
  const [colorOptions, setColorOptions] = useState([]);
  const [clarityOptions, setClarityOptions] = useState([]);
  const [settingTypeOptions, setSettingTypeOptions] = useState([]);
  const [metalCalcMode, setMetalCalcMode] = useState("");

  // Master form fields
  const [designID, setDesignID] = useState("");
  const [designName, setDesignName] = useState("");
  const [designPriority, setDesignPriority] = useState(0);
  const [category, setCategory] = useState("");
  const [subCategory, setSubCategory] = useState("");
  const [jewSize, setJewSize] = useState("");
  const [jewCertificate, setJewCertificate] = useState("");
  const [jewCerNo, setJewCerNo] = useState("");
  const [description, setDescription] = useState("");

  // Metal details
  const [metalType, setMetalType] = useState("");
  const [jewColor, setJewColor] = useState("");
  const [purity, setPurity] = useState("");
  const [pureRatio, setPureRatio] = useState("");
  const [grossWeight, setGrossWeight] = useState("");
  const [metalPriceGm, setMetalPriceGm] = useState("");

  // Charges details
  const [makingType, setMakingType] = useState("");
  const [makingRate, setMakingRate] = useState("");
  const [handlingCarat, setHandlingCarat] = useState("");
  const [handlingChargesPerCarat, setHandlingChargesPerCarat] = useState("");
  const [certificateCharges, setCertificateCharges] = useState("");
  const [otherCharges, setOtherCharges] = useState("");
  const [hallmarkCharges, setHallmarkCharges] = useState("");

  // Media paths
  const [imagePath, setImagePath] = useState("");
  const [videoPath, setVideoPath] = useState("");
  const [certPath, setCertPath] = useState("");

  // Diamond grid state
  const [diamondRows, setDiamondRows] = useState([]);
  const [diamondForm, setDiamondForm] = useState(EMPTY_DIAMOND_ITEM);
  const [editingDiamondIdx, setEditingDiamondIdx] = useState(-1);
  const [lotSearchOptions, setLotSearchOptions] = useState([]);
  const [lotSearching, setLotSearching] = useState(false);
  const lotSearchTimerRef = useRef(null);
  const nextDiamondIdRef = useRef(1);

  // Setting grid state
  const [settingRows, setSettingRows] = useState([]);
  const [settingForm, setSettingForm] = useState(EMPTY_SETTING_ITEM);
  const [editingSettingIdx, setEditingSettingIdx] = useState(-1);
  const nextSettingIdRef = useRef(1);

  const hydrateDropdowns = useCallback((dd) => {
    if (!dd) return;
    setJewCategories(idOnlyOptions(dd.jewCategories || dd.JewCategories, "CategoryID"));
    setJewSubCategories(idOnlyOptions(dd.jewSubCategories || dd.JewSubCategories, "SubCategoryID"));
    setMetalOptions(idOnlyOptions(dd.jewMetalType || dd.JewMetalType, "MetalID"));
    setJewColorOptions(idOnlyOptions(dd.jewColor || dd.JewColor, "JewColorID"));
    setStoneTypeOptions(basicDataToOptions(dd.category || dd.Category));
    setShapeOptions(basicDataToOptions(dd.shape || dd.Shape));
    setSizeOptions(basicDataToOptions(dd.size || dd.Size));
    setSieveOptions(basicDataToOptions(dd.sieve || dd.Sieve));
    setColorOptions(basicDataToOptions(dd.color || dd.Color));
    setClarityOptions(basicDataToOptions(dd.clarity || dd.Clarity));
    const stValues = dd.jewSettingValue || dd.JewSettingValue || [];
    setSettingTypeOptions(
      (Array.isArray(stValues) ? stValues : [])
        .filter(Boolean)
        .map((v) => ({ value: String(v), label: String(v) }))
    );
    setMetalCalcMode(dd.decimalinInvoiceAmount || dd.DecimalinInvoiceAmount || "");
  }, []);

  // Load initial data (Add or Edit)
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      setPageLoading(true);
      try {
        if (isEdit) {
          if (!editId) {
            toast.error("Invalid design ID.");
            navigate("/master/jewellery-design-list");
            return;
          }
          const resp = await getEditJewDesignData(editId);
          const { success, data, message } = unwrapApiResponse(resp);
          if (cancelled) return;
          if (!success || !data) {
            toast.error(message || "Failed to load jewellery design.");
            navigate("/master/jewellery-design-list");
            return;
          }

          hydrateDropdowns(data.dropdownData || data.DropdownData);
          const purOpts = mapPurityOptions(data.purityOptions || data.PurityOptions);
          setPurityOptions(purOpts);

          const d = data.designData || data.DesignData || {};
          setDesignID(d.designID ?? d.DesignID ?? "");
          setDesignName(d.designName ?? d.DesignName ?? "");
          setDesignPriority(d.designPriority ?? d.DesignPriority ?? 0);
          setCategory(d.category ?? d.Category ?? "");
          setSubCategory(d.subCategory ?? d.SubCategory ?? "");
          setJewSize(d.jewSize != null && Number(d.jewSize) !== 0 ? String(d.jewSize) : (d.JewSize != null && Number(d.JewSize) !== 0 ? String(d.JewSize) : ""));
          setJewCertificate(d.jewelleryCertificate ?? d.JewelleryCertificate ?? "");
          setJewCerNo(d.jewelleryCerNo ?? d.JewelleryCerNo ?? "");
          setDescription(d.description ?? d.Description ?? "");

          setMetalType(d.metalType ?? d.MetalType ?? "");
          setJewColor(d.color ?? d.Color ?? "");
          setPurity(d.purity ?? d.Purity ?? "");
          const pr = d.pureRatio ?? d.PureRatio;
          setPureRatio(pr !== undefined && pr !== null && pr !== "" ? floorPurityRatio(pr) : "");
          const gw = d.grossWeight ?? d.GrossWeight;
          setGrossWeight(gw !== undefined && gw !== null && Number(gw) !== 0 ? String(gw) : "");
          const mp = d.metalPriceGm ?? d.MetalPriceGm;
          setMetalPriceGm(mp !== undefined && mp !== null && Number(mp) !== 0 ? String(mp) : "");

          setMakingType(normalizeMakingType(d.makingType ?? d.MakingType ?? ""));
          const mr = d.makingRate ?? d.MakingRate;
          setMakingRate(mr !== undefined && mr !== null && Number(mr) !== 0 ? String(mr) : "");
          const hc = d.handlingCarat ?? d.HandlingCarat;
          setHandlingCarat(hc !== undefined && hc !== null && Number(hc) !== 0 ? String(hc) : "");
          const hcpc = d.handlingChargesPerCarat ?? d.HandlingChargesPerCarat;
          setHandlingChargesPerCarat(hcpc !== undefined && hcpc !== null && Number(hcpc) !== 0 ? String(hcpc) : "");
          const cc = d.totalCertificateCharges ?? d.TotalCertificateCharges;
          setCertificateCharges(cc !== undefined && cc !== null && Number(cc) !== 0 ? String(cc) : "");
          const oc = d.otherCharges ?? d.OtherCharges;
          setOtherCharges(oc !== undefined && oc !== null && Number(oc) !== 0 ? String(oc) : "");
          const hmc = d.hallmarkCharges ?? d.HallmarkCharges;
          setHallmarkCharges(hmc !== undefined && hmc !== null && Number(hmc) !== 0 ? String(hmc) : "");

          setImagePath(d.imagePath ?? d.ImagePath ?? "");
          setVideoPath(d.videoPath ?? d.VideoPath ?? "");
          setCertPath(d.certPath ?? d.CertPath ?? "");

          const dList = data.diamondList || data.DiamondList || [];
          const mappedDiamonds = (Array.isArray(dList) ? dList : []).map((row) => ({
            id: nextDiamondIdRef.current++,
            lotNo: row.stockID ?? row.StockID ?? row.lotNo ?? row.LotNo ?? "",
            stoneType: row.type ?? row.Type ?? row.category ?? row.Category ?? "",
            shape: row.shape ?? row.Shape ?? "",
            size: row.size ?? row.Size ?? "",
            sieve: row.sieve ?? row.Sieve ?? "",
            color: row.color ?? row.Color ?? "",
            clarity: row.clarity ?? row.Clarity ?? "",
            pcs: Number(row.pcs ?? row.Pcs ?? 0),
            carats: formatCarat(row.carat ?? row.Carat ?? 0, caratFormat),
            rate: formatPrice(row.price ?? row.Price ?? 0),
            amount: formatAmount(row.amount ?? row.Amount ?? 0),
            lab: row.lab ?? row.Lab ?? "",
          }));
          setDiamondRows(mappedDiamonds);

          const sList = data.settingList || data.SettingList || [];
          const mappedSettings = (Array.isArray(sList) ? sList : []).map((row) => ({
            id: nextSettingIdRef.current++,
            type: row.type ?? row.Type ?? "",
            shape: row.shape ?? row.Shape ?? "",
            size: row.size ?? row.Size ?? "",
            pcs: Number(row.pcs ?? row.Pcs ?? 0),
            settingType: row.settingType ?? row.SettingType ?? "",
            price: formatPrice(row.price ?? row.Price ?? 0),
            amount: formatAmount(row.amount ?? row.Amount ?? 0),
          }));
          setSettingRows(mappedSettings);
        } else {
          const resp = await getAddJewDesignData();
          const { success, data, message } = unwrapApiResponse(resp);
          if (cancelled) return;
          if (!success || !data) {
            toast.error(message || "Failed to load form options.");
            return;
          }
          hydrateDropdowns(data);
        }
      } catch (err) {
        if (!cancelled) {
          toast.error(
            err?.response?.data?.message ||
            err?.response?.data?.Message ||
            "Failed to load jewellery design data."
          );
        }
      } finally {
        if (!cancelled) setPageLoading(false);
      }
    };

    init();
    return () => {
      cancelled = true;
    };
  }, [isEdit, editId, hydrateDropdowns, navigate, caratFormat]);

  // Metal change -> load purities
  const handleMetalChange = async (newMetal) => {
    setMetalType(newMetal);
    setPurity("");
    setPureRatio("");
    setPurityOptions([]);
    if (!newMetal) return;
    try {
      const resp = await getJewPurity(newMetal);
      const { success, data } = unwrapApiResponse(resp);
      if (success && Array.isArray(data)) {
        setPurityOptions(mapPurityOptions(data));
      }
    } catch (err) {
      toast.error("Failed to load purity options.");
    }
  };

  // Purity change -> fetch pure ratio
  const handlePurityChange = async (newPurity) => {
    setPurity(newPurity);
    if (!newPurity || !metalType) {
      setPureRatio("");
      return;
    }
    try {
      const resp = await getPureRatio(metalType, newPurity);
      const { success, data } = unwrapApiResponse(resp);
      if (success && data !== null && data !== undefined) {
        const val = typeof data === "object" ? (data.ratio ?? data.Ratio ?? 0) : data;
        setPureRatio(floorPurityRatio(val));
      }
    } catch (err) {
      toast.error("Failed to load purity ratio.");
    }
  };

  // Duplicate Design ID check on blur
  const handleDesignIdBlur = async () => {
    const trimmed = designID.trim();
    if (!trimmed) return;
    try {
      const resp = await checkJewDesignIdExists(trimmed, isEdit ? editId : null);
      const exists = resp?.exists ?? resp?.Exists ?? resp?.data?.exists ?? resp?.data?.Exists;
      if (exists) {
        toast.warning("Design already exists. Please use a different Design.");
      }
    } catch {
      // ignore blur check network error; submit validates again
    }
  };

  // ── Derived calculations (100% parity with MVC JewDesign.js) ──
  const totals = useMemo(() => {
    let totalCarat = 0;
    let totalPcs = 0;
    let totalDiamondStoneAmt = 0;

    let diamondCarat = 0;
    let diamondAmount = 0;
    let diamondQty = 0;
    let stoneCarat = 0;
    let stoneAmount = 0;
    let stoneQty = 0;

    diamondRows.forEach((row) => {
      const c = parseFloat(row.carats) || 0;
      const a = parseFloat(row.amount) || 0;
      const p = parseInt(row.pcs, 10) || 0;
      totalCarat += c;
      totalPcs += p;
      totalDiamondStoneAmt += a;

      if (isDiamondStoneType(row.stoneType)) {
        diamondCarat += c;
        diamondAmount += a;
        diamondQty += p;
      } else if (isGemStoneType(row.stoneType)) {
        stoneCarat += c;
        stoneAmount += a;
        stoneQty += p;
      }
    });

    let settingTotalPcs = 0;
    let settingTotalAmount = 0;
    settingRows.forEach((row) => {
      settingTotalPcs += parseInt(row.pcs, 10) || 0;
      settingTotalAmount += parseFloat(row.amount) || 0;
    });
    settingTotalAmount = roundMoney(settingTotalAmount);

    const gw = parseFloat(grossWeight) || 0;
    const nw = gw > 0 ? Math.max(0, gw - totalCarat / 5) : 0;
    const pr = parseFloat(pureRatio) || 0;
    const mp = parseFloat(metalPriceGm) || 0;

    const metalAmt =
      mp > 0
        ? roundMoney(
            metalCalcMode === "GrossWeight" ? mp * gw : mp * pr * nw
          )
        : 0;

    const makingCharges = roundMoney(computeMakingCharges(makingType, makingRate, gw));
    const hCarat = parseFloat(handlingCarat) || 0;
    const hRate = parseFloat(handlingChargesPerCarat) || 0;
    const handlingAmt = hCarat !== 0 && hRate !== 0 ? roundMoney(hCarat * hRate) : 0;
    const certAmt = roundMoney(certificateCharges);
    const otherAmt = roundMoney(otherCharges);
    const hallmarkAmt = roundMoney(hallmarkCharges);

    const totalMakingCharges = roundMoney(
      makingCharges + settingTotalAmount + handlingAmt + certAmt + otherAmt + hallmarkAmt
    );

    const finalAmount = roundMoney(
      metalAmt + diamondAmount + stoneAmount + totalMakingCharges
    );

    return {
      totalCarat,
      totalPcs,
      totalDiamondStoneAmt,
      diamondCarat,
      diamondAmount: roundMoney(diamondAmount),
      diamondQty,
      stoneCarat,
      stoneAmount: roundMoney(stoneAmount),
      stoneQty,
      settingTotalPcs,
      settingTotalAmount,
      netWeight: nw,
      metalAmt,
      makingCharges,
      handlingAmt,
      certAmt,
      otherAmt,
      hallmarkAmt,
      totalMakingCharges,
      finalAmount,
    };
  }, [
    diamondRows,
    settingRows,
    grossWeight,
    pureRatio,
    metalPriceGm,
    metalCalcMode,
    makingType,
    makingRate,
    handlingCarat,
    handlingChargesPerCarat,
    certificateCharges,
    otherCharges,
    hallmarkCharges,
  ]);

  // ── Lot No async search ──
  const handleLotInputChange = (inputValue, { action }) => {
    if (action !== "input-change") return;
    if (lotSearchTimerRef.current) clearTimeout(lotSearchTimerRef.current);
    const q = (inputValue || "").trim();
    if (!q) {
      setLotSearchOptions([]);
      return;
    }
    lotSearchTimerRef.current = setTimeout(async () => {
      setLotSearching(true);
      try {
        const resp = await getAllLotNoList(q, diamondForm.stoneType || "");
        const list = Array.isArray(resp)
          ? resp
          : resp?.Data || resp?.data || [];
        const deduped = dedupeLotOptions(list);
        setLotSearchOptions(deduped.map((o) => ({ value: o.id, label: o.text || o.id })));
      } catch {
        setLotSearchOptions([]);
      } finally {
        setLotSearching(false);
      }
    }, 250);
  };

  const handleLotSelect = async (option) => {
    const lotNo = option?.value || "";
    setDiamondForm((prev) => ({ ...prev, lotNo }));
    if (!lotNo) return;
    try {
      const resp = await getJewLotNoData(lotNo);
      const { success, data } = unwrapApiResponse(resp);
      const item = Array.isArray(data) ? data[0] : data;
      if (success && item) {
        const caratsVal = item.balanceCarats3Dec ?? item.BalanceCarats3Dec ?? item.carats ?? item.Carats ?? "";
        const rateVal = item.rate ?? item.Rate ?? item.purchaseRate ?? item.PurchaseRate ?? "";
        const cNum = parseFloat(caratsVal) || 0;
        const rNum = parseFloat(rateVal) || 0;
        const amt = cNum > 0 && rNum > 0 ? roundMoney(cNum * rNum).toFixed(2) : "";
        setDiamondForm((prev) => ({
          ...prev,
          lotNo,
          stoneType: prev.stoneType || item.category || item.Category || "",
          shape: item.shapeId ?? item.ShapeId ?? prev.shape,
          size: item.sizeId ?? item.SizeId ?? prev.size,
          sieve: item.sieveId ?? item.SieveId ?? prev.sieve,
          color: item.colorId ?? item.ColorId ?? prev.color,
          clarity: item.clarityId ?? item.ClarityId ?? prev.clarity,
          pcs: item.pcs ?? item.Pcs ?? prev.pcs,
          carats: caratsVal !== "" ? formatCarat(caratsVal, caratFormat) : prev.carats,
          rate: rateVal !== "" ? formatPrice(rateVal) : prev.rate,
          amount: amt || prev.amount,
          lab: item.certId ?? item.CertId ?? prev.lab,
        }));
      }
    } catch {
      // allow manual entry
    }
  };

  const updateDiamondField = (field, value) => {
    setDiamondForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "carats" || field === "rate") {
        const c = parseFloat(next.carats) || 0;
        const r = parseFloat(next.rate) || 0;
        next.amount = c > 0 && r > 0 ? roundMoney(c * r).toFixed(2) : "0.00";
      }
      return next;
    });
  };

  const handleAddOrUpdateDiamond = () => {
    const c = parseFloat(diamondForm.carats) || 0;
    const r = parseFloat(diamondForm.rate) || 0;
    if (c <= 0 || r <= 0) {
      toast.warning("Carat and Price must be greater than 0.");
      return;
    }
    const row = {
      id: editingDiamondIdx >= 0 ? diamondRows[editingDiamondIdx].id : nextDiamondIdRef.current++,
      lotNo: diamondForm.lotNo.trim(),
      stoneType: diamondForm.stoneType || "Natural Diamond",
      shape: diamondForm.shape,
      size: diamondForm.size,
      sieve: diamondForm.sieve,
      color: diamondForm.color,
      clarity: diamondForm.clarity,
      pcs: parseInt(diamondForm.pcs, 10) || 0,
      carats: formatCarat(c, caratFormat),
      rate: formatPrice(r),
      amount: formatAmount(roundMoney(c * r)),
      lab: diamondForm.lab.trim(),
    };

    if (editingDiamondIdx >= 0) {
      setDiamondRows((prev) => prev.map((item, i) => (i === editingDiamondIdx ? row : item)));
      setEditingDiamondIdx(-1);
    } else {
      setDiamondRows((prev) => [...prev, row]);
    }
    setDiamondForm(EMPTY_DIAMOND_ITEM);
  };

  const handleEditDiamondRow = (idx) => {
    const row = diamondRows[idx];
    if (!row) return;
    setEditingDiamondIdx(idx);
    setDiamondForm({
      lotNo: row.lotNo || "",
      stoneType: row.stoneType || "",
      shape: row.shape || "",
      size: row.size || "",
      sieve: row.sieve || "",
      color: row.color || "",
      clarity: row.clarity || "",
      pcs: String(row.pcs ?? ""),
      carats: String(row.carats ?? ""),
      rate: String(row.rate ?? ""),
      amount: String(row.amount ?? ""),
      lab: row.lab || "",
    });
  };

  const handleDeleteDiamondRow = (idx) => {
    setDiamondRows((prev) => prev.filter((_, i) => i !== idx));
    if (editingDiamondIdx === idx) {
      setEditingDiamondIdx(-1);
      setDiamondForm(EMPTY_DIAMOND_ITEM);
    }
  };

  // ── Setting grid handlers ──
  const updateSettingField = (field, value) => {
    setSettingForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "pcs" || field === "price") {
        const p = parseFloat(next.pcs) || 0;
        const pr = parseFloat(next.price) || 0;
        next.amount = p > 0 && pr > 0 ? roundMoney(p * pr).toFixed(2) : "0.00";
      }
      return next;
    });
  };

  const handleAddOrUpdateSetting = () => {
    const p = parseInt(settingForm.pcs, 10) || 0;
    const pr = parseFloat(settingForm.price) || 0;
    if (p <= 0 || pr <= 0) {
      toast.warning("Setting Pcs and Price must be greater than 0.");
      return;
    }
    const row = {
      id: editingSettingIdx >= 0 ? settingRows[editingSettingIdx].id : nextSettingIdRef.current++,
      type: settingForm.type,
      shape: settingForm.shape,
      size: settingForm.size,
      pcs: p,
      settingType: settingForm.settingType,
      price: formatPrice(pr),
      amount: formatAmount(roundMoney(p * pr)),
    };

    if (editingSettingIdx >= 0) {
      setSettingRows((prev) => prev.map((item, i) => (i === editingSettingIdx ? row : item)));
      setEditingSettingIdx(-1);
    } else {
      setSettingRows((prev) => [...prev, row]);
    }
    setSettingForm(EMPTY_SETTING_ITEM);
  };

  const handleEditSettingRow = (idx) => {
    const row = settingRows[idx];
    if (!row) return;
    setEditingSettingIdx(idx);
    setSettingForm({
      type: row.type || "",
      shape: row.shape || "",
      size: row.size || "",
      pcs: String(row.pcs ?? ""),
      settingType: row.settingType || "",
      price: String(row.price ?? ""),
      amount: String(row.amount ?? ""),
    });
  };

  const handleDeleteSettingRow = (idx) => {
    setSettingRows((prev) => prev.filter((_, i) => i !== idx));
    if (editingSettingIdx === idx) {
      setEditingSettingIdx(-1);
      setSettingForm(EMPTY_SETTING_ITEM);
    }
  };

  // ── Submit ──
  const handleSubmit = async () => {
    const trimmedDesign = designID.trim();
    if (!trimmedDesign) {
      toast.error("Design Name is required.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        Design: {
          ID: isEdit ? editId : 0,
          DesignID: trimmedDesign,
          DesignName: designName.trim() || trimmedDesign,
          DesignPriority: parseFloat(designPriority) || 0,
          Category: category,
          SubCategory: subCategory,
          JewSize: jewSize.trim(),
          MetalType: metalType,
          Color: jewColor,
          Purity: purity,
          PureRatio: parseFloat(pureRatio) || 0,
          GrossWeight: parseFloat(grossWeight) || 0,
          NetWeight: Number(totals.netWeight.toFixed(3)),
          MetalPriceGm: parseFloat(metalPriceGm) || 0,
          MakingType: makingType,
          MakingRate: parseFloat(makingRate) || 0,
          MakingCharges: totals.makingCharges,
          SettingCharges: totals.settingTotalAmount,
          TotalSettingCharges: totals.settingTotalAmount,
          HandlingChargesPerCarat: parseFloat(handlingChargesPerCarat) || 0,
          HandlingCarat: parseFloat(handlingCarat) || 0,
          TotalHandlingCharges: totals.handlingAmt,
          JewelleryCertificate: jewCertificate,
          JewelleryCerNo: jewCerNo.trim(),
          TotalCertificateCharges: totals.certAmt,
          OtherCharges: totals.otherAmt,
          HallmarkCharges: totals.hallmarkAmt,
          TotalMetalAmount: totals.metalAmt,
          TotalDiamondAmount: totals.diamondAmount,
          TotalDiamondCarat: truncateCaratNumber(totals.diamondCarat, caratFormat),
          TotalStoneCarat: truncateCaratNumber(totals.stoneCarat, caratFormat),
          TotalStoneAmount: totals.stoneAmount,
          TotalMakingCharges: totals.totalMakingCharges,
          FinalAmount: totals.finalAmount,
          ImagePath: imagePath,
          VideoPath: videoPath,
          CertPath: certPath,
          TotalDiamondQty: totals.diamondQty,
          TotalStoneQty: totals.stoneQty,
          Description: description.trim(),
        },
        Diamond: diamondRows.map((row) => ({
          StockID: row.lotNo || "",
          Type: row.stoneType || "",
          Shape: row.shape || "",
          Size: row.size || "",
          Sieve: row.sieve || "",
          Color: row.color || "",
          Clarity: row.clarity || "",
          Pcs: parseInt(row.pcs, 10) || 0,
          Carat: truncateCaratNumber(parseFloat(row.carats) || 0, caratFormat),
          Price: parseFloat(row.rate) || 0,
          Amount: parseFloat(row.amount) || 0,
          Lab: row.lab || "",
        })),
        Setting: settingRows.map((row) => ({
          Type: row.type || "",
          Shape: row.shape || "",
          Size: row.size || "",
          Pcs: parseInt(row.pcs, 10) || 0,
          SettingType: row.settingType || "",
          Price: parseFloat(row.price) || 0,
          Amount: parseFloat(row.amount) || 0,
        })),
      };

      const resp = await saveJewDesign(payload);
      const { success, message } = unwrapApiResponse(resp);
      if (success) {
        navigate("/master/jewellery-design-list", {
          state: {
            successMessage:
              message ||
              (isEdit
                ? "Jewellery design updated successfully."
                : "Jewellery design saved successfully."),
          },
        });
      } else {
        toast.error(message || "Failed to save jewellery design.");
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
        err?.response?.data?.Message ||
        "Failed to save jewellery design."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (pageLoading) {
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
            title={t(isEdit ? "Edit Jewellery Design" : "Add Jewellery Design")}
            pageTitle={t("Jewellery Design Master")}
          />

          {/* ── TOP 3 CARDS ── */}
          <Row className="g-3 mb-3 align-items-stretch">
            {/* LEFT CARD: Design Details + Image Preview */}
            <Col xl={4} lg={5} md={12} className="d-flex flex-column">
              <Card className="shadow-sm border-0 flex-grow-1 mb-0">
                <CardBody>
                  <div className="d-flex justify-content-center gap-2 mb-3">
                    <button
                      type="button"
                      className={`btn btn-sm fw-semibold ${leftTab === "details" ? "btn-primary" : "btn-soft-primary"}`}
                      onClick={() => setLeftTab("details")}
                    >
                      <i className="ri-file-list-3-line me-1"></i>
                      {t("Design Details")}
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm fw-semibold ${leftTab === "media" ? "btn-primary" : "btn-soft-primary"}`}
                      onClick={() => setLeftTab("media")}
                    >
                      <i className="ri-image-line me-1"></i>
                      {t("Image Details")}
                    </button>
                  </div>

                  {leftTab === "details" ? (
                    <div>
                      <FieldRow label={t("Design")}>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          style={IS}
                          placeholder={t("Design")}
                          value={designID}
                          onChange={(e) => setDesignID(e.target.value)}
                          onBlur={handleDesignIdBlur}
                        />
                      </FieldRow>

                      <FieldRow label={t("Category")}>
                        <DownSelect
                          options={jewCategories}
                          value={category}
                          onChange={setCategory}
                          placeholder={t("Select Category")}
                        />
                      </FieldRow>

                      <FieldRow label={t("Sub Category")}>
                        <DownSelect
                          options={jewSubCategories}
                          value={subCategory}
                          onChange={setSubCategory}
                          placeholder={t("Select SubCategory")}
                        />
                      </FieldRow>

                      <FieldRow label={t("Jewellery Size")}>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          style={IS}
                          placeholder={t("Size")}
                          value={jewSize}
                          onChange={(e) => setJewSize(e.target.value.replace(/[^0-9]/g, ""))}
                        />
                      </FieldRow>

                      <FieldRow label={t("Jewellery Certificate")}>
                        <DownSelect
                          options={[
                            { value: "IGI", label: "IGI" },
                            { value: "GIA", label: "GIA" },
                          ]}
                          value={jewCertificate}
                          onChange={setJewCertificate}
                          placeholder={t("Select Certificate")}
                        />
                      </FieldRow>

                      <FieldRow label={t("Certificate No")}>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          style={IS}
                          placeholder={t("Certificate No")}
                          value={jewCerNo}
                          onChange={(e) => setJewCerNo(e.target.value)}
                        />
                      </FieldRow>

                      <FieldRow label={t("Description")} wide>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          style={IS}
                          placeholder={t("Description")}
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                        />
                      </FieldRow>
                    </div>
                  ) : (
                    <JewStockMediaPreview
                      imagePath={imagePath}
                      videoPath={videoPath}
                      certPath={certPath}
                    />
                  )}
                </CardBody>
              </Card>
            </Col>

            {/* MIDDLE CARD: Metal Details / Charges Details / Images */}
            <Col xl={4} lg={4} md={12} className="d-flex flex-column">
              <Card className="shadow-sm border-0 flex-grow-1 mb-0">
                <CardBody>
                  <div className="d-flex justify-content-center gap-2 mb-3 flex-wrap">
                    <button
                      type="button"
                      className={`btn btn-sm fw-semibold ${midTab === "metal" ? "btn-primary" : "btn-soft-primary"}`}
                      onClick={() => setMidTab("metal")}
                    >
                      {t("Metal Details")}
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm fw-semibold ${midTab === "charges" ? "btn-primary" : "btn-soft-primary"}`}
                      onClick={() => setMidTab("charges")}
                    >
                      {t("Charges Details")}
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm fw-semibold ${midTab === "images" ? "btn-primary" : "btn-soft-primary"}`}
                      onClick={() => setMidTab("images")}
                    >
                      {t("Images")}
                    </button>
                  </div>

                  {midTab === "metal" && (
                    <div>
                      <FieldRow label={t("Metal Type")}>
                        <DownSelect
                          options={metalOptions}
                          value={metalType}
                          onChange={handleMetalChange}
                          placeholder={t("Select MetalType")}
                        />
                      </FieldRow>

                      <FieldRow label={t("Color")}>
                        <DownSelect
                          options={jewColorOptions}
                          value={jewColor}
                          onChange={setJewColor}
                          placeholder={t("Select Color")}
                        />
                      </FieldRow>

                      <FieldRow label={t("Purity")}>
                        <DownSelect
                          options={purityOptions}
                          value={purity}
                          onChange={handlePurityChange}
                          placeholder={t("Select Metal Purity")}
                        />
                      </FieldRow>

                      <FieldRow label={t("Purity Ratio")}>
                        <input
                          type="text"
                          className="form-control form-control-sm text-end"
                          style={RO}
                          value={pureRatio}
                          readOnly
                          placeholder="0.000"
                        />
                      </FieldRow>

                      <FieldRow label={t("Gross Weight")}>
                        <input
                          type="number"
                          step="any"
                          className="form-control form-control-sm text-end"
                          style={IS}
                          value={grossWeight}
                          onChange={(e) => setGrossWeight(e.target.value)}
                          placeholder="0.000"
                        />
                      </FieldRow>

                      <FieldRow label={t("Net Weight")}>
                        <input
                          type="text"
                          className="form-control form-control-sm text-end"
                          style={RO}
                          value={totals.netWeight.toFixed(3)}
                          readOnly
                        />
                      </FieldRow>

                      <FieldRow label={t("Metal Price/Gm")}>
                        <input
                          type="number"
                          step="any"
                          className="form-control form-control-sm text-end"
                          style={IS}
                          value={metalPriceGm}
                          onChange={(e) => setMetalPriceGm(e.target.value)}
                          placeholder="0.00"
                        />
                      </FieldRow>

                      <FieldRow label={t("Metal Amount")}>
                        <input
                          type="text"
                          className="form-control form-control-sm text-end"
                          style={RO}
                          value={totals.metalAmt.toFixed(2)}
                          readOnly
                        />
                      </FieldRow>
                    </div>
                  )}

                  {midTab === "charges" && (
                    <div>
                      <div className="row mb-2 align-items-center">
                        <div className="col-4 fw-semibold" style={{ fontSize: 13 }}>
                          {t("Making Type")}
                        </div>
                        <div className="col-1 px-0">:</div>
                        <div className="col-4">
                          <DownSelect
                            options={MAKING_TYPE_OPTIONS}
                            value={makingType}
                            onChange={setMakingType}
                            placeholder={t("Select")}
                          />
                        </div>
                        <div className="col-3 ps-1">
                          <input
                            type="number"
                            step="any"
                            className="form-control form-control-sm text-end"
                            style={IS}
                            placeholder={t("Rate")}
                            value={makingRate}
                            onChange={(e) => setMakingRate(e.target.value)}
                          />
                        </div>
                      </div>

                      <FieldRow label={t("Making Charges")}>
                        <input
                          type="text"
                          className="form-control form-control-sm text-end"
                          style={RO}
                          value={totals.makingCharges.toFixed(2)}
                          readOnly
                        />
                      </FieldRow>

                      <FieldRow label={t("Setting Charges")}>
                        <input
                          type="text"
                          className="form-control form-control-sm text-end"
                          style={RO}
                          value={totals.settingTotalAmount.toFixed(2)}
                          readOnly
                        />
                      </FieldRow>

                      <div className="row mb-2 align-items-center">
                        <div className="col-4 fw-semibold" style={{ fontSize: 13 }}>
                          {t("Handling Carat")}
                        </div>
                        <div className="col-1 px-0">:</div>
                        <div className="col-4">
                          <input
                            type="number"
                            step="any"
                            className="form-control form-control-sm text-end"
                            style={IS}
                            placeholder={t("Carat")}
                            value={handlingCarat}
                            onChange={(e) => setHandlingCarat(e.target.value)}
                          />
                        </div>
                        <div className="col-3 ps-1">
                          <input
                            type="number"
                            step="any"
                            className="form-control form-control-sm text-end"
                            style={IS}
                            placeholder={t("Rate")}
                            value={handlingChargesPerCarat}
                            onChange={(e) => setHandlingChargesPerCarat(e.target.value)}
                          />
                        </div>
                      </div>

                      <FieldRow label={t("Handling Amount")}>
                        <input
                          type="text"
                          className="form-control form-control-sm text-end"
                          style={RO}
                          value={totals.handlingAmt.toFixed(2)}
                          readOnly
                        />
                      </FieldRow>

                      <FieldRow label={t("Certificate Charges")}>
                        <input
                          type="number"
                          step="any"
                          className="form-control form-control-sm text-end"
                          style={IS}
                          value={certificateCharges}
                          onChange={(e) => setCertificateCharges(e.target.value)}
                          placeholder="0.00"
                        />
                      </FieldRow>

                      <FieldRow label={t("Other Charges")}>
                        <input
                          type="number"
                          step="any"
                          className="form-control form-control-sm text-end"
                          style={IS}
                          value={otherCharges}
                          onChange={(e) => setOtherCharges(e.target.value)}
                          placeholder="0.00"
                        />
                      </FieldRow>

                      <FieldRow label={t("Hallmark Charges")}>
                        <input
                          type="number"
                          step="any"
                          className="form-control form-control-sm text-end"
                          style={IS}
                          value={hallmarkCharges}
                          onChange={(e) => setHallmarkCharges(e.target.value)}
                          placeholder="0.00"
                        />
                      </FieldRow>

                      <FieldRow label={t("Total Making Charges")}>
                        <input
                          type="text"
                          className="form-control form-control-sm text-end"
                          style={RO}
                          value={totals.totalMakingCharges.toFixed(2)}
                          readOnly
                        />
                      </FieldRow>
                    </div>
                  )}

                  {midTab === "images" && (
                    <JewStockDrivePathFields
                      stockId={designID}
                      imagePath={imagePath}
                      videoPath={videoPath}
                      certPath={certPath}
                      onImagePathChange={setImagePath}
                      onVideoPathChange={setVideoPath}
                      onCertPathChange={setCertPath}
                      inputCls="form-control form-control-sm"
                      FieldRow={FieldRow}
                      disableAutoFetch
                    />
                  )}
                </CardBody>
              </Card>
            </Col>

            {/* RIGHT CARD: Summary + Actions */}
            <Col xl={4} lg={3} md={12} className="d-flex flex-column">
              <Card className="shadow-sm border-0 flex-grow-1 mb-0">
                <CardBody>
                  <div className="d-flex justify-content-between align-items-center mb-3 gap-2">
                    <h6 className="mb-0 fw-bold text-primary px-3 py-2 rounded bg-primary-subtle">
                      {t("Summary")}
                    </h6>
                    <div className="d-flex gap-2">
                      <Link
                        to="/master/jewellery-design-list"
                        className="btn btn-soft-secondary btn-sm"
                      >
                        {t("Back")}
                      </Link>
                      <Button
                        color="primary"
                        size="sm"
                        disabled={submitting}
                        onClick={handleSubmit}
                      >
                        {submitting ? <Spinner size="sm" className="me-1" /> : null}
                        {t("Submit")}
                      </Button>
                    </div>
                  </div>

                  <FieldRow label={t("Metal")}>
                    <input
                      type="text"
                      className="form-control form-control-sm text-end"
                      style={RO}
                      value={totals.metalAmt.toFixed(2)}
                      readOnly
                    />
                  </FieldRow>

                  <div className="row mb-2 align-items-center">
                    <div className="col-4 fw-semibold" style={{ fontSize: 13 }}>
                      {t("Diamond")}
                    </div>
                    <div className="col-1 px-0">:</div>
                    <div className="col-4">
                      <input
                        type="text"
                        className="form-control form-control-sm text-end"
                        style={RO}
                        value={totals.diamondAmount.toFixed(2)}
                        readOnly
                      />
                    </div>
                    <div className="col-3 ps-1">
                      <input
                        type="text"
                        className="form-control form-control-sm text-end"
                        style={RO}
                        value={totals.diamondQty}
                        title={t("Diamond Pcs")}
                        readOnly
                      />
                    </div>
                  </div>

                  <div className="row mb-2 align-items-center">
                    <div className="col-4 fw-semibold" style={{ fontSize: 13 }}>
                      {t("Stone")}
                    </div>
                    <div className="col-1 px-0">:</div>
                    <div className="col-4">
                      <input
                        type="text"
                        className="form-control form-control-sm text-end"
                        style={RO}
                        value={totals.stoneAmount.toFixed(2)}
                        readOnly
                      />
                    </div>
                    <div className="col-3 ps-1">
                      <input
                        type="text"
                        className="form-control form-control-sm text-end"
                        style={RO}
                        value={totals.stoneQty}
                        title={t("Stone Pcs")}
                        readOnly
                      />
                    </div>
                  </div>

                  <FieldRow label={t("Making")}>
                    <input
                      type="text"
                      className="form-control form-control-sm text-end"
                      style={RO}
                      value={totals.makingCharges.toFixed(2)}
                      readOnly
                    />
                  </FieldRow>

                  <FieldRow label={t("Setting")}>
                    <input
                      type="text"
                      className="form-control form-control-sm text-end"
                      style={RO}
                      value={totals.settingTotalAmount.toFixed(2)}
                      readOnly
                    />
                  </FieldRow>

                  <FieldRow label={t("Handling")}>
                    <input
                      type="text"
                      className="form-control form-control-sm text-end"
                      style={RO}
                      value={totals.handlingAmt.toFixed(2)}
                      readOnly
                    />
                  </FieldRow>

                  <FieldRow label={t("Certificate")}>
                    <input
                      type="text"
                      className="form-control form-control-sm text-end"
                      style={RO}
                      value={totals.certAmt.toFixed(2)}
                      readOnly
                    />
                  </FieldRow>

                  <FieldRow label={t("Others Charges")}>
                    <input
                      type="text"
                      className="form-control form-control-sm text-end"
                      style={RO}
                      value={totals.otherAmt.toFixed(2)}
                      readOnly
                    />
                  </FieldRow>

                  <FieldRow label={t("Hallmark Charges")}>
                    <input
                      type="text"
                      className="form-control form-control-sm text-end"
                      style={RO}
                      value={totals.hallmarkAmt.toFixed(2)}
                      readOnly
                    />
                  </FieldRow>

                  <FieldRow label={t("Final Amount")}>
                    <input
                      type="text"
                      className="form-control form-control-sm text-end text-primary"
                      style={{ ...RO, fontWeight: 700 }}
                      value={totals.finalAmount.toFixed(2)}
                      readOnly
                    />
                  </FieldRow>
                </CardBody>
              </Card>
            </Col>
          </Row>

          {/* ── ENTRY FORMS ROW: DIAMOND DETAILS (LEFT) & SETTING DETAILS (RIGHT) ── */}
          <Row className="g-3 mb-3 align-items-stretch">
            {/* Diamond Entry */}
            <Col xl={7} lg={12} className="d-flex flex-column">
              <Card className="shadow-sm border-0 flex-grow-1 mb-0">
                <CardBody>
                  <Row className="g-2 mb-2">
                    <Col lg={3} md={4}>
                      <label className="form-label mb-1 small fw-semibold">{t("Lot No")}</label>
                      <Select
                        isClearable
                        isLoading={lotSearching}
                        options={lotSearchOptions}
                        value={
                          diamondForm.lotNo
                            ? { value: diamondForm.lotNo, label: diamondForm.lotNo }
                            : null
                        }
                        onInputChange={handleLotInputChange}
                        onChange={handleLotSelect}
                        placeholder={t("Search Lot No...")}
                        menuPlacement="bottom"
                        menuPosition="fixed"
                        menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                        maxMenuHeight={220}
                        styles={DOWN_SELECT_STYLES}
                      />
                    </Col>
                    <Col lg={3} md={4}>
                      <label className="form-label mb-1 small fw-semibold">{t("Stone Type")}</label>
                      <DownSelect
                        options={stoneTypeOptions}
                        value={diamondForm.stoneType}
                        onChange={(val) => updateDiamondField("stoneType", val)}
                        placeholder={t("Select Stone Type")}
                      />
                    </Col>
                    <Col lg={2} md={4}>
                      <label className="form-label mb-1 small fw-semibold">{t("Shape")}</label>
                      <DownSelect
                        options={shapeOptions}
                        value={diamondForm.shape}
                        onChange={(val) => updateDiamondField("shape", val)}
                        placeholder={t("Shape")}
                      />
                    </Col>
                    <Col lg={2} md={4}>
                      <label className="form-label mb-1 small fw-semibold">{t("Size")}</label>
                      <DownSelect
                        options={sizeOptions}
                        value={diamondForm.size}
                        onChange={(val) => updateDiamondField("size", val)}
                        placeholder={t("Size")}
                      />
                    </Col>
                    <Col lg={2} md={4}>
                      <label className="form-label mb-1 small fw-semibold">{t("Sieve")}</label>
                      <DownSelect
                        options={sieveOptions}
                        value={diamondForm.sieve}
                        onChange={(val) => updateDiamondField("sieve", val)}
                        placeholder={t("Sieve")}
                      />
                    </Col>
                  </Row>

                  <Row className="g-2 align-items-end">
                    <Col lg={2} md={3}>
                      <label className="form-label mb-1 small fw-semibold">{t("Color")}</label>
                      <DownSelect
                        options={colorOptions}
                        value={diamondForm.color}
                        onChange={(val) => updateDiamondField("color", val)}
                        placeholder={t("Color")}
                      />
                    </Col>
                    <Col lg={2} md={3}>
                      <label className="form-label mb-1 small fw-semibold">{t("Clarity")}</label>
                      <DownSelect
                        options={clarityOptions}
                        value={diamondForm.clarity}
                        onChange={(val) => updateDiamondField("clarity", val)}
                        placeholder={t("Clarity")}
                      />
                    </Col>
                    <Col lg={1} md={2}>
                      <label className="form-label mb-1 small fw-semibold">{t("Pcs")}</label>
                      <input
                        type="number"
                        className="form-control form-control-sm text-end"
                        style={{ height: 31 }}
                        value={diamondForm.pcs}
                        onChange={(e) => updateDiamondField("pcs", e.target.value)}
                      />
                    </Col>
                    <Col lg={2} md={3}>
                      <label className="form-label mb-1 small fw-semibold">{t("Carat")}</label>
                      <input
                        type="text"
                        className="form-control form-control-sm text-end"
                        style={{ height: 31 }}
                        value={diamondForm.carats}
                        onChange={(e) =>
                          updateDiamondField("carats", sanitizeCaratInput(e.target.value, caratFormat))
                        }
                      />
                    </Col>
                    <Col lg={1} md={3}>
                      <label className="form-label mb-1 small fw-semibold">{t("Price")}</label>
                      <input
                        type="number"
                        step="any"
                        className="form-control form-control-sm text-end"
                        style={{ height: 31 }}
                        value={diamondForm.rate}
                        onChange={(e) => updateDiamondField("rate", e.target.value)}
                      />
                    </Col>
                    <Col lg={1} md={3}>
                      <label className="form-label mb-1 small fw-semibold">{t("Amount")}</label>
                      <input
                        type="text"
                        className="form-control form-control-sm text-end"
                        style={{ ...RO, height: 31 }}
                        value={diamondForm.amount}
                        readOnly
                      />
                    </Col>
                    <Col lg={1} md={3}>
                      <label className="form-label mb-1 small fw-semibold">{t("Lab")}</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        style={{ height: 31 }}
                        value={diamondForm.lab}
                        onChange={(e) => updateDiamondField("lab", e.target.value)}
                      />
                    </Col>
                    <Col lg={2} md={3} className="d-flex gap-1">
                      <Button
                        color="primary"
                        size="sm"
                        className="w-100"
                        style={{ height: 31 }}
                        type="button"
                        onClick={handleAddOrUpdateDiamond}
                      >
                        <i className={editingDiamondIdx >= 0 ? "ri-check-line me-1" : "ri-add-line me-1"}></i>
                        {editingDiamondIdx >= 0 ? t("Update") : t("Add Item")}
                      </Button>
                    </Col>
                  </Row>
                </CardBody>
              </Card>
            </Col>

            {/* Setting Entry */}
            <Col xl={5} lg={12} className="d-flex flex-column">
              <Card className="shadow-sm border-0 flex-grow-1 mb-0">
                <CardBody>
                  <Row className="g-2 mb-2">
                    <Col lg={3} md={4}>
                      <label className="form-label mb-1 small fw-semibold">{t("Stone Type")}</label>
                      <DownSelect
                        options={stoneTypeOptions}
                        value={settingForm.type}
                        onChange={(val) => updateSettingField("type", val)}
                        placeholder={t("Stone Type")}
                      />
                    </Col>
                    <Col lg={2} md={4}>
                      <label className="form-label mb-1 small fw-semibold">{t("Shape")}</label>
                      <DownSelect
                        options={shapeOptions}
                        value={settingForm.shape}
                        onChange={(val) => updateSettingField("shape", val)}
                        placeholder={t("Shape")}
                      />
                    </Col>
                    <Col lg={2} md={4}>
                      <label className="form-label mb-1 small fw-semibold">{t("Size")}</label>
                      <DownSelect
                        options={sizeOptions}
                        value={settingForm.size}
                        onChange={(val) => updateSettingField("size", val)}
                        placeholder={t("Size")}
                      />
                    </Col>
                    <Col lg={2} md={4}>
                      <label className="form-label mb-1 small fw-semibold">{t("Pcs")}</label>
                      <input
                        type="number"
                        className="form-control form-control-sm text-end"
                        style={{ height: 31 }}
                        value={settingForm.pcs}
                        onChange={(e) => updateSettingField("pcs", e.target.value)}
                      />
                    </Col>
                    <Col lg={3} md={4}>
                      <label className="form-label mb-1 small fw-semibold">{t("Setting Type")}</label>
                      <DownSelect
                        options={settingTypeOptions}
                        value={settingForm.settingType}
                        onChange={(val) => updateSettingField("settingType", val)}
                        placeholder={t("Setting Type")}
                      />
                    </Col>
                  </Row>

                  <Row className="g-2 align-items-end">
                    <Col lg={4} md={4}>
                      <label className="form-label mb-1 small fw-semibold">{t("Price")}</label>
                      <input
                        type="number"
                        step="any"
                        className="form-control form-control-sm text-end"
                        style={{ height: 31 }}
                        value={settingForm.price}
                        onChange={(e) => updateSettingField("price", e.target.value)}
                      />
                    </Col>
                    <Col lg={4} md={4}>
                      <label className="form-label mb-1 small fw-semibold">{t("Amount")}</label>
                      <input
                        type="text"
                        className="form-control form-control-sm text-end"
                        style={{ ...RO, height: 31 }}
                        value={settingForm.amount}
                        readOnly
                      />
                    </Col>
                    <Col lg={4} md={4}>
                      <Button
                        color="primary"
                        size="sm"
                        className="w-100"
                        style={{ height: 31 }}
                        type="button"
                        onClick={handleAddOrUpdateSetting}
                      >
                        <i className={editingSettingIdx >= 0 ? "ri-check-line me-1" : "ri-add-line me-1"}></i>
                        {editingSettingIdx >= 0 ? t("Update") : t("Add Item")}
                      </Button>
                    </Col>
                  </Row>
                </CardBody>
              </Card>
            </Col>
          </Row>

          {/* ── TABLES ROW: DIAMOND DETAILS & SETTING DETAILS ── */}
          <Row className="g-3 align-items-stretch">
            <Col xl={7} lg={12} className="d-flex flex-column">
              <Card className="shadow-sm border-0 flex-grow-1 mb-0">
                <CardBody>
                  <h6 className="fw-bold text-primary text-center py-2 mb-3 rounded bg-primary-subtle">
                    {t("Diamond Details")}
                  </h6>
                  <div className="table-responsive" style={{ maxHeight: 260 }}>
                    <table className="table table-bordered table-sm table-hover align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <th className="text-center" style={{ width: 64 }}>{t("Action")}</th>
                          <th>{t("Stock ID")}</th>
                          <th>{t("Stone Type")}</th>
                          <th>{t("Shape")}</th>
                          <th>{t("Size")}</th>
                          <th>{t("Sieve")}</th>
                          <th>{t("Color")}</th>
                          <th>{t("Clarity")}</th>
                          <th className="text-end">{t("Pcs")}</th>
                          <th className="text-end">{t("Carat")}</th>
                          <th className="text-end">{t("Price")}</th>
                          <th className="text-end">{t("Amount")}</th>
                          <th>{t("LAB")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {diamondRows.length === 0 ? (
                          <tr>
                            <td colSpan={13} className="text-center text-muted py-3">
                              {t("No diamond/stone items added.")}
                            </td>
                          </tr>
                        ) : (
                          diamondRows.map((row, idx) => (
                            <tr key={row.id}>
                              <td className="text-center">
                                <button
                                  type="button"
                                  className="btn btn-soft-primary btn-sm p-1 me-1"
                                  onClick={() => handleEditDiamondRow(idx)}
                                  title={t("Edit")}
                                >
                                  <i className="ri-pencil-fill"></i>
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-soft-danger btn-sm p-1"
                                  onClick={() => handleDeleteDiamondRow(idx)}
                                  title={t("Delete")}
                                >
                                  <i className="ri-delete-bin-fill"></i>
                                </button>
                              </td>
                              <td>{row.lotNo}</td>
                              <td>{row.stoneType}</td>
                              <td>{row.shape}</td>
                              <td>{row.size}</td>
                              <td>{row.sieve}</td>
                              <td>{row.color}</td>
                              <td>{row.clarity}</td>
                              <td className="text-end">{row.pcs}</td>
                              <td className="text-end">{formatCarat(row.carats, caratFormat)}</td>
                              <td className="text-end">{Number(row.rate || 0).toFixed(2)}</td>
                              <td className="text-end">{Number(row.amount || 0).toFixed(2)}</td>
                              <td>{row.lab}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {diamondRows.length > 0 && (
                        <tfoot className="table-light fw-bold">
                          <tr>
                            <td colSpan={8}>{t("Total")}:</td>
                            <td className="text-end">{totals.totalPcs}</td>
                            <td className="text-end">{formatCarat(totals.totalCarat, caratFormat)}</td>
                            <td></td>
                            <td className="text-end">{totals.totalDiamondStoneAmt.toFixed(2)}</td>
                            <td></td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </CardBody>
              </Card>
            </Col>

            <Col xl={5} lg={12} className="d-flex flex-column">
              <Card className="shadow-sm border-0 flex-grow-1 mb-0">
                <CardBody>
                  <h6 className="fw-bold text-primary text-center py-2 mb-3 rounded bg-primary-subtle">
                    {t("Setting Details")}
                  </h6>
                  <div className="table-responsive" style={{ maxHeight: 260 }}>
                    <table className="table table-bordered table-sm table-hover align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <th className="text-center" style={{ width: 64 }}>{t("Action")}</th>
                          <th>{t("Stone Type")}</th>
                          <th>{t("Shape")}</th>
                          <th>{t("Size")}</th>
                          <th className="text-end">{t("Pcs")}</th>
                          <th>{t("Setting Type")}</th>
                          <th className="text-end">{t("Price")}</th>
                          <th className="text-end">{t("Amount")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {settingRows.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="text-center text-muted py-3">
                              {t("No setting items added.")}
                            </td>
                          </tr>
                        ) : (
                          settingRows.map((row, idx) => (
                            <tr key={row.id}>
                              <td className="text-center">
                                <button
                                  type="button"
                                  className="btn btn-soft-primary btn-sm p-1 me-1"
                                  onClick={() => handleEditSettingRow(idx)}
                                  title={t("Edit")}
                                >
                                  <i className="ri-pencil-fill"></i>
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-soft-danger btn-sm p-1"
                                  onClick={() => handleDeleteSettingRow(idx)}
                                  title={t("Delete")}
                                >
                                  <i className="ri-delete-bin-fill"></i>
                                </button>
                              </td>
                              <td>{row.type}</td>
                              <td>{row.shape}</td>
                              <td>{row.size}</td>
                              <td className="text-end">{row.pcs}</td>
                              <td>{row.settingType}</td>
                              <td className="text-end">{Number(row.price || 0).toFixed(2)}</td>
                              <td className="text-end">{Number(row.amount || 0).toFixed(2)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {settingRows.length > 0 && (
                        <tfoot className="table-light fw-bold">
                          <tr>
                            <td colSpan={4}>{t("Total")}:</td>
                            <td className="text-end">{totals.settingTotalPcs}</td>
                            <td></td>
                            <td></td>
                            <td className="text-end">{totals.settingTotalAmount.toFixed(2)}</td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </CardBody>
              </Card>
            </Col>
          </Row>
        </Container>
      </div>
      <ToastContainer closeButton={false} limit={2} />
    </React.Fragment>
  );
}

