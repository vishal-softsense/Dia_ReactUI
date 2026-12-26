import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  Col,
  Container,
  Label,
  Modal,
  ModalBody,
  ModalHeader,
  Row,
  Spinner,
} from "reactstrap";
import Select from "react-select";
import { toast, ToastContainer } from "react-toastify";

import BreadCrumb from "../../../Components/Common/BreadCrumb";
import { renderCompanyFooter } from "../../../helpers/companyFooterLink";
import { exportToExcel } from "../../../helpers/excel_helper";
import {
  getJewDesignReport,
  getJewDesignReportDropdowns,
  getJewPurity,
} from "../../../helpers/fakebackend_helper";
import {
  getReportCompanySettings,
  resolveCompanyLogoUrl,
} from "../../../helpers/reportCompanyDefaults";
import { resolveJewMediaUrl } from "../../StockAccount/JewStockMaster/JewStockMediaPreview";

const getField = (obj, ...keys) => {
  if (!obj || typeof obj !== "object") return undefined;
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null) return obj[key];
  }
  const entries = Object.entries(obj);
  for (const key of keys) {
    const found = entries.find(([k]) => k.toLowerCase() === String(key).toLowerCase());
    if (found && found[1] !== undefined && found[1] !== null) return found[1];
  }
  return undefined;
};

const toNum = (val) => {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
};

const fmt = (val, decimals = 2) => toNum(val).toFixed(decimals);

const selectStyles = {
  control: (base) => ({
    ...base,
    minHeight: "34px",
    fontSize: "13px",
    borderColor: "#ced4da",
  }),
  valueContainer: (base) => ({ ...base, padding: "0 8px" }),
  indicatorsContainer: (base) => ({ ...base, height: "32px" }),
  menuPortal: (base) => ({ ...base, zIndex: 9999 }),
};

const toOptions = (arr, ...fieldNames) => {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  arr.forEach((item) => {
    const raw =
      typeof item === "string"
        ? item
        : getField(item, ...fieldNames);
    const val = raw != null ? String(raw).trim() : "";
    if (val && !seen.has(val.toLowerCase())) {
      seen.add(val.toLowerCase());
      out.push({ value: val, label: val });
    }
  });
  return out;
};

