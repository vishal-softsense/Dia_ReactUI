import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Input,
  Label,
  Spinner,
  Collapse
} from "reactstrap";
import { toast } from "react-toastify";
import { generateCode128Svg } from "../../../utils/jewelleryBarcodeTagPrint";
import {
  DEFAULT_SOLITAIRE_LABEL_SETTINGS,
  SOLITAIRE_LABEL_SETTINGS_KEY,
  buildSolitaireStickerModel,
  detectZebraBrowserPrint,
  extractSolitaireLabelRows,
  printSolitaireLabelsViaBrowser,
  printSolitaireLabelsViaZebra,
  resolveSolitaireLabelDimsMm
} from "../../../utils/solitaireBarcodePrint";

const loadSavedSettings = () => {
  try {
    const raw = localStorage.getItem(SOLITAIRE_LABEL_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SOLITAIRE_LABEL_SETTINGS };
    return { ...DEFAULT_SOLITAIRE_LABEL_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SOLITAIRE_LABEL_SETTINGS };
  }
};

const SolitaireBarcodePrintModal = ({ isOpen, toggle, rows = [] }) => {
  const [settings, setSettings] = useState(loadSavedSettings);
  const [labelRows, setLabelRows] = useState([]);
  const [activeKey, setActiveKey] = useState("");
  const [searchText, setSearchText] = useState("");
  const [showSettings, setShowSettings] = useState(false);

  // Silent Zebra Browser Print detection (Zebra ZD230 direct ZPL II if available)
  const [checkingZebra, setCheckingZebra] = useState(false);
  const [zebraConnected, setZebraConnected] = useState(false);
  const [zebraBaseUrl, setZebraBaseUrl] = useState(null);
  const [zebraPrinters, setZebraPrinters] = useState([]);
  const [selectedPrinter, setSelectedPrinter] = useState(settings.preferredPrinter || "");
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(
        SOLITAIRE_LABEL_SETTINGS_KEY,
        JSON.stringify({ ...settings, preferredPrinter: selectedPrinter })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [settings, selectedPrinter]);

  useEffect(() => {
    if (!isOpen) return;
    const extracted = extractSolitaireLabelRows(rows);
    setLabelRows(extracted);
    setActiveKey(extracted[0]?.key || "");
    setSearchText("");
    setShowSettings(false);
    checkZebraPrinters(false);
  }, [isOpen, rows]);

  const checkZebraPrinters = async (showFeedback = false) => {
    setCheckingZebra(true);
    try {
      const result = await detectZebraBrowserPrint();
      const connected = result.connected && (result.printers || []).length > 0;
      setZebraConnected(connected);
      setZebraBaseUrl(result.baseUrl || null);
      setZebraPrinters(result.printers || []);

      if (connected) {
        const currentValid = result.printers.find((p) => p.name === selectedPrinter);
        if (!currentValid) {
          const preferZd =
            result.printers.find((p) => /zd230|zebra/i.test(p.name)) || result.printers[0];
          setSelectedPrinter(preferZd?.name || "");
        }
        if (showFeedback) {
          toast.success(`Connected to ${result.printers.length} Zebra printer(s).`);
        }
      } else if (showFeedback) {
        toast.info("Using Windows System Print Dialog (Zebra Browser Print not detected).");
      }
    } catch {
      setZebraConnected(false);
      setZebraBaseUrl(null);
      setZebraPrinters([]);
    } finally {
      setCheckingZebra(false);
    }
  };

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return labelRows;
    return labelRows.filter(
      (r) =>
        (r.lotNo || "").toLowerCase().includes(q) ||
        (r.cNo || "").toLowerCase().includes(q) ||
        (r.shapeRaw || "").toLowerCase().includes(q) ||
        (r.shapeShort || "").toLowerCase().includes(q) ||
        (r.color || "").toLowerCase().includes(q) ||
        (r.clarity || "").toLowerCase().includes(q)
    );
  }, [labelRows, searchText]);

  const selectedRows = useMemo(() => labelRows.filter((r) => r.selected), [labelRows]);

  const totalLabels = useMemo(
    () => selectedRows.reduce((sum, r) => sum + Math.max(1, parseInt(r.copies, 10) || 1), 0),
    [selectedRows]
  );

  const previewRow = useMemo(() => {
    return (
      labelRows.find((r) => r.key === activeKey) ||
      selectedRows[0] ||
      labelRows[0] ||
      null
    );
  }, [labelRows, activeKey, selectedRows]);

  const previewModel = useMemo(
    () => (previewRow ? buildSolitaireStickerModel(previewRow, settings) : null),
    [previewRow, settings]
  );

  const previewBarcodeSvg = useMemo(() => {
    if (!previewModel?.barcodeValue) return "";
    return generateCode128Svg(previewModel.barcodeValue, { height: 30, quietZone: 6 });
  }, [previewModel]);

  const dims = resolveSolitaireLabelDimsMm(settings);
  const previewWidthPx = 336;
  const previewHeightPx = Math.max(
    116,
    Math.min(200, Math.round(previewWidthPx * (dims.heightMm / dims.widthMm)))
  );

  const allFilteredSelected =
    filteredRows.length > 0 && filteredRows.every((r) => r.selected);

  const toggleAllFiltered = () => {
    const filteredKeys = new Set(filteredRows.map((r) => r.key));
    const nextVal = !allFilteredSelected;
    setLabelRows((prev) =>
      prev.map((r) => (filteredKeys.has(r.key) ? { ...r, selected: nextVal } : r))
    );
  };

  const toggleSingleRow = (key) => {
    setLabelRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, selected: !r.selected } : r))
    );
  };

  const updateCopies = (key, rawVal) => {
    const val = Math.max(1, Math.min(999, parseInt(rawVal, 10) || 1));
    setLabelRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, copies: val } : r))
    );
  };

  const updateSetting = (field, value) => {
    setSettings((prev) => ({ ...prev, [field]: value }));
  };

  const executePrint = async (rowsToPrint) => {
    if (!rowsToPrint || rowsToPrint.length === 0) {
      toast.warning("Please select at least one stone to print.");
      return;
    }

    const activeZebraDevice = zebraPrinters.find((p) => p.name === selectedPrinter) || zebraPrinters[0];

    setPrinting(true);
    try {
      if (zebraConnected && zebraBaseUrl && activeZebraDevice) {
        await printSolitaireLabelsViaZebra({
          baseUrl: zebraBaseUrl,
          printerDevice: activeZebraDevice,
          rows: rowsToPrint,
          settings
        });
        const count = rowsToPrint.reduce((s, r) => s + Math.max(1, parseInt(r.copies, 10) || 1), 0);
        toast.success(`Sent ${count} label(s) to ${activeZebraDevice.name}.`);
      } else {
        printSolitaireLabelsViaBrowser({ rows: rowsToPrint, settings });
      }
    } catch (err) {
      toast.error(err?.message || "Failed to print barcode labels.");
    } finally {
      setPrinting(false);
    }
  };

  const handlePrintSelected = () => executePrint(selectedRows);

  const handleTestPrint = () => {
    if (!previewRow) {
      toast.warning("No stone available for test print.");
      return;
    }
    executePrint([{ ...previewRow, selected: true, copies: 1 }]);
  };

  const activePrinterLabel = zebraConnected
    ? selectedPrinter || zebraPrinters[0]?.name || "Zebra Printer"
    : "System Print Dialog";

  return (
    <Modal isOpen={isOpen} toggle={toggle} size="xl" centered scrollable>
      <ModalHeader toggle={toggle} className="border-bottom py-2 px-3">
        <div className="d-flex align-items-center gap-2">
          <i className="ri-barcode-box-line fs-18 text-primary"></i>
          <span className="fw-semibold fs-15">Solitaire Barcode Label Print</span>
        </div>
      </ModalHeader>

      <ModalBody className="p-3">
        {/* Top Utility Strip */}
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 mb-3 border-bottom">
          <div className="d-flex flex-wrap align-items-center gap-3">
            <span className="text-muted fs-12 d-flex align-items-center gap-1">
              <i className="ri-printer-line"></i>
              <span>Printer: {activePrinterLabel}</span>
            </span>

            <div className="form-check form-check-inline mb-0">
              <Input
                type="checkbox"
                id="sol-show-growth"
                className="form-check-input"
                checked={!!settings.showGrowth}
                onChange={(e) => updateSetting("showGrowth", e.target.checked)}
              />
              <Label htmlFor="sol-show-growth" className="form-check-label fs-12 mb-0">
                Show Growth (CVD/HPHT)
              </Label>
            </div>

            <div className="d-flex align-items-center gap-1">
              <span className="fs-12 text-muted">Barcode:</span>
              <Input
                type="select"
                bsSize="sm"
                className="fs-12 py-0"
                style={{ width: "auto", height: "26px" }}
                value={settings.barcodeSource}
                onChange={(e) => updateSetting("barcodeSource", e.target.value)}
              >
                <option value="cNo">Report / Cert No</option>
                <option value="lotNo">Stock ID</option>
              </Input>
            </div>
          </div>

          <Button
            color="light"
            size="sm"
            className="border fs-12 px-2 py-1"
            onClick={() => setShowSettings((prev) => !prev)}
          >
            <i className="ri-settings-3-line align-middle me-1"></i>
            Label Settings
          </Button>
        </div>

        {/* Collapsible Label Settings */}
        <Collapse isOpen={showSettings}>
          <div className="bg-light border rounded p-3 mb-3">
            <div className="row g-2 align-items-end">
              <div className="col-6 col-md-2">
                <Label className="form-label fs-11 text-muted mb-1">Width (mm)</Label>
                <Input
                  type="number"
                  bsSize="sm"
                  min={25}
                  max={120}
                  step={1}
                  value={settings.labelWidthMm}
                  onChange={(e) => updateSetting("labelWidthMm", Number(e.target.value))}
                />
              </div>
              <div className="col-6 col-md-2">
                <Label className="form-label fs-11 text-muted mb-1">Height (mm)</Label>
                <Input
                  type="number"
                  bsSize="sm"
                  min={15}
                  max={80}
                  step={1}
                  value={settings.labelHeightMm}
                  onChange={(e) => updateSetting("labelHeightMm", Number(e.target.value))}
                />
              </div>
              <div className="col-6 col-md-2">
                <Label className="form-label fs-11 text-muted mb-1">Left Offset (mm)</Label>
                <Input
                  type="number"
                  bsSize="sm"
                  min={-25}
                  max={25}
                  step={0.5}
                  value={settings.offsetXmm}
                  onChange={(e) => updateSetting("offsetXmm", Number(e.target.value))}
                />
              </div>
              <div className="col-6 col-md-2">
                <Label className="form-label fs-11 text-muted mb-1">Top Offset (mm)</Label>
                <Input
                  type="number"
                  bsSize="sm"
                  min={-25}
                  max={25}
                  step={0.5}
                  value={settings.offsetYmm}
                  onChange={(e) => updateSetting("offsetYmm", Number(e.target.value))}
                />
              </div>

              {zebraConnected && zebraPrinters.length > 0 && (
                <div className="col-12 col-md-3">
                  <Label className="form-label fs-11 text-muted mb-1">Zebra Printer</Label>
                  <Input
                    type="select"
                    bsSize="sm"
                    value={selectedPrinter}
                    onChange={(e) => setSelectedPrinter(e.target.value)}
                  >
                    {zebraPrinters.map((p) => (
                      <option key={p.uid || p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </Input>
                </div>
              )}

              <div className="col-12 col-md-auto d-flex gap-2 ms-auto">
                <Button
                  color="light"
                  size="sm"
                  className="border fs-12"
                  onClick={() => checkZebraPrinters(true)}
                  disabled={checkingZebra}
                >
                  {checkingZebra ? <Spinner size="sm" className="me-1" /> : <i className="ri-refresh-line me-1"></i>}
                  Detect Zebra
                </Button>
                <Button
                  color="light"
                  size="sm"
                  className="border fs-12"
                  onClick={() => setSettings({ ...DEFAULT_SOLITAIRE_LABEL_SETTINGS })}
                >
                  Reset
                </Button>
              </div>
            </div>
          </div>
        </Collapse>

        {/* Main 2-Column Workspace */}
        <div className="row g-3">
          {/* Left: Stone Selection Table */}
          <div className="col-lg-7">
            <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
              <Input
                type="text"
                bsSize="sm"
                style={{ maxWidth: "260px" }}
                placeholder="Search Stock ID, Cert No, Shape..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
              <Button
                color="light"
                size="sm"
                className="border fs-12"
                onClick={toggleAllFiltered}
              >
                {allFilteredSelected ? "Unselect All" : "Select All"}
              </Button>
            </div>

            <div className="table-responsive border rounded" style={{ maxHeight: "320px", overflowY: "auto" }}>
              <table className="table table-sm table-hover align-middle mb-0 fs-12">
                <thead className="table-light sticky-top">
                  <tr>
                    <th style={{ width: "32px" }} className="text-center">
                      <Input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleAllFiltered}
                      />
                    </th>
                    <th>Stock ID</th>
                    <th>Shape</th>
                    <th className="text-end">Cts</th>
                    <th>Col / Cla</th>
                    <th>Lab / Cert No</th>
                    <th style={{ width: "68px" }} className="text-center">Copies</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center text-muted py-4">
                        No matching stones found.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const isActive = previewRow?.key === row.key;
                      return (
                        <tr
                          key={row.key}
                          onClick={() => setActiveKey(row.key)}
                          style={{
                            cursor: "pointer",
                            backgroundColor: isActive ? "#eef2ff" : undefined
                          }}
                        >
                          <td
                            className="text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Input
                              type="checkbox"
                              checked={!!row.selected}
                              onChange={() => toggleSingleRow(row.key)}
                            />
                          </td>
                          <td className="fw-semibold text-dark">{row.lotNo || "-"}</td>
                          <td>{row.shapeShort || "-"}</td>
                          <td className="text-end">{row.carats ? row.carats.toFixed(2) : "-"}</td>
                          <td>{[row.color, row.clarity].filter(Boolean).join(" / ") || "-"}</td>
                          <td className="text-muted">
                            {[row.lab, row.cNo].filter(Boolean).join("-") || "-"}
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <Input
                              type="number"
                              bsSize="sm"
                              min={1}
                              max={999}
                              className="text-center py-0"
                              style={{ height: "24px" }}
                              value={row.copies}
                              onChange={(e) => updateCopies(row.key, e.target.value)}
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: Live 70 x 30 mm Sticker Preview */}
          <div className="col-lg-5">
            <div className="border rounded bg-light-subtle p-3 h-100 d-flex flex-column justify-content-between">
              <div>
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <span className="text-uppercase text-muted fw-semibold fs-11" style={{ letterSpacing: "0.5px" }}>
                    Label Preview ({dims.widthMm} &times; {dims.heightMm} mm)
                  </span>
                  {previewModel?.barcodeValue && (
                    <span className="text-muted fs-11">
                      Scans: <strong className="text-dark">{previewModel.barcodeValue}</strong>
                    </span>
                  )}
                </div>

                {/* Physical Sticker Mockup */}
                <div className="d-flex justify-content-center align-items-center py-2">
                  {previewModel ? (
                    <div
                      style={{
                        width: `${previewWidthPx}px`,
                        height: `${previewHeightPx}px`,
                        background: "#ffffff",
                        border: "1px solid #cbd5e1",
                        borderRadius: "8px",
                        boxShadow: "0 4px 14px rgba(15, 23, 42, 0.08)",
                        padding: "9px 11px 7px 11px",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        color: "#000000",
                        fontFamily: 'Consolas, "Courier New", monospace',
                        overflow: "hidden"
                      }}
                    >
                      {/* Top Row: Stock ID + Code 128 Barcode */}
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "4px",
                          height: "34px"
                        }}
                      >
                        <div
                          style={{
                            flex: "0 0 49%",
                            width: "49%",
                            fontFamily: 'Consolas, "Lucida Console", "Courier New", monospace',
                            fontSize:
                              (previewModel.stockId || "").length >= 12
                                ? "16px"
                                : (previewModel.stockId || "").length >= 10
                                ? "18.5px"
                                : (previewModel.stockId || "").length >= 9
                                ? "20.5px"
                                : "21.5px",
                            fontWeight: 700,
                            letterSpacing:
                              (previewModel.stockId || "").length >= 12
                                ? "0px"
                                : (previewModel.stockId || "").length >= 10
                                ? "0.3px"
                                : (previewModel.stockId || "").length >= 9
                                ? "0.6px"
                                : "0.9px",
                            lineHeight: 1,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis"
                          }}
                        >
                          {previewModel.stockId}
                        </div>
                        <div
                          style={{
                            flex: "0 0 50%",
                            width: "50%",
                            height: "32px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "flex-end",
                            overflow: "hidden"
                          }}
                          dangerouslySetInnerHTML={{
                            __html: previewBarcodeSvg.replace(
                              "<svg ",
                              '<svg style="width:100%;height:100%;display:block;" '
                            )
                          }}
                        />
                      </div>

                      {/* Body Rows (Matches 70x30mm print layout & prevents long fancy colors overlapping SHP) */}
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          justifyContent: "space-between",
                          width: "100%",
                          flex: 1,
                          marginTop: "2px",
                          fontSize: "11.8px",
                          fontWeight: 700,
                          letterSpacing: "0.55px",
                          lineHeight: 1.2
                        }}
                      >
                        <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {previewModel.ctsLine || "\u00A0"}
                        </div>
                        {previewModel.colLine.length > 14 ? (
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "6px" }}>
                            <div
                              style={{
                                flex: "1 1 auto",
                                minWidth: 0,
                                fontSize: previewModel.colLine.length > 18 ? "10.2px" : "11.8px",
                                letterSpacing: previewModel.colLine.length > 18 ? "0.15px" : "0.55px",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis"
                              }}
                            >
                              {previewModel.colLine || "\u00A0"}
                            </div>
                            <div style={{ flex: "0 0 auto", paddingRight: "42px", whiteSpace: "nowrap" }}>
                              {previewModel.shpLine || "\u00A0"}
                            </div>
                          </div>
                        ) : (
                          <div style={{ display: "flex", gap: "6px" }}>
                            <div style={{ width: "39%", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                              {previewModel.colLine || "\u00A0"}
                            </div>
                            <div style={{ width: "61%", minWidth: 0, paddingLeft: "34px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                              {previewModel.shpLine || "\u00A0"}
                            </div>
                          </div>
                        )}
                        <div style={{ display: "flex", gap: "6px" }}>
                          <div style={{ width: "39%", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {previewModel.claLine || "\u00A0"}
                          </div>
                          <div style={{ width: "61%", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {previewModel.tdTbLine || "\u00A0"}
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: "6px" }}>
                          <div style={{ width: "39%", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {previewModel.cpsLine || "\u00A0"}
                          </div>
                          <div style={{ width: "61%", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {previewModel.labCertLine || "\u00A0"}
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: "6px" }}>
                          <div style={{ width: "39%", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {previewModel.flLine || "\u00A0"}
                          </div>
                          <div style={{ width: "61%", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {previewModel.mmLine || "\u00A0"}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-muted fs-12 py-4">Select a stone to preview its label.</div>
                  )}
                </div>
              </div>

              <div className="text-muted fs-11 mt-3 pt-2 border-top d-flex align-items-center gap-1">
                <i className="ri-information-line"></i>
                <span>
                  In Chrome Print Dialog, keep <strong>Margins: None</strong>, <strong>Scale: Default (100%)</strong>, and <strong>Headers &amp; footers: Off</strong> (Zebra paper: <strong>70 × 30 mm</strong>).
                </span>
              </div>
            </div>
          </div>
        </div>
      </ModalBody>

      <ModalFooter className="border-top py-2 px-3 d-flex justify-content-between align-items-center">
        <div className="text-muted fs-12">
          Selected: <strong className="text-dark">{selectedRows.length}</strong> stone(s) &bull;{" "}
          <strong className="text-dark">{totalLabels}</strong> label(s)
        </div>

        <div className="d-flex align-items-center gap-2">
          <Button
            color="light"
            size="sm"
            className="border"
            onClick={handleTestPrint}
            disabled={printing || !previewRow}
          >
            Test Print (1 Label)
          </Button>
          <Button
            color="primary"
            size="sm"
            onClick={handlePrintSelected}
            disabled={printing || selectedRows.length === 0}
          >
            {printing ? (
              <>
                <Spinner size="sm" className="me-1" /> Printing...
              </>
            ) : (
              <>
                <i className="ri-printer-line align-middle me-1"></i>
                Print Labels ({totalLabels})
              </>
            )}
          </Button>
          <Button color="secondary" size="sm" outline onClick={toggle} disabled={printing}>
            Close
          </Button>
        </div>
      </ModalFooter>
    </Modal>
  );
};

export default SolitaireBarcodePrintModal;

