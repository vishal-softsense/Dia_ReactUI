import React, { useEffect, useState, useMemo, useRef } from "react";
import { Container, Row, Col, Card, CardBody, CardHeader, Button, Modal, ModalHeader, ModalBody, ModalFooter, Form, Label, Input, FormFeedback, Spinner, Nav, NavItem, NavLink } from "reactstrap";
import BreadCrumb from "../../../Components/Common/BreadCrumb";
import { getSettingData, filterSettingData, submitSettingData, uploadCompanyLogo } from "../../../helpers/fakebackend_helper";
import useViewportTableHeight from "../../../helpers/useViewportTableHeight";
import {
    SETTING_MAX_DATE_KEY,
    SETTING_MIN_DATE_KEY,
    normalizeSettingDate,
    refreshSettingReportDates,
    setCachedSettingReportDates
} from "../../../helpers/reportDateDefaults";
import {
    CARAT_FORMAT_OPTIONS,
    isCaratFormatSettingName,
    normalizeCaratFormat,
    refreshCaratFormatSetting,
    setCachedCaratFormat
} from "../../../helpers/caratFormatDefaults";
import {
    ITEM_NAME_PRESETS,
    ITEM_NAME_TOKENS,
    formatDynamicItemName,
    isCustomItemNameFormat,
    isItemNameFormatSettingName,
    normalizeItemNameFormat,
    refreshItemNameFormatSetting,
    setCachedItemNameFormat
} from "../../../helpers/itemNameFormatDefaults";
import { toast, ToastContainer } from "react-toastify";
import classnames from "classnames";
import * as Yup from "yup";
import { useFormik } from "formik";
import { api } from "../../../config";
import { useTranslation } from "react-i18next";

