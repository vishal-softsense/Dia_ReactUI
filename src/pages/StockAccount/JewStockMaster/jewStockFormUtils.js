/** Shared helpers — parity with MVC JewDesign.js */
import { formatCarat as formatCaratBySetting, getCachedCaratFormat } from "../../../helpers/caratFormatDefaults";

/** MVC AddStockMaster.cshtml #Making-Type — fixed options, not SettingMaster. */
export const MAKING_TYPE_OPTIONS = [
  { value: "Per Gm", label: "Per Gm" },
  { value: "Per Pcs", label: "Per Pcs" },
  { value: "Lumsum", label: "Lumsum" },
  { value: "Wastage", label: "Wastage" },
  { value: "Per%", label: "Per%" },
];

export const JEW_CATEGORY_OPTIONS = [
  "Finished Jewellery",
  "Semi Jewellery",
  "Mounting",
  "Metal",
];

export const ELEMENT_TYPE_OPTIONS = [
  "Natural Diamond",
  "Lab Grown Diamond",
  "Gem Stone",
  "Mounting",
];

/** Case-insensitive match for Jewellery Category (handles UPPERCASE/lowercase from Excel imports). */
export function normalizeJewCategory(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const match = JEW_CATEGORY_OPTIONS.find((opt) => opt.toLowerCase() === raw.toLowerCase());
  return match || raw;
}

/** Case-insensitive match for Diamond / Stone Element Type. */
export function normalizeElementType(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const match = ELEMENT_TYPE_OPTIONS.find((opt) => opt.toLowerCase() === raw.toLowerCase());
  return match || raw;
}

export function isDiamondStoneType(type) {
  const t = (type || "").toLowerCase();
  return t === "natural diamond" || t === "lab grown diamond";
}

export function isGemStoneType(type) {
  const t = (type || "").toLowerCase();
  return t === "gem stone" || t === "pearl";
}

export function floorPurityRatio(ratio) {
  const n = parseFloat(ratio);
  if (Number.isNaN(n)) return "";
  return (Math.floor(n * 1000) / 1000).toFixed(3);
}

/** Stored values vary (Lumsum, Lumpsum, Lump Sum). The dropdown value is Lumsum. */
export function normalizeMakingType(makingType) {
  const raw = String(makingType || "").trim();
  if (!raw) return "";
  const compact = raw.replace(/[\s._-]/g, "").toLowerCase();
  if (compact === "lumsum" || compact === "lumpsum") return "Lumsum";
  const match = MAKING_TYPE_OPTIONS.find((o) => o.value.toLowerCase() === raw.toLowerCase());
  return match ? match.value : raw;
}

export function isLumpsumMaking(makingType) {
  return normalizeMakingType(makingType) === "Lumsum";
}

/** Mounting and Metal do not take Other Charges or Asking Rate. */
export function skipsOtherAndAsking(jewCategory) {
  const category = String(jewCategory || "").trim().toLowerCase();
  return category === "mounting" || category === "metal";
}

/** Charges to show for a loaded row. Lumpsum always equals the making rate. */
export function makingChargesForLoaded(makingType, makingRate, grossWeight) {
  const type = normalizeMakingType(makingType);
  const charges = computeMakingCharges(type, makingRate, grossWeight);
  return { type, charges: charges.toFixed(2) };
}

/** MVC JewDesign.js #making-rate input: Lumsum = rate, else rate × grossWeight. */
export function computeMakingCharges(makingType, makingRate, grossWeight) {
  const r = parseFloat(makingRate) || 0;
  const gw = parseFloat(grossWeight) || 0;
  if (!r) return 0;
  if (isLumpsumMaking(makingType)) return r;
  return r * gw;
}

export function roundMoney(value) {
  return Math.round((parseFloat(value) || 0) * 100) / 100;
}

/** Manual extra = loaded/typed Other Charges minus the automatic % amount. */
export function resolveOtherChargesExtra(loadedOther, autoOther) {
  const loaded = parseFloat(loadedOther);
  if (Number.isNaN(loaded)) return 0;
  return roundMoney(loaded - (parseFloat(autoOther) || 0));
}