const JewelleryDesignReport = () => {
  const { t } = useTranslation();

  const [designOptions, setDesignOptions] = useState([]);
  const [subCategoryOptions, setSubCategoryOptions] = useState([]);
  const [metalOptions, setMetalOptions] = useState([]);
  const [purityOptions, setPurityOptions] = useState([]);
  const [colorOptions, setColorOptions] = useState([]);

  const [selectedDesign, setSelectedDesign] = useState(null);
  const [selectedSubCategory, setSelectedSubCategory] = useState(null);
  const [selectedMetal, setSelectedMetal] = useState(null);
  const [selectedPurity, setSelectedPurity] = useState(null);
  const [selectedColor, setSelectedColor] = useState(null);

  const [loadingDropdowns, setLoadingDropdowns] = useState(false);
  const [loadingPurity, setLoadingPurity] = useState(false);
  const [loadingReport, setLoadingReport] = useState(false);
  const [showFilters, setShowFilters] = useState(true);
  const [hasSearched, setHasSearched] = useState(false);
  const [reportRows, setReportRows] = useState([]);

  const [companyInfo, setCompanyInfo] = useState({
    companyName: "",
    address1: "",
    address2: "",
    address3: "",
    phone: "",
    email: "",
    logo: "",
  });

  const [previewImage, setPreviewImage] = useState(null);

  useEffect(() => {
    document.title = "Jewellery Design Report";

    const loadInit = async () => {
      setLoadingDropdowns(true);
      try {
        const [ddRes, setRes] = await Promise.allSettled([
          getJewDesignReportDropdowns(),
          getReportCompanySettings({ forceRefresh: false }),
        ]);

        if (ddRes.status === "fulfilled") {
          const res = ddRes.value;
          const success = res?.success ?? res?.Success;
          const data = res?.data ?? res?.Data ?? {};
          if (success) {
            const designs = getField(data, "designs", "Designs") || [];
            const dropdownData = getField(data, "dropdownData", "DropdownData") || {};

            setDesignOptions(toOptions(designs, "designName", "DesignName", "designID", "DesignID"));
            setSubCategoryOptions(
              toOptions(
                getField(dropdownData, "jewSubCategories", "JewSubCategories") || [],
                "subCategoryName",
                "SubCategoryName",
                "subCategoryID",
                "SubCategoryID"
              )
            );
            setMetalOptions(
              toOptions(
                getField(dropdownData, "jewMetalType", "JewMetalType") || [],
                "metalName",
                "MetalName",
                "metalID",
                "MetalID"
              )
            );
            setColorOptions(
              toOptions(
                getField(dropdownData, "jewColor", "JewColor") || [],
                "jewColorName",
                "JewColorName",
                "jewColorID",
                "JewColorID"
              )
            );
          } else if (res?.message || res?.Message) {
            toast.error(res?.message || res?.Message);
          }
        }

        if (setRes.status === "fulfilled" && setRes.value) {
          const settings = setRes.value;
          setCompanyInfo({
            companyName: settings.companyName || "",
            address1: settings.companyAddress || "",
            address2: settings.companyAddress1 || "",
            address3: settings.companyAddress2 || "",
            phone: settings.companyPhone || "",
            email: settings.companyEmail || "",
            logo: resolveCompanyLogoUrl(settings.companyLogo || ""),
          });
        }
      } catch (err) {
        toast.error(err?.message || "Failed to load filter dropdowns.");
      } finally {
        setLoadingDropdowns(false);
      }
    };

    loadInit();
  }, []);

  const handleMetalChange = async (option) => {
    setSelectedMetal(option);
    setSelectedPurity(null);
    setPurityOptions([]);

    if (!option?.value) return;

    setLoadingPurity(true);
    try {
      const res = await getJewPurity(option.value);
      const list = Array.isArray(res)
        ? res
        : res?.data ?? res?.Data ?? [];
      setPurityOptions(
        toOptions(list, "metalPurityID", "MetalPurityID", "metalPurityName", "MetalPurityName")
      );
    } catch {
      toast.error("Failed to load purity data.");
    } finally {
      setLoadingPurity(false);
    }
  };

  const handleGenerateReport = useCallback(async () => {
    setLoadingReport(true);
    try {
      const payload = {
        designName: selectedDesign?.value || "",
        subCategory: selectedSubCategory?.value || "",
        metalType: selectedMetal?.value || "",
        purity: selectedPurity?.value || "",
        color: selectedColor?.value || "",
      };

      const res = await getJewDesignReport(payload);
      const success = res?.success ?? res?.Success;
      const data = res?.data ?? res?.Data ?? [];

      if (success) {
        setReportRows(Array.isArray(data) ? data : []);
        setHasSearched(true);
        setShowFilters(false);
      } else {
        toast.error(res?.message || res?.Message || "Failed to load Jewellery Design Report.");
      }
    } catch (err) {
      toast.error(err?.message || "Server connection problem.");
    } finally {
      setLoadingReport(false);
    }
  }, [selectedDesign, selectedSubCategory, selectedMetal, selectedPurity, selectedColor]);

  const handleClear = () => {
    setSelectedDesign(null);
    setSelectedSubCategory(null);
    setSelectedMetal(null);
    setSelectedPurity(null);
    setPurityOptions([]);
    setSelectedColor(null);
    setReportRows([]);
    setHasSearched(false);
    setShowFilters(true);
  };

  const groupedDesigns = useMemo(() => {
    const map = new Map();
    reportRows.forEach((row) => {
      const id = getField(row, "id", "ID") ?? 0;
      if (!map.has(id)) map.set(id, []);
      map.get(id).push(row);
    });

    return Array.from(map.entries()).map(([id, rows]) => {
      const first = rows[0] || {};
      const totals = rows.reduce(
        (acc, r) => {
          acc.grossWeight += toNum(getField(r, "grossWeight", "GrossWeight"));
          acc.netWeight += toNum(getField(r, "netWeight", "NetWeight"));
          acc.metalAmount += toNum(getField(r, "totalMetalAmount", "TotalMetalAmount"));
          acc.diamondPcs += toNum(getField(r, "diamondPcs", "DiamondPcs"));
          acc.diamondCarat += toNum(getField(r, "diamondCarat", "DiamondCarat"));
          acc.diamondAmount += toNum(getField(r, "diamondAmount", "DiamondAmount"));
          acc.stonePcs += toNum(getField(r, "stonePcs", "StonePcs"));
          acc.stoneCarat += toNum(getField(r, "stoneCarat", "StoneCarat"));
          acc.stoneAmount += toNum(getField(r, "stoneAmount", "StoneAmount"));
          acc.finalAmount += toNum(getField(r, "finalAmount", "FinalAmount"));
          return acc;
        },
        {
          grossWeight: 0,
          netWeight: 0,
          metalAmount: 0,
          diamondPcs: 0,
          diamondCarat: 0,
          diamondAmount: 0,
          stonePcs: 0,
          stoneCarat: 0,
          stoneAmount: 0,
          finalAmount: 0,
        }
      );

      return {
        id,
        designCode: getField(first, "designID", "DesignID") || "",
        designName: getField(first, "designName", "DesignName") || "",
        rows,
        totals,
      };
    });
  }, [reportRows]);

  const grandTotals = useMemo(() => {
    return groupedDesigns.reduce(
      (acc, g) => {
        acc.grossWeight += g.totals.grossWeight;
        acc.netWeight += g.totals.netWeight;
        acc.metalAmount += g.totals.metalAmount;
        acc.diamondPcs += g.totals.diamondPcs;
        acc.diamondCarat += g.totals.diamondCarat;
        acc.diamondAmount += g.totals.diamondAmount;
        acc.stonePcs += g.totals.stonePcs;
        acc.stoneCarat += g.totals.stoneCarat;
        acc.stoneAmount += g.totals.stoneAmount;
        acc.finalAmount += g.totals.finalAmount;
        return acc;
      },
      {
        grossWeight: 0,
        netWeight: 0,
        metalAmount: 0,
        diamondPcs: 0,
        diamondCarat: 0,
        diamondAmount: 0,
        stonePcs: 0,
        stoneCarat: 0,
        stoneAmount: 0,
        finalAmount: 0,
      }
    );
  }, [groupedDesigns]);

  const handleExportExcel = async () => {
    if (reportRows.length === 0) {
      toast.warning("No data available to export.");
      return;
    }

    const headers = [
      "Code",
      "Design Name",
      "Purity",
      "GrossWeight",
      "NetWeight",
      "Rate",
      "TotalMetalAmount",
      "DiamondStockID",
      "DiamondShape",
      "DiamondPcs",
      "DiamondCarat",
      "DiamondPrice",
      "DiamondAmount",
      "StoneStockID",
      "StonePcs",
      "StoneCarat",
      "StonePrice",
      "StoneAmount",
      "MakingCharges",
      "TotalSettingCharges",
      "TotalHandlingCharges",
      "TotalCertificateCharges",
      "OtherCharges",
      "HallmarkCharges",
      "FinalAmount",
    ];

    const excelRows = [];
    groupedDesigns.forEach((group) => {
      group.rows.forEach((r, idx) => {
        const isFirst = idx === 0;
        excelRows.push([
          isFirst ? group.id : "",
          isFirst ? getField(r, "designName", "DesignName") || "" : "",
          isFirst ? getField(r, "purity", "Purity") || "" : "",
          isFirst ? Number(fmt(getField(r, "grossWeight", "GrossWeight"), 3)) : "",
          isFirst ? Number(fmt(getField(r, "netWeight", "NetWeight"), 3)) : "",
          isFirst ? Number(fmt(getField(r, "rate", "Rate"), 3)) : "",
          isFirst ? Number(fmt(getField(r, "totalMetalAmount", "TotalMetalAmount"), 2)) : "",
          getField(r, "diamondStockID", "DiamondStockID") || "",
          getField(r, "diamondShape", "DiamondShape") || "",
          toNum(getField(r, "diamondPcs", "DiamondPcs")),
          Number(fmt(getField(r, "diamondCarat", "DiamondCarat"), 3)),
          Number(fmt(getField(r, "diamondPrice", "DiamondPrice"), 2)),
          Number(fmt(getField(r, "diamondAmount", "DiamondAmount"), 2)),
          getField(r, "stoneStockID", "StoneStockID") || "",
          toNum(getField(r, "stonePcs", "StonePcs")),
          Number(fmt(getField(r, "stoneCarat", "StoneCarat"), 3)),
          Number(fmt(getField(r, "stonePrice", "StonePrice"), 2)),
          Number(fmt(getField(r, "stoneAmount", "StoneAmount"), 2)),
          isFirst ? Number(fmt(getField(r, "makingCharges", "MakingCharges"), 2)) : "",
          isFirst ? Number(fmt(getField(r, "totalSettingCharges", "TotalSettingCharges"), 2)) : "",
          isFirst ? Number(fmt(getField(r, "totalHandlingCharges", "TotalHandlingCharges"), 2)) : "",
          isFirst ? Number(fmt(getField(r, "totalCertificateCharges", "TotalCertificateCharges"), 2)) : "",
          isFirst ? Number(fmt(getField(r, "otherCharges", "OtherCharges"), 2)) : "",
          isFirst ? Number(fmt(getField(r, "hallmarkCharges", "HallmarkCharges"), 2)) : "",
          isFirst ? Number(fmt(getField(r, "finalAmount", "FinalAmount"), 2)) : "",
        ]);
      });

      excelRows.push([
        "",
        `Total (Design ${group.id})`,
        "",
        Number(fmt(group.totals.grossWeight, 3)),
        Number(fmt(group.totals.netWeight, 3)),
        "",
        Number(fmt(group.totals.metalAmount, 2)),
        "",
        "",
        group.totals.diamondPcs,
        Number(fmt(group.totals.diamondCarat, 3)),
        "",
        Number(fmt(group.totals.diamondAmount, 2)),
        "",
        group.totals.stonePcs,
        Number(fmt(group.totals.stoneCarat, 3)),
        "",
        Number(fmt(group.totals.stoneAmount, 2)),
        "",
        "",
        "",
        "",
        "",
        "",
        Number(fmt(group.totals.finalAmount, 2)),
      ]);
    });

    const result = await exportToExcel(
      headers,
      excelRows,
      "Jewellery_Design_Report",
      "JewelleryDesignReport"
    );

    if (result && result.success === false) {
      toast.error("Failed to generate Excel file.");
    }
  };

  const handlePrint = () => {
    const tableEl = document.getElementById("jew-design-report-print-area");
    if (!tableEl) {
      toast.warning("No report is currently visible to print.");
      return;
    }

    const printWindow = window.open("", "", "height=750,width=1200");
    if (!printWindow) {
      toast.warning("Popup blocked. Please allow popups to print.");
      return;
    }

    printWindow.document.write(`
      <html>
        <head>
          <title>Jewellery Design Report</title>
          <style>
            @page { size: landscape; margin: 8mm; }
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; margin: 0; color: #000; font-size: 11px; }
            .company-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; }
            .company-left { display: flex; gap: 12px; align-items: flex-start; }
            .company-left img { max-height: 75px; max-width: 90px; object-fit: contain; }
            .report-title { font-size: 18px; font-weight: bold; }
            table { width: 100%; border-collapse: collapse; font-size: 10px; }
            th, td { border: 1px solid #666; padding: 4px 5px; }
            th { background-color: #f0f0f0; text-align: center; }
            .group-header td { background-color: #e0e0e0; font-weight: bold; text-align: left; }
            .subtotal td { background-color: #f7f7f7; font-weight: bold; }
            .grand-total td { background-color: #e8eef7; font-weight: bold; }
            img.design-thumb { width: 55px; height: 50px; object-fit: cover; border: 1px solid #ccc; }
            .text-end { text-align: right; }
            .text-center { text-align: center; }
            .footer-note { margin-top: 10px; font-size: 10px; color: #555; }
          </style>
        </head>
        <body>
          ${tableEl.innerHTML}
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 300);
  };

  return (
    <div className="page-content">
      <ToastContainer position="top-right" autoClose={3000} />
      <Container fluid>
        <BreadCrumb
          title={t("Jewellery Design Report")}
          pageTitle={t("Jewellery Reports")}
        />

        <Card className="mb-3">
          <CardHeader className="d-flex justify-content-between align-items-center flex-wrap gap-2">
            <h5 className="card-title mb-0">{t("Jewellery Design Report")}</h5>
            <div className="d-flex gap-2 flex-wrap">
              {hasSearched && (
                <>
                  <Button
                    color="outline-primary"
                    size="sm"
                    onClick={() => setShowFilters((prev) => !prev)}
                  >
                    <i className="ri-search-line align-bottom me-1" />
                    {showFilters ? t("Hide Filters") : t("New Search")}
                  </Button>
                  <Button
                    color="success"
                    size="sm"
                    onClick={handleExportExcel}
                    disabled={reportRows.length === 0}
                  >
                    <i className="ri-file-excel-2-line align-bottom me-1" />
                    {t("Excel")}
                  </Button>
                  <Button
                    color="primary"
                    size="sm"
                    onClick={handlePrint}
                    disabled={reportRows.length === 0}
                  >
                    <i className="ri-printer-line align-bottom me-1" />
                    {t("Print")}
                  </Button>
                </>
              )}
              {showFilters && (
                <>
                  <Button
                    color="primary"
                    size="sm"
                    onClick={handleGenerateReport}
                    disabled={loadingReport}
                  >
                    {loadingReport ? (
                      <>
                        <Spinner size="sm" className="me-1" />
                        {t("Loading...")}
                      </>
                    ) : (
                      <>
                        <i className="ri-file-list-3-line align-bottom me-1" />
                        {t("Report")}
                      </>
                    )}
                  </Button>
                  <Button color="outline-secondary" size="sm" onClick={handleClear}>
                    {t("Clear")}
                  </Button>
                </>
              )}
            </div>
          </CardHeader>

          {showFilters && (
            <CardBody>
              {loadingDropdowns ? (
                <div className="text-center py-3">
                  <Spinner size="sm" color="primary" className="me-2" />
                  <span>Loading filters...</span>
                </div>
              ) : (
                <Row className="g-3">
                  <Col xl={2} lg={3} md={4} sm={6}>
                    <Label className="form-label mb-1" style={{ fontSize: "13px" }}>
                      {t("Category / Design")}
                    </Label>
                    <Select
                      value={selectedDesign}
                      onChange={setSelectedDesign}
                      options={designOptions}
                      isClearable
                      placeholder="Select Design"
                      styles={selectStyles}
                      menuPortalTarget={document.body}
                      menuPlacement="auto"
                    />
                  </Col>

                  <Col xl={2} lg={3} md={4} sm={6}>
                    <Label className="form-label mb-1" style={{ fontSize: "13px" }}>
                      {t("SubCategory")}
                    </Label>
                    <Select
                      value={selectedSubCategory}
                      onChange={setSelectedSubCategory}
                      options={subCategoryOptions}
                      isClearable
                      placeholder="Select SubCategory"
                      styles={selectStyles}
                      menuPortalTarget={document.body}
                      menuPlacement="auto"
                    />
                  </Col>

                  <Col xl={2} lg={3} md={4} sm={6}>
                    <Label className="form-label mb-1" style={{ fontSize: "13px" }}>
                      {t("Metal Type")}
                    </Label>
                    <Select
                      value={selectedMetal}
                      onChange={handleMetalChange}
                      options={metalOptions}
                      isClearable
                      placeholder="Select Metal"
                      styles={selectStyles}
                      menuPortalTarget={document.body}
                      menuPlacement="auto"
                    />
                  </Col>

                  <Col xl={2} lg={3} md={4} sm={6}>
                    <Label className="form-label mb-1" style={{ fontSize: "13px" }}>
                      {t("Metal Purity")}
                    </Label>
                    <Select
                      value={selectedPurity}
                      onChange={setSelectedPurity}
                      options={purityOptions}
                      isClearable
                      isLoading={loadingPurity}
                      isDisabled={!selectedMetal}
                      placeholder={selectedMetal ? "Select Purity" : "Select Metal First"}
                      styles={selectStyles}
                      menuPortalTarget={document.body}
                      menuPlacement="auto"
                    />
                  </Col>

                  <Col xl={2} lg={3} md={4} sm={6}>
                    <Label className="form-label mb-1" style={{ fontSize: "13px" }}>
                      {t("Metal Color")}
                    </Label>
                    <Select
                      value={selectedColor}
                      onChange={setSelectedColor}
                      options={colorOptions}
                      isClearable
                      placeholder="Select Color"
                      styles={selectStyles}
                      menuPortalTarget={document.body}
                      menuPlacement="auto"
                    />
                  </Col>
                </Row>
              )}
            </CardBody>
          )}
        </Card>

        {hasSearched && (
          <Card>
            <CardBody>
              {loadingReport ? (
                <div className="text-center py-5">
                  <Spinner color="primary" />
                  <p className="mt-2 text-muted mb-0">Loading Jewellery Design Report...</p>
                </div>
              ) : groupedDesigns.length === 0 ? (
                <div className="text-center py-5 text-muted">
                  <i className="ri-inbox-line" style={{ fontSize: "40px" }} />
                  <p className="mt-2 mb-0">No jewellery design records found for the selected filters.</p>
                </div>
              ) : (
                <div id="jew-design-report-print-area">
                  {/* Company Header */}
                  <div className="company-header d-flex justify-content-between align-items-start flex-wrap mb-3">
                    <div className="company-left d-flex align-items-start gap-3">
                      {companyInfo.logo && (
                        <img
                          src={companyInfo.logo}
                          alt="Company Logo"
                          style={{ maxHeight: "80px", maxWidth: "96px", objectFit: "contain" }}
                        />
                      )}
                      <div style={{ fontSize: "13px", lineHeight: 1.5 }}>
                        {companyInfo.companyName && (
                          <div className="fw-bold">{companyInfo.companyName}</div>
                        )}
                        {companyInfo.address1 && <div>{companyInfo.address1}</div>}
                        {companyInfo.address2 && <div>{companyInfo.address2}</div>}
                        {companyInfo.address3 && <div>{companyInfo.address3}</div>}
                        {companyInfo.phone && (
                          <div>
                            <strong>Tel:</strong> {companyInfo.phone}
                          </div>
                        )}
                        {companyInfo.email && (
                          <div>
                            <strong>Email:</strong> {companyInfo.email}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="text-end">
                      <div className="report-title fw-bold" style={{ fontSize: "18px" }}>
                        {t("Jewellery Design Report")}
                      </div>
                      <div className="text-muted" style={{ fontSize: "12px" }}>
                        Designs: {groupedDesigns.length}
                      </div>
                    </div>
                  </div>

                  {/* 26-Column Grouped Table */}
                  <div style={{ maxHeight: "68vh", overflow: "auto", border: "1px solid #ccc" }}>
                    <table
                      className="table table-bordered table-sm mb-0"
                      style={{ minWidth: "1750px", fontSize: "12px", borderCollapse: "collapse" }}
                    >
                      <thead
                        className="table-light"
                        style={{ position: "sticky", top: 0, zIndex: 2 }}
                      >
                        <tr>
                          <th className="text-center">Design</th>
                          <th className="text-center">Code</th>
                          <th>Design Name</th>
                          <th className="text-center">Purity</th>
                          <th className="text-end">GrossWeight</th>
                          <th className="text-end">NetWeight</th>
                          <th className="text-end">Rate</th>
                          <th className="text-end">TotalMetalAmount</th>
                          <th className="text-center">DiamondStockID</th>
                          <th className="text-center">DiamondShape</th>
                          <th className="text-end">DiamondPcs</th>
                          <th className="text-end">DiamondCarat</th>
                          <th className="text-end">DiamondPrice</th>
                          <th className="text-end">DiamondAmount</th>
                          <th className="text-center">StoneStockID</th>
                          <th className="text-end">StonePcs</th>
                          <th className="text-end">StoneCarat</th>
                          <th className="text-end">StonePrice</th>
                          <th className="text-end">StoneAmount</th>
                          <th className="text-end">MakingCharges</th>
                          <th className="text-end">TotalSettingCharges</th>
                          <th className="text-end">TotalHandlingCharges</th>
                          <th className="text-end">TotalCertificateCharges</th>
                          <th className="text-end">OtherCharges</th>
                          <th className="text-end">HallmarkCharges</th>
                          <th className="text-end">FinalAmount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {groupedDesigns.map((group) => (
                          <React.Fragment key={group.id}>
                            <tr
                              className="group-header"
                              style={{ backgroundColor: "#e6eaf2", fontWeight: 700 }}
                            >
                              <td colSpan={26}>
                                Design ID: {group.id}
                                {group.designCode ? ` (${group.designCode})` : ""}
                                {group.designName && group.designName !== group.designCode
                                  ? ` — ${group.designName}`
                                  : ""}
                              </td>
                            </tr>

                            {group.rows.map((row, index) => {
                              const isFirst = index === 0;
                              const rawImg = getField(row, "imagePath", "ImagePath") || "";
                              const resolvedImg = rawImg ? resolveJewMediaUrl(rawImg) : "";

                              return (
                                <tr key={`${group.id}-${index}`}>
                                  {isFirst && (
                                    <>
                                      <td
                                        rowSpan={group.rows.length}
                                        className="text-center align-middle"
                                      >
                                        {resolvedImg ? (
                                          <img
                                            src={resolvedImg}
                                            alt={group.designName || "Design"}
                                            className="design-thumb"
                                            style={{
                                              width: "70px",
                                              height: "62px",
                                              objectFit: "cover",
                                              border: "1px solid #ccc",
                                              cursor: "pointer",
                                            }}
                                            onClick={() =>
                                              setPreviewImage({
                                                url: resolvedImg,
                                                title: `Design #${group.id} ${group.designName || ""}`.trim(),
                                              })
                                            }
                                          />
                                        ) : (
                                          <i
                                            className="ri-image-line text-muted"
                                            style={{ fontSize: "22px" }}
                                            title="No Image"
                                          />
                                        )}
                                      </td>
                                      <td rowSpan={group.rows.length} className="text-center align-middle">
                                        {group.id}
                                      </td>
                                      <td rowSpan={group.rows.length} className="align-middle">
                                        {getField(row, "designName", "DesignName") || ""}
                                      </td>
                                      <td rowSpan={group.rows.length} className="text-center align-middle">
                                        {getField(row, "purity", "Purity") || ""}
                                      </td>
                                      <td rowSpan={group.rows.length} className="text-end align-middle">
                                        {fmt(getField(row, "grossWeight", "GrossWeight"), 3)}
                                      </td>
                                      <td rowSpan={group.rows.length} className="text-end align-middle">
                                        {fmt(getField(row, "netWeight", "NetWeight"), 3)}
                                      </td>
                                      <td rowSpan={group.rows.length} className="text-end align-middle">
                                        {fmt(getField(row, "rate", "Rate"), 3)}
                                      </td>
                                      <td rowSpan={group.rows.length} className="text-end align-middle">
                                        {fmt(getField(row, "totalMetalAmount", "TotalMetalAmount"), 2)}
                                      </td>
                                    </>
                                  )}

                                  <td className="text-center">
                                    {getField(row, "diamondStockID", "DiamondStockID") || ""}
                                  </td>
                                  <td className="text-center">
                                    {getField(row, "diamondShape", "DiamondShape") || ""}
                                  </td>
                                  <td className="text-end">
                                    {toNum(getField(row, "diamondPcs", "DiamondPcs"))}
                                  </td>
                                  <td className="text-end">
                                    {fmt(getField(row, "diamondCarat", "DiamondCarat"), 3)}
                                  </td>
                                  <td className="text-end">
                                    {fmt(getField(row, "diamondPrice", "DiamondPrice"), 2)}
                                  </td>
                                  <td className="text-end">
                                    {fmt(getField(row, "diamondAmount", "DiamondAmount"), 2)}
                                  </td>

                                  <td className="text-center">
                                    {getField(row, "stoneStockID", "StoneStockID") || ""}
                                  </td>
                                  <td className="text-end">
                                    {toNum(getField(row, "stonePcs", "StonePcs"))}
                                  </td>
                                  <td className="text-end">
                                    {fmt(getField(row, "stoneCarat", "StoneCarat"), 3)}
                                  </td>
                                  <td className="text-end">
                                    {fmt(getField(row, "stonePrice", "StonePrice"), 2)}
                                  </td>
                                  <td className="text-end">
                                    {fmt(getField(row, "stoneAmount", "StoneAmount"), 2)}
                                  </td>

                                  {isFirst && (
                                    <>
                                      <td rowSpan={group.rows.length} className="text-end align-middle">
                                        {fmt(getField(row, "makingCharges", "MakingCharges"), 2)}
                                      </td>
                                      <td rowSpan={group.rows.length} className="text-end align-middle">
                                        {fmt(getField(row, "totalSettingCharges", "TotalSettingCharges"), 2)}
                                      </td>
                                      <td rowSpan={group.rows.length} className="text-end align-middle">
                                        {fmt(getField(row, "totalHandlingCharges", "TotalHandlingCharges"), 2)}
                                      </td>
                                      <td rowSpan={group.rows.length} className="text-end align-middle">
                                        {fmt(
                                          getField(row, "totalCertificateCharges", "TotalCertificateCharges"),
                                          2
                                        )}
                                      </td>
                                      <td rowSpan={group.rows.length} className="text-end align-middle">
                                        {fmt(getField(row, "otherCharges", "OtherCharges"), 2)}
                                      </td>
                                      <td rowSpan={group.rows.length} className="text-end align-middle">
                                        {fmt(getField(row, "hallmarkCharges", "HallmarkCharges"), 2)}
                                      </td>
                                      <td
                                        rowSpan={group.rows.length}
                                        className="text-end align-middle fw-semibold"
                                      >
                                        {fmt(getField(row, "finalAmount", "FinalAmount"), 2)}
                                      </td>
                                    </>
                                  )}
                                </tr>
                              );
                            })}

                            <tr
                              className="subtotal"
                              style={{ backgroundColor: "#f8f9fa", fontWeight: 700 }}
                            >
                              <td colSpan={4} className="text-end">
                                Total:
                              </td>
                              <td className="text-end">{fmt(group.totals.grossWeight, 3)}</td>
                              <td className="text-end">{fmt(group.totals.netWeight, 3)}</td>
                              <td />
                              <td className="text-end">{fmt(group.totals.metalAmount, 2)}</td>
                              <td colSpan={2} />
                              <td className="text-end">{group.totals.diamondPcs}</td>
                              <td className="text-end">{fmt(group.totals.diamondCarat, 3)}</td>
                              <td />
                              <td className="text-end">{fmt(group.totals.diamondAmount, 2)}</td>
                              <td />
                              <td className="text-end">{group.totals.stonePcs}</td>
                              <td className="text-end">{fmt(group.totals.stoneCarat, 3)}</td>
                              <td />
                              <td className="text-end">{fmt(group.totals.stoneAmount, 2)}</td>
                              <td colSpan={6} />
                              <td className="text-end">{fmt(group.totals.finalAmount, 2)}</td>
                            </tr>
                          </React.Fragment>
                        ))}

                        {groupedDesigns.length > 1 && (
                          <tr
                            className="grand-total"
                            style={{ backgroundColor: "#e8eef7", fontWeight: 700 }}
                          >
                            <td colSpan={4} className="text-end">
                              Grand Total:
                            </td>
                            <td className="text-end">{fmt(grandTotals.grossWeight, 3)}</td>
                            <td className="text-end">{fmt(grandTotals.netWeight, 3)}</td>
                            <td />
                            <td className="text-end">{fmt(grandTotals.metalAmount, 2)}</td>
                            <td colSpan={2} />
                            <td className="text-end">{grandTotals.diamondPcs}</td>
                            <td className="text-end">{fmt(grandTotals.diamondCarat, 3)}</td>
                            <td />
                            <td className="text-end">{fmt(grandTotals.diamondAmount, 2)}</td>
                            <td />
                            <td className="text-end">{grandTotals.stonePcs}</td>
                            <td className="text-end">{fmt(grandTotals.stoneCarat, 3)}</td>
                            <td />
                            <td className="text-end">{fmt(grandTotals.stoneAmount, 2)}</td>
                            <td colSpan={6} />
                            <td className="text-end">{fmt(grandTotals.finalAmount, 2)}</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="footer-note mt-3 text-muted" style={{ fontSize: "12px" }}>
                    {renderCompanyFooter()}
                  </div>
                </div>
              )}
            </CardBody>
          </Card>
        )}
      </Container>

      <Modal isOpen={!!previewImage} toggle={() => setPreviewImage(null)} centered size="md">
        <ModalHeader toggle={() => setPreviewImage(null)}>
          {previewImage?.title || "Design Image"}
        </ModalHeader>
        <ModalBody className="text-center">
          {previewImage?.url && (
            <img
              src={previewImage.url}
              alt={previewImage.title || "Design"}
              style={{ maxWidth: "100%", maxHeight: "70vh", objectFit: "contain" }}
            />
          )}
        </ModalBody>
      </Modal>
    </div>
  );
};

export default JewelleryDesignReport;