const SettingMasterList = () => {
    const { t } = useTranslation();
    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState("COMPANY");
    const [searchQuery, setSearchQuery] = useState("");
    const [settingsList, setSettingsList] = useState([]);
    const [settingModal, setSettingModal] = useState(false);
    const [uploadingLogo, setUploadingLogo] = useState(false);
    const tableScrollRef = useRef(null);

    const resolveCompanyLogoUrl = (path) => {
        if (!path || typeof path !== "string" || !path.trim()) {
            return "";
        }
        const trimmed = path.trim();
        if (/^https?:\/\//i.test(trimmed)) {
            return trimmed;
        }
        const baseUrl = (api.API_URL || "").replace(/\/$/, "");
        if (trimmed.startsWith("/")) {
            return `${baseUrl}${trimmed}`;
        }
        return `${baseUrl}/${trimmed}`;
    };

    const handleLogoUpload = async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        const allowedExtensions = /(\.jpg|\.jpeg|\.png)$/i;
        if (!allowedExtensions.exec(file.name)) {
            toast.error("Only JPG, JPEG, or PNG files are allowed");
            return;
        }

        if (file.size > 2 * 1024 * 1024) {
            toast.error("File size must be less than 2MB");
            return;
        }

        setUploadingLogo(true);
        try {
            const formData = new FormData();
            formData.append("image", file);

            const response = await uploadCompanyLogo(formData);
            if (response && response.success) {
                settingValidation.setFieldValue("value", response.path);
                toast.success("Logo uploaded successfully. Click Save Changes to apply.");
            } else {
                toast.error(response?.message || response?.Message || "Logo upload failed");
            }
        } catch (error) {
            toast.error("Error occurred while uploading logo: " + (error.message || error));
        } finally {
            setUploadingLogo(false);
        }
    };

    const tabs = [
        { id: "COMPANY", label: "Company", icon: "ri-building-line" },
        { id: "DEFAULT STOCK SETTING", label: "Default Stock Setting", icon: "ri-settings-3-line" },
        { id: "EMAIL SETTINGS", label: "Email Settings", icon: "ri-mail-line" },
        { id: "INVOICE AND MEMO", label: "Invoice And Memo", icon: "ri-file-list-3-line" },
        { id: "LAB", label: "Lab", icon: "ri-test-tube-line" },
        { id: "ONLINE STOCK UPLOAD", label: "Online Stock Upload", icon: "ri-upload-cloud-line" },
        { id: "PACKET", label: "Packet", icon: "ri-mail-send-line" },
        { id: "REPORT", label: "Report", icon: "ri-article-line" },
        { id: "SYSTEM SETTINGS", label: "System Settings", icon: "ri-computer-line" },
        { id: "PRINT FORMAT", label: "Print Format", icon: "ri-printer-line", isExternal: true, path: "/PrintFormat/PrintFormat" },
        { id: "COLUMN ABBR", label: "Column Abbreviations", icon: "ri-character-recognition-line", isExternal: true, path: "/ColumnAbbreviations/ColumnAbbreviations" }
    ];

    useEffect(() => {
        loadTabData(activeTab);
    }, [activeTab]);

    const loadTabData = async (tab) => {
        //setLoading(true);
        setSearchQuery("");
        try {
            let response;
            if (tab === "COMPANY") {
                response = await getSettingData();
            } else {
                response = await filterSettingData(tab);
            }
            if (response.success || response.Success) {
                setSettingsList(response.data || response.Data || []);
            } else {
                toast.error(response.data || response.Data || `Failed to load ${tab} settings`);
            }
        } catch (error) {
            toast.error("Failed to load setting data");
        }
        //setLoading(false);
    };

    const handleTabChange = (tab) => {
        if (tab.isExternal) {
            window.open(tab.path, "_blank");
        } else if (activeTab !== tab.id) {
            setActiveTab(tab.id);
        }
    };

    // Standard Setting Formik setup
    const settingValidation = useFormik({
        initialValues: {
            id: 0,
            name: "",
            value: "",
            description: "",
            comment: ""
        },
        validationSchema: Yup.object().shape({
            name: Yup.string(),
            value: Yup.string().when("name", {
                is: (n) => isItemNameFormatSettingName(n),
                then: (schema) => schema.nullable(),
                otherwise: (schema) => schema.required("Value is required")
            })
        }),
        onSubmit: async (values) => {
            try {
                const payload = {
                    Id: values.id,
                    Name: values.name,
                    Value: values.value,
                    Description: values.description,
                    COMMENT: values.comment
                };
                const response = await submitSettingData(payload);
                if (response.success || response.Success) {
                    toast.success(response.data || response.Data || "Setting updated successfully");
                    if ((values.name || "").toLowerCase() === "company") {
                        localStorage.setItem("companySettingName", values.value);
                        window.dispatchEvent(new Event("companyNameUpdated"));
                    }
                    if ((values.name || "").toLowerCase() === "companyloginlogo") {
                        localStorage.setItem("companyLoginLogo", values.value);
                        window.dispatchEvent(new Event("companyLogoUpdated"));
                    }
                    const settingName = (values.name || "").toLowerCase().replace(/\s+/g, "");
                    if (settingName === "mindate" || settingName === "maxdate") {
                        const normalized = normalizeSettingDate(values.value);
                        if (settingName === "mindate") {
                            setCachedSettingReportDates(
                                normalized || values.value,
                                localStorage.getItem(SETTING_MAX_DATE_KEY)
                            );
                        } else {
                            // MaxDate must drive report To Date
                            setCachedSettingReportDates(
                                localStorage.getItem(SETTING_MIN_DATE_KEY),
                                normalized || values.value
                            );
                        }
                        // Re-read both from API so all open/next reports get latest Min/Max
                        await refreshSettingReportDates();
                    } else if (settingName === "solitairecaratformat") {
                        setCachedCaratFormat(values.value, { scope: "solitaire" });
                        await refreshCaratFormatSetting("solitaire");
                    } else if (settingName === "parcelcaratformat") {
                        setCachedCaratFormat(values.value, { scope: "parcel" });
                        await refreshCaratFormatSetting("parcel");
                    } else if (settingName === "caratformatnew" || settingName === "caratformat") {
                        setCachedCaratFormat(values.value, { scope: "default" });
                        await refreshCaratFormatSetting();
                    } else if (isItemNameFormatSettingName(settingName)) {
                        setCachedItemNameFormat(normalizeItemNameFormat(values.value));
                        await refreshItemNameFormatSetting();
                    }
                    setSettingModal(false);
                    loadTabData(activeTab);
                } else {
                    toast.error(response.data || response.Data || "Failed to update setting");
                }
            } catch (error) {
                toast.error("Error occurred while saving setting");
            }
        }
    });

    const handleEditSetting = (setting) => {
        settingValidation.setValues({
            id: setting.Id ?? setting.id ?? 0,
            name: setting.Name || setting.name || "",
            value: setting.Value ?? setting.value ?? "",
            description: setting.Description || setting.description || "",
            comment: setting.COMMENT || setting.comment || setting.Comment || ""
        });
        setSettingModal(true);
    };

    // Table search filtering
    const filteredSettings = useMemo(() => {
        return settingsList.filter(item => {
            const name = item.Name || item.name || "";
            const value = item.Value || item.value || "";
            return name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                value.toLowerCase().includes(searchQuery.toLowerCase());
        });
    }, [settingsList, searchQuery]);

    const tableMaxHeight = useViewportTableHeight(tableScrollRef, {
        bottomGap: 4,
        deps: [loading, activeTab, settingsList.length, filteredSettings.length, searchQuery],
    });

    const isPasswordSetting = (name) => {
        return name === "RapPassword" || name === "Password";
    };

    const getTabColor = (id) => {
        switch (id) {
            case "COMPANY": return "#2970FF";
            case "DEFAULT STOCK SETTING": return "#EF4444";
            case "EMAIL SETTINGS": return "#06B6D4";
            case "INVOICE AND MEMO": return "#6366F1";
            case "LAB": return "#14B8A6";
            case "ONLINE STOCK UPLOAD": return "#10B981";
            case "PACKET": return "#F59E0B";
            case "REPORT": return "#8B5CF6";
            case "SYSTEM SETTINGS": return "#EC4899";
            case "PRINT FORMAT": return "#10B981";
            case "COLUMN ABBR": return "#6B7280";
            default: return "#4A5568";
        }
    };

    const activeTabObj = tabs.find(t => t.id === activeTab) || {};

    document.title = `${t("Company Settings")} | DiaJewSoft`;

    return (
        <React.Fragment>
            <div className="page-content">
                <Container fluid>
                    <BreadCrumb title={t("Settings Master")} pageTitle="Masters" />
                    <ToastContainer autoClose={2000} />

                    <Row>
                        <Col lg={12}>
                            <Card className="shadow-lg border-0 overflow-hidden mb-0">
                                <CardHeader className="bg-transparent border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 px-3">
                                    <h5 className="card-title mb-0 fs-16 fw-semibold text-primary d-flex align-items-center gap-2">
                                        <i className="ri-settings-4-line align-middle text-primary fs-20"></i>
                                        {t("System & Company Settings Manager")}
                                    </h5>

                                    <div className="d-flex align-items-center gap-2">
                                        <div className="search-box">
                                            <input
                                                type="text"
                                                className="form-control form-control-sm"
                                                value={searchQuery}
                                                onChange={e => setSearchQuery(e.target.value)}
                                                placeholder={t("Search settings...")}
                                            />
                                            <i className="bx bx-search-alt search-icon"></i>
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardBody className="p-0">
                                    <Row className="g-0 align-items-stretch">
                                        <Col md={3} className="bg-light border-end setting-category-col">
                                            <div className="p-2 p-md-3 setting-category-pane">
                                                <p className="text-muted text-uppercase fs-11 fw-semibold mb-2">{t("Select Category")}</p>
                                                <Nav pills className="flex-column gap-1 setting-category-nav">
                                                    {tabs.map((tab) => {
                                                        const color = getTabColor(tab.id);
                                                        return (
                                                            <NavItem key={tab.id}>
                                                                <NavLink
                                                                    className={classnames("d-flex justify-content-between align-items-center py-2 px-2 border-0 rounded-3 cursor-pointer transition-all", {
                                                                        "bg-white shadow-sm text-dark border-start-3": activeTab === tab.id,
                                                                        "text-muted": activeTab !== tab.id
                                                                    })}
                                                                    onClick={() => handleTabChange(tab)}
                                                                    style={activeTab === tab.id ? { borderLeft: `4px solid ${color}` } : {}}
                                                                >
                                                                    <div className="d-flex align-items-center gap-2">
                                                                        <div
                                                                            className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                                                                            style={{ width: "26px", height: "26px", backgroundColor: `${color}15`, color: color }}
                                                                        >
                                                                            <i className={classnames(tab.icon, "fs-14")}></i>
                                                                        </div>
                                                                        <span className="fw-semibold fs-13">{t(tab.label)}</span>
                                                                    </div>
                                                                </NavLink>
                                                            </NavItem>
                                                        );
                                                    })}
                                                </Nav>
                                            </div>
                                        </Col>

                                        <Col md={9} className="d-flex flex-column">
                                            <div className="p-3 pb-2 d-flex flex-column flex-grow-1 setting-content-pane">
                                                <div className="mb-2 d-flex justify-content-between align-items-center flex-wrap gap-2 pb-2 border-bottom">
                                                    <div>
                                                        <h4 className="fw-bold mb-1 fs-18" style={{ color: getTabColor(activeTab) }}>
                                                            {t(activeTabObj.label || activeTab)} {t("Settings")}
                                                        </h4>
                                                        <p className="text-muted mb-0 fs-12">
                                                            {t("Manage values and options under the")} {t(activeTabObj.label || activeTab)} {t("category.")}
                                                        </p>
                                                    </div>
                                                </div>

                                                {loading ? (
                                                    <div className="d-flex justify-content-center align-items-center py-5">
                                                        <Spinner color="primary" />
                                                        <span className="ms-2 fw-medium text-muted">{t("Loading settings...")}</span>
                                                    </div>
                                                ) : (
                                                    <div
                                                        ref={tableScrollRef}
                                                        className="table-responsive viewport-table-scroll border rounded-2 setting-table-scroll"
                                                        style={{ maxHeight: tableMaxHeight }}
                                                    >
                                                        <table className="table table-hover align-middle table-nowrap mb-0">
                                                            <thead className="table-light sticky-top" style={{ zIndex: 2 }}>
                                                                <tr>
                                                                    <th className="py-2 fs-12 text-uppercase text-muted fw-semibold">{t("Setting Name")}</th>
                                                                    <th className="py-2 fs-12 text-uppercase text-muted fw-semibold">{t("Setting Value")}</th>
                                                                    <th className="py-2 fs-12 text-uppercase text-muted fw-semibold text-end" style={{ width: "120px" }}>{t("Actions")}</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {filteredSettings.length > 0 ? (
                                                                    filteredSettings.map((item, idx) => (
                                                                        <tr key={item.Id ?? item.id ?? idx}>
                                                                            <td className="fw-medium text-body">{item.Name || item.name}</td>
                                                                            <td>
                                                                                {isPasswordSetting(item.Name || item.name) ? (
                                                                                    <span className="badge bg-secondary-subtle text-secondary px-2">••••••••</span>
                                                                                ) : isItemNameFormatSettingName(item.Name || item.name) ? (
                                                                                    isCustomItemNameFormat(item.Value ?? item.value) ? (
                                                                                        <span className="badge bg-info-subtle text-info px-2 font-monospace">
                                                                                            {item.Value ?? item.value}
                                                                                        </span>
                                                                                    ) : (
                                                                                        <span className="badge bg-secondary-subtle text-secondary px-2">
                                                                                            {t("Default (As-Is)")}
                                                                                        </span>
                                                                                    )
                                                                                ) : (
                                                                                    <span className="text-muted">{item.Value ?? item.value ?? ""}</span>
                                                                                )}
                                                                            </td>
                                                                            <td className="text-end">
                                                                                <Button
                                                                                    color="soft-primary"
                                                                                    size="sm"
                                                                                    onClick={() => handleEditSetting(item)}
                                                                                    title={t("Edit Setting")}
                                                                                    className="btn-soft-primary border-0"
                                                                                    style={{ color: getTabColor(activeTab), backgroundColor: `${getTabColor(activeTab)}15` }}
                                                                                >
                                                                                    <i className="ri-edit-line me-1"></i> {t("Edit")}
                                                                                </Button>
                                                                            </td>
                                                                        </tr>
                                                                    ))
                                                                ) : (
                                                                    <tr>
                                                                        <td colSpan="3" className="text-center py-4 text-muted">{t("No settings found matching your search.")}</td>
                                                                    </tr>
                                                                )}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                )}
                                            </div>
                                        </Col>
                                    </Row>
                                </CardBody>
                            </Card>
                        </Col>
                    </Row>

                    {/* Standard edit setting Modal */}
                    <Modal isOpen={settingModal} toggle={() => setSettingModal(false)} centered>
                        <ModalHeader
                            className="bg-primary p-3"
                            toggle={() => setSettingModal(false)}
                            close={<button className="btn-close btn-close-white" onClick={() => setSettingModal(false)}></button>}
                        >
                            <span className="text-white">{t("Edit Company Setting")}</span>
                        </ModalHeader>
                        <Form onSubmit={settingValidation.handleSubmit}>
                            <ModalBody>
                                <div className="mb-3">
                                    <Label className="form-label">{t("Setting Name")}</Label>
                                    <Input
                                        type="text"
                                        name="name"
                                        value={settingValidation.values.name}
                                        disabled
                                        className="bg-light"
                                    />
                                </div>
                                <div className="mb-3">
                                    <Label className="form-label">{t("Setting Value")}</Label>
                                    {isCaratFormatSettingName(settingValidation.values.name) ? (
                                        <Input
                                            type="select"
                                            name="value"
                                            value={normalizeCaratFormat(settingValidation.values.value)}
                                            onChange={settingValidation.handleChange}
                                            onBlur={settingValidation.handleBlur}
                                            invalid={settingValidation.touched.value && !!settingValidation.errors.value}
                                        >
                                            {CARAT_FORMAT_OPTIONS.map((opt) => (
                                                <option key={opt.value} value={opt.value}>
                                                    {opt.label}
                                                </option>
                                            ))}
                                        </Input>
                                    ) : isItemNameFormatSettingName(settingValidation.values.name) ? (
                                        <div>
                                            <div className="mb-2 d-flex align-items-center justify-content-between gap-2">
                                                <Label className="form-label mb-0 text-muted small">
                                                    {t("Preset Format")}
                                                </Label>
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-soft-secondary"
                                                    onClick={() => settingValidation.setFieldValue("value", "")}
                                                >
                                                    {t("Reset to Default")}
                                                </button>
                                            </div>
                                            <Input
                                                type="select"
                                                className="mb-2"
                                                value={
                                                    ITEM_NAME_PRESETS.some(
                                                        (p) => p.value === (settingValidation.values.value || "")
                                                    )
                                                        ? (settingValidation.values.value || "")
                                                        : "__CUSTOM__"
                                                }
                                                onChange={(e) => {
                                                    if (e.target.value !== "__CUSTOM__") {
                                                        settingValidation.setFieldValue("value", e.target.value);
                                                    }
                                                }}
                                            >
                                                {ITEM_NAME_PRESETS.map((preset) => (
                                                    <option key={preset.label} value={preset.value}>
                                                        {preset.label}{preset.value ? ` — ${preset.value}` : ""}
                                                    </option>
                                                ))}
                                                <option value="__CUSTOM__">{t("Custom Format")}</option>
                                            </Input>
                                            <Input
                                                type="text"
                                                name="value"
                                                placeholder={t("Leave blank for Default ItemName, or use tokens like {ItemName} {LotNo} {Size}")}
                                                value={settingValidation.values.value || ""}
                                                onChange={settingValidation.handleChange}
                                                onBlur={settingValidation.handleBlur}
                                                invalid={settingValidation.touched.value && !!settingValidation.errors.value}
                                            />
                                            <div className="mt-2">
                                                <div className="text-muted small mb-1">
                                                    {t("Click to append token:")}
                                                </div>
                                                <div className="d-flex flex-wrap gap-1">
                                                    {ITEM_NAME_TOKENS.map((item) => (
                                                        <button
                                                            key={item.token}
                                                            type="button"
                                                            title={item.description}
                                                            className="btn btn-sm btn-soft-primary py-0 px-2"
                                                            onClick={() => {
                                                                const current = String(settingValidation.values.value || "").trimEnd();
                                                                const next = current ? `${current} ${item.token}` : item.token;
                                                                settingValidation.setFieldValue("value", next);
                                                            }}
                                                        >
                                                            + {item.token}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                            <div className="mt-2 p-2 rounded bg-light-subtle border">
                                                <div className="text-muted small">{t("Live Preview (Forms & Invoices):")}</div>
                                                <div className="fw-semibold text-primary mt-1">
                                                    {isCustomItemNameFormat(settingValidation.values.value)
                                                        ? formatDynamicItemName(
                                                            "MARQUISE + 7 COLL-A",
                                                            {
                                                                lotNo: "+ 7 MQ COLL-A",
                                                                size: "+ 7",
                                                                shape: "MARQUISE",
                                                                color: "D",
                                                                clarity: "COLL-A",
                                                                sieve: "-11",
                                                                lab: "GIA",
                                                                certNo: "2195481234"
                                                            },
                                                            settingValidation.values.value
                                                        )
                                                        : "MARQUISE + 7 COLL-A (Default unchanged)"}
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <Input
                                            type={isPasswordSetting(settingValidation.values.name) ? "password" : "text"}
                                            name="value"
                                            placeholder={t("Enter setting value")}
                                            value={settingValidation.values.value}
                                            onChange={settingValidation.handleChange}
                                            onBlur={settingValidation.handleBlur}
                                            invalid={settingValidation.touched.value && !!settingValidation.errors.value}
                                        />
                                    )}
                                    {settingValidation.touched.value && settingValidation.errors.value ? (
                                        <FormFeedback type="invalid">{settingValidation.errors.value}</FormFeedback>
                                    ) : null}
                                </div>

                                {(settingValidation.values.name || "").toLowerCase() === "companyloginlogo" && (
                                    <div className="mb-3">
                                        <Label className="form-label">{t("Company Logo Image")}</Label>
                                        <div className="d-flex flex-column align-items-center gap-2 p-3 border border-dashed rounded bg-light">
                                            {uploadingLogo ? (
                                                <div className="text-center py-3">
                                                    <Spinner size="sm" color="primary" className="me-2" />
                                                    <span>{t("Uploading logo...")}</span>
                                                </div>
                                            ) : (
                                                <>
                                                    {settingValidation.values.value ? (
                                                        <img
                                                            src={resolveCompanyLogoUrl(settingValidation.values.value)}
                                                            alt="Company Logo Preview"
                                                            style={{ maxHeight: "80px", maxWidth: "150px", objectFit: "contain", borderRadius: "4px", backgroundColor: "#fff", padding: "4px" }}
                                                            onError={(e) => {
                                                                e.target.onerror = null;
                                                                e.target.src = "https://placehold.co/150x80?text=No+Preview";
                                                            }}
                                                        />
                                                    ) : (
                                                        <div className="text-muted fs-12">{t("No logo selected")}</div>
                                                    )}
                                                    <input
                                                        type="file"
                                                        accept=".jpg,.jpeg,.png"
                                                        className="d-none"
                                                        id="logo-upload-input"
                                                        onChange={handleLogoUpload}
                                                    />
                                                    <Button
                                                        color="primary"
                                                        size="sm"
                                                        type="button"
                                                        className="mt-2"
                                                        onClick={() => document.getElementById("logo-upload-input").click()}
                                                    >
                                                        <i className="ri-upload-2-fill me-1"></i> Choose Logo File
                                                    </Button>
                                                    <span className="text-muted fs-11">{t("JPG, JPEG, PNG (Max 2MB)")}</span>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </ModalBody>
                            <ModalFooter>
                                <Button type="button" color="light" onClick={() => setSettingModal(false)}>{t("Close")}</Button>
                                <Button type="submit" color="primary">{t("Save Changes")}</Button>
                            </ModalFooter>
                        </Form>
                    </Modal>

                </Container>
            </div>
            <style>{`
                .setting-table-scroll {
                    min-height: 0;
                }
                @media (min-width: 768px) {
                    .setting-category-pane {
                        max-height: calc(100vh - 235px);
                        overflow-y: auto;
                        scrollbar-width: thin;
                    }
                    .setting-content-pane {
                        min-height: 0;
                    }
                }
                @media (max-width: 767.98px) {
                    .setting-category-col {
                        border-right: 0 !important;
                        border-bottom: 1px solid var(--vz-border-color, #dee2e6);
                    }
                    .setting-category-nav {
                        display: grid !important;
                        grid-template-columns: repeat(auto-fill, minmax(165px, 1fr));
                        gap: 6px !important;
                    }
                    .setting-table-scroll {
                        min-height: clamp(240px, 48vh, 420px);
                    }
                }
            `}</style>
        </React.Fragment>
    );
};

export default SettingMasterList;