/** MVC updateTotalMakingCharges() — auto % plus any user extra amount. */
export function computeChargeTotals({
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
  currentAskingRate,
  otherChargesExtra = 0,
  skipOtherAndAsking = false,
}) {
  const metal = parseFloat(metalAmount) || 0;
  const making = parseFloat(originalMakingCharges) || 0;
  const handling = parseFloat(handlingAmount) || 0;
  const certificate = parseFloat(certificateCharges) || 0;
  const hallmark = parseFloat(hallmarkCharges) || 0;
  const setting = parseFloat(settingCharges) || 0;
  const diamond = parseFloat(diamondAmount) || 0;
  const stone = parseFloat(stoneAmount) || 0;
  const otherPct = parseFloat(otherPer) || 0;
  const askingPct = parseFloat(askingPer) || 0;
  const extra = parseFloat(otherChargesExtra) || 0;

  const baseFinalAmount =
    metal + making + handling + certificate + hallmark + diamond + stone + setting;

  let totalMaking = 0;
  if (making > 0) {
    totalMaking = making + handling + certificate + hallmark + setting;
  }

  if (skipOtherAndAsking) {
    return {
      costAmount: baseFinalAmount.toFixed(2),
      autoOtherCharges: "0.00",
      otherCharges: "0.00",
      totalMakingCharges: totalMaking.toFixed(2),
      finalAmount: roundMoney(baseFinalAmount).toFixed(2),
      askingRate: "0.00",
    };
  }

  const autoOther = roundMoney(baseFinalAmount * otherPct);
  const other = roundMoney(autoOther + extra);

  const finalCostAmount = roundMoney(baseFinalAmount + other);
  const autoAsking =
    finalCostAmount + roundMoney(finalCostAmount * askingPct);

  return {
    costAmount: baseFinalAmount.toFixed(2),
    autoOtherCharges: autoOther.toFixed(2),
    otherCharges: other.toFixed(2),
    totalMakingCharges: totalMaking.toFixed(2),
    finalAmount: finalCostAmount.toFixed(2),
    askingRate: isManualAskingRate
      ? String(currentAskingRate ?? "")
      : autoAsking.toFixed(2),
  };
}

export function summarizeTableRows(rows) {
  let diaAmt = 0;
  let diaQty = 0;
  let stnAmt = 0;
  let stnQty = 0;

  (rows || []).forEach((row) => {
    const amt = parseFloat(row.amount) || 0;
    const pc = parseInt(row.pcs, 10) || 0;
    if (isDiamondStoneType(row.stoneType)) {
      diaAmt += amt;
      diaQty += pc;
    } else if (isGemStoneType(row.stoneType)) {
      stnAmt += amt;
      stnQty += pc;
    }
  });

  return {
    diamondAmount: diaAmt.toFixed(2),
    diamondQty: String(diaQty),
    stoneAmount: stnAmt.toFixed(2),
    stoneQty: String(stnQty),
  };
}

/** Display/store formats — Carat driven by SettingMaster CaratFormatNew, Price/Amount 2dp (MVC parity). */
export function formatCarat(value, format) {
  return formatCaratBySetting(value, format ?? getCachedCaratFormat());
}

export function formatPrice(value) {
  const n = parseFloat(value);
  return Number.isNaN(n) ? "0.00" : n.toFixed(2);
}

export function formatAmount(value) {
  const n = parseFloat(value);
  return Number.isNaN(n) ? "0.00" : n.toFixed(2);
}

export function mapDiamondListToRows(diamondList, idOffset = 0) {
  return (Array.isArray(diamondList) ? diamondList : []).map((item, idx) => ({
    id: idOffset + idx + 1,
    stockID: item.stockID || item.StockID || item.lotNo || item.LotNo || "",
    stoneType: item.type || item.Type || item.category || item.Category || "Natural Diamond",
    shape: item.shape || item.Shape || "",
    size: item.size || item.Size || "",
    sieve: item.sieve || item.Sieve || "",
    color: item.color || item.Color || "",
    clarity: item.clarity || item.Clarity || "",
    pcs: item.pcs || item.Pcs || 0,
    carats: formatCarat(item.carat || item.Carat || item.issueCarats || item.IssueCarats || 0),
    rate: formatPrice(item.price || item.Price || item.rate || item.Rate || 0),
    amount: formatAmount(item.amount || item.Amount || 0),
    lab: item.lab || item.Lab || item.cert || item.Cert || "",
  }));
}
