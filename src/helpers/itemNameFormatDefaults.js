import { filterSettingData, getSettingData } from "./fakebackend_helper";

export const ITEM_NAME_SETTING_NAME = "ItemNameDefination";
export const ITEM_NAME_SETTING_GROUP = "DEFAULT STOCK SETTING";
export const ITEM_NAME_FORMAT_CACHE_KEY = "itemNameFormat";
export const ITEM_NAME_FORMAT_EVENT = "itemNameFormatChanged";

export const ITEM_NAME_TOKENS = [
    { token: "{ItemName}", label: "Item Name", description: "Base Item Name / Description" },
    { token: "{LotNo}", label: "Stock ID / Lot No", description: "LotNo or Stock_ID" },
    { token: "{Size}", label: "Size", description: "Size / JewSize" },
    { token: "{Shape}", label: "Shape", description: "Shape ID" },
    { token: "{Color}", label: "Color", description: "Color ID" },
    { token: "{Clarity}", label: "Clarity", description: "Clarity ID" },
    { token: "{Sieve}", label: "Sieve", description: "Sieve ID" },
    { token: "{Lab}", label: "Lab / Cert", description: "Cert ID" },
    { token: "{CertNo}", label: "Certificate No", description: "Certificate Number" }
];

export const ITEM_NAME_PRESETS = [
    {
        label: "Default (As-Is)",
        value: "",
        description: "Keep existing standard ItemName without extra fields"
    },
    {
        label: "ItemName + Stock ID + Size",
        value: "{ItemName} {LotNo} {Size}",
        description: "ItemName followed by Stock ID and Size"
    },
    {
        label: "ItemName - Stock ID (Size)",
        value: "{ItemName} - {LotNo} ({Size})",
        description: "ItemName with hyphenated Stock ID and Size in parentheses"
    },
    {
        label: "Stock ID - ItemName (Size)",
        value: "{LotNo} - {ItemName} ({Size})",
        description: "Stock ID first, followed by ItemName and Size"
    },
    {
        label: "ItemName (Size)",
        value: "{ItemName} ({Size})",
        description: "ItemName with Size in parentheses"
    }
];

export const isItemNameFormatSettingName = (name) => {
    const normalized = String(name || "").trim().toLowerCase();
    return normalized === "itemnamedefination" || normalized === "itemnamedefinition";
};

export const normalizeItemNameFormat = (value) => {
    if (value === null || value === undefined) return "";
    const trimmed = String(value).trim();
    if (!trimmed || trimmed.toUpperCase() === "DEFAULT") return "";
    return trimmed;
};

export const isCustomItemNameFormat = (template) => {
    return normalizeItemNameFormat(template).length > 0;
};

const safeDispatchEvent = (value) => {
    try {
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent(ITEM_NAME_FORMAT_EVENT, { detail: value }));
        }
    } catch {
        // Ignore event dispatch failures
    }
};

export const getCachedItemNameFormat = () => {
    try {
        if (typeof window === "undefined" || !window.localStorage) return "";
        return normalizeItemNameFormat(window.localStorage.getItem(ITEM_NAME_FORMAT_CACHE_KEY));
    } catch {
        return "";
    }
};

export const setCachedItemNameFormat = (value, { dispatchEvent = true } = {}) => {
    const normalized = normalizeItemNameFormat(value);
    try {
        if (typeof window !== "undefined" && window.localStorage) {
            window.localStorage.setItem(ITEM_NAME_FORMAT_CACHE_KEY, normalized);
        }
    } catch {
        // Ignore storage errors
    }
    if (dispatchEvent) {
        safeDispatchEvent(normalized);
    }
    return normalized;
};

export const clearCachedItemNameFormat = ({ dispatchEvent = true } = {}) => {
    try {
        if (typeof window !== "undefined" && window.localStorage) {
            window.localStorage.removeItem(ITEM_NAME_FORMAT_CACHE_KEY);
        }
    } catch {
        // Ignore storage errors
    }
    if (dispatchEvent) {
        safeDispatchEvent("");
    }
};

const extractRowsFromResponse = (res) => {
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.data)) return res.data;
    if (Array.isArray(res?.Data)) return res.Data;
    return [];
};

const findItemNameFormatRow = (rows) => {
    if (!Array.isArray(rows)) return null;
    return rows.find((row) => {
        const name = row?.name || row?.Name;
        if (!isItemNameFormatSettingName(name)) return false;
        const active = row?.active !== undefined ? row.active : row?.Active;
        return active === undefined || active === null || active === true || active === 1 || String(active).toLowerCase() === "true";
    }) || null;
};

