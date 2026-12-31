import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Container, Row, Col, Card, CardBody, CardHeader, Button, FormGroup, Label, Input } from "reactstrap";
import BreadCrumb from "../../../Components/Common/BreadCrumb";
import { getParcelItemMasterDropdowns, checkLotNoExists, addParcelItemMaster } from "../../../helpers/fakebackend_helper";
import { toast, ToastContainer } from 'react-toastify';
import Select from "react-select";
import { sanitizeCaratInput } from "../../../helpers/caratFormatDefaults";
import { useCaratFormat } from "../../../Components/Hooks/useCaratFormat";
import { useItemNameFormat } from "../../../Components/Hooks/useItemNameFormat";

const ParcelItemMasterAdd = () => {
    const { t } = useTranslation();
    const { caratFormat } = useCaratFormat();
    const { isCustomFormat: isCustomItemNameFormat, formatItemName: formatDynamicItemName } = useItemNameFormat();
    const navigate = useNavigate();
    const [dropdowns, setDropdowns] = useState({
        shape: [],
        color: [],
        size: [],
        clarity: [],
        sieve: [],
        itemGroup: [],
        category: [],
        productType: []
    });

    const [form, setForm] = useState({
        lotNo: "",
        shapeId: "",
        colorId: "",
        clarityId: "",
        sizeId: "",
        sieveId: "",
        itemName: "",
        itemGroupID: "",
        category: "",
        instruction: "Polished", // StockSubType (Polished/Makeble/Rough)
        productType: "", // Grown/Process Type
        weight: 0,
        pcs: 0,
        pDollorRate: 0, // USD to INR Rate / BaseRate
        purchaseRate: 0, // Purchase/Cost Price USD/Carats
        purchaseAmount: 0, // Purchase/Cost USD Amount
        masterCurrencyRate: 0, // Purchase/Cost Price INR/Carats
        masterCurrencyAmount: 0, // Purchase/Cost INR Amount
        askingRate: 0, // Asking Price USD/Carats
        askingAmount: 0, // Asking USD Amount
        askingINR: 0, // Asking Price INR/Carats
        askingINRAmt: 0, // Asking INR Amount
        publicCommnets: "" // Description
    });

    const [submitting, setSubmitting] = useState(false);
    const [lotNoExists, setLotNoExists] = useState(false);
    const [errors, setErrors] = useState({});

    useEffect(() => {
        loadDropdowns();
    }, []);

    const loadDropdowns = async () => {
        try {
            const response = await getParcelItemMasterDropdowns();
            if (response.success || response.Success) {
                const data = response.data || response.Data || {};
                setDropdowns({
                    shape: data.shape || [],
                    color: data.color || [],
                    size: data.size || [],
                    clarity: data.clarity || [],
                    sieve: data.sieve || [],
                    itemGroup: data.itemGroup || [],
                    category: data.category || [],
                    productType: data.productType || []
                });
            }
        } catch (e) {
            console.error(e);
            toast.error("Failed to load dropdowns");
        }
    };
    useEffect(() => {
        const shapeItem = dropdowns.shape.find(x => x.id == form.shapeId || x.ID == form.shapeId);
        const shapeName = shapeItem?.textName || shapeItem?.name || shapeItem?.id || shapeItem?.ID || "";

        const colorItem = dropdowns.color.find(x => x.id == form.colorId || x.ID == form.colorId);
        const colorName = colorItem?.textName || colorItem?.name || colorItem?.id || colorItem?.ID || "";

        const sizeItem = dropdowns.size.find(x => x.id == form.sizeId || x.ID == form.sizeId);
        const sizeName = sizeItem?.textName || sizeItem?.name || sizeItem?.id || sizeItem?.ID || "";

        const clarityItem = dropdowns.clarity.find(x => x.id == form.clarityId || x.ID == form.clarityId);
        const clarityName = clarityItem?.textName || clarityItem?.name || clarityItem?.id || clarityItem?.ID || "";

        const dynamicName = [shapeName, colorName, sizeName, clarityName].filter(Boolean).join(" ");
        setForm(prev => ({
            ...prev,
            itemName: dynamicName
        }));
    }, [form.shapeId, form.colorId, form.sizeId, form.clarityId, dropdowns]);

    // Perform calculations when weights, rates, or baseRates change
    const handleValueChange = (field, value) => {
        const cleanVal = field === "weight" ? sanitizeCaratInput(value, caratFormat) : (parseFloat(value) || 0);
        setForm(prev => {
            const updated = { ...prev, [field]: cleanVal };
            const wNum = parseFloat(updated.weight) || 0;

            // Purchase calculations
            if (field === "weight" || field === "purchaseRate" || field === "pDollorRate") {
                updated.purchaseAmount = wNum * updated.purchaseRate;
                updated.masterCurrencyRate = updated.purchaseRate * updated.pDollorRate;
                updated.masterCurrencyAmount = updated.masterCurrencyRate * wNum;
            }

            // Asking calculations
            if (field === "weight" || field === "askingRate" || field === "pDollorRate") {
                updated.askingAmount = wNum * updated.askingRate;
                updated.askingINR = updated.askingRate * updated.pDollorRate;
                updated.askingINRAmt = updated.askingINR * wNum;
            }

            return updated;
        });
    };

    const handleTextChange = (field, value) => {
        setForm(prev => ({
            ...prev,
            [field]: value
        }));
    };

    const handleLotNoBlur = async () => {
        if (!form.lotNo.trim()) {
            setErrors(prev => ({ ...prev, lotNo: true }));
            return;
        }
        setErrors(prev => ({ ...prev, lotNo: false }));
        try {
            const response = await checkLotNoExists(form.lotNo.trim());
            if (response.success || response.Success) {
                const exists = response.exists || response.Exists || false;
                setLotNoExists(exists);
                if (exists) {
                    toast.warning(t("LotNo Already Exists"));
                }
            }
        } catch (error) {
            const errMsg = typeof error === 'string' ? error : (error.response?.data?.message || error.response?.data?.Message || "Error checking LotNo existence");
            toast.error(errMsg);
            console.error("Error checking LotNo existence", error);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        let currentErrors = {};
        if (!form.lotNo.trim()) currentErrors.lotNo = true;
        if (!String(form.category || "").trim()) currentErrors.category = true;
        if (!String(form.instruction || "").trim()) currentErrors.instruction = true;
        if (!String(form.productType || "").trim()) currentErrors.productType = true;

        setErrors(currentErrors);

        if (Object.keys(currentErrors).length > 0) {
            toast.error(t("Please fill all required fields"));
            return;
        }
        if (lotNoExists) {
            toast.error(t("LotNo Already Exists"));
            return;
        }

        setSubmitting(true);
        try {
            const payload = { ...form, weight: parseFloat(form.weight) || 0 };
            const response = await addParcelItemMaster(payload);
            if (response.success || response.Success) {
                navigate("/parcel/list-ParcelItemMaster", { state: { successMessage: response.message || response.Message || "Parcel Item saved successfully." } });
            } else {
                toast.error(response.message || response.Message || "Failed to add parcel item");
            }
        } catch (error) {
            const errMsg = typeof error === 'string' ? error : (error.response?.data?.message || error.response?.data?.Message || "An error occurred while adding");
            toast.error(errMsg);
        }
        setSubmitting(false);
    };

    // Map dropdown arrays to react-select options
    const shapeOptions = dropdowns.shape.map(item => ({
        value: item.id || item.ID,
        label: item.textName || item.name || item.id || item.ID
    }));
    const colorOptions = dropdowns.color.map(item => ({
        value: item.id || item.ID,
        label: item.textName || item.name || item.id || item.ID
    }));
    const clarityOptions = dropdowns.clarity.map(item => ({
        value: item.id || item.ID,
        label: item.textName || item.name || item.id || item.ID
    }));
    const sizeOptions = dropdowns.size.map(item => ({
        value: item.id || item.ID,
        label: item.textName || item.name || item.id || item.ID
    }));
    const sieveOptions = dropdowns.sieve.map(item => ({
        value: item.id || item.ID,
        label: item.textName || item.name || item.id || item.ID
    }));
    const itemGroupOptions = dropdowns.itemGroup.map(item => ({
        value: item.id || item.ID,
        label: item.textName || item.name || item.id || item.ID
    }));

    const toSelectOptions = (list) => (list || []).map(item => ({
        value: item.id ?? item.ID ?? "",
        label: item.textName || item.name || item.Name || item.id || item.ID || ""
    }));
    const requiredClassificationFields = [
        {
            key: "category",
            label: t("Stock Type"),
            placeholder: t("Select Category"),
            errorMsg: t("Please select Stock Type"),
            options: toSelectOptions(dropdowns.category)
        },
        {
            key: "instruction",
            label: t("Stock SubType"),
            placeholder: t("Select Stock SubType"),
            errorMsg: t("Please select Stock SubType"),
            options: [
                { value: "Polished", label: t("Polished") },
                { value: "Makeble", label: t("Makeble") },
                { value: "Rough", label: t("Rough") }
            ]
        },
        {
            key: "productType",
            label: t("Grown / Process Type"),
            placeholder: t("Select Product Type"),
            errorMsg: t("Please select Grown/Process Type"),
            options: toSelectOptions(dropdowns.productType)
        }
    ];

    document.title = `${t("Add Parcel Item Master")} | DiaJewSoft`;

    return (
        <React.Fragment>
            <div className="page-content">
                <Container fluid>
                    <BreadCrumb title={t("Add Parcel Item Master")} pageTitle={t("Stock & Account")} />

                    <form onSubmit={handleSubmit}>
                        <Card>
                            <CardHeader className="d-flex align-items-center">
                                <h5 className="card-title mb-0 flex-grow-1 fw-bold text-primary">{t("Parcel Item Details")}</h5>
                                <div className="d-flex gap-2">
                                    <Button color="light" type="button" onClick={() => navigate("/parcel/list-ParcelItemMaster")}>{t("Cancel")}</Button>
                                    <Button color="primary" type="submit" disabled={submitting}>
                                        {submitting ? t("Submitting...") : t("Submit")}
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardBody>
                                <Row>
                                    <Col md={3}>
                                        <FormGroup>
                                            <Label>{t("Stock ID / LotNo")} <span className="text-danger">*</span></Label>
                                            <Input
                                                type="text"
                                                className={`form-control ${lotNoExists || errors.lotNo ? 'is-invalid' : ''}`}
                                                placeholder={t("Stock ID/ LotNo")}
                                                value={form.lotNo}
                                                onChange={(e) => {
                                                    handleTextChange("lotNo", e.target.value);
                                                    if (e.target.value.trim()) setErrors(prev => ({ ...prev, lotNo: false }));
                                                }}
                                                onBlur={handleLotNoBlur}
                                            />
                                            {errors.lotNo && !lotNoExists && <div className="invalid-feedback">{t("Enter Stock ID/LotNo")}</div>}
                                            {lotNoExists && <div className="invalid-feedback">{t("LotNo Already Exists")}</div>}
                                        </FormGroup>
                                    </Col>
                                </Row>

                                <Row>
                                    <Col md={2}>
                                        <FormGroup>
                                            <Label>{t("Shape")}</Label>
                                            <Select
                                                value={shapeOptions.find(opt => opt.value == form.shapeId) || null}
                                                onChange={(selected) => handleTextChange("shapeId", selected ? selected.value : "")}
                                                options={shapeOptions}
                                                placeholder={t("Select Shape")}
                                                isSearchable={true}
                                                isClearable={true}
                                                classNamePrefix="react-select"
                                            />
                                        </FormGroup>
                                    </Col>
                                    <Col md={2}>
                                        <FormGroup>
                                            <Label>{t("Color")}</Label>
                                            <Select
                                                value={colorOptions.find(opt => opt.value == form.colorId) || null}
                                                onChange={(selected) => handleTextChange("colorId", selected ? selected.value : "")}
                                                options={colorOptions}
                                                placeholder={t("Select Color")}
                                                isSearchable={true}
                                                isClearable={true}
                                                classNamePrefix="react-select"
                                            />
                                        </FormGroup>
                                    </Col>
                                    <Col md={2}>
                                        <FormGroup>
                                            <Label>{t("Clarity")}</Label>
                                            <Select
                                                value={clarityOptions.find(opt => opt.value == form.clarityId) || null}
                                                onChange={(selected) => handleTextChange("clarityId", selected ? selected.value : "")}
                                                options={clarityOptions}
                                                placeholder={t("Select Clarity")}
                                                isSearchable={true}
                                                isClearable={true}
                                                classNamePrefix="react-select"
                                            />
                                        </FormGroup>
                                    </Col>
                                    <Col md={2}>
                                        <FormGroup>
                                            <Label>{t("Size")}</Label>
                                            <Select
                                                value={sizeOptions.find(opt => opt.value == form.sizeId) || null}
                                                onChange={(selected) => handleTextChange("sizeId", selected ? selected.value : "")}
                                                options={sizeOptions}
                                                placeholder={t("Select Size")}
                                                isSearchable={true}
                                                isClearable={true}
                                                classNamePrefix="react-select"
                                            />
                                        </FormGroup>
                                    </Col>
                                    <Col md={2}>
                                        <FormGroup>
                                            <Label>{t("Sieve/MM")}</Label>
                                            <Select
                                                value={sieveOptions.find(opt => opt.value == form.sieveId) || null}
                                                onChange={(selected) => handleTextChange("sieveId", selected ? selected.value : "")}
                                                options={sieveOptions}
                                                placeholder={t("Select Sieve")}
                                                isSearchable={true}
                                                isClearable={true}
                                                classNamePrefix="react-select"
                                            />
                                        </FormGroup>
                                    </Col>
                                </Row>

                                <Row>
                                    <Col md={4}>
                                        <FormGroup>
                                            <Label>{t("Stock Name")}</Label>
                                            <Input
                                                type="text"
                                                placeholder={t("Stock Name")}
                                                value={form.itemName}
                                                onChange={(e) => handleTextChange("itemName", e.target.value)}
                                            />
                                            {isCustomItemNameFormat && (
                                                <div className="form-text text-info">
                                                    {t("Forms & Invoices Display:")}{" "}
                                                    <strong>{formatDynamicItemName(form.itemName, form)}</strong>
                                                </div>
                                            )}
                                        </FormGroup>
                                    </Col>
                                    <Col md={3}>
                                        <FormGroup>
                                            <Label>{t("Stock GroupID")}</Label>
                                            <Select
                                                value={itemGroupOptions.find(opt => opt.value == form.itemGroupID) || null}
                                                onChange={(selected) => handleTextChange("itemGroupID", selected ? selected.value : "")}
                                                options={itemGroupOptions}
                                                placeholder={t("Select Group")}
                                                isSearchable={true}
                                                isClearable={true}
                                                classNamePrefix="react-select"
                                            />
                                        </FormGroup>
                                    </Col>
                                    <Col md={5}>
                                        <FormGroup>
                                            <Label>{t("Description")}</Label>
                                            <Input
                                                type="textarea"
                                                rows="2"
                                                placeholder={t("Description")}
                                                value={form.publicCommnets}
                                                onChange={(e) => handleTextChange("publicCommnets", e.target.value)}
                                            />
                                        </FormGroup>
                                    </Col>
                                </Row>

                                <hr className="my-4" />

                                <Row>
                                    {requiredClassificationFields.map((cfg) => (
                                        <Col md={4} key={cfg.key}>
                                            <FormGroup>
                                                <Label>{cfg.label} <span className="text-danger">*</span></Label>
                                                <select
                                                    className={`form-select ${errors[cfg.key] ? 'is-invalid' : ''}`}
                                                    value={form[cfg.key]}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        handleTextChange(cfg.key, val);
                                                        setErrors(prev => ({ ...prev, [cfg.key]: !String(val || "").trim() }));
                                                    }}
                                                    onBlur={() => {
                                                        if (!String(form[cfg.key] || "").trim()) {
                                                            setErrors(prev => ({ ...prev, [cfg.key]: true }));
                                                        }
                                                    }}
                                                >
                                                    <option value="">{cfg.placeholder}</option>
                                                    {cfg.options.map((opt, index) => (
                                                        <option key={index} value={opt.value}>
                                                            {opt.label}
                                                        </option>
                                                    ))}
                                                </select>
                                                {errors[cfg.key] && <div className="invalid-feedback d-block">{cfg.errorMsg}</div>}
                                            </FormGroup>
                                        </Col>
                                    ))}
                                </Row>

                                <hr className="my-4" />

                                <Row>
                                    <Col md={4}>
                                        <FormGroup>
                                            <Label>{t("Opening Weight / Carats")}</Label>
                                            <Input
                                                type="text"
                                                inputMode="decimal"
                                                className="text-end"
                                                value={form.weight === 0 ? "" : form.weight}
                                                onChange={(e) => handleValueChange("weight", e.target.value)}
                                            />
                                        </FormGroup>
                                    </Col>
                                    <Col md={4}>
                                        <FormGroup>
                                            <Label>{t("Opening Pcs")}</Label>
                                            <Input
                                                type="number"
                                                className="text-end"
                                                value={form.pcs === 0 ? "" : form.pcs}
                                                onChange={(e) => handleValueChange("pcs", e.target.value)}
                                            />
                                        </FormGroup>
                                    </Col>
                                    <Col md={4}>
                                        <FormGroup>
                                            <Label>{t("Base Currency Rate")}</Label>
                                            <Input
                                                type="number"
                                                step="any"
                                                className="text-end"
                                                value={form.pDollorRate === 0 ? "" : form.pDollorRate}
                                                onChange={(e) => handleValueChange("pDollorRate", e.target.value)}
                                            />
                                        </FormGroup>
                                    </Col>
                                </Row>

                                <Row className="mt-3">
                                    <Col md={6}>
                                        <FormGroup>
                                            <Label>{t("Purchase / Cost Price (USD / Carat)")}</Label>
                                            <Input
                                                type="number"
                                                step="any"
                                                className="text-end"
                                                value={form.purchaseRate === 0 ? "" : form.purchaseRate}
                                                onChange={(e) => handleValueChange("purchaseRate", e.target.value)}
                                            />
                                        </FormGroup>
                                    </Col>
                                    <Col md={6}>
                                        <FormGroup>
                                            <Label>{t("Purchase / Cost USD Amount")}</Label>
                                            <Input
                                                type="number"
                                                step="any"
                                                className="text-end bg-light"
                                                value={form.purchaseAmount.toFixed(2)}
                                                readOnly
                                            />
                                        </FormGroup>
                                    </Col>
                                </Row>

                                <Row className="mt-3">
                                    <Col md={6}>
                                        <FormGroup>
                                            <Label>{t("Purchase / Cost Price (INR / Carat)")}</Label>
                                            <Input
                                                type="number"
                                                step="any"
                                                className="text-end bg-light"
                                                value={form.masterCurrencyRate.toFixed(2)}
                                                readOnly
                                            />
                                        </FormGroup>
                                    </Col>
                                    <Col md={6}>
                                        <FormGroup>
                                            <Label>{t("Purchase / Cost INR Amount")}</Label>
                                            <Input
                                                type="number"
                                                step="any"
                                                className="text-end bg-light"
                                                value={form.masterCurrencyAmount.toFixed(2)}
                                                readOnly
                                            />
                                        </FormGroup>
                                    </Col>
                                </Row>

                                <hr className="my-4" />

                                <Row>
                                    <Col md={6}>
                                        <FormGroup>
                                            <Label>{t("Asking Price (USD / Carat)")}</Label>
                                            <Input
                                                type="number"
                                                step="any"
                                                className="text-end"
                                                value={form.askingRate === 0 ? "" : form.askingRate}
                                                onChange={(e) => handleValueChange("askingRate", e.target.value)}
                                            />
                                        </FormGroup>
                                    </Col>
                                    <Col md={6}>
                                        <FormGroup>
                                            <Label>{t("Asking USD Amount")}</Label>
                                            <Input
                                                type="number"
                                                step="any"
                                                className="text-end bg-light"
                                                value={form.askingAmount.toFixed(2)}
                                                readOnly
                                            />
                                        </FormGroup>
                                    </Col>
                                </Row>

                                <Row className="mt-3">
                                    <Col md={6}>
                                        <FormGroup>
                                            <Label>{t("Asking Price (INR / Carat)")}</Label>
                                            <Input
                                                type="number"
                                                step="any"
                                                className="text-end bg-light"
                                                value={form.askingINR.toFixed(2)}
                                                readOnly
                                            />
                                        </FormGroup>
                                    </Col>
                                    <Col md={6}>
                                        <FormGroup>
                                            <Label>{t("Asking INR Amount")}</Label>
                                            <Input
                                                type="number"
                                                step="any"
                                                className="text-end bg-light"
                                                value={form.askingINRAmt.toFixed(2)}
                                                readOnly
                                            />
                                        </FormGroup>
                                    </Col>
                                </Row>
                            </CardBody>
                        </Card>
                    </form>
                </Container>
            </div>
            <ToastContainer autoClose={2000} />
        </React.Fragment>
    );
};

export default ParcelItemMasterAdd;