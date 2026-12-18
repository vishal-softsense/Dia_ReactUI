import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownToggle
} from "reactstrap";
import {
  REPORT_COMPANY_SETTINGS_EVENT,
  getCachedReportCompany,
  getReportCompanySettings
} from "../../helpers/reportCompanyDefaults";
import { getRegisteredFormatNames } from "../../printFormats/registry";

const COMPANY_FORMAT_FIELD = {
  mixSale: "mixSalePrintFormat",
  mixMemo: "mixMemoPrintFormat",
  solitaireSale: "salePrintFormat",
  solitaireMemo: "memoPrintFormat",
  parcelSale: "parcelSalePrintFormat",
  parcelMemo: "parcelMemoPrintFormat"
};

const SYSTEM_DEFAULT_FORMAT = {
  mixSale: "Mix Sale Invoice General Format",
  mixMemo: "MixMemoUSA",
  solitaireSale: "Solitaire Sale Invoice USA_Format1",
  solitaireMemo: "Solitaire Memo India_Single Format",
  parcelSale: "Parcel Sale InvoiceUSA_Format",
  parcelMemo: "Parcel Memo USA_UpAndDownDual Format"
};

/**
 * Direct Print dropdown button for transaction Edit pages (no modal popup).
 * Shows at most 2 options:
 *   1) The active format configured in Print Format Settings (Master)
 *   2) The system default format labeled with "(Default)"
 * (De-duplicated to 1 item if Master is already set to the system default.)
 */
const PrintFormatDropdownButton = ({
  moduleKey,
  onSelectFormat,
  beforeOpen,
  label = "Print",
  color = "primary",
  outline = false,
  size = "sm",
  className = ""
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [masterFormat, setMasterFormat] = useState(() => {
    const field = COMPANY_FORMAT_FIELD[moduleKey];
    const cached = getCachedReportCompany();
    return (field && cached?.[field]) || "";
  });

  const registeredFormats = useMemo(
    () => getRegisteredFormatNames(moduleKey) || [],
    [moduleKey]
  );

  const syncMasterFormat = useCallback(
    (company) => {
      const field = COMPANY_FORMAT_FIELD[moduleKey];
      const raw = String((field && company?.[field]) || "").trim();
      if (!raw) {
        setMasterFormat("");
        return;
      }
      const canonical =
        registeredFormats.find((f) => f.toLowerCase() === raw.toLowerCase()) || raw;
      setMasterFormat(canonical);
    },
    [moduleKey, registeredFormats]
  );

  useEffect(() => {
    let active = true;
    getReportCompanySettings()
      .then((company) => {
        if (active) syncMasterFormat(company);
      })
      .catch(() => {});

    const onUpdated = (ev) => {
      if (active) syncMasterFormat(ev?.detail || getCachedReportCompany());
    };
    window.addEventListener(REPORT_COMPANY_SETTINGS_EVENT, onUpdated);
    return () => {
      active = false;
      window.removeEventListener(REPORT_COMPANY_SETTINGS_EVENT, onUpdated);
    };
  }, [syncMasterFormat]);

  const handleToggle = () => {
    if (!open) {
      if (typeof beforeOpen === "function" && beforeOpen() === false) {
        return;
      }
      // Refresh latest Master setting silently when opening dropdown
      getReportCompanySettings({ forceRefresh: true })
        .then((company) => syncMasterFormat(company))
        .catch(() => {});
    }
    setOpen((prev) => !prev);
  };

  const options = useMemo(() => {
    const systemDefault = SYSTEM_DEFAULT_FORMAT[moduleKey] || registeredFormats[0] || "";
    const activeMaster = String(masterFormat || "").trim();
    const list = [];

    if (
      activeMaster &&
      activeMaster.toLowerCase() !== systemDefault.toLowerCase()
    ) {
      list.push({
        value: activeMaster,
        label: activeMaster
      });
    }

    if (systemDefault) {
      list.push({
        value: systemDefault,
        label: `${systemDefault} (${t("Default")})`
      });
    }

    return list;
  }, [masterFormat, moduleKey, registeredFormats, t]);

  return (
    <Dropdown
      isOpen={open}
      toggle={handleToggle}
      className={className ? `d-inline-block ${className}` : "d-inline-block"}
    >
      <DropdownToggle
        color={color}
        outline={outline}
        size={size}
        caret
        className="w-100 text-nowrap"
      >
        <i className="ri-printer-line me-1 align-middle" />
        {label}
      </DropdownToggle>
      <DropdownMenu end>
        {options.map((opt) => (
          <DropdownItem
            key={opt.value}
            onClick={() => onSelectFormat?.(opt.value)}
          >
            <i className="ri-file-text-line me-2 text-muted align-middle" />
            {opt.label}
          </DropdownItem>
        ))}
      </DropdownMenu>
    </Dropdown>
  );
};

export default PrintFormatDropdownButton;

