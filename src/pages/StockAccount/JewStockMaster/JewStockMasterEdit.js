import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import {
  Card, CardBody, CardHeader,
  Button, Col, Row, Spinner, Container
} from "reactstrap";
import BreadCrumb from "../../../Components/Common/BreadCrumb";
import Select from "react-select";
import {
  getMountingStockDetail,
  getEditMountingStockData,
  getJewPurity,
  getPureRatio,
  saveMountingStock,
  deleteMountingStock,
  getMountingStockDropdown,
  getAllLotNoList,
  getJewLotNoData,
  checkStockIdExists,
} from "../../../helpers/fakebackend_helper";
import DeleteModal from "../../../Components/Common/DeleteModal";
import JewStockMediaPreview from "./JewStockMediaPreview";
import JewStockDrivePathFields from "./JewStockDrivePathFields";
import { showGoogleDriveMediaWarning } from "../../../helpers/googleDriveMedia";
import {
  computeChargeTotals,
  computeMakingCharges,
  floorPurityRatio,
  formatAmount,
  formatCarat,
  formatPrice,
  MAKING_TYPE_OPTIONS,
  makingChargesForLoaded,
  mapDiamondListToRows,
  normalizeElementType,
  normalizeJewCategory,
  normalizeMakingType,
  resolveOtherChargesExtra,
  skipsOtherAndAsking,
  summarizeTableRows,
} from "./jewStockFormUtils";
import { sanitizeCaratInput } from "../../../helpers/caratFormatDefaults";
import { useCaratFormat } from "../../../Components/Hooks/useCaratFormat";

const FieldRow = ({ label, children, wide = false }) => (
  <div className="row mb-2" style={{ alignItems: "center" }}>
    <div className={`${wide ? "col-md-3" : "col-md-4"} font-weight-bold`} style={{ fontSize: 13, color: "#495057" }}>
      {label}
    </div>
    <div className={`${wide ? "col-md-9" : "col-md-8"}`}>
      {children}
    </div>
  </div>
);

function unwrapApiResponse(response) {
  const success =
    response?.Success ?? response?.success ??
    response?.data?.Success ?? response?.data?.success;
  const data =
    response?.Data ?? response?.data?.Data ?? response?.data ?? null;
  const message =
    response?.Message || response?.message ||
    response?.data?.Message || response?.data?.message || null;
  return { success, data, message };
}

function getItemField(item, ...keys) {
  if (!item) return "";
  for (const key of keys) {
    const val = item[key];
    if (val !== undefined && val !== null && val !== "") return val;
  }
  return "";
}

function idOnlyOptions(arr, fieldName) {
  const camel = fieldName.charAt(0).toLowerCase() + fieldName.slice(1);
  const lower = fieldName.toLowerCase();
  return (Array.isArray(arr) ? arr : []).map((item) => {
    const id = getItemField(item, fieldName, camel, lower);
    return { value: String(id), label: String(id) };
  }).filter((o) => o.value !== "");
}

function basicDataToOptions(arr) {
  return (Array.isArray(arr) ? arr : []).map((item) => {
    const id = getItemField(item, "ID", "id", "Id", "Name", "name");
    return { value: String(id), label: String(id) };
  }).filter((o) => o.value !== "");
}

function normalizeDateForInput(raw) {
  if (!raw) return "";
  const str = String(raw).trim();
  if (!str) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})[T\s]/);
  if (isoMatch) return isoMatch[1];
  const msMatch = str.match(/\/Date\((-?\d+)\)\//);
  if (msMatch) {
    const d = new Date(parseInt(msMatch[1], 10));
    if (!Number.isNaN(d.getTime())) {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, "0");
    const mm = dmyMatch[2].padStart(2, "0");
    const yyyy = dmyMatch[3];
    return `${yyyy}-${mm}-${dd}`;
  }
  return str;
}

function matchOptionValue(options, rawValue) {
  const val = String(rawValue ?? "").trim();
  if (!val) return "";
  const found = (Array.isArray(options) ? options : []).find(
    (o) => String(o.value).trim().toLowerCase() === val.toLowerCase()
  );
  return found ? String(found.value) : val;
}

function toFixedOrBlank(val, decimals) {
  if (val === undefined || val === null || val === "") return "";
  const n = Number(val);
  return Number.isNaN(n) ? "" : n.toFixed(decimals);
}

function toValueOrBlank(val) {
  if (val === undefined || val === null || val === "") return "";
  return String(val);
}