let inFlightFetch = null;

export const refreshItemNameFormatSetting = async ({ dispatchEvent = true } = {}) => {
    if (inFlightFetch) return inFlightFetch;

    inFlightFetch = (async () => {
        try {
            let res = await filterSettingData(ITEM_NAME_SETTING_GROUP);
            let rows = extractRowsFromResponse(res);
            let match = findItemNameFormatRow(rows);

            if (!match) {
                res = await getSettingData();
                rows = extractRowsFromResponse(res);
                match = findItemNameFormatRow(rows);
            }

            if (match) {
                const rawVal = match?.value !== undefined ? match.value : match?.Value;
                return setCachedItemNameFormat(rawVal ?? "", { dispatchEvent });
            }
        } catch {
            // Preserve existing cache on network failure
        } finally {
            inFlightFetch = null;
        }
        return getCachedItemNameFormat();
    })();

    return inFlightFetch;
};

export const getItemNameFormatSetting = async () => {
    try {
        if (typeof window !== "undefined" && window.localStorage) {
            const cached = window.localStorage.getItem(ITEM_NAME_FORMAT_CACHE_KEY);
            if (cached !== null) {
                return normalizeItemNameFormat(cached);
            }
        }
    } catch {
        // Fallback to fetch
    }
    return refreshItemNameFormatSetting({ dispatchEvent: true });
};

const pickField = (fields, keys) => {
    if (!fields) return "";
    for (const key of keys) {
        const val = fields[key];
        if (val !== null && val !== undefined && String(val).trim() !== "") {
            return String(val).trim();
        }
    }
    return "";
};

const escapeRegExp = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const formatDynamicItemName = (baseItemName, fields = {}, templateOverride) => {
    const cleanBase = String(baseItemName ?? "").trim();
    const rawTemplate = templateOverride !== undefined ? templateOverride : getCachedItemNameFormat();
    const template = normalizeItemNameFormat(rawTemplate);

    if (!template) return cleanBase;

    const lotNo = pickField(fields, ["lotNo", "LotNo", "stockId", "StockId", "stock_id", "Stock_ID", "stockNo", "StockNo"]);
    const size = pickField(fields, ["size", "Size", "sizeId", "SizeId", "jewSize", "JewSize"]);
    const shape = pickField(fields, ["shape", "Shape", "shapeId", "ShapeId"]);
    const color = pickField(fields, ["color", "Color", "colorId", "ColorId"]);
    const clarity = pickField(fields, ["clarity", "Clarity", "clarityId", "ClarityId"]);
    const sieve = pickField(fields, ["sieve", "Sieve", "sieveId", "SieveId"]);
    const lab = pickField(fields, ["lab", "Lab", "cert", "Cert", "certId", "CertId", "jewelleryCertificate", "JewelleryCertificate"]);
    const certNo = pickField(fields, ["certNo", "CertNo", "certificateNo", "CertificateNo", "jewelleryCerNo", "JewelleryCerNo"]);

    const tokenMap = [
        ["{ItemName}", cleanBase],
        ["{LotNo}", lotNo],
        ["{StockId}", lotNo],
        ["{StockNo}", lotNo],
        ["{Size}", size],
        ["{SizeId}", size],
        ["{Shape}", shape],
        ["{ShapeId}", shape],
        ["{Color}", color],
        ["{ColorId}", color],
        ["{Clarity}", clarity],
        ["{ClarityId}", clarity],
        ["{Sieve}", sieve],
        ["{SieveId}", sieve],
        ["{Lab}", lab],
        ["{Cert}", lab],
        ["{CertId}", lab],
        ["{CertNo}", certNo],
        ["{CertificateNo}", certNo]
    ];

    let result = template;
    for (const [token, replacement] of tokenMap) {
        result = result.replace(new RegExp(escapeRegExp(token), "gi"), () => replacement);
    }

    // Clean empty brackets/parens and stray separators resulting from blank optional fields
    result = result.replace(/\(\s*[-/,|:\s]*\)/g, "");
    result = result.replace(/\[\s*[-/,|:\s]*\]/g, "");
    result = result.replace(/\(\s*[-/,|:]+\s*/g, "(");
    result = result.replace(/\s*[-/,|:]+\s*\)/g, ")");
    result = result.replace(/\s{2,}/g, " ");
    result = result.replace(/(?:\s+[-/|]+\s+){2,}/g, " - ");
    result = result.trim();
    result = result.replace(/^[-/,|:]+\s*/, "");
    result = result.replace(/\s*[-/,|:]+$/, "").trim();

    return result || cleanBase;
};
