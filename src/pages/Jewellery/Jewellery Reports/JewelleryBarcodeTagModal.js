import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Input,
  Label,
  Badge,
  Spinner,
  Collapse
} from "reactstrap";
import { toast } from "react-toastify";
import {
  DEFAULT_TAG_SETTINGS,
  DYMO_CUSTOM_TEMPLATE_KEY,
  TAG_SETTINGS_STORAGE_KEY,
  buildJewelleryTagModel,
  buildTagTextLines,
  detectDymoServiceAndPrinters,
  extractJewelleryTagRows,
  generateCode128Svg,
  generateQrCodeSvg,
  printTagsViaBrowser,
  printTagsViaDymo,
  renderDymoPreviewPng,
  resolveTagDimensionsMm
} from "../../../utils/jewelleryBarcodeTagPrint";

const loadSavedSettings = () => {
  try {
    const raw = localStorage.getItem(TAG_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TAG_SETTINGS };
    return { ...DEFAULT_TAG_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_TAG_SETTINGS };
  }
};

const loadCustomTemplate = () => {
  try {
    return localStorage.getItem(DYMO_CUSTOM_TEMPLATE_KEY) || "";
  } catch {
    return "";
  }
};

const JewelleryBarcodeTagModal = ({
  isOpen,
  toggle,
  reportData,
  getJewelleryRow,
  companyInfo,
  onPrintLegacyTable
}) => {
  const [settings, setSettings] = useState(loadSavedSettings);
  const [customXml, setCustomXml] = useState(loadCustomTemplate);
  const [tagRows, setTagRows] = useState([]);
  const [searchText, setSearchText] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Silent background DYMO Connect detection (DYMO LabelWriter 550 Turbo, etc.)
  const [checkingDymo, setCheckingDymo] = useState(false);
  const [dymoConnected, setDymoConnected] = useState(false);
  const [printers, setPrinters] = useState([]);
  const [selectedPrinter, setSelectedPrinter] = useState(settings.preferredPrinter || "");
  const [printing, setPrinting] = useState(false);
  const [dymoRenderImg, setDymoRenderImg] = useState("");
  const [renderingDymo, setRenderingDymo] = useState(false);

  const fileInputRef = useRef(null);
  const companyName = companyInfo?.companyName || companyInfo?.CompanyName || "";
  const currencySymbol =
    companyInfo?.stockSymbol ||
    companyInfo?.StockSymbol ||
    companyInfo?.masterSymbol ||
    companyInfo?.MasterSymbol ||
    "$";

  useEffect(() => {
    try {
      localStorage.setItem(
        TAG_SETTINGS_STORAGE_KEY,
        JSON.stringify({ ...settings, preferredPrinter: selectedPrinter })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [settings, selectedPrinter]);

  useEffect(() => {
    if (!isOpen) return;
    const rows = extractJewelleryTagRows(reportData, getJewelleryRow);
    setTagRows(rows);
    setSearchText("");
    setDymoRenderImg("");
    setShowAdvanced(false);
    checkDymoPrinters();
  }, [isOpen, reportData]);

  const checkDymoPrinters = async (showFeedback = false) => {
    setCheckingDymo(true);
    try {
      const result = await detectDymoServiceAndPrinters();
      setDymoConnected(result.connected && (result.printers || []).length > 0);
      setPrinters(result.printers || []);

      if (result.printers && result.printers.length > 0) {
        const currentValid = result.printers.find((p) => p.name === selectedPrinter);
        if (!currentValid) {
          const prefer550 =
            result.printers.find(
              (p) => /550\s*turbo/i.test(p.name) || /550\s*turbo/i.test(p.modelName)
            ) ||
            result.printers.find((p) => /labelwriter/i.test(p.name)) ||
            result.printers[0];
          setSelectedPrinter(prefer550?.name || "");
        }
        if (showFeedback) {
          toast.success(`Connected to ${result.printers.length} DYMO printer(s).`);
        }
      } else if (showFeedback) {
        toast.info("Using Windows System Print Dialog. Start DYMO Connect for 1-click direct printing.");
      }
    } catch {
      setDymoConnected(false);
      setPrinters([]);
    } finally {
      setCheckingDymo(false);
    }
  };

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return tagRows;
    return tagRows.filter(
      (r) =>
        r.lotNo.toLowerCase().includes(q) ||
        r.certificateNo.toLowerCase().includes(q) ||
        r.metalCode.toLowerCase().includes(q) ||
        r.purity.toLowerCase().includes(q) ||
        r.remarks.toLowerCase().includes(q) ||
        r.itemName.toLowerCase().includes(q)
    );
  }, [tagRows, searchText]);

  const selectedTags = useMemo(() => tagRows.filter((r) => r.selected), [tagRows]);
  const totalCopiesCount = useMemo(
    () => selectedTags.reduce((sum, r) => sum + Math.max(1, parseInt(r.copies, 10) || 1), 0),
    [selectedTags]
  );

  const allFilteredSelected =
    filteredRows.length > 0 && filteredRows.every((r) => r.selected);

  const toggleAllFiltered = () => {
    const targetKeys = new Set(filteredRows.map((r) => r.key));
    const nextVal = !allFilteredSelected;
    setTagRows((prev) =>
      prev.map((r) => (targetKeys.has(r.key) ? { ...r, selected: nextVal } : r))
    );
  };

  const toggleOne = (key) => {
    setTagRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, selected: !r.selected } : r))
    );
  };

  const updateCopies = (key, rawVal) => {
    const n = Math.max(1, Math.min(99, parseInt(rawVal, 10) || 1));
    setTagRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, copies: n } : r))
    );
  };

  const handleUploadCustomDymo = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const xml = String(reader.result || "").trim();
      if (!xml.includes("<")) {
        toast.error("Please select a valid .dymo or .label file.");
        return;
      }
      setCustomXml(xml);
      setDymoRenderImg("");
      try {
        localStorage.setItem(DYMO_CUSTOM_TEMPLATE_KEY, xml);
      } catch {
        // ignore
      }
      toast.success(`Custom template "${file.name}" saved.`);
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleClearCustomDymo = () => {
    setCustomXml("");
    setDymoRenderImg("");
    try {
      localStorage.removeItem(DYMO_CUSTOM_TEMPLATE_KEY);
    } catch {
      // ignore
    }
    toast.info("Switched back to default DYMO 30373 RatTail template.");
  };

  const handleDymoVerifyPreview = async () => {
    if (!selectedTags.length) {
      toast.warning("Select at least one item first.");
      return;
    }
    setRenderingDymo(true);
    setDymoRenderImg("");
    try {
      const pngDataUrl = await renderDymoPreviewPng({
        printerName: selectedPrinter,
        tag: selectedTags[0],
        settings,
        companyName,
        currencySymbol,
        customTemplateXml: customXml
      });
      setDymoRenderImg(pngDataUrl);
      toast.success("Printer preview verified.");
    } catch (err) {
      toast.error(err?.message || "Could not render DYMO preview.");
    } finally {
      setRenderingDymo(false);
    }
  };

  const handleSmartPrint = async ({ testOnly = false, forceBrowser = false } = {}) => {
    if (!selectedTags.length) {
      toast.warning("Please select at least one jewellery item.");
      return;
    }
    const batch = testOnly ? [{ ...selectedTags[0], copies: 1 }] : selectedTags;

    if (!forceBrowser && dymoConnected && selectedPrinter) {
      setPrinting(true);
      try {
        const count = await printTagsViaDymo({
          printerName: selectedPrinter,
          tags: batch,
          settings,
          companyName,
          currencySymbol,
          customTemplateXml: customXml
        });
        toast.success(`Printed ${count} tag(s) on ${selectedPrinter}.`);
      } catch (err) {
        console.error("DYMO print error:", err);
        toast.error(err?.message || "Direct print failed. Opening system print dialog...");
        try {
          printTagsViaBrowser({ tags: batch, settings, companyName, currencySymbol });
        } catch (bErr) {
          toast.error(bErr?.message || "Unable to open print dialog.");
        }
      } finally {
        setPrinting(false);
      }
      return;
    }

    try {
      printTagsViaBrowser({ tags: batch, settings, companyName, currencySymbol });
    } catch (err) {
      toast.error(err?.message || "Could not open print dialog.");
    }
  };

  const { widthMm, heightMm } = resolveTagDimensionsMm(settings);
  const previewTags = selectedTags.slice(0, 4);

  return (
    <Modal isOpen={isOpen} toggle={toggle} size="xl" centered scrollable>
      <ModalHeader toggle={toggle}>
        <div className="d-flex align-items-center gap-2">
          <i className="ri-qr-code-line fs-5 text-primary" />
          <span>Jewellery Barcode Tag Print</span>
          <Badge color="soft-info" className="text-info fw-normal ms-1">
            DYMO 30373 ({widthMm} × {heightMm} mm)
          </Badge>
        </div>
      </ModalHeader>

      <ModalBody className="p-3">
        {/* Top Control Bar */}
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 mb-3 border-bottom">
          <div className="d-flex align-items-center gap-3 flex-wrap">
            {dymoConnected && printers.length > 0 ? (
              <div className="d-flex align-items-center gap-2">
                <span className="small fw-semibold text-success d-inline-flex align-items-center gap-1">
                  <i className="ri-printer-fill" /> Printer:
                </span>
                <Input
                  type="select"
                  bsSize="sm"
                  style={{ width: 230 }}
                  value={selectedPrinter}
                  onChange={(e) => setSelectedPrinter(e.target.value)}
                >
                  {printers.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </Input>
              </div>
            ) : (
              <div className="d-flex align-items-center gap-2">
                <span className="small text-muted d-inline-flex align-items-center gap-1">
                  <i className="ri-printer-line text-primary" />
                  {checkingDymo ? "Checking DYMO printer..." : "Printer: System Print Dialog"}
                </span>
              </div>
            )}

            <div className="d-flex align-items-center gap-1">
              <span className="small fw-semibold text-muted">Layout:</span>
              <Input
                type="select"
                bsSize="sm"
                style={{ width: 152 }}
                value={settings.tagLayout || "fold"}
                onChange={(e) => setSettings((s) => ({ ...s, tagLayout: e.target.value }))}
              >
                <option value="fold">Front + Back (Fold)</option>
                <option value="single">Single Face</option>
              </Input>
            </div>

            <div className="d-flex align-items-center gap-1">
              <span className="small fw-semibold text-muted">Code:</span>
              <Input
                type="select"
                bsSize="sm"
                style={{ width: 120 }}
                value={settings.barcodeType || "qr"}
                onChange={(e) => setSettings((s) => ({ ...s, barcodeType: e.target.value }))}
              >
                <option value="qr">QR Code</option>
                <option value="code128">1D Code 128</option>
              </Input>
            </div>

            <div className="d-flex align-items-center gap-2 flex-wrap">
              <div className="form-check form-check-inline mb-0">
                <Input
                  type="checkbox"
                  id="tagShowRemarks"
                  checked={!!settings.showRemarks}
                  onChange={(e) => setSettings((s) => ({ ...s, showRemarks: e.target.checked }))}
                />
                <Label className="form-check-label small" htmlFor="tagShowRemarks">
                  Remarks
                </Label>
              </div>
              <div className="form-check form-check-inline mb-0">
                <Input
                  type="checkbox"
                  id="tagShowPrice"
                  checked={!!settings.showPrice}
                  onChange={(e) => setSettings((s) => ({ ...s, showPrice: e.target.checked }))}
                />
                <Label className="form-check-label small" htmlFor="tagShowPrice">
                  Price
                </Label>
              </div>
              <div className="form-check form-check-inline mb-0">
                <Input
                  type="checkbox"
                  id="tagShowStone"
                  checked={!!settings.showStone}
                  onChange={(e) => setSettings((s) => ({ ...s, showStone: e.target.checked }))}
                />
                <Label className="form-check-label small" htmlFor="tagShowStone">
                  Stone
                </Label>
              </div>
              <div className="form-check form-check-inline mb-0">
                <Input
                  type="checkbox"
                  id="tagShowCompany"
                  checked={!!settings.showCompany}
                  onChange={(e) => setSettings((s) => ({ ...s, showCompany: e.target.checked }))}
                />
                <Label className="form-check-label small" htmlFor="tagShowCompany">
                  Company
                </Label>
              </div>
            </div>
          </div>

          <div className="d-flex align-items-center gap-2">
            <Button
              size="sm"
              color={showAdvanced ? "primary" : "light"}
              className="border"
              onClick={() => setShowAdvanced((v) => !v)}
            >
              <i className="ri-settings-3-line me-1" />
              Tag Settings
            </Button>
          </div>
        </div>

        {/* Collapsible Advanced Printer & Tag Settings */}
        <Collapse isOpen={showAdvanced}>
          <div className="border rounded-2 p-3 mb-3 bg-light">
            <div className="row g-2 align-items-end">
              <div className="col-md-2">
                <Label className="form-label mb-1 small fw-semibold">Scan Field</Label>
                <Input
                  type="select"
                  bsSize="sm"
                  value={settings.barcodeSource}
                  onChange={(e) => setSettings((s) => ({ ...s, barcodeSource: e.target.value }))}
                >
                  <option value="lotNo">Stock ID / Lot No</option>
                  <option value="certificateNo">Certificate No</option>
                  <option value="itemName">Item Name</option>
                </Input>
              </div>
              <div className="col-md-2">
                <Label className="form-label mb-1 small fw-semibold">Orientation</Label>
                <Input
                  type="select"
                  bsSize="sm"
                  value={settings.orientation}
                  onChange={(e) => setSettings((s) => ({ ...s, orientation: e.target.value }))}
                >
                  <option value="portrait">Portrait (22×24 — 30373)</option>
                  <option value="landscape">Landscape (24×22)</option>
                </Input>
              </div>
              <div className="col-md-2">
                <Label className="form-label mb-1 small fw-semibold">Tag W × H (mm)</Label>
                <div className="d-flex gap-1">
                  <Input
                    type="number"
                    bsSize="sm"
                    min="12"
                    max="120"
                    value={settings.labelWidthMm}
                    onChange={(e) => setSettings((s) => ({ ...s, labelWidthMm: Number(e.target.value) || 24 }))}
                    title="Tag width (mm) — default 24mm (15/16 inch)"
                  />
                  <Input
                    type="number"
                    bsSize="sm"
                    min="12"
                    max="120"
                    value={settings.labelHeightMm}
                    onChange={(e) => setSettings((s) => ({ ...s, labelHeightMm: Number(e.target.value) || 22 }))}
                    title="Tag height (mm) — default 22mm (7/8 inch)"
                  />
                </div>
              </div>
              <div className="col-md-2">
                <Label className="form-label mb-1 small fw-semibold">Shift X / Y (mm)</Label>
                <div className="d-flex gap-1">
                  <Input
                    type="number"
                    bsSize="sm"
                    step="0.5"
                    min="-5"
                    max="5"
                    value={settings.offsetXmm}
                    onChange={(e) => setSettings((s) => ({ ...s, offsetXmm: Number(e.target.value) || 0 }))}
                    title="Horizontal alignment shift (mm)"
                  />
                  <Input
                    type="number"
                    bsSize="sm"
                    step="0.5"
                    min="-5"
                    max="5"
                    value={settings.offsetYmm}
                    onChange={(e) => setSettings((s) => ({ ...s, offsetYmm: Number(e.target.value) || 0 }))}
                    title="Vertical alignment shift (mm)"
                  />
                </div>
              </div>
              <div className="col-md-4">
                <div className="d-flex flex-wrap align-items-center justify-content-md-end gap-2">
                  <div className="form-check mb-0 me-1">
                    <Input
                      type="checkbox"
                      id="tagRotateBack"
                      checked={settings.rotateBack180 !== false}
                      onChange={(e) => setSettings((s) => ({ ...s, rotateBack180: e.target.checked }))}
                    />
                    <Label className="form-check-label small" htmlFor="tagRotateBack">
                      Flip Back 180°
                    </Label>
                  </div>
                  <div className="form-check mb-0 me-1">
                    <Input
                      type="checkbox"
                      id="tagShowZeroDia"
                      checked={!!settings.showZeroDia}
                      onChange={(e) => setSettings((s) => ({ ...s, showZeroDia: e.target.checked }))}
                    />
                    <Label className="form-check-label small" htmlFor="tagShowZeroDia">
                      Show 0 Dia
                    </Label>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".dymo,.label,.xml"
                    style={{ display: "none" }}
                    onChange={handleUploadCustomDymo}
                  />
                  {customXml ? (
                    <Button size="sm" color="danger" outline onClick={handleClearCustomDymo}>
                      Reset Template
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      color="secondary"
                      outline
                      onClick={() => fileInputRef.current?.click()}
                      title="Optional: Upload a custom .dymo template file"
                    >
                      <i className="ri-upload-2-line me-1" /> Template
                    </Button>
                  )}

                  <Button
                    size="sm"
                    color="primary"
                    outline
                    onClick={() => checkDymoPrinters(true)}
                    disabled={checkingDymo}
                  >
                    <i className="ri-refresh-line me-1" /> Refresh
                  </Button>

                  {dymoConnected && (
                    <Button
                      size="sm"
                      color="success"
                      outline
                      onClick={handleDymoVerifyPreview}
                      disabled={renderingDymo || !selectedTags.length}
                    >
                      {renderingDymo ? <Spinner size="sm" /> : "Verify Render"}
                    </Button>
                  )}
                </div>
              </div>
            </div>
            <div className="small text-muted mt-2 pt-2 border-top">
              <i className="ri-printer-line me-1 text-primary" />
              <strong>DYMO LabelWriter 550 Turbo (30373 RatTail):</strong> In Windows Print Dialog select{" "}
              <strong>Paper = 30373 Price Tag</strong>, <strong>Margins = None</strong>, <strong>Scale = 100%</strong>,{" "}
              <strong>Headers &amp; Footers = Off</strong>.
            </div>
          </div>
        </Collapse>

        {/* Main Split: Item Selection (Left) + Visual RatTail Tag Preview (Right) */}
        <div className="row g-3">
          <div className="col-lg-7">
            <div className="d-flex justify-content-between align-items-center mb-2 gap-2">
              <Input
                bsSize="sm"
                placeholder="Search by Stock ID, Metal (G14W), Remarks..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                style={{ maxWidth: 300 }}
              />
              <Button size="sm" color="light" className="border" onClick={toggleAllFiltered}>
                {allFilteredSelected ? "Unselect All" : "Select All"}
              </Button>
            </div>

            <div className="table-responsive border rounded-2" style={{ maxHeight: 370, overflowY: "auto" }}>
              <table className="table table-sm table-hover align-middle mb-0">
                <thead className="table-light sticky-top">
                  <tr className="small text-center">
                    <th style={{ width: 32 }}>
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={allFilteredSelected}
                        onChange={toggleAllFiltered}
                      />
                    </th>
                    <th className="text-start">Stock ID</th>
                    <th>Metal</th>
                    <th>GW</th>
                    <th>NW</th>
                    <th>Dia (P/Ct)</th>
                    <th style={{ width: 68 }}>Copies</th>
                  </tr>
                </thead>
                <tbody className="small">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center text-muted py-4">
                        No jewellery items found.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => (
                      <tr key={row.key} className={row.selected ? "" : "text-muted opacity-75"}>
                        <td className="text-center">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={row.selected}
                            onChange={() => toggleOne(row.key)}
                          />
                        </td>
                        <td>
                          <div className="fw-semibold">{row.lotNo || row.certificateNo || "-"}</div>
                          {row.remarks ? (
                            <div className="text-muted" style={{ fontSize: 11 }}>
                              {row.remarks.length > 26 ? `${row.remarks.slice(0, 26)}…` : row.remarks}
                            </div>
                          ) : null}
                        </td>
                        <td className="text-center fw-semibold">{row.metalCode || row.purity || "-"}</td>
                        <td className="text-center">{row.grossWeight}</td>
                        <td className="text-center">{row.netWeight}</td>
                        <td className="text-center">
                          {row.diaPcs} / {row.diaCarat}
                        </td>
                        <td>
                          <Input
                            type="number"
                            bsSize="sm"
                            min={1}
                            max={99}
                            disabled={!row.selected}
                            value={row.copies}
                            onChange={(e) => updateCopies(row.key, e.target.value)}
                            className="text-center px-1"
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="col-lg-5">
            <div className="border rounded-2 p-3 bg-light h-100 d-flex flex-column justify-content-between">
              <div>
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <span className="small fw-semibold text-uppercase text-muted">
                    Tag Preview ({widthMm} × {heightMm} mm)
                  </span>
                  {selectedTags.length > 4 && (
                    <span className="small text-muted">Showing 4 of {selectedTags.length}</span>
                  )}
                </div>

                {dymoRenderImg && (
                  <div className="mb-3 p-2 bg-white border border-success rounded-2 text-center">
                    <div className="small fw-semibold text-success mb-1">
                      <i className="ri-checkbox-circle-line me-1" />
                      DYMO Printer Render Preview
                    </div>
                    <img
                      src={dymoRenderImg}
                      alt="DYMO Render Preview"
                      style={{ maxWidth: "100%", maxHeight: 140, border: "1px solid #dee2e6" }}
                    />
                  </div>
                )}

                {previewTags.length === 0 ? (
                  <div className="text-center text-muted py-5 small">
                    Select one or more items on the left to preview tags.
                  </div>
                ) : (
                  <div className="d-flex flex-wrap gap-3 justify-content-center align-items-start py-1">
                    {previewTags.map((tag) => {
                      const m = buildJewelleryTagModel(tag, settings, companyName, currencySymbol);
                      const previewScale = 186 / Math.max(widthMm, heightMm);
                      const wPx = Math.round(widthMm * previewScale);
                      const hPx = Math.round(heightMm * previewScale);

                      if (m.barcodeType === "qr") {
                        const qrSvg = m.barcodeValue
                          ? generateQrCodeSvg(m.barcodeValue, { quietZone: 1 })
                          : "";
                        const isFold = m.tagLayout === "fold";
                        const qrPx = isFold
                          ? Math.round(Math.min(wPx * 0.36, hPx * 0.42))
                          : Math.round(Math.min(wPx * 0.38, hPx * 0.44));
                        const dense = m.frontLeftLines.length >= 5;
                        const stockLen = (m.stockLine || "").length;

                        const frontHalfContent = (
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 6,
                              flex: isFold ? "0 0 50%" : 1,
                              minHeight: 0,
                              width: "100%"
                            }}
                          >
                            <div
                              style={{
                                flex: 1,
                                minWidth: 0,
                                display: "flex",
                                flexDirection: "column",
                                justifyContent: "center",
                                gap: isFold ? 1 : dense ? 1 : 2
                              }}
                            >
                              {m.frontLeftLines.map((ln, idx) => {
                                let fontSize = isFold ? (dense ? 8.5 : 9.2) : (dense ? 9.5 : 10.5);
                                let fontWeight = 700;
                                if (ln.kind === "metal") {
                                  fontSize = isFold ? (dense ? 9.2 : 10) : (dense ? 10.5 : 11.5);
                                  fontWeight = 800;
                                } else if (ln.kind === "stock") {
                                  fontSize =
                                    stockLen >= 16
                                      ? (isFold ? 6.8 : 7.5)
                                      : stockLen >= 13
                                        ? (isFold ? 7.5 : 8.2)
                                        : stockLen >= 10
                                          ? (isFold ? 8.4 : 9.3)
                                          : (isFold ? 9.2 : 10.5);
                                  fontWeight = 800;
                                } else if (ln.kind === "remarks") {
                                  fontSize = isFold ? 8 : 9;
                                  fontWeight = 600;
                                } else if (ln.kind === "company") {
                                  fontSize = 8.2;
                                }
                                return (
                                  <div
                                    key={idx}
                                    style={{
                                      fontFamily:
                                        ln.kind === "stock" && stockLen >= 10
                                          ? '"Arial Narrow", Arial, Helvetica, sans-serif'
                                          : undefined,
                                      fontSize,
                                      fontWeight,
                                      lineHeight: 1.12,
                                      whiteSpace: "nowrap",
                                      overflow: "hidden",
                                      textOverflow: ln.kind === "stock" ? "clip" : "ellipsis"
                                    }}
                                  >
                                    {ln.text}
                                  </div>
                                );
                              })}
                            </div>
                            <div
                              style={{ width: qrPx, height: qrPx, flex: `0 0 ${qrPx}px` }}
                              dangerouslySetInnerHTML={{ __html: qrSvg }}
                            />
                          </div>
                        );

                        return (
                          <div key={tag.key} className="d-flex flex-column align-items-center">
                            <div className="d-flex align-items-center">
                              {/* RatTail attachment tab on the left (matching DYMO 30373 physical tag) */}
                              <div
                                style={{
                                  width: 24,
                                  height: 15,
                                  background: "#fff",
                                  borderTop: "1.5px solid #adb5bd",
                                  borderBottom: "1.5px solid #adb5bd",
                                  borderLeft: "1.5px solid #adb5bd",
                                  borderTopLeftRadius: 5,
                                  borderBottomLeftRadius: 5,
                                  marginRight: -1
                                }}
                              />
                              <div
                                style={{
                                  width: wPx,
                                  height: hPx,
                                  background: "#fff",
                                  border: "1.5px solid #adb5bd",
                                  borderRadius: 8,
                                  padding: "6px 7px 6px 8px",
                                  boxShadow: "0 2px 6px rgba(0,0,0,0.08)",
                                  display: "flex",
                                  flexDirection: "column",
                                  justifyContent: "space-between",
                                  overflow: "hidden",
                                  fontFamily: "Arial, Helvetica, sans-serif",
                                  color: "#000"
                                }}
                              >
                                {frontHalfContent}

                                {isFold ? (
                                  <>
                                    <div
                                      style={{
                                        borderTop: "1px dashed #adb5bd",
                                        margin: "2px 0",
                                        textAlign: "center",
                                        fontSize: 7,
                                        color: "#6c757d",
                                        lineHeight: 1,
                                        letterSpacing: 0.6
                                      }}
                                    >
                                      FRONT ▲ / ▼ BACK
                                    </div>
                                    <div
                                      style={{
                                        flex: 1,
                                        width: "100%",
                                        display: "flex",
                                        flexDirection: "column",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        gap: 3,
                                        overflow: "hidden"
                                      }}
                                    >
                                      {m.backCompanyLine ? (
                                        <div
                                          style={{
                                            fontSize: 8.5,
                                            fontWeight: 700,
                                            whiteSpace: "nowrap",
                                            overflow: "hidden",
                                            textOverflow: "ellipsis",
                                            maxWidth: "100%"
                                          }}
                                        >
                                          {m.backCompanyLine}
                                        </div>
                                      ) : null}
                                      {m.backPrimaryItems.length > 0 ? (
                                        <div
                                          style={{
                                            width: "100%",
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "space-around",
                                            gap: 6,
                                            fontSize: 10.5,
                                            fontWeight: 800,
                                            lineHeight: 1.1
                                          }}
                                        >
                                          {m.backPrimaryItems.map((val, i) => (
                                            <span key={i}>{val}</span>
                                          ))}
                                        </div>
                                      ) : (
                                        <div style={{ fontSize: 8.5, color: "#adb5bd" }}>No Diamond Data</div>
                                      )}
                                      {m.backSecondaryItems.length > 0 ? (
                                        <div
                                          style={{
                                            width: "100%",
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "space-around",
                                            flexWrap: "wrap",
                                            gap: 4,
                                            fontSize: 9,
                                            fontWeight: 700,
                                            lineHeight: 1.1
                                          }}
                                        >
                                          {m.backSecondaryItems.map((val, i) => (
                                            <span key={i}>{val}</span>
                                          ))}
                                        </div>
                                      ) : null}
                                    </div>
                                  </>
                                ) : (
                                  m.qrBottomParts.length > 0 && (
                                    <div
                                      style={{
                                        borderTop: "1px solid #333",
                                        paddingTop: 3,
                                        marginTop: 3,
                                        display: "flex",
                                        flexWrap: "wrap",
                                        justifyContent: "space-between",
                                        columnGap: 6,
                                        rowGap: 1,
                                        fontSize: 9,
                                        fontWeight: 800,
                                        lineHeight: 1.12
                                      }}
                                    >
                                      {m.qrBottomParts.map((part, pIdx) => (
                                        <span
                                          key={pIdx}
                                          style={{
                                            whiteSpace: "nowrap",
                                            maxWidth: "100%",
                                            overflow: "hidden",
                                            textOverflow: "ellipsis"
                                          }}
                                        >
                                          {part}
                                        </span>
                                      ))}
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                            {tag.copies > 1 && (
                              <Badge color="dark" pill className="mt-1">
                                ×{tag.copies}
                              </Badge>
                            )}
                          </div>
                        );
                      }

                      // 1D Code 128 preview
                      const svg = generateCode128Svg(m.barcodeValue, { height: 28, quietZone: 5 });
                      const lines = buildTagTextLines(tag, settings, companyName, currencySymbol);
                      const lotIdx = settings.showCompany && companyName ? 1 : 0;

                      return (
                        <div key={tag.key} className="d-flex flex-column align-items-center">
                          <div className="d-flex align-items-center">
                            <div
                              style={{
                                width: 24,
                                height: 15,
                                background: "#fff",
                                borderTop: "1.5px solid #adb5bd",
                                borderBottom: "1.5px solid #adb5bd",
                                borderLeft: "1.5px solid #adb5bd",
                                borderTopLeftRadius: 5,
                                borderBottomLeftRadius: 5,
                                marginRight: -1
                              }}
                            />
                            <div
                              style={{
                                width: wPx,
                                height: hPx,
                                background: "#fff",
                                border: "1.5px solid #adb5bd",
                                borderRadius: 8,
                                padding: "7px 7px 6px 7px",
                                boxShadow: "0 2px 6px rgba(0,0,0,0.08)",
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                justifyContent: "space-between",
                                overflow: "hidden",
                                fontFamily: "Arial, Helvetica, sans-serif",
                                color: "#000"
                              }}
                            >
                              <div
                                style={{ width: "100%", height: lines.length >= 5 ? 36 : 44, marginBottom: 4 }}
                                dangerouslySetInnerHTML={{ __html: svg }}
                              />
                              <div style={{ width: "100%", textAlign: "center", lineHeight: 1.2 }}>
                                {lines.map((ln, idx) => (
                                  <div
                                    key={idx}
                                    style={{
                                      fontSize: lines.length >= 5 ? 9.2 : 10.2,
                                      fontWeight: idx === lotIdx ? 800 : 700,
                                      whiteSpace: "nowrap",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis"
                                    }}
                                  >
                                    {ln}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                          {tag.copies > 1 && (
                            <Badge color="dark" pill className="mt-1">
                              ×{tag.copies}
                            </Badge>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="small text-muted mt-3 border-top pt-2">
                {(() => {
                  if (!previewTags.length) return null;
                  const missing = [];
                  if (settings.showRemarks && !previewTags.some((t) => t.remarks)) missing.push("Remarks");
                  if (settings.showPrice && !previewTags.some((t) => t.price)) missing.push("Price");
                  if (settings.showStone && !previewTags.some((t) => t.stonePcs > 0 || Number(t.stoneCarat) > 0)) missing.push("Stone");
                  if (settings.showCompany && !companyName) missing.push("Company");
                  return missing.length > 0 ? (
                    <div className="text-warning mb-1">
                      <i className="ri-alert-line me-1" />
                      Selected item(s) have no <strong>{missing.join(", ")}</strong> data.
                    </div>
                  ) : null;
                })()}
                <i className="ri-information-line me-1 text-primary" />
                Use <strong>Test Print (1 Tag)</strong> on your <strong>DYMO 550 Turbo</strong> to confirm alignment before printing a batch.
              </div>
            </div>
          </div>
        </div>
      </ModalBody>

      <ModalFooter className="d-flex justify-content-between flex-wrap gap-2">
        <div>
          {typeof onPrintLegacyTable === "function" && (
            <Button
              size="sm"
              color="link"
              className="text-muted text-decoration-none px-1"
              onClick={() => {
                toggle();
                onPrintLegacyTable();
              }}
            >
              <i className="ri-table-line me-1" /> Print Summary Table
            </Button>
          )}
        </div>

        <div className="d-flex flex-wrap gap-2">
          <Button
            size="sm"
            color="light"
            className="border"
            onClick={() => handleSmartPrint({ testOnly: true })}
            disabled={!selectedTags.length || printing}
          >
            <i className="ri-file-check-line me-1" /> Test Print (1 Tag)
          </Button>

          {dymoConnected && (
            <Button
              size="sm"
              color="light"
              className="border"
              onClick={() => handleSmartPrint({ forceBrowser: true })}
              disabled={!selectedTags.length || printing}
              title="Open Windows print dialog instead of direct DYMO Connect print"
            >
              System Print
            </Button>
          )}

          <Button
            size="sm"
            color="primary"
            onClick={() => handleSmartPrint({ testOnly: false })}
            disabled={!selectedTags.length || printing}
          >
            {printing ? (
              <>
                <Spinner size="sm" className="me-1" /> Printing...
              </>
            ) : (
              <>
                <i className="ri-printer-line me-1" /> Print Tags ({totalCopiesCount})
              </>
            )}
          </Button>

          <Button size="sm" color="secondary" onClick={toggle}>
            Close
          </Button>
        </div>
      </ModalFooter>
    </Modal>
  );
};

export default JewelleryBarcodeTagModal;
