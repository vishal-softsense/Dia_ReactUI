import { useEffect, useState } from "react";
import {
  getCachedReportCompany,
  getCompanyCurrencySymbols,
  REPORT_COMPANY_SETTINGS_EVENT
} from "../../helpers/reportCompanyDefaults";

/**
 * Dynamically loads and subscribes to the active company's master and stock
 * currency symbols (resolved from Currency Master / company settings) without
 * hardcoded currency fallbacks.
 */
const useCompanyCurrencySymbols = () => {
  const [symbols, setSymbols] = useState(() => {
    const cached = getCachedReportCompany();
    return {
      masterSymbol: cached.masterSymbol || "",
      stockSymbol: cached.stockSymbol || ""
    };
  });

  useEffect(() => {
    let active = true;

    const updateIfChanged = (nextMaster, nextStock) => {
      if (!active) return;
      const m = nextMaster || "";
      const s = nextStock || "";
      setSymbols((prev) =>
        prev.masterSymbol === m && prev.stockSymbol === s
          ? prev
          : { masterSymbol: m, stockSymbol: s }
      );
    };

    const load = async () => {
      const cached = getCachedReportCompany();
      const hasCached = Boolean(cached.masterSymbol || cached.stockSymbol);
      const resolved = await getCompanyCurrencySymbols({ forceRefresh: !hasCached });
      updateIfChanged(resolved.masterSymbol, resolved.stockSymbol);
    };

    const handleRefresh = () => {
      const cached = getCachedReportCompany();
      setSymbols((prev) => {
        const m = cached.masterSymbol || prev.masterSymbol || "";
        const s = cached.stockSymbol || prev.stockSymbol || "";
        return prev.masterSymbol === m && prev.stockSymbol === s
          ? prev
          : { masterSymbol: m, stockSymbol: s };
      });
    };

    load();
    window.addEventListener(REPORT_COMPANY_SETTINGS_EVENT, handleRefresh);
    return () => {
      active = false;
      window.removeEventListener(REPORT_COMPANY_SETTINGS_EVENT, handleRefresh);
    };
  }, []);

  return symbols;
};

export default useCompanyCurrencySymbols;

