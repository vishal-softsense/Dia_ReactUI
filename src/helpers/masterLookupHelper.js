const keepAlnumLower = (value) =>
    String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

const tokenizeMasterWords = (value) =>
    (String(value ?? "").toLowerCase().match(/[a-z0-9]+/g) || [])
        .map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w));

const findUniqueMasterMatch = (list, predicate) => {
    let matchedId = null;
    for (const item of list) {
        const id = item?.id ?? item?.ID ?? "";
        const name = item?.textName ?? item?.name ?? item?.Name ?? "";
        if (!id) continue;
        if (!predicate(String(id), String(name))) continue;

        if (matchedId === null) {
            matchedId = id;
        } else if (String(matchedId).toLowerCase() !== String(id).toLowerCase()) {
            return null;
        }
    }
    return matchedId;
};

/**
 * Resolves a raw/legacy master value against dynamically loaded DB master options.
 * Enables safe classification matching (Category/ProductType) for shorthand imports
 * such as "LAB GROWN" -> "Lab Grown Diamond" or "NATURAL" -> "Natural Diamond".
 */
export const resolveMasterValue = (raw, list, allowClassificationFuzzy = false) => {
    const trimmed = String(raw ?? "").trim();
    const target = trimmed.toLowerCase();
    if (!target || !Array.isArray(list) || list.length === 0) return raw;

    const exact = list.find((x) => String(x?.id ?? x?.ID ?? "").trim() === trimmed);
    if (exact) return exact.id ?? exact.ID ?? raw;

    const ci = list.find((x) => {
        const id = String(x?.id ?? x?.ID ?? "").trim().toLowerCase();
        const name = String(x?.textName ?? x?.name ?? x?.Name ?? "").trim().toLowerCase();
        return id === target || (name && name === target);
    });
    if (ci) return ci.id ?? ci.ID ?? raw;

    if (!allowClassificationFuzzy) return raw;

    const rawAlnum = keepAlnumLower(trimmed);
    if (!rawAlnum) return raw;

    const alnumMatch = findUniqueMasterMatch(
        list,
        (id, name) => keepAlnumLower(id) === rawAlnum || (name && keepAlnumLower(name) === rawAlnum)
    );
    if (alnumMatch !== null) return alnumMatch;

    const rawTokens = tokenizeMasterWords(trimmed);
    if (rawTokens.length > 0) {
        const subsetMatch = findUniqueMasterMatch(list, (id, name) => {
            const idTokens = tokenizeMasterWords(id);
            const nameTokens = tokenizeMasterWords(name);
            return (
                (idTokens.length > 0 && rawTokens.every((rt) => idTokens.includes(rt))) ||
                (nameTokens.length > 0 && rawTokens.every((rt) => nameTokens.includes(rt)))
            );
        });
        if (subsetMatch !== null) return subsetMatch;

        const supersetMatch = findUniqueMasterMatch(list, (id, name) => {
            const idTokens = tokenizeMasterWords(id);
            const nameTokens = tokenizeMasterWords(name);
            return (
                (idTokens.length > 0 && idTokens.every((ct) => rawTokens.includes(ct))) ||
                (nameTokens.length > 0 && nameTokens.every((ct) => rawTokens.includes(ct)))
            );
        });
        if (supersetMatch !== null) return supersetMatch;
    }

    if (rawAlnum.length >= 2) {
        const acronymMatch = findUniqueMasterMatch(list, (id, name) => {
            const idTokens = tokenizeMasterWords(id);
            const nameTokens = tokenizeMasterWords(name);
            return (
                (idTokens.length >= 2 && idTokens.map((t) => t[0]).join("") === rawAlnum) ||
                (nameTokens.length >= 2 && nameTokens.map((t) => t[0]).join("") === rawAlnum)
            );
        });
        if (acronymMatch !== null) return acronymMatch;
    }

    return raw;
};

const getMasterItemLabel = (item) =>
    String(item?.name ?? item?.Name ?? item?.textName ?? item?.text ?? item?.id ?? item?.ID ?? "").trim();

/**
 * Resolves a raw location/text master value to the canonical master Name casing when present,
 * preserving legacy/unlisted values cleanly.
 */
export const resolveMasterNameValue = (raw, list) => {
    const trimmed = String(raw ?? "").trim();
    if (!trimmed || !Array.isArray(list) || list.length === 0) return trimmed || raw || "";

    const target = trimmed.toLowerCase();
    const match = list.find((item) => {
        const label = getMasterItemLabel(item).toLowerCase();
        const id = String(item?.id ?? item?.ID ?? "").trim().toLowerCase();
        return (label && label === target) || (id && id === target);
    });

    if (match) {
        return getMasterItemLabel(match) || trimmed;
    }
    return trimmed;
};

/**
 * Builds deduplicated `{ value, label }` options keyed by master name, appending the current value
 * if an edited legacy record holds a value not present in the master list.
 */
export const getNameDropdownOptions = (list, currentValue = "") => {
    const options = [];
    const seen = new Set();

    (list || []).forEach((item) => {
        const label = getMasterItemLabel(item);
        if (!label) return;
        const key = label.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        options.push({ value: label, label });
    });

    const trimmedCurrent = String(currentValue ?? "").trim();
    if (trimmedCurrent && !seen.has(trimmedCurrent.toLowerCase())) {
        options.push({ value: trimmedCurrent, label: trimmedCurrent });
    }

    return options;
};
