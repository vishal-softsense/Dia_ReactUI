import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Container, Row, Col, Card, CardBody, CardHeader, Button } from "reactstrap";
import BreadCrumb from "../../../Components/Common/BreadCrumb";
import TableContainer from "../../../Components/Common/TableContainer";
import DeleteModal from "../../../Components/Common/DeleteModal";
import { getJewDesignList, deleteJewDesign } from "../../../helpers/fakebackend_helper";
import { exportToExcel } from "../../../helpers/excel_helper";
import { toast, ToastContainer } from "react-toastify";
import { formatCarat, truncateCaratNumber } from "../../../helpers/caratFormatDefaults";
import { useCaratFormat } from "../../../Components/Hooks/useCaratFormat";

const JewDesignMasterList = () => {
    const { t } = useTranslation();
    const { caratFormat } = useCaratFormat();
    const navigate = useNavigate();
    const location = useLocation();

    const [designs, setDesigns] = useState([]);
    const [filteredRows, setFilteredRows] = useState(null);
    const [loading, setLoading] = useState(true);
    const [deleteModal, setDeleteModal] = useState(false);
    const [itemToDelete, setItemToDelete] = useState(null);
    const [deleteLabel, setDeleteLabel] = useState("");

    const fetchDesigns = useCallback(async () => {
        setLoading(true);
        try {
            const response = await getJewDesignList();
            const success = response?.success ?? response?.Success;
            if (success) {
                const data = response?.data || response?.Data || [];
                setDesigns(Array.isArray(data) ? [...data].reverse() : []);
            } else {
                toast.error(
                    response?.message ||
                    response?.Message ||
                    response?.data?.Message ||
                    "Failed to fetch jewellery designs."
                );
            }
        } catch (error) {
            const errMsg =
                typeof error === "string"
                    ? error
                    : error?.response?.data?.message ||
                      error?.response?.data?.Message ||
                      "Failed to fetch jewellery designs.";
            toast.error(errMsg);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (location.state?.successMessage) {
            toast.success(location.state.successMessage);
            window.history.replaceState({}, document.title);
        }
        fetchDesigns();
    }, [location.state, fetchDesigns]);

    const handleDeleteClick = (id, designId) => {
        setItemToDelete(id);
        setDeleteLabel(designId || "");
        setDeleteModal(true);
    };

    const handleDeleteConfirm = async () => {
        if (!itemToDelete) return;
        try {
            const response = await deleteJewDesign(itemToDelete);
            const success = response?.success ?? response?.Success;
            if (success) {
                toast.success(
                    response?.message ||
                    response?.Message ||
                    "Jewellery design deleted successfully."
                );
                fetchDesigns();
            } else {
                toast.error(
                    response?.message ||
                    response?.Message ||
                    "Failed to delete jewellery design."
                );
            }
        } catch (error) {
            const errMsg =
                typeof error === "string"
                    ? error
                    : error?.response?.data?.message ||
                      error?.response?.data?.Message ||
                      "Failed to delete jewellery design.";
            toast.error(errMsg);
        } finally {
            setDeleteModal(false);
            setItemToDelete(null);
        }
    };

    const handleExportExcel = async () => {
        const exportSource = Array.isArray(filteredRows) ? filteredRows : designs;
        if (exportSource.length === 0) {
            toast.warning("No data available to export");
            return;
        }

        const headers = [
            "Design",
            "Metal Type",
            "Purity",
            "Gross Weight",
            "Net Weight",
            "Metal Amount",
            "Diamond Carat",
            "Diamond Amount",
            "Stone Carat",
            "Stone Amount",
            "Making Amount",
        ];

        const rows = exportSource.map((item) => [
            item.designID || item.DesignID || "",
            item.metalType || item.MetalType || "",
            item.purity || item.Purity || "",
            Number(item.grossWeight ?? item.GrossWeight ?? 0).toFixed(3),
            Number(item.netWeight ?? item.NetWeight ?? 0).toFixed(3),
            Number(item.totalMetalAmount ?? item.TotalMetalAmount ?? 0).toFixed(2),
            truncateCaratNumber(item.totalDiamondCarat ?? item.TotalDiamondCarat ?? 0, caratFormat),
            Number(item.totalDiamondAmount ?? item.TotalDiamondAmount ?? 0).toFixed(2),
            truncateCaratNumber(item.totalStoneCarat ?? item.TotalStoneCarat ?? 0, caratFormat),
            Number(item.totalStoneAmount ?? item.TotalStoneAmount ?? 0).toFixed(2),
            Number(item.totalMakingCharges ?? item.TotalMakingCharges ?? 0).toFixed(2),
        ]);

        const result = await exportToExcel(
            headers,
            rows,
            "JewelleryDesignMaster",
            "JewelleryDesignMasterList"
        );

        if (!result.success) {
            toast.error("Failed to generate Excel file.");
        }
    };

    const columns = useMemo(
        () => [
            {
                header: t("Action"),
                id: "action",
                enableColumnFilter: false,
                cell: (cellProps) => {
                    const row = cellProps.row.original;
                    const id = row.id ?? row.ID;
                    const designId = row.designID || row.DesignID || "";
                    return (
                        <div className="d-flex gap-2">
                            <button
                                className="btn btn-soft-primary btn-sm border-0 d-inline-flex align-items-center justify-content-center"
                                style={{ width: "32px", height: "32px", padding: "0" }}
                                onClick={() => navigate(`/master/edit-jewellery-design?id=${id}`)}
                                title={t("Edit")}
                            >
                                <i className="ri-pencil-fill" style={{ fontSize: "14px" }}></i>
                            </button>
                            <button
                                className="btn btn-soft-danger btn-sm border-0 d-inline-flex align-items-center justify-content-center"
                                style={{ width: "32px", height: "32px", padding: "0" }}
                                onClick={() => handleDeleteClick(id, designId)}
                                title={t("Delete")}
                            >
                                <i className="ri-delete-bin-fill" style={{ fontSize: "14px" }}></i>
                            </button>
                        </div>
                    );
                },
            },
            {
                header: t("Design"),
                accessorKey: "designID",
                accessorFn: (row) => row.designID || row.DesignID || "",
                enableColumnFilter: true,
            },
            {
                header: t("Metal Type"),
                accessorKey: "metalType",
                accessorFn: (row) => row.metalType || row.MetalType || "",
                enableColumnFilter: true,
            },
            {
                header: t("Purity"),
                accessorKey: "purity",
                accessorFn: (row) => row.purity || row.Purity || "",
                enableColumnFilter: true,
            },
            {
                header: t("Gross Weight"),
                accessorKey: "grossWeight",
                accessorFn: (row) => row.grossWeight ?? row.GrossWeight ?? 0,
                enableColumnFilter: true,
                cell: (cellProps) => Number(cellProps.getValue() || 0).toFixed(3),
            },
            {
                header: t("Net Weight"),
                accessorKey: "netWeight",
                accessorFn: (row) => row.netWeight ?? row.NetWeight ?? 0,
                enableColumnFilter: true,
                cell: (cellProps) => Number(cellProps.getValue() || 0).toFixed(3),
            },
            {
                header: t("Metal Amount"),
                accessorKey: "totalMetalAmount",
                accessorFn: (row) => row.totalMetalAmount ?? row.TotalMetalAmount ?? 0,
                enableColumnFilter: true,
                cell: (cellProps) => Number(cellProps.getValue() || 0).toFixed(2),
            },
            {
                header: t("Diamond Carat"),
                accessorKey: "totalDiamondCarat",
                accessorFn: (row) => row.totalDiamondCarat ?? row.TotalDiamondCarat ?? 0,
                enableColumnFilter: true,
                cell: (cellProps) => formatCarat(cellProps.getValue(), caratFormat),
            },
            {
                header: t("Diamond Amount"),
                accessorKey: "totalDiamondAmount",
                accessorFn: (row) => row.totalDiamondAmount ?? row.TotalDiamondAmount ?? 0,
                enableColumnFilter: true,
                cell: (cellProps) => Number(cellProps.getValue() || 0).toFixed(2),
            },
            {
                header: t("Stone Carat"),
                accessorKey: "totalStoneCarat",
                accessorFn: (row) => row.totalStoneCarat ?? row.TotalStoneCarat ?? 0,
                enableColumnFilter: true,
                cell: (cellProps) => formatCarat(cellProps.getValue(), caratFormat),
            },
            {
                header: t("Stone Amount"),
                accessorKey: "totalStoneAmount",
                accessorFn: (row) => row.totalStoneAmount ?? row.TotalStoneAmount ?? 0,
                enableColumnFilter: true,
                cell: (cellProps) => Number(cellProps.getValue() || 0).toFixed(2),
            },
            {
                header: t("Making Amount"),
                accessorKey: "totalMakingCharges",
                accessorFn: (row) => row.totalMakingCharges ?? row.TotalMakingCharges ?? 0,
                enableColumnFilter: true,
                cell: (cellProps) => Number(cellProps.getValue() || 0).toFixed(2),
            },
        ],
        [navigate, t, caratFormat]
    );

    document.title = `${t("Jewellery Design Master")} | DiaJewSoft`;

    return (
        <React.Fragment>
            <div className="page-content">
                <Container fluid>
                    <BreadCrumb title={t("Jewellery Design Master")} pageTitle={t("Stock & Account")} />
                    <Row>
                        <Col lg={12}>
                            <Card className="shadow-lg border-0 rounded-3 overflow-hidden">
                                <CardHeader className="bg-transparent border-bottom d-flex align-items-center py-3">
                                    <h5 className="card-title mb-0 flex-grow-1 fw-bold text-primary d-flex align-items-center gap-2">
                                        <i className="ri-vip-diamond-line fs-20 text-primary"></i>
                                        {t("Jewellery Design Master")}
                                    </h5>
                                    <div className="d-flex gap-2">
                                        <Link
                                            to="/master/add-jewellery-design"
                                            className="btn btn-primary add-btn rounded-3 d-inline-flex align-items-center gap-1"
                                        >
                                            <i className="ri-add-line align-bottom"></i> {t("Add Jewellery Design")}
                                        </Link>
                                        <Button
                                            className="btn-soft-success rounded-3"
                                            onClick={handleExportExcel}
                                            title={t("Export to Excel")}
                                            style={{
                                                height: "37.5px",
                                                display: "inline-flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                            }}
                                        >
                                            <i className="ri-file-excel-2-line fs-18"></i>
                                        </Button>
                                    </div>
                                </CardHeader>
                                <CardBody>
                                    {loading ? (
                                        <div className="text-center my-3">
                                            <div className="spinner-border text-primary" role="status">
                                                <span className="visually-hidden">Loading...</span>
                                            </div>
                                        </div>
                                    ) : (
                                        <TableContainer
                                            columns={columns}
                                            data={designs}
                                            onFilteredRowsChange={setFilteredRows}
                                            isGlobalFilter
                                            isPagination
                                            customPageSize={100}
                                            customPageSizes={[100, 250, 500, 1000]}
                                            SearchPlaceholder={t("Filter designs...")}
                                            divClass="table-responsive table-card mb-0"
                                            tableClass="table table-bordered table-hover table-sm align-middle mb-0"
                                            theadClass="table-light"
                                        />
                                    )}
                                </CardBody>
                            </Card>
                        </Col>
                    </Row>
                </Container>
            </div>

            <DeleteModal
                show={deleteModal}
                onDeleteClick={handleDeleteConfirm}
                onCloseClick={() => setDeleteModal(false)}
                recordId={deleteLabel}
            />
            <ToastContainer closeButton={false} limit={2} />
        </React.Fragment>
    );
};

export default JewDesignMasterList;

