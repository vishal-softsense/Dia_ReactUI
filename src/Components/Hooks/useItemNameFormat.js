import { useCallback, useEffect, useState } from "react";
import {
    ITEM_NAME_FORMAT_CACHE_KEY,
    ITEM_NAME_FORMAT_EVENT,
    formatDynamicItemName,
    getCachedItemNameFormat,
    getItemNameFormatSetting,
    isCustomItemNameFormat,
    refreshItemNameFormatSetting
} from "../../helpers/itemNameFormatDefaults";

export function useItemNameFormat() {
    const [itemNameFormat, setItemNameFormat] = useState(() => getCachedItemNameFormat());

    useEffect(() => {
        let mounted = true;
        getItemNameFormatSetting()
            .then((fmt) => {
                if (mounted) {
                    setItemNameFormat(fmt);
                }
            })
            .catch(() => {
                // Keep cached format
            });

        const handleFormatChanged = (event) => {
            const nextFmt = event?.detail !== undefined ? String(event.detail || "") : getCachedItemNameFormat();
            setItemNameFormat(nextFmt);
        };

        const handleStorage = (event) => {
            if (!event?.key || event.key === ITEM_NAME_FORMAT_CACHE_KEY) {
                setItemNameFormat(getCachedItemNameFormat());
            }
        };

        window.addEventListener(ITEM_NAME_FORMAT_EVENT, handleFormatChanged);
        window.addEventListener("storage", handleStorage);
        return () => {
            mounted = false;
            window.removeEventListener(ITEM_NAME_FORMAT_EVENT, handleFormatChanged);
            window.removeEventListener("storage", handleStorage);
        };
    }, []);

    const formatName = useCallback(
        (baseItemName, fields = {}, overrideTemplate) =>
            formatDynamicItemName(baseItemName, fields, overrideTemplate !== undefined ? overrideTemplate : itemNameFormat),
        [itemNameFormat]
    );

    const refreshFormat = useCallback(async () => {
        const nextFmt = await refreshItemNameFormatSetting({ dispatchEvent: true });
        setItemNameFormat(nextFmt);
        return nextFmt;
    }, []);

    return {
        itemNameFormat,
        isCustomFormat: isCustomItemNameFormat(itemNameFormat),
        formatItemName: formatName,
        refreshItemNameFormat: refreshFormat
    };
}

export default useItemNameFormat;