function mapMountingOptions(arr) {
  return (Array.isArray(arr) ? arr : [])
    .map((item) => {
      const name = getItemField(item, "Name", "name", "TextName", "textName");
      const mid = getItemField(item, "ID", "id", "Id");
      return {
        value: String(mid || name),
        label: String(name || mid),
      };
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

export default function JewStockMasterEdit() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const id = searchParams.get("id") || searchParams.get("ID");
  // MVC EditStockMaster / EditMountingStock: Mode=view disables inputs & hides submit
  const isView =
    String(searchParams.get("Mode") || searchParams.get("mode") || "").toLowerCase() === "view";
  const readOnly = isView;
  const { caratFormat } = useCaratFormat();

  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);

  // Form state
  const [trnDate, setTrnDate] = useState("");
  const [stockID, setStockID] = useState("");
  const [designID, setDesignID] = useState("");
  const [designName, setDesignName] = useState("");
  const [stockIdExists, setStockIdExists] = useState(false);
  const [errors, setErrors] = useState({});
  const [jewCategory, setJewCategory] = useState("");
  const [category, setCategory] = useState("");
  const [subCategory, setSubCategory] = useState("");
  const [jewSize, setJewSize] = useState("");
  const [jewCert, setJewCert] = useState("");
  const [certNo, setCertNo] = useState("");
  const [description, setDescription] = useState("");
  const [totalPcs, setTotalPcs] = useState("");
  const [metal, setMetal] = useState("");
  const [color, setColor] = useState("");
  const [metalPurity, setMetalPurity] = useState("");
  const [purityRatio, setPurityRatio] = useState("");
  const [grossWeight, setGrossWeight] = useState("");
  const [netWeight, setNetWeight] = useState("");
  const [metalPricePerGm, setMetalPricePerGm] = useState("");
  const [metalAmount, setMetalAmount] = useState("");
  const [diamondAmount, setDiamondAmount] = useState("");
  const [diamondQty, setDiamondQty] = useState("");
  const [stoneAmount, setStoneAmount] = useState("");
  const [stoneQty, setStoneQty] = useState("");
  const [makingType, setMakingType] = useState("");
  const [makingRate, setMakingRate] = useState("");
  const [makingCharges, setMakingCharges] = useState("");
  const [settingCharges, setSettingCharges] = useState("0.00");
  const [handlingCarat, setHandlingCarat] = useState("");
  const [handlingCharges, setHandlingCharges] = useState("");
  const [handlingAmount, setHandlingAmount] = useState("");
  const [certificateCharges, setCertificateCharges] = useState("");
  const [otherCharges, setOtherCharges] = useState("");
  const [hallmarkCharges, setHallmarkCharges] = useState("");
  const [totalMakingCharges, setTotalMakingCharges] = useState("");
  const [costAmount, setCostAmount] = useState("");
  const [finalAmount, setFinalAmount] = useState("");
  const [askingRate, setAskingRate] = useState("");
  const [originalMakingCharges, setOriginalMakingCharges] = useState("");
  const [isManualAskingRate, setIsManualAskingRate] = useState(false);
  const [otherPer, setOtherPer] = useState("0");
  const [askingPer, setAskingPer] = useState("0");
  const [chargeSettingsReady, setChargeSettingsReady] = useState(false);
  const otherChargesExtraRef = useRef(0);
  const pendingLoadedOtherRef = useRef(null);
  const [imagePath, setImagePath] = useState("");
  const [videoPath, setVideoPath] = useState("");
  const [certPath, setCertPath] = useState("");
  const [imageBinary, setImageBinary] = useState(null);
  const [useMounting, setUseMounting] = useState("");
  const [leftTab, setLeftTab] = useState("stock");   // "stock" | "image"
  const [midTab, setMidTab] = useState("metal");     // "metal" | "images"
  const [calcBasis, setCalcBasis] = useState("NetWeight"); // "GrossWeight" | "NetWeight"

  // Dropdown data
  const [metalTypeOptions, setMetalTypeOptions] = useState([]);
  const [colorOptions, setColorOptions] = useState([]);
  const [purityOptions, setPurityOptions] = useState([]);
  const [categoryOptions, setCategoryOptions] = useState([]);
  const [subCategoryOptions, setSubCategoryOptions] = useState([]);
  const [shapeOptions, setShapeOptions] = useState([]);
  const [sizeOptions, setSizeOptions] = useState([]);
  const [sieveOptions, setSieveOptions] = useState([]);
  const [stoneColorOptions, setStoneColorOptions] = useState([]);
  const [clarityOptions, setClarityOptions] = useState([]);
  const [mountOpts, setMountOpts] = useState([]);

  // ── Row entry form ──
  const [editingRowId, setEditingRowId] = useState(null);
  const [elementType, setElementType] = useState("");
  const [lotNo, setLotNo] = useState("");
  const [lotSearch, setLotSearch] = useState("");
  const [lotOptions, setLotOptions] = useState([]);
  const [shape, setShape] = useState("");
  const [size, setSize] = useState("");
  const [sieve, setSieve] = useState("");
  const [stoneColor, setStoneColor] = useState("");
  const [clarity, setClarity] = useState("");
  const [pcs, setPcs] = useState("");
  const [carats, setCarats] = useState("");
  const [rate, setRate] = useState("");
  const [amount, setAmount] = useState("");
  const [lab, setLab] = useState("");

  // Table rows for diamonds/stones
  const [tableRows, setTableRows] = useState([]);
  const lastCheckedStockRef = useRef("");
  const inFlightValidationRef = useRef(false);
  const autoCalcEnabledRef = useRef(false);
  const preloadedMountCategoryRef = useRef("");

  useEffect(() => {
    document.title = `${isView ? "View Jewellery Stock" : "Edit Jewellery Stock"} | DiaJewSoft`;
  }, [isView]);

  /**
   * Validate if stock ID already exists in the database for another record
   */
  const validateDuplicateStockId = useCallback(async (idToValidate) => {
    const sid = (idToValidate !== undefined ? idToValidate : stockID || "").trim();
    if (!sid) {
      setStockIdExists(false);
      lastCheckedStockRef.current = "";
      return false;
    }

    if (inFlightValidationRef.current) {
      return false;
    }

    if (lastCheckedStockRef.current.toLowerCase() === sid.toLowerCase()) {
      return stockIdExists;
    }

    try {
      inFlightValidationRef.current = true;
      const response = await checkStockIdExists(sid, id);
      const exists =
        response?.exists ?? response?.Exists ??
        response?.data?.exists ?? response?.data?.Exists ?? false;

      lastCheckedStockRef.current = sid;
      setStockIdExists(exists);
      if (exists) {
        setErrors(prev => ({ ...prev, stockID: true }));
        toast.warning(t("This Stock ID already exists. Please use a different Stock ID."), {
          toastId: "duplicate-stock-id-warning",
        });
      }
      return exists;
    } catch (err) {
      console.error("Error checking duplicate stock id:", err);
      return false;
    } finally {
      inFlightValidationRef.current = false;
    }
  }, [stockID, stockIdExists, id, t]);

  useEffect(() => {
    if (id) {
      loadEditStockBundle(id);
    }
  }, [id]);

  const [initialMountingLoaded, setInitialMountingLoaded] = useState(false);
  const [savedMountingName, setSavedMountingName] = useState("");
  const showMountingSection = jewCategory === "Finished Jewellery" || jewCategory === "Semi Jewellery";
  const showDetailsSection = jewCategory !== "Mounting" && jewCategory !== "Metal";
  const lockOtherAndAsking = skipsOtherAndAsking(jewCategory);

  // MVC: option value = ID, text = Name — skip redundant fetch on initial hydration when preloaded
  useEffect(() => {
    if (!showMountingSection || !jewCategory) {
      setMountOpts([]);
      if (initialMountingLoaded) {
        setUseMounting("");
        setSavedMountingName("");
      }
      return;
    }
    if (preloadedMountCategoryRef.current === jewCategory) {
      preloadedMountCategoryRef.current = "";
      return;
    }
    getMountingStockDropdown(jewCategory, "edit", savedMountingName)
      .then((response) => {
        const { success, data } = unwrapApiResponse(response);
        const arr = success && Array.isArray(data) ? data : (response?.data ?? response);
        if (Array.isArray(arr)) {
          setMountOpts(mapMountingOptions(arr));
        }
      })
      .catch(() => { });
  }, [jewCategory, showMountingSection]);

  // Restore Use Mounting selection after options load (MVC LoadMountingStock + SavedMountingId / SavedMounting)
  useEffect(() => {
    if (!mountOpts.length) return;

    // Already bound to a valid option value (JewCode ID)
    if (useMounting && mountOpts.some((o) => String(o.value) === String(useMounting))) {
      return;
    }

    const candidates = [useMounting, savedMountingName].filter(
      (v) => v != null && String(v).trim() !== "" && String(v) !== "Use Mounting"
    );

    for (const candidate of candidates) {
      const match = mountOpts.find(
        (o) =>
          String(o.value) === String(candidate) ||
          o.label === candidate ||
          String(o.label).toLowerCase() === String(candidate).toLowerCase()
      );
      if (match) {
        setUseMounting(String(match.value));
        if (!savedMountingName || savedMountingName === "Use Mounting") {
          setSavedMountingName(match.label);
        }
        return;
      }
    }
  }, [mountOpts, savedMountingName, useMounting]);

  // Options + selected value for react-select (match by ID or saved name like MVC)
  const mountingSelectOptions = useMemo(() => {
    const opts = [...mountOpts];
    const label =
      savedMountingName && savedMountingName !== "Use Mounting" ? savedMountingName : "";
    const val = useMounting || label;
    const valLower = String(val).toLowerCase();
    const labelLower = String(label).toLowerCase();
    if (
      val &&
      !opts.some(
        (o) =>
          String(o.value).toLowerCase() === valLower ||
          (labelLower && String(o.label).toLowerCase() === labelLower) ||
          String(o.label).toLowerCase() === valLower
      )
    ) {
      opts.unshift({ value: String(val), label: label || String(val) });
    }
    return opts;
  }, [mountOpts, useMounting, savedMountingName]);

  const mountingSelectValue = useMemo(() => {
    if (!useMounting && !(savedMountingName && savedMountingName !== "Use Mounting")) {
      return null;
    }
    const useLower = String(useMounting || "").toLowerCase();
    const savedLower = String(savedMountingName || "").toLowerCase();
    return (
      mountingSelectOptions.find((o) => String(o.value).toLowerCase() === useLower) ||
      mountingSelectOptions.find(
        (o) =>
          (savedLower && String(o.label).toLowerCase() === savedLower) ||
          (useLower && String(o.label).toLowerCase() === useLower) ||
          (savedLower && String(o.value).toLowerCase() === savedLower)
      ) ||
      null
    );
  }, [mountingSelectOptions, useMounting, savedMountingName]);

  // MVC: Use Mounting change → get-all-Mounting-details fill
  const applyMountingDetail = useCallback(async (mountingJewCode) => {
    // Clearing Use Mounting should NOT erase existing diamond/stone rows on Edit
    if (!mountingJewCode) {
      return;
    }
    // Guard against non-numeric fallback values (API expects integer JewCode)
    if (!/^\d+$/.test(String(mountingJewCode).trim())) {
      return;
    }
    autoCalcEnabledRef.current = true;
    try {
      const response = await getMountingStockDetail(mountingJewCode);
      const success = response?.success ?? response?.Success ?? response?.data?.Success ?? response?.data?.success;
      const data =
        response?.Data ??
        response?.data?.Data ??
        response?.data?.StockData ??
        response?.data ??
        null;
      const diamondList =
        response?.DiamondList ??
        response?.diamondList ??
        response?.data?.DiamondList ??
        response?.data?.diamondList ??
        [];

      if (!success && !data) {
        toast.error(response?.message || response?.Message || "Failed to load mounting details.");
        return;
      }
      if (!data) return;

      const loadedMetalType = matchOptionValue(metalTypeOptions, data.metalType || data.MetalType || "");
      const loadedPurity = String(data.purity || data.Purity || "").trim();

      setCategory(matchOptionValue(categoryOptions, data.category || data.Category || ""));
      setSubCategory(matchOptionValue(subCategoryOptions, data.subCategory || data.SubCategory || ""));
      setJewSize(toValueOrBlank(data.jewSize ?? data.JewSize));
      setMetal(loadedMetalType);
      setColor(matchOptionValue(colorOptions, data.color || data.Color || ""));
      setMetalPurity(loadedPurity);
      setPurityRatio(
        data.pureRatio != null || data.PureRatio != null
          ? floorPurityRatio(data.pureRatio ?? data.PureRatio)
          : ""
      );
      setGrossWeight(toFixedOrBlank(data.grossWeight ?? data.GrossWeight, 3));
      setNetWeight(toFixedOrBlank(data.netWeight ?? data.NetWeight, 3));
      setMetalPricePerGm(toFixedOrBlank(data.metalPriceGm ?? data.MetalPriceGm, 3));
      setMetalAmount(toFixedOrBlank(data.totalMetalAmount ?? data.TotalMetalAmount, 2));
      const loadedMaking = makingChargesForLoaded(
        data.makingType || data.MakingType || "",
        data.makingRate ?? data.MakingRate ?? "",
        data.grossWeight ?? data.GrossWeight ?? ""
      );
      setMakingType(loadedMaking.type);
      setMakingRate(toValueOrBlank(data.makingRate ?? data.MakingRate));
      setMakingCharges(loadedMaking.charges);
      setOriginalMakingCharges(loadedMaking.charges);
      const loadedSetting = data.settingCharges ?? data.SettingCharges ?? data.totalSettingCharges ?? data.TotalSettingCharges;
      setSettingCharges(
        loadedSetting != null && loadedSetting !== ""
          ? Number(loadedSetting).toFixed(2)
          : "0.00"
      );
      setHandlingCarat(toValueOrBlank(data.handlingCarat ?? data.HandlingCarat));
      setHandlingCharges(toValueOrBlank(data.handlingChargesPerCarat ?? data.HandlingChargesPerCarat));
      setHandlingAmount(toFixedOrBlank(data.totalHandlingCharges ?? data.TotalHandlingCharges, 2));
      setJewCert(String(data.jewelleryCertificate || data.JewelleryCertificate || "").trim().toUpperCase());
      setCertificateCharges(toValueOrBlank(data.totalCertificateCharges ?? data.TotalCertificateCharges));
      pendingLoadedOtherRef.current = { value: data.otherCharges ?? data.OtherCharges };
      setOtherCharges(toValueOrBlank(data.otherCharges ?? data.OtherCharges));
      setHallmarkCharges(toValueOrBlank(data.hallmarkCharges ?? data.HallmarkCharges));
      setTotalMakingCharges(toFixedOrBlank(data.totalMakingCharges ?? data.TotalMakingCharges, 2));
      const loadedFinal = data.finalAmount ?? data.FinalAmount ?? "";
      setFinalAmount(toFixedOrBlank(loadedFinal, 2));
      setCostAmount(toFixedOrBlank(data.costamount ?? data.CostAmount ?? data.costAmount ?? loadedFinal, 2));
      setDiamondAmount(toFixedOrBlank(data.totalDiamondAmount ?? data.TotalDiamondAmount, 2));
      setImagePath(data.imagePath || data.ImagePath || "");
      setVideoPath(data.videoPath || data.VideoPath || "");
      setCertPath(data.certPath || data.CertPath || "");
      setDescription(data.description || data.Description || "");
      setCertNo(data.jewelleryCerNo || data.JewelleryCerNo || "");
      setTotalPcs(toValueOrBlank(data.pcs ?? data.Pcs));
      const loadedAsking = data.askingRate ?? data.AskingRate ?? "";
      const askingPct = parseFloat(askingPer) || 0;
      const expectedAsking =
        parseFloat(loadedFinal) +
        Math.round(parseFloat(loadedFinal) * askingPct * 100) / 100;
      if (loadedAsking && parseFloat(loadedAsking) > 0 && parseFloat(loadedAsking).toFixed(2) !== expectedAsking.toFixed(2)) {
        setIsManualAskingRate(true);
        setAskingRate(String(loadedAsking));
      } else {
        setIsManualAskingRate(false);
        setAskingRate(toFixedOrBlank(loadedAsking, 2));
      }
      setDiamondQty(String(data.totalDiamondQty ?? data.TotalDiamondQty ?? ""));
      setStoneAmount(toFixedOrBlank(data.totalStoneAmount ?? data.TotalStoneAmount, 2));
      setStoneQty(String(data.totalStoneQty ?? data.TotalStoneQty ?? ""));

      if (loadedMetalType) {
        const fetchedPurities = await loadPurity(loadedMetalType);
        if (loadedPurity) {
          const matchedPurity = matchOptionValue(fetchedPurities, loadedPurity);
          setMetalPurity(matchedPurity);
          if (data.pureRatio == null && data.PureRatio == null) {
            await loadRatio(loadedMetalType, matchedPurity);
          }
        }
      }

      const rows = mapDiamondListToRows(diamondList, Date.now());
      if (rows.length > 0) {
        setTableRows((prev) => {
          const existingKeys = new Set(
            prev.map((r) => `${(r.stockID || "").toLowerCase()}|${r.carats}|${r.amount}`)
          );
          const uniqueNew = rows.filter(
            (r) => !existingKeys.has(`${(r.stockID || "").toLowerCase()}|${r.carats}|${r.amount}`)
          );
          return [...prev, ...uniqueNew];
        });
      }
    } catch (err) {
      console.error(err);
      toast.error("Error fetching mounting details.");
    }
  }, [askingPer, categoryOptions, subCategoryOptions, metalTypeOptions, colorOptions]);

  const handleUseMountingChange = (selectedId) => {
    setUseMounting(selectedId);
    const label =
      mountingSelectOptions.find((o) => String(o.value) === String(selectedId))?.label || "";
    setSavedMountingName(label);
    applyMountingDetail(selectedId);
  };

  const subCategoryOptionsForCategory = useMemo(() => {
    if (!category) return subCategoryOptions;
    const selectedCat = categoryOptions.find(
      (c) => String(c.value).toLowerCase() === String(category).toLowerCase()
    );
    const filtered = subCategoryOptions.filter((o) => {
      const parent = o.categoryId ?? o.CategoryID ?? o.parentId;
      if (parent === undefined || parent === null || parent === "") return true;
      if (selectedCat?.numericId != null && String(parent) === String(selectedCat.numericId)) {
        return true;
      }
      return String(parent).toLowerCase() === String(category).toLowerCase();
    });
    return filtered.length ? filtered : subCategoryOptions;
  }, [category, categoryOptions, subCategoryOptions]);

  const loadEditStockBundle = async (jewCode) => {
    autoCalcEnabledRef.current = false;
    setLoading(true);
    try {
      const response = await getEditMountingStockData(jewCode);
      const { success, data: bundle, message } = unwrapApiResponse(response);
      if (!success || !bundle) {
        toast.error(message || "Failed to load jewellery stock details");
        return;
      }

      const dd = bundle.Dropdowns ?? bundle.dropdowns ?? {};
      const data = bundle.StockData ?? bundle.stockData ?? {};
      const diamondList = bundle.DiamondList ?? bundle.diamondList ?? [];
      const preloadedPurities = bundle.PurityOptions ?? bundle.purityOptions ?? [];
      const preloadedMountings = bundle.MountingOptions ?? bundle.mountingOptions ?? [];

      // 1. Hydrate all dropdown options & settings first
      const nextShapes = basicDataToOptions(dd.Shape ?? dd.shape);
      const nextStoneColors = basicDataToOptions(dd.Color ?? dd.color);
      const nextSizes = basicDataToOptions(dd.Size ?? dd.size);
      const nextClarities = basicDataToOptions(dd.Clarity ?? dd.clarity);
      const nextSieves = basicDataToOptions(dd.Sieve ?? dd.sieve);
      const nextCategories = (Array.isArray(dd.JewCategories ?? dd.jewCategories)
        ? (dd.JewCategories ?? dd.jewCategories)
        : []
      )
        .map((item) => {
          const cid = getItemField(item, "CategoryID", "categoryID", "categoryId");
          const numId = getItemField(item, "ID", "id", "Id");
          return {
            value: String(cid),
            label: String(cid),
            numericId: numId !== "" ? String(numId) : null,
          };
        })
        .filter((o) => o.value !== "");
      const nextSubCategories = (Array.isArray(dd.JewSubCategories ?? dd.jewSubCategories)
        ? (dd.JewSubCategories ?? dd.jewSubCategories)
        : []
      )
        .map((item) => {
          const sid = getItemField(item, "SubCategoryID", "subCategoryID", "subCategoryId");
          return {
            value: String(sid),
            label: String(sid),
            categoryId: getItemField(item, "CategoryID", "categoryID", "categoryId"),
          };
        })
        .filter((o) => o.value !== "");
      const nextMetals = idOnlyOptions(dd.JewMetalType ?? dd.jewMetalType, "MetalID");
      const nextColors = idOnlyOptions(dd.JewColor ?? dd.jewColor, "JewColorID");
      const nextPurities = idOnlyOptions(preloadedPurities, "MetalPurityID");
      const nextMountOpts = mapMountingOptions(preloadedMountings);

      const basisRaw = dd.DecimalinInvoiceAmount ?? dd.decimalinInvoiceAmount ?? "";
      const nextCalcBasis = String(basisRaw) === "GrossWeight" ? "GrossWeight" : "NetWeight";
      const nextOtherPer = dd.OtherPer ?? dd.otherPer ?? "0";
      const nextAskingPer = dd.AskingPer ?? dd.askingPer ?? "0";

      setShapeOptions(nextShapes);
      setStoneColorOptions(nextStoneColors);
      setSizeOptions(nextSizes);
      setClarityOptions(nextClarities);
      setSieveOptions(nextSieves);
      setCategoryOptions(nextCategories);
      setSubCategoryOptions(nextSubCategories);
      setMetalTypeOptions(nextMetals);
      setColorOptions(nextColors);
      setPurityOptions(nextPurities);
      setCalcBasis(nextCalcBasis);
      setOtherPer(nextOtherPer || "0");
      setAskingPer(nextAskingPer || "0");
      setChargeSettingsReady(true);

      // 2. Hydrate form fields with exact saved DB values
      const mountCatVal = normalizeJewCategory(data.mountCategory || data.MountCategory || "");
      if (
        (mountCatVal === "Finished Jewellery" || mountCatVal === "Semi Jewellery") &&
        nextMountOpts.length > 0
      ) {
        preloadedMountCategoryRef.current = mountCatVal;
        setMountOpts(nextMountOpts);
      }

      setTrnDate(normalizeDateForInput(data.trnDate || data.TrnDate || ""));
      setStockID(data.stock_ID || data.Stock_ID || "");
      setDesignID(data.designID || data.DesignID || "");
      setDesignName(data.designName || data.DesignName || "");
      setJewCategory(mountCatVal);
      setCategory(matchOptionValue(nextCategories, data.category || data.Category || ""));
      setSubCategory(matchOptionValue(nextSubCategories, data.subCategory || data.SubCategory || ""));
      setJewSize(toValueOrBlank(data.jewSize ?? data.JewSize));
      setJewCert(String(data.jewelleryCertificate || data.JewelleryCertificate || "").trim().toUpperCase());
      setCertNo(data.jewelleryCerNo || data.JewelleryCerNo || "");
      setDescription(data.description || data.Description || "");
      setTotalPcs(toValueOrBlank(data.pcs ?? data.Pcs));

      const matchedMetal = matchOptionValue(nextMetals, data.metalType || data.MetalType || "");
      setMetal(matchedMetal);
      setColor(matchOptionValue(nextColors, data.color || data.Color || ""));
      setMetalPurity(matchOptionValue(nextPurities, data.purity || data.Purity || ""));
      setPurityRatio(
        data.pureRatio != null || data.PureRatio != null
          ? floorPurityRatio(data.pureRatio ?? data.PureRatio)
          : ""
      );
      setGrossWeight(toFixedOrBlank(data.grossWeight ?? data.GrossWeight, 3));
      setNetWeight(toFixedOrBlank(data.netWeight ?? data.NetWeight, 3));
      setMetalPricePerGm(toFixedOrBlank(data.metalPriceGm ?? data.MetalPriceGm, 3));
      setMetalAmount(toFixedOrBlank(data.totalMetalAmount ?? data.TotalMetalAmount, 2));
      setDiamondAmount(toFixedOrBlank(data.totalDiamondAmount ?? data.TotalDiamondAmount, 2));

      const initMaking = makingChargesForLoaded(
        data.makingType || data.MakingType || "",
        data.makingRate ?? data.MakingRate ?? "",
        data.grossWeight ?? data.GrossWeight ?? ""
      );
      setMakingType(initMaking.type);
      setMakingRate(toValueOrBlank(data.makingRate ?? data.MakingRate));
      const savedMakingCharges = data.makingCharges ?? data.MakingCharges;
      const makingChargesStr =
        savedMakingCharges != null && savedMakingCharges !== ""
          ? Number(savedMakingCharges).toFixed(2)
          : initMaking.charges;
      setMakingCharges(makingChargesStr);
      setOriginalMakingCharges(makingChargesStr);

      const savedSetting = data.settingCharges ?? data.SettingCharges ?? data.totalSettingCharges ?? data.TotalSettingCharges;
      setSettingCharges(
        savedSetting != null && savedSetting !== ""
          ? Number(savedSetting).toFixed(2)
          : "0.00"
      );
      setHandlingCarat(toValueOrBlank(data.handlingCarat ?? data.HandlingCarat));
      setHandlingCharges(toValueOrBlank(data.handlingChargesPerCarat ?? data.HandlingChargesPerCarat));
      setHandlingAmount(toFixedOrBlank(data.totalHandlingCharges ?? data.TotalHandlingCharges, 2));
      setCertificateCharges(toValueOrBlank(data.totalCertificateCharges ?? data.TotalCertificateCharges));
      pendingLoadedOtherRef.current = { value: data.otherCharges ?? data.OtherCharges };
      setOtherCharges(toFixedOrBlank(data.otherCharges ?? data.OtherCharges, 2));
      setHallmarkCharges(toValueOrBlank(data.hallmarkCharges ?? data.HallmarkCharges));
      setTotalMakingCharges(toFixedOrBlank(data.totalMakingCharges ?? data.TotalMakingCharges, 2));

      const initFinal = data.finalAmount ?? data.FinalAmount ?? "";
      setFinalAmount(toFixedOrBlank(initFinal, 2));
      setCostAmount(toFixedOrBlank(data.costamount ?? data.CostAmount ?? data.costAmount ?? initFinal, 2));

      const initAsking = data.askingRate ?? data.AskingRate ?? "";
      const initAskingPct = parseFloat(nextAskingPer) || 0;
      const initFinalNum = parseFloat(initFinal) || 0;
      const initExpectedAsking =
        initFinalNum + Math.round(initFinalNum * initAskingPct * 100) / 100;
      if (initAsking !== "" && initAsking !== null && parseFloat(initAsking).toFixed(2) !== initExpectedAsking.toFixed(2)) {
        setIsManualAskingRate(true);
        setAskingRate(toFixedOrBlank(initAsking, 2));
      } else {
        setIsManualAskingRate(false);
        setAskingRate(toFixedOrBlank(initAsking, 2));
      }

      const loadedImagePath = data.imagePath || data.ImagePath || "";
      const loadedVideoPath = data.videoPath || data.VideoPath || "";
      const loadedCertPath = data.certPath || data.CertPath || "";
      const loadedImageBinary = data.imageBinary || data.ImageBinary || null;
      setImagePath(loadedImagePath);
      setVideoPath(loadedVideoPath);
      setCertPath(loadedCertPath);
      setImageBinary(loadedImageBinary);

      const mountName = String(data.useMounting || data.UseMounting || "").trim();
      const mountId = String(data.useMountingId || data.UseMountingId || "").trim();
      const normalizedName = mountName && mountName !== "Use Mounting" ? mountName : "";
      setSavedMountingName(normalizedName);
      setUseMounting(mountId || normalizedName || "");
      setDiamondQty(String(data.totalDiamondQty ?? data.TotalDiamondQty ?? ""));
      setStoneQty(String(data.totalStoneQty ?? data.TotalStoneQty ?? ""));
      setStoneAmount(toFixedOrBlank(data.totalStoneAmount ?? data.TotalStoneAmount, 2));
      setInitialMountingLoaded(true);

      // Populate table rows from diamond list
      setTableRows(mapDiamondListToRows(diamondList));

      // Fallback when API response doesn't include preloaded PurityOptions (e.g., before API restart)
      if (matchedMetal && nextPurities.length === 0) {
        const fetchedPurities = await loadPurity(matchedMetal);
        const rawPurity = data.purity || data.Purity || "";
        if (rawPurity) {
          setMetalPurity(matchOptionValue(fetchedPurities, rawPurity));
        }
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to load jewellery stock details");
    } finally {
      setLoading(false);
    }
  };

  const loadPurity = async (metalType) => {
    try {
      const response = await getJewPurity(metalType);
      const { success, data } = unwrapApiResponse(response);
      if (success) {
        const opts = idOnlyOptions(data, "MetalPurityID");
        setPurityOptions(opts);
        return opts;
      } else {
        setPurityOptions([]);
        return [];
      }
    } catch (error) {
      console.error("Failed to load purity:", error);
      return [];
    }
  };

  const loadRatio = async (metalType, metalPurity) => {
    try {
      const response = await getPureRatio(metalType, metalPurity);
      const { success, data } = unwrapApiResponse(response);
      if (success) {
        const ratio = (data && typeof data === "object")
          ? (data.Ratio ?? data.ratio ?? data.PureRatio ?? data.pureRatio ?? data.PurityRatio ?? data.purityRatio ?? "")
          : data;
        setPurityRatio(floorPurityRatio(ratio));
      } else {
        setPurityRatio("");
      }
    } catch (error) {
      console.error("Failed to load ratio:", error);
    }
  };

  const handleMetalChange = (value) => {
    setMetal(value);
    setMetalPurity("");
    setPurityRatio("");
    if (value) loadPurity(value);
  };

  const handlePurityChange = (value) => {
    setMetalPurity(value);
    if (metal && value) loadRatio(metal, value);
  };

  // ─── Auto-calcs (aligned with MVC JewDesign.js + Add page) ───
  const totalCarat = useMemo(
    () => tableRows.reduce((s, r) => s + (parseFloat(r.carats) || 0), 0),
    [tableRows]
  );

  useEffect(() => {
    if (!autoCalcEnabledRef.current) return;
    const gw = parseFloat(grossWeight) || 0;
    if (gw !== 0) {
      const lessWeight = totalCarat / 5; // 5 carats = 1 gram
      setNetWeight((gw - lessWeight).toFixed(3));
    } else {
      setNetWeight(gw.toFixed(3));
    }
  }, [grossWeight, totalCarat]);

  useEffect(() => {
    if (!autoCalcEnabledRef.current) return;
    const pp = parseFloat(metalPricePerGm) || 0;
    const gw = parseFloat(grossWeight) || 0;
    const nw = parseFloat(netWeight) || 0;
    const ratio = parseFloat(purityRatio) || 0;
    const ma = calcBasis === "GrossWeight" ? pp * gw : pp * ratio * nw;
    setMetalAmount(ma.toFixed(2));
  }, [calcBasis, metalPricePerGm, grossWeight, netWeight, purityRatio]);

  useEffect(() => {
    if (!autoCalcEnabledRef.current) return;
    const mc = computeMakingCharges(makingType, makingRate, grossWeight);
    const val = mc.toFixed(2);
    setOriginalMakingCharges(val);
    setMakingCharges(val);
  }, [makingType, makingRate, grossWeight]);

  useEffect(() => {
    if (!autoCalcEnabledRef.current) return;
    const hc = parseFloat(handlingCarat) || 0;
    const hch = parseFloat(handlingCharges) || 0;
    setHandlingAmount((hc * hch).toFixed(2));
  }, [handlingCarat, handlingCharges]);

  useEffect(() => {
    if (!autoCalcEnabledRef.current) return;
    const skipOtherAndAsking = skipsOtherAndAsking(jewCategory);
    const chargeArgs = {
      metalAmount,
      originalMakingCharges,
      handlingAmount,
      certificateCharges,
      hallmarkCharges,
      settingCharges,
      diamondAmount,
      stoneAmount,
      otherPer,
      askingPer,
      isManualAskingRate,
      currentAskingRate: askingRate,
      skipOtherAndAsking,
    };
    if (skipOtherAndAsking) {
      otherChargesExtraRef.current = 0;
      pendingLoadedOtherRef.current = null;
    }
    let extra = otherChargesExtraRef.current || 0;
    if (pendingLoadedOtherRef.current) {
      const autoTotals = computeChargeTotals({ ...chargeArgs, otherChargesExtra: 0 });
      const loadedOther = pendingLoadedOtherRef.current.value;
      extra = loadedOther == null || loadedOther === ""
        ? 0
        : resolveOtherChargesExtra(loadedOther, autoTotals.autoOtherCharges);
      otherChargesExtraRef.current = extra;
      if (chargeSettingsReady) {
        pendingLoadedOtherRef.current = null;
      }
    }
    const totals = computeChargeTotals({ ...chargeArgs, otherChargesExtra: extra });
    setCostAmount(totals.costAmount);
    setOtherCharges(totals.otherCharges);
    setTotalMakingCharges(totals.totalMakingCharges);
    setFinalAmount(totals.finalAmount);
    if (skipOtherAndAsking || !isManualAskingRate) {
      setAskingRate(totals.askingRate);
    }
  }, [
    jewCategory, metalAmount, originalMakingCharges, handlingAmount, certificateCharges,
    hallmarkCharges, settingCharges, diamondAmount, stoneAmount, otherPer,
    askingPer, isManualAskingRate, chargeSettingsReady,
  ]);

  useEffect(() => {
    if (!autoCalcEnabledRef.current) return;
    const summary = summarizeTableRows(tableRows);
    setDiamondAmount(summary.diamondAmount);
    setDiamondQty(summary.diamondQty);
    setStoneAmount(summary.stoneAmount);
    setStoneQty(summary.stoneQty);
  }, [tableRows]);

  // Enable live auto-calculations AFTER initial DB-hydrated render commits
  useEffect(() => {
    if (!loading) {
      autoCalcEnabledRef.current = true;
    }
  }, [loading]);

  useEffect(() => {
    const c = parseFloat(carats) || 0;
    const r = parseFloat(rate) || 0;
    setAmount((c * r).toFixed(2));
  }, [carats, rate]);

  const handleOtherChargesChange = (value) => {
    if (skipsOtherAndAsking(jewCategory)) return;
    const autoTotals = computeChargeTotals({
      metalAmount,
      originalMakingCharges,
      handlingAmount,
      certificateCharges,
      hallmarkCharges,
      settingCharges,
      diamondAmount,
      stoneAmount,
      otherPer,
      askingPer,
      isManualAskingRate,
      currentAskingRate: askingRate,
      otherChargesExtra: 0,
    });
    pendingLoadedOtherRef.current = null;
    otherChargesExtraRef.current = value === ""
      ? 0
      : resolveOtherChargesExtra(value, autoTotals.autoOtherCharges);
    setOtherCharges(value);
    const cost = parseFloat(autoTotals.costAmount) || 0;
    const other = parseFloat(value) || 0;
    const finalCost = Math.round((cost + other) * 100) / 100;
    setFinalAmount(finalCost.toFixed(2));
    if (!isManualAskingRate) {
      const askingPct = parseFloat(askingPer) || 0;
      const autoAsking = finalCost + Math.round(finalCost * askingPct * 100) / 100;
      setAskingRate(autoAsking.toFixed(2));
    }
  };

  // ─── Lot No autocomplete ───
  const debounceRef = useRef(null);
  const searchLots = useCallback((term) => {
    clearTimeout(debounceRef.current);

    if (!elementType) {
      setLotOptions([]);
      return;
    }

    if (!term || term.trim().length < 1) {
      setLotOptions([]);
      return;
    }

    debounceRef.current = setTimeout(() => {
      getAllLotNoList(term.trim(), elementType)
        .then((response) => {
          const arr = Array.isArray(response)
            ? response
            : (response?.data ?? response?.Data ?? []);
          if (Array.isArray(arr)) {
            setLotOptions(dedupeLotOptions(arr));
          } else {
            setLotOptions([]);
          }
        })
        .catch((err) => {
          setLotOptions([]);
          const msg = typeof err === "string" ? err : (err?.message ?? "Failed to search lot numbers.");
          toast.error(msg);
        });
    }, 250);
  }, [elementType]);

  // Note: Lot No is cleared inside Element Type onChange (not via useEffect) so editRow() preserves Stock ID.

  const handleLotSelect = async (selectedLotNo, text) => {
    setLotNo(selectedLotNo);
    setLotSearch(text || selectedLotNo);
    setLotOptions([]);
    try {
      const response = await getJewLotNoData(selectedLotNo);
      const success = response?.success ?? response?.Success;
      const data = response?.Data ?? response?.data ?? [];
      if (success && Array.isArray(data) && data.length > 0) {
        const item = data[0];
        setShape(item.ShapeId ?? item.shapeId ?? "");
        setSize(item.SizeId ?? item.sizeId ?? "");
        setStoneColor(item.ColorId ?? item.colorId ?? "");
        setClarity(item.ClarityId ?? item.clarityId ?? "");
        setSieve(item.SieveId ?? item.sieveId ?? "");
        setPcs(item.Pcs != null ? String(item.Pcs) : (item.pcs != null ? String(item.pcs) : ""));
        setCarats(
          item.BalanceCarats3Dec != null
            ? formatCarat(item.BalanceCarats3Dec)
            : (item.balanceCarats3Dec != null ? formatCarat(item.balanceCarats3Dec) : "")
        );
        setRate(
          item.Rate != null
            ? formatPrice(item.Rate)
            : (item.rate != null ? formatPrice(item.rate) : "")
        );
        setLab(item.CertId ?? item.certId ?? "");
      } else {
        toast.warning(response?.message || response?.Message || "No details found for the selected lot number.");
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to load lot details.");
    }
  };

  const clearEntryForm = () => {
    setLotNo(""); setLotSearch(""); setLotOptions([]);
    setShape(""); setSize(""); setSieve(""); setStoneColor(""); setClarity("");
    setPcs(""); setCarats(""); setRate(""); setAmount(""); setLab("");
    setEditingRowId(null);
  };

  const addItem = () => {
    if (!elementType || String(carats ?? "").trim() === "" || parseFloat(carats) <= 0) {
      toast.error("Element Type and valid Carat are required.");
      return;
    }
    const resolvedLotNo = (lotNo || lotSearch || "").trim();
    const row = {
      id: editingRowId ?? Date.now(),
      stockID: resolvedLotNo,
      stoneType: elementType,
      shape, size, sieve,
      color: stoneColor, clarity,
      pcs: parseInt(pcs, 10) || 0,
      carats: formatCarat(carats),
      rate: formatPrice(rate),
      amount: formatAmount(amount),
      lab
    };
    if (editingRowId !== null) {
      setTableRows((p) => p.map((r) => r.id === editingRowId ? row : r));
    } else {
      setTableRows((p) => [...p, row]);
    }
    clearEntryForm();
  };

  const removeRow = (id) => {
    setTableRows((p) => p.filter((r) => r.id !== id));
    if (editingRowId === id) clearEntryForm();
  };

  const editRow = (row) => {
    setEditingRowId(row.id);
    setElementType(normalizeElementType(row.stoneType || ""));
    setLotNo(row.stockID || "");
    setLotSearch(row.stockID || "");
    setLotOptions([]);
    setShape(matchOptionValue(shapeOptions, row.shape || ""));
    setSize(matchOptionValue(sizeOptions, row.size || ""));
    setSieve(matchOptionValue(sieveOptions, row.sieve || ""));
    setStoneColor(matchOptionValue(stoneColorOptions, row.color || ""));
    setClarity(matchOptionValue(clarityOptions, row.clarity || ""));
    setPcs(row.pcs !== undefined && row.pcs !== null ? String(row.pcs) : "0");
    setCarats(formatCarat(row.carats || 0));
    setRate(formatPrice(row.rate || 0));
    setAmount(formatAmount(row.amount || 0));
    setLab(row.lab || "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async () => {
    let currentErrors = {};
    if (!trnDate) currentErrors.trnDate = true;
    const trimmedStockId = (stockID || "").trim();
    if (!trimmedStockId) currentErrors.stockID = true;
    if (!jewCategory) currentErrors.jewCategory = true;
    
    setErrors(currentErrors);

    if (Object.keys(currentErrors).length > 0) {
      toast.error(t("Please fill all required fields"));
      return;
    }

    if (stockIdExists) {
      toast.warning(t("This Stock ID already exists. Please use a different Stock ID."), {
        toastId: "duplicate-stock-id-warning",
      });
      return;
    }

    const isDuplicate = await validateDuplicateStockId(trimmedStockId);
    if (isDuplicate) {
      return;
    }
    setSubmitLoading(true);
    try {
      // MVC: all Mounting-diamond-details rows → DiamondDetails
      const diamond = tableRows.map(row => ({
        StockID: row.stockID,
        Type: row.stoneType,
        Shape: row.shape,
        Size: row.size,
        Sieve: row.sieve,
        Color: row.color,
        Clarity: row.clarity,
        Pcs: parseInt(row.pcs) || 0,
        Carat: parseFloat(row.carats) || 0,
        Price: parseFloat(row.rate) || 0,
        Amount: parseFloat(row.amount) || 0,
        Lab: row.lab
      }));

      const setting = [];

      let totalDiaCarat = 0;
      let totalStnCarat = 0;
      tableRows.forEach(row => {
        const c = parseFloat(row.carats) || 0;
        if (row.stoneType === "Natural Diamond" || row.stoneType === "Lab Grown Diamond") {
          totalDiaCarat += c;
        } else {
          totalStnCarat += c;
        }
      });

      const selectedMount = mountOpts.find((o) => String(o.value) === String(useMounting));
      const useMountingName = selectedMount?.label || savedMountingName || useMounting || "";

      const payload = {
        Model: {
          JewCode: parseInt(id) || 0,
          Stock_ID: stockID,
          DesignID: designID || "",
          DesignName: designName || "",
          DesignPriority: 0,
          TrnDate: trnDate,
          CreatedBy: "",
          ModifyBy: "",
          Category: category,
          SubCategory: subCategory,
          JewSize: jewSize,
          JewelleryCerNo: certNo,
          MetalType: metal,
          Color: color,
          Purity: metalPurity,
          PureRatio: parseFloat(purityRatio) || 0,
          GrossWeight: parseFloat(grossWeight) || 0,
          NetWeight: parseFloat(netWeight) || 0,
          MetalPriceGm: parseFloat(metalPricePerGm) || 0,
          TotalDiamondAmount: parseFloat(diamondAmount) || 0,
          TotalMetalAmount: parseFloat(metalAmount) || 0,
          ImagePath: imagePath,
          ImageBinary: imageBinary,
          VideoPath: videoPath,
          CertPath: certPath,
          UseMounting: useMountingName,
          UseMountingId: useMounting || "",
          MountCategory: jewCategory,
          MakingType: makingType,
          MakingRate: parseFloat(makingRate) || 0,
          MakingCharges: parseFloat(makingCharges) || 0,
          SettingCharges: parseFloat(settingCharges) || 0,
          HandlingChargesPerCarat: parseFloat(handlingCharges) || 0,
          HandlingCarat: parseFloat(handlingCarat) || 0,
          TotalHandlingCharges: parseFloat(handlingAmount) || 0,
          JewelleryCertificate: jewCert,
          TotalCertificateCharges: parseFloat(certificateCharges) || 0,
          OtherCharges: lockOtherAndAsking ? 0 : (parseFloat(otherCharges) || 0),
          HallmarkCharges: parseFloat(hallmarkCharges) || 0,
          TotalMakingCharges: parseFloat(totalMakingCharges) || 0,
          TotalStoneAmount: parseFloat(stoneAmount) || 0,
          FinalAmount: parseFloat(finalAmount) || 0,
          AskingRate: lockOtherAndAsking ? 0 : (parseFloat(askingRate) || 0),
          TotalDiamondQty: parseInt(diamondQty) || 0,
          TotalStoneQty: parseInt(stoneQty) || 0,
          Description: description,
          Pcs: parseFloat(totalPcs) || 0,
          TotalDiamondCarat: parseFloat(totalDiaCarat) || 0,
          TotalStoneCarat: parseFloat(totalStnCarat) || 0,
          costamount: costAmount || finalAmount || "0"
        },
        Diamond: diamond,
        Setting: setting,
        ActionType: "update"
      };

      const response = await saveMountingStock(payload);
      if (response.success || response.Success) {
        toast.success(response.message || response.Message || "Jewellery stock updated successfully!");
        navigate("/master/jewelleryM-stock-list", { state: { successMessage: "Jewellery stock updated successfully!" } });
      } else {
        toast.error(response.message || response.Message || "Failed to update jewellery stock.");
      }
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || err.response?.data?.Message || "Failed to update jewellery stock.");
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleDelete = async () => {
    if (id) {
      try {
        const response = await deleteMountingStock(id);
        if (response.success || response.Success) {
          toast.success(response.message || response.Message || "Jewellery stock deleted successfully!");
          navigate("/master/jewelleryM-stock-list");
        } else {
          toast.error(response.message || response.Message || "Failed to delete jewellery stock.");
        }
      } catch (error) {
        toast.error("Failed to delete jewellery stock.");
      }
    }
  };

  const normalizeDropdown = (arr) => {
    return (Array.isArray(arr) ? arr : []).map((item) => {
      if (typeof item === "string") {
        return { value: item, label: item };
      }

      const value =
        item?.MetalID ?? item?.metalID ?? item?.metalId ??
        item?.JewColorID ?? item?.jewColorID ?? item?.jewColorId ??
        item?.CategoryID ?? item?.categoryID ?? item?.categoryId ??
        item?.SubCategoryID ?? item?.subCategoryID ?? item?.subCategoryId ??
        item?.MetalPurityID ?? item?.metalPurityID ?? item?.metalPurityId ??
        item?.id ?? item?.ID ?? item?.Id ??
        item?.value ?? item?.Value ??
        item?.code ?? item?.Code ?? "";

      const label =
        item?.MetalName ?? item?.metalName ??
        item?.JewColorName ?? item?.jewColorName ??
        item?.CategoryName ?? item?.categoryName ??
        item?.SubCategoryName ?? item?.subCategoryName ??
        item?.MetalPurityID ?? item?.metalPurityID ?? item?.metalPurityId ??
        item?.textName ??
        item?.name ?? item?.Name ??
        item?.label ?? item?.Label ??
        item?.text ?? item?.Text ?? String(value);

      const ratio =
        item?.Ratio ?? item?.ratio ?? item?.PurityRatio ?? item?.purityRatio ?? item?.PureRatio ?? item?.pureRatio ?? null;

      return { value, label, ratio };
    });
  };

  const inputCls = "form-control form-control-sm";
  const selectCls = "form-select form-select-sm";
  const roCls = "form-control form-control-sm custom-readonly-input";
  const tabBtnClass = (active) => `btn btn-sm ${active ? "btn-primary" : "btn-light"}`;

  if (loading) {
    return (
      <div className="page-content">
        <Container fluid>
          <div className="text-center my-5">
            <Spinner color="primary" />
            <p className="mt-2">Loading...</p>
          </div>
        </Container>
      </div>
    );
  }

  return (
    <React.Fragment>
      <div className="page-content">
        <Container fluid>
          <BreadCrumb
            title={isView ? t("View Jewellery Stock") : t("Edit Jewellery Stock")}
            pageTitle={t("Stock & Account")}
          />

          <Card className="shadow-lg border-0 rounded-3 overflow-hidden mb-3">
            <CardHeader className="bg-transparent border-bottom d-flex align-items-center py-3">
              <h5 className="card-title mb-0 flex-grow-1 fw-bold text-primary d-flex align-items-center gap-2">
                <i className={`${isView ? "ri-eye-line" : "ri-edit-line"} fs-20 text-primary`}></i>
                {isView ? t("View Jewellery Stock") : t("Edit Jewellery Stock")}
              </h5>
              <div className="d-flex gap-2">
                <Button
                  color="light"
                  onClick={() => navigate(-1)}
                  className="rounded-3 d-inline-flex align-items-center gap-1"
                >
                  <i className="ri-arrow-left-line align-bottom"></i> {t("Back")}
                </Button>
                {!readOnly && (
                  <>
                    <Button
                      color="danger"
                      onClick={() => setDeleteModal(true)}
                      className="rounded-3 d-inline-flex align-items-center gap-1"
                    >
                      <i className="ri-delete-bin-line align-bottom"></i> {t("Delete")}
                    </Button>
                    <Button
                      color="primary"
                      onClick={handleSubmit}
                      disabled={submitLoading}
                      className="rounded-3 d-inline-flex align-items-center gap-1"
                    >
                      {submitLoading ? (
                        <><Spinner size="sm" /> {t("Saving...")}</>
                      ) : (
                        <><i className="ri-save-line align-bottom"></i> {t("Update")}</>
                      )}
                    </Button>
                  </>
                )}
              </div>
            </CardHeader>
          </Card>

          <fieldset disabled={readOnly} className="border-0 m-0 p-0" style={{ minWidth: 0 }}>
          <Row className="mb-3 align-items-stretch">
            {/* ── COL 1 : Stock Details / Image ── */}
            <Col xl={4} lg={4} md={4} className="d-flex flex-column mb-3 mb-md-0">
              <Card className="flex-grow-1 mb-0">
                <CardBody>
                  <div className="d-flex justify-content-center mb-3 gap-1">
                    <button type="button" className={tabBtnClass(leftTab === "stock")} onClick={() => setLeftTab("stock")}>
                      <i className="ri-bar-chart-line me-1"></i>Stock Details
                    </button>
                    <button type="button" className={tabBtnClass(leftTab === "image")} onClick={() => setLeftTab("image")}>
                      <i className="ri-image-line me-1"></i>Image
                    </button>
                  </div>

                  {leftTab === "stock" && (
                    <>
                      <FieldRow label="Date">
                        <>
                          <input type="date"
                            className={`${inputCls} ${errors.trnDate ? "is-invalid" : ""}`}
                            value={trnDate}
                            onChange={(e) => {
                              setTrnDate(e.target.value);
                              if (e.target.value) setErrors((prev) => ({ ...prev, trnDate: false }));
                            }}
                            onBlur={() => {
                              if (!trnDate) setErrors((prev) => ({ ...prev, trnDate: true }));
                            }}
                          />
                          {errors.trnDate && <div className="invalid-feedback d-block">{t("Date is required")}</div>}
                        </>
                      </FieldRow>
                      <FieldRow label="Stock ID">
                        <>
                          <input type="text"
                            className={`${readOnly ? roCls : inputCls} ${errors.stockID ? "is-invalid" : ""}`}
                            placeholder="Stock ID"
                            value={stockID}
                            readOnly={readOnly}
                            onChange={(e) => {
                              const val = e.target.value;
                              setStockID(val);
                              if (val.trim()) {
                                setErrors(prev => ({ ...prev, stockID: false }));
                                if (stockIdExists) setStockIdExists(false);
                              }
                              if (lastCheckedStockRef.current.toLowerCase() !== val.trim().toLowerCase()) {
                                lastCheckedStockRef.current = "";
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                const val = (e.target.value || "").trim();
                                validateDuplicateStockId(val);
                              }
                            }}
                            onBlur={async (e) => {
                              if (readOnly) return;
                              const val = (e.target.value || "").trim();
                              if (!val) {
                                setErrors(prev => ({ ...prev, stockID: true }));
                                setStockIdExists(false);
                                lastCheckedStockRef.current = "";
                              } else {
                                validateDuplicateStockId(val);
                              }
                            }}
                          />
                          {errors.stockID && (
                            <div className="invalid-feedback d-block">
                              {stockIdExists
                                ? t("This Stock ID already exists. Please use a different Stock ID.")
                                : t("Stock ID is required")}
                            </div>
                          )}
                        </>
                      </FieldRow>
                      <FieldRow label="Jewellery Category">
                        <>
                          <select
                            className={`${selectCls} ${errors.jewCategory ? "is-invalid" : ""}`}
                            value={jewCategory}
                            onChange={(e) => {
                              setJewCategory(e.target.value);
                              if (e.target.value) setErrors((prev) => ({ ...prev, jewCategory: false }));
                            }}
                            onBlur={() => {
                              if (!jewCategory) setErrors((prev) => ({ ...prev, jewCategory: true }));
                            }}
                          >
                            <option value="">Select Jewellery Category</option>
                            <option value="Finished Jewellery">Finished Jewellery</option>
                            <option value="Semi Jewellery">Semi Jewellery</option>
                            <option value="Mounting">Mounting</option>
                            <option value="Metal">Metal</option>
                          </select>
                          {errors.jewCategory && <div className="invalid-feedback d-block">{t("Jewellery Category is required")}</div>}
                        </>
                      </FieldRow>
                      {showMountingSection && (
                        <FieldRow label="Use Mounting">
                          {/* MVC Select2 (#UseMounting): searchable dropdown; show saved name on edit */}
                          <Select
                            classNamePrefix="react-select"
                            placeholder="Select Lot No"
                            isClearable
                            isSearchable
                            options={mountingSelectOptions}
                            value={mountingSelectValue}
                            onChange={(selected) => handleUseMountingChange(selected ? selected.value : "")}
                            styles={{
                              control: (base) => ({
                                ...base,
                                minHeight: 31,
                                fontSize: 13,
                                backgroundColor: "var(--vz-secondary-bg, #fff)",
                                borderColor: "var(--vz-border-color, #ced4da)",
                                color: "var(--vz-body-color, #495057)",
                              }),
                              menu: (base) => ({
                                ...base,
                                zIndex: 20,
                                fontSize: 13,
                                backgroundColor: "var(--vz-secondary-bg, #fff)",
                                color: "var(--vz-body-color, #495057)",
                                border: "1px solid var(--vz-border-color, #dee2e6)",
                              }),
                              option: (base, state) => ({
                                ...base,
                                fontSize: 13,
                                backgroundColor: state.isFocused ? "#3b5de7" : "transparent",
                                color: state.isFocused ? "#fff" : "var(--vz-body-color, #495057)",
                              }),
                              singleValue: (base) => ({ ...base, color: "var(--vz-body-color, #495057)" }),
                              placeholder: (base) => ({ ...base, color: "var(--vz-secondary-color, #878a99)" }),
                              input: (base) => ({ ...base, margin: 0, padding: 0, color: "var(--vz-body-color, #495057)" }),
                              valueContainer: (base) => ({ ...base, padding: "0 8px" }),
                              indicatorsContainer: (base) => ({ ...base, height: 29 }),
                            }}
                          />
                        </FieldRow>
                      )}
                      <FieldRow label="Category">
                        <select className={selectCls} value={category} onChange={(e) => { setCategory(e.target.value); setSubCategory(""); }}>
                          <option value="">Select Category</option>
                          {categoryOptions.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      </FieldRow>
                      <FieldRow label="Sub Category">
                        <select className={selectCls} value={subCategory} onChange={(e) => setSubCategory(e.target.value)}>
                          <option value="">Select Sub Category</option>
                          {subCategoryOptionsForCategory.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      </FieldRow>
                      <FieldRow label="Jewellery Size">
                        <input type="text" className={inputCls} value={jewSize} onChange={(e) => setJewSize(e.target.value)} />
                      </FieldRow>
                      <FieldRow label="Certificate">
                        <select className={selectCls} value={jewCert} onChange={(e) => setJewCert(e.target.value)}>
                          <option value="">Select Certificate</option>
                          <option value="IGI">IGI</option>
                          <option value="GIA">GIA</option>
                        </select>
                      </FieldRow>
                      <FieldRow label="Certificate No">
                        <input type="text" className={inputCls} value={certNo} onChange={(e) => setCertNo(e.target.value)} />
                      </FieldRow>
                      <FieldRow label="Description">
                        <input type="text" className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} />
                      </FieldRow>
                      <FieldRow label="Pcs">
                        <input type="text" className={`${inputCls} text-end`} placeholder="Pcs"
                          value={totalPcs} onChange={(e) => setTotalPcs(e.target.value)} />
                      </FieldRow>
                    </>
                  )}

                  {leftTab === "image" && (
                    <JewStockMediaPreview
                      imagePath={imagePath}
                      videoPath={videoPath}
                      certPath={certPath}
                      imageBinary={imageBinary}
                    />
                  )}
                </CardBody>
              </Card>
            </Col>

            {/* ── COL 2 : Metal Details / Images Details ── */}
            <Col xl={4} lg={4} md={4} className="d-flex flex-column mb-3 mb-md-0">
              <Card className="flex-grow-1 mb-0">
                <CardBody>
                  <div className="d-flex justify-content-center mb-3 gap-1">
                    <button type="button" className={tabBtnClass(midTab === "metal")} onClick={() => setMidTab("metal")}>
                      <i className="ri-settings-3-line me-1"></i>Metal Details
                    </button>
                    <button
                      type="button"
                      className={tabBtnClass(midTab === "images")}
                      onClick={() => {
                        setMidTab("images");
                        if (!readOnly) {
                          const hasVideo = Boolean(String(videoPath || "").trim());
                          const hasImage = Boolean(
                            String(imagePath || "").trim() ||
                            (imageBinary && String(imageBinary).trim() && String(imageBinary).trim() !== "null")
                          );
                          if (!hasVideo) showGoogleDriveMediaWarning("video");
                          if (!hasImage) showGoogleDriveMediaWarning("image");
                        }
                      }}
                    >
                      <i className="ri-folder-image-line me-1"></i>Images Details
                    </button>
                  </div>

                  {midTab === "metal" && (
                    <>
                      <FieldRow label="Metal Type">
                        <select className={selectCls} value={metal} onChange={(e) => handleMetalChange(e.target.value)}>
                          <option value="">Select Metal Type</option>
                          {metalTypeOptions.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      </FieldRow>
                      <FieldRow label="Color">
                        <select className={selectCls} value={color} onChange={(e) => setColor(e.target.value)}>
                          <option value="">Select Color</option>
                          {colorOptions.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      </FieldRow>
                      <FieldRow label="Purity">
                        <select className={selectCls} value={metalPurity} onChange={(e) => handlePurityChange(e.target.value)}>
                          <option value="">Select Metal Purity</option>
                          {metalPurity && !purityOptions.some((o) => String(o.value) === String(metalPurity)) && (
                            <option value={metalPurity}>{metalPurity}</option>
                          )}
                          {purityOptions.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      </FieldRow>
                      <FieldRow label="Purity Ratio">
                        <input type="text" className={roCls} value={purityRatio} readOnly />
                      </FieldRow>
                      <FieldRow label="Gross Weight">
                        <input type="text" className={`${inputCls} text-end`} value={grossWeight} onChange={(e) => setGrossWeight(e.target.value)} />
                      </FieldRow>
                      <FieldRow label="Net Weight">
                        <input type="text" className={`${roCls} text-end`} value={netWeight} readOnly />
                      </FieldRow>
                      <FieldRow label="Metal Price/Gm">
                        <input type="text" className={`${inputCls} text-end`} value={metalPricePerGm} onChange={(e) => setMetalPricePerGm(e.target.value)} />
                      </FieldRow>
                      <FieldRow label="Metal Amount">
                        <input type="text" className={`${roCls} text-end`} value={metalAmount} readOnly />
                      </FieldRow>
                      <FieldRow label="Diamond">
                        <div className="d-flex gap-1">
                          <input type="text" className={`${roCls} text-end`} style={{ flex: 1 }} value={diamondAmount} readOnly />
                          <input type="text" className={`${roCls} text-end`} style={{ width: 60 }} value={diamondQty} readOnly />
                        </div>
                      </FieldRow>
                      <FieldRow label="Stone">
                        <div className="d-flex gap-1">
                          <input type="text" className={`${roCls} text-end`} style={{ flex: 1 }} value={stoneAmount} readOnly />
                          <input type="text" className={`${roCls} text-end`} style={{ width: 60 }} value={stoneQty} readOnly />
                        </div>
                      </FieldRow>
                    </>
                  )}

                  {midTab === "images" && (
                    <JewStockDrivePathFields
                      stockId={stockID}
                      imagePath={imagePath}
                      videoPath={videoPath}
                      certPath={certPath}
                      onImagePathChange={setImagePath}
                      onVideoPathChange={setVideoPath}
                      onCertPathChange={setCertPath}
                      inputCls={inputCls}
                      readOnly={readOnly}
                      FieldRow={FieldRow}
                    />
                  )}
                </CardBody>
              </Card>
            </Col>

            {/* ── COL 3 : Charges Details ── */}
            <Col xl={4} lg={4} md={4} className="d-flex flex-column">
              <Card className="flex-grow-1 mb-0">
                <CardBody>
                  <h6 className="fw-semibold text-primary mb-3">Charges Details</h6>
                  <FieldRow label="Making Type">
                    <div className="d-flex gap-1">
                      <select className={selectCls} style={{ flex: 1 }} value={makingType} onChange={(e) => setMakingType(e.target.value)}>
                        <option value="">Select Making Type</option>
                        {MAKING_TYPE_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </select>
                      <input type="number" className={`${inputCls} text-end`} style={{ width: 80 }} value={makingRate} onChange={(e) => setMakingRate(e.target.value)} />
                    </div>
                  </FieldRow>
                  <FieldRow label="Making Charges">
                    <input type="number" className={`${roCls} text-end`} value={makingCharges} readOnly />
                  </FieldRow>
                  <FieldRow label="Setting Charges">
                    <input type="number" className={`${roCls} text-end`} value={settingCharges} readOnly />
                  </FieldRow>
                  <FieldRow label="Handling Carat">
                    <div className="d-flex gap-1">
                      <input type="number" className={`${inputCls} text-end`} style={{ flex: 1 }} value={handlingCarat} onChange={(e) => setHandlingCarat(e.target.value)} />
                      <input type="number" className={`${inputCls} text-end`} style={{ width: 80 }} value={handlingCharges} onChange={(e) => setHandlingCharges(e.target.value)} />
                    </div>
                  </FieldRow>
                  <FieldRow label="Handling Amount">
                    <input type="number" className={`${roCls} text-end`} value={handlingAmount} readOnly />
                  </FieldRow>
                  <FieldRow label="Certificate Charges">
                    <input type="number" className={`${inputCls} text-end`} value={certificateCharges} onChange={(e) => setCertificateCharges(e.target.value)} />
                  </FieldRow>
                  <FieldRow label="Hallmark Charges">
                    <input type="number" className={`${inputCls} text-end`} value={hallmarkCharges} onChange={(e) => setHallmarkCharges(e.target.value)} />
                  </FieldRow>
                  <FieldRow label="Total Making Charges">
                    <input type="number" className={`${roCls} text-end`} value={totalMakingCharges} readOnly />
                  </FieldRow>
                  <FieldRow label="Cost Amount">
                    <input type="number" className={`${roCls} text-end`} value={costAmount} readOnly />
                  </FieldRow>
                  <FieldRow label="Other Charges">
                    <input type="number" className={`${readOnly || lockOtherAndAsking ? roCls : inputCls} text-end`} value={lockOtherAndAsking ? "0.00" : otherCharges}
                      readOnly={readOnly || lockOtherAndAsking}
                      onChange={(e) => handleOtherChargesChange(e.target.value)} />
                  </FieldRow>
                  <FieldRow label="Final Cost Amount">
                    <input type="number" className={`${roCls} text-end`} value={finalAmount} readOnly />
                  </FieldRow>
                  <FieldRow label="Asking Rate">
                    <input type="text" className={`${readOnly || lockOtherAndAsking ? roCls : inputCls} text-end`} value={lockOtherAndAsking ? "0.00" : askingRate}
                      readOnly={readOnly || lockOtherAndAsking}
                      onChange={(e) => { setIsManualAskingRate(true); setAskingRate(e.target.value); }} />
                  </FieldRow>
                </CardBody>
              </Card>
            </Col>
          </Row>

          {showDetailsSection && (
            <>
              {/* ── Entry Form Row ── */}
              <Row className="mb-3">
                <Col lg={12}>
                  <Card className="border shadow-none mb-0">
                    <CardBody className="p-3">
                      <h6 style={{ fontWeight: 600, color: "#5A8DEE", marginBottom: 12, fontSize: 13 }}>
                        Add Diamond / Gem Stone Detail
                      </h6>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
                        {/* Element Type */}
                        <div style={{ flex: "1 1 130px", minWidth: 130 }}>
                          <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>Element Type</label>
                          <select
                            className={selectCls}
                            value={elementType}
                            onChange={(e) => {
                              setElementType(e.target.value);
                              setLotNo("");
                              setLotSearch("");
                              setLotOptions([]);
                            }}
                          >
                            <option value="">Select Type</option>
                            <option value="Natural Diamond">Natural Diamond</option>
                            <option value="Lab Grown Diamond">Lab Grown Diamond</option>
                            <option value="Gem Stone">Gem Stone</option>
                            <option value="Mounting">Mounting</option>
                          </select>
                        </div>

                        {/* Lot No autocomplete */}
                        <div style={{ flex: "2 1 200px", minWidth: 200, position: "relative" }}>
                          <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>
                            Lot No
                          </label>
                          <input type="text" className={inputCls} placeholder="Search Lot No…"
                            value={lotSearch}
                            onChange={(e) => { setLotSearch(e.target.value); searchLots(e.target.value); }} />
                          {lotOptions.length > 0 && (
                            <div
                              className="dropdown-menu show position-absolute w-100 shadow-sm"
                              style={{ zIndex: 200, maxHeight: 160, overflowY: "auto" }}
                            >
                              {lotOptions.map((o, idx) => (
                                <div
                                  key={`${o.id}-${idx}`}
                                  className="dropdown-item"
                                  role="button"
                                  onMouseDown={() => handleLotSelect(o.id, o.text)}
                                >
                                  {o.text}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Shape */}
                        <div style={{ flex: "1 1 100px", minWidth: 100 }}>
                          <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>Shape</label>
                          <select className={selectCls} value={shape} onChange={(e) => setShape(e.target.value)}>
                            <option value="">Shape</option>
                            {shapeOptions.map((o) => (
                              <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                          </select>
                        </div>

                        {/* Size */}
                        <div style={{ flex: "1 1 100px", minWidth: 100 }}>
                          <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>Size</label>
                          <select className={selectCls} value={size} onChange={(e) => setSize(e.target.value)}>
                            <option value="">Size</option>
                            {sizeOptions.map((o) => (
                              <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                          </select>
                        </div>

                        {/* Sieve */}
                        <div style={{ flex: "1 1 100px", minWidth: 100 }}>
                          <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>Sieve</label>
                          <select className={selectCls} value={sieve} onChange={(e) => setSieve(e.target.value)}>
                            <option value="">Sieve</option>
                            {sieveOptions.map((o) => (
                              <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                          </select>
                        </div>

                        {/* Color */}
                        <div style={{ flex: "1 1 100px", minWidth: 100 }}>
                          <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>Color</label>
                          <select className={selectCls} value={stoneColor} onChange={(e) => setStoneColor(e.target.value)}>
                            <option value="">Color</option>
                            {stoneColorOptions.map((o) => (
                              <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                          </select>
                        </div>

                        {/* Clarity */}
                        <div style={{ flex: "1 1 100px", minWidth: 100 }}>
                          <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>Clarity</label>
                          <select className={selectCls} value={clarity} onChange={(e) => setClarity(e.target.value)}>
                            <option value="">Clarity</option>
                            {clarityOptions.map((o) => (
                              <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                          </select>
                        </div>

                        {/* Pcs / Carat / Price / Amount */}
                        {[
                          ["Pcs", pcs, setPcs, false],
                          ["Carat", carats, (v) => setCarats(sanitizeCaratInput(v, caratFormat)), false],
                          ["Price", rate, setRate, false],
                          ["Amount", amount, null, true],
                        ].map(([lbl, val, setter, ro]) => (
                          <div key={lbl} style={{ flex: "1 1 80px", minWidth: 80 }}>
                            <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>{lbl}</label>
                            <input type="text"
                              className={`${ro ? roCls : inputCls} text-end`}
                              placeholder={lbl} value={val} readOnly={ro}
                              onChange={ro ? undefined : (e) => setter(e.target.value)} />
                          </div>
                        ))}

                        {/* Lab — MVC: text input #JewLab */}
                        <div style={{ flex: "1 1 80px", minWidth: 80 }}>
                          <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>Lab</label>
                          <input type="text" className={inputCls} placeholder="Lab"
                            value={lab} onChange={(e) => setLab(e.target.value)} />
                        </div>

                        {/* Add button */}
                        <div style={{ alignSelf: "end", display: "flex", gap: 6 }}>
                          <button
                            onClick={addItem}
                            style={{
                              background: editingRowId ? "#28a745" : "#5A8DEE",
                              color: "#fff",
                              border: "none",
                              borderRadius: 6,
                              padding: "7px 12px",
                              fontWeight: 600,
                              cursor: "pointer",
                              fontSize: 13,
                              whiteSpace: "nowrap"
                            }}
                          >
                            <i className={editingRowId ? "ri-save-line" : "ri-add-line"}></i>{" "}
                            {editingRowId ? "Update Item" : "Add Item"}
                          </button>

                          {editingRowId && (
                            <button
                              onClick={clearEntryForm}
                              style={{
                                background: "#6c757d",
                                color: "#fff",
                                border: "none",
                                borderRadius: 6,
                                padding: "7px 12px",
                                fontWeight: 600,
                                cursor: "pointer",
                                fontSize: 13,
                                whiteSpace: "nowrap"
                              }}
                            >
                              <i className="ri-close-line"></i>{" "}
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    </CardBody>
                  </Card>
                </Col>
              </Row>

              {/* ── Diamond / Stone Details Table ── */}
              <Row>
                <Col lg={12}>
                  <Card>
                    <CardBody>
                      <h5 style={{
                        fontWeight: 600, color: "#5A8DEE", background: "#f2f4f7",
                        padding: "8px 14px", borderRadius: 6, textAlign: "center",
                        marginBottom: 12, fontSize: 13
                      }}>
                        Parcel LotNo / Solitaire LotNo / Mounting LotNo
                      </h5>
                      <div className="table-responsive">
                        <table className="table table-bordered table-sm align-middle mb-0"
                          style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                          <thead className="table-light">
                            <tr>
                              {["", "Stock ID", "Stone Type", "Shape", "Size", "Sieve",
                                "Color", "Clarity", "Pcs", "Carat", "Price", "Amount", "LAB"
                              ].map((h) => (
                                <th key={h} style={{ padding: "7px 10px" }}>{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {tableRows.length === 0 ? (
                              <tr>
                                <td colSpan={13} className="text-center text-muted py-4">
                                  No items added yet.
                                </td>
                              </tr>
                            ) : tableRows.map((row) => (
                              <tr key={row.id} style={editingRowId === row.id ? { backgroundColor: "rgba(247, 184, 75, 0.16)" } : {}}>
                                <td style={{ padding: "6px 10px", whiteSpace: "nowrap" }}>
                                  <button onClick={() => removeRow(row.id)}
                                    className="btn btn-soft-danger btn-sm py-0 px-1 me-1">
                                    <i className="ri-delete-bin-fill"></i>
                                  </button>
                                  <button onClick={() => editRow(row)}
                                    className="btn btn-soft-primary btn-sm py-0 px-1">
                                    <i className="ri-edit-line"></i>
                                  </button>
                                </td>
                                {[row.stockID, row.stoneType, row.shape, row.size, row.sieve,
                                row.color, row.clarity, row.pcs,
                                formatCarat(row.carats, caratFormat), formatPrice(row.rate),
                                formatAmount(row.amount), row.lab
                                ].map((v, i) => (
                                  <td key={i} style={{ padding: "6px 10px" }}>{v !== undefined && v !== "" ? v : "—"}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                          {tableRows.length > 0 && (
                            <tfoot className="table-light fw-bold">
                              <tr>
                                <td colSpan={8} style={{ padding: "6px 10px" }}></td>
                                <td style={{ padding: "6px 10px" }}>
                                  {tableRows.reduce((s, r) => s + (parseFloat(r.pcs) || 0), 0)}
                                </td>
                                <td style={{ padding: "6px 10px" }}>
                                  {formatCarat(tableRows.reduce((s, r) => s + (parseFloat(r.carats) || 0), 0), caratFormat)}
                                </td>
                                <td style={{ padding: "6px 10px" }}></td>
                                <td style={{ padding: "6px 10px" }}>
                                  {tableRows.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0).toFixed(2)}
                                </td>
                                <td></td>
                              </tr>
                            </tfoot>
                          )}
                        </table>
                      </div>
                      {tableRows.length > 0 && (
                        <div style={{ fontSize: 12, color: "#6c757d", marginTop: 8 }}>
                          Showing 1 to {tableRows.length} of {tableRows.length} {tableRows.length === 1 ? "entry" : "entries"}
                        </div>
                      )}
                    </CardBody>
                  </Card>
                </Col>
              </Row>
            </>
          )}
          </fieldset>
        </Container>
      </div>
      <DeleteModal
        show={deleteModal}
        onDeleteClick={handleDelete}
        onCloseClick={() => setDeleteModal(false)}
      />
    </React.Fragment>
  );
}

