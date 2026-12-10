import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Container, Row, Col, Card, CardBody, CardHeader, CardFooter, Form, Label, Input, FormFeedback, Button, Nav, NavItem, NavLink, TabContent, TabPane } from "reactstrap";
import classnames from "classnames";
import { useFormik } from "formik";
import * as Yup from "yup";
import { useDispatch, useSelector } from "react-redux";
import { addNewUser, updateUser, getUserDetail } from "../../../slices/thunks";
import BreadCrumb from "../../../Components/Common/BreadCrumb";
import { getUserRoleDropdown } from "../../../helpers/fakebackend_helper";
import { useTranslation } from "react-i18next";

// Applied only when creating or changing a password (not on login / legacy passwords).
const applyStrongPasswordRules = (schema) =>
    schema
        .min(8, "Password must be at least 8 characters")
        .matches(/[a-z]/, "Password must contain at least one lowercase letter")
        .matches(/[A-Z]/, "Password must contain at least one uppercase letter")
        .matches(/[0-9]/, "Password must contain at least one number")
        .matches(/[^A-Za-z0-9]/, "Password must contain at least one special symbol");

const strongPasswordSchema = applyStrongPasswordRules(Yup.string());

const AddEditUser = () => {
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const { id } = useParams();
    const isEdit = !!id;

    const [activeTab, setActiveTab] = useState("1");
    const toggleTab = (tab) => {
        if (activeTab !== tab) {
            setActiveTab(tab);
        }
    };

    const { userDetail, loading } = useSelector((state) => ({
        userDetail: state.UserManagement.userDetail,
        loading: state.UserManagement.loading,
    }));

    const [roleDropdown, setRoleDropdown] = useState([]);

    useEffect(() => {
        const fetchRoleDropdown = async () => {
            try {
                const res = await getUserRoleDropdown();
                if (res.success) {
                    setRoleDropdown(res.data);
                }
            } catch (error) {
                console.error("Failed to fetch roles", error);
            }
        };

        fetchRoleDropdown();

        if (isEdit) {
            dispatch(getUserDetail(id));
        }
    }, [dispatch, id, isEdit]);

    const formik = useFormik({
        enableReinitialize: true,
        initialValues: {
            userID: (userDetail && isEdit) ? (userDetail.userID || userDetail.UserID) : 0,
            userName: (userDetail && isEdit) ? (userDetail.userName || userDetail.UserName) : "",
            password: "",
            confirmPassword: "",
            email: (userDetail && isEdit) ? (userDetail.email || userDetail.Email) : "",
            firstName: (userDetail && isEdit) ? (userDetail.firstName || userDetail.FirstName) : "",
            lastName: (userDetail && isEdit) ? (userDetail.lastName || userDetail.LastName) : "",
            mobileNo: (userDetail && isEdit) ? (userDetail.mobileNo || userDetail.MobileNo) : "",
            birthDate: (userDetail && isEdit) ? ((userDetail.birthDate || userDetail.BirthDate || userDetail.Birthday || userDetail.birthday) ? String(userDetail.birthDate || userDetail.BirthDate || userDetail.Birthday || userDetail.birthday).split('T')[0] : "") : "",
            address1: (userDetail && isEdit) ? (userDetail.address1 || userDetail.Address1 || userDetail.Address || userDetail.address) : "",
            landmark: (userDetail && isEdit) ? (userDetail.landmark || userDetail.Landmark) : "",
            city: (userDetail && isEdit) ? (userDetail.city || userDetail.City) : "",
            state: (userDetail && isEdit) ? (userDetail.state || userDetail.State) : "",
            country: (userDetail && isEdit) ? (userDetail.country || userDetail.Country) : "",
            twitter: (userDetail && isEdit) ? (userDetail.twitter || userDetail.Twitter) : "",
            facebook: (userDetail && isEdit) ? (userDetail.facebook || userDetail.Facebook) : "",
            instagram: (userDetail && isEdit) ? (userDetail.instagram || userDetail.Instagram) : "",
            linkedin: (userDetail && isEdit) ? (userDetail.linkedin || userDetail.Linkedin) : "",
            userTypeId: (userDetail && isEdit) ? (userDetail.userTypeId || userDetail.UserTypeId || userDetail.UserTypeID) : 1, // Default to 1
        },
        validationSchema: Yup.object({
            userName: Yup.string().required("Please Enter Username"),
            email: Yup.string()
                .matches(/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/, "Please enter a valid professional email address")
                .required("Please Enter Email"),
            // Strong password only when creating or changing a password (blank on edit keeps existing).
            password: isEdit
                ? Yup.string().test("password-strength-on-change", function (value) {
                    if (!value) return true;
                    try {
                        strongPasswordSchema.validateSync(value);
                        return true;
                    } catch (err) {
                        return this.createError({ message: err.message });
                    }
                })
                : applyStrongPasswordRules(Yup.string().required("Please Enter Password")),
            confirmPassword: Yup.string()
                .test("confirm-required", "Please Confirm Password", function (value) {
                    const password = this.parent.password;
                    if (!isEdit || (password && String(password).length > 0)) {
                        return !!(value && String(value).length > 0);
                    }
                    return true;
                })
                .test("confirm-match", "Passwords must match", function (value) {
                    const password = this.parent.password;
                    if (!password && isEdit) return true;
                    if (!value && !password) return true;
                    return value === password;
                }),
        }),
        onSubmit: (values) => {
            if (isEdit) {
                dispatch(updateUser(values, navigate));
            } else {
                dispatch(addNewUser(values, navigate));
            }
        },
    });

    document.title = `${isEdit ? "Edit" : "Add"} User | DiaJewSoft`;

    return (
        <React.Fragment>
            <div className="page-content">
                <Container fluid>
                    <BreadCrumb title={`${isEdit ? "Edit" : "Add"} User`} pageTitle="User Management" />
                    
                    <Row>
                        <Col lg={12}>
                            <Card>
                                <CardHeader>
                                    <h5 className="card-title mb-0">{isEdit ? "Edit User Details" : "Create New User"}</h5>
                                </CardHeader>
                                <Form onSubmit={formik.handleSubmit}>
                                    <CardBody>
                                        <Nav tabs className="nav-tabs mb-3" role="tablist">
                                            <NavItem>
                                                <NavLink
                                                    className={classnames({ active: activeTab === "1" })}
                                                    onClick={() => { toggleTab("1"); }}
                                                    style={{ cursor: "pointer" }}
                                                >
                                                    <i className="bx bx-user me-1"></i> Account
                                                </NavLink>
                                            </NavItem>
                                            <NavItem>
                                                <NavLink
                                                    className={classnames({ active: activeTab === "2" })}
                                                    onClick={() => { toggleTab("2"); }}
                                                    style={{ cursor: "pointer" }}
                                                >
                                                    <i className="bx bx-info-circle me-1"></i> Information
                                                </NavLink>
                                            </NavItem>
                                            <NavItem>
                                                <NavLink
                                                    className={classnames({ active: activeTab === "3" })}
                                                    onClick={() => { toggleTab("3"); }}
                                                    style={{ cursor: "pointer" }}
                                                >
                                                    <i className="bx bx-link me-1"></i> Social Links
                                                </NavLink>
                                            </NavItem>
                                        </Nav>

                                        <TabContent activeTab={activeTab}>
                                            <TabPane tabId="1">
                                                <h5 className="mb-3"><i className="bx bx-user me-1"></i> {t("Account Details")}</h5>
                                                <Row className="g-3">
                                                    <Col lg={4}>
                                                        <div>
                                                            <Label htmlFor="userName" className="form-label">{t("Username")}</Label>
                                                            <Input
                                                                type="text"
                                                                id="userName"
                                                                name="userName"
                                                                className="form-control"
                                                                placeholder={t("Enter Username")}
                                                                onChange={formik.handleChange}
                                                                onBlur={formik.handleBlur}
                                                                value={formik.values.userName || ""}
                                                                invalid={formik.touched.userName && formik.errors.userName ? true : false}
                                                            />
                                                            {formik.touched.userName && formik.errors.userName ? (
                                                                <FormFeedback type="invalid">{formik.errors.userName}</FormFeedback>
                                                            ) : null}
                                                        </div>
                                                    </Col>
                                                    <Col lg={4}>
                                                        <div>
                                                            <Label htmlFor="password" className="form-label">Password {isEdit && "(Leave blank to keep current)"}</Label>
                                                            <Input
                                                                type="password"
                                                                id="password"
                                                                name="password"
                                                                className="form-control"
                                                                placeholder={t("Enter Password")}
                                                                onChange={formik.handleChange}
                                                                onBlur={formik.handleBlur}
                                                                value={formik.values.password || ""}
                                                                invalid={formik.touched.password && formik.errors.password ? true : false}
                                                            />
                                                            {formik.touched.password && formik.errors.password ? (
                                                                <FormFeedback type="invalid">{formik.errors.password}</FormFeedback>
                                                            ) : null}
                                                        </div>
                                                    </Col>
                                                    <Col lg={4}>
                                                        <div>
                                                            <Label htmlFor="confirmPassword" className="form-label">{t("Confirm Password")}</Label>
                                                            <Input
                                                                type="password"
                                                                id="confirmPassword"
                                                                name="confirmPassword"
                                                                className="form-control"
                                                                placeholder={t("Confirm Password")}
                                                                onChange={formik.handleChange}
                                                                onBlur={formik.handleBlur}
                                                                value={formik.values.confirmPassword || ""}
                                                                invalid={formik.touched.confirmPassword && formik.errors.confirmPassword ? true : false}
                                                            />
                                                            {formik.touched.confirmPassword && formik.errors.confirmPassword ? (
                                                                <FormFeedback type="invalid">{formik.errors.confirmPassword}</FormFeedback>
                                                            ) : null}
                                                        </div>
                                                    </Col>

                                                    <Col lg={4}>
                                                        <div>
                                                            <Label htmlFor="email" className="form-label">{t("Email")}</Label>
                                                            <Input
                                                                type="email"
                                                                id="email"
                                                                name="email"
                                                                className="form-control"
                                                                placeholder={t("Email Address")}
                                                                onChange={formik.handleChange}
                                                                onBlur={formik.handleBlur}
                                                                value={formik.values.email || ""}
                                                                invalid={formik.touched.email && formik.errors.email ? true : false}
                                                            />
                                                            {formik.touched.email && formik.errors.email ? (
                                                                <FormFeedback type="invalid">{formik.errors.email}</FormFeedback>
                                                            ) : null}
                                                        </div>
                                                    </Col>
                                                    <Col lg={4}>
                                                        <div>
                                                            <Label htmlFor="userTypeId" className="form-label">{t("Role (User Type ID)")}</Label>
                                                            <Input
                                                                type="select"
                                                                id="userTypeId"
                                                                name="userTypeId"
                                                                className="form-control"
                                                                onChange={formik.handleChange}
                                                                onBlur={formik.handleBlur}
                                                                value={formik.values.userTypeId || 1}
                                                            >
                                                                <option value="0">{t("Select Role")}</option>
                                                                {roleDropdown.map((role) => (
                                                                    <option key={role.userTypeID} value={role.userTypeID}>
                                                                        {role.userType}
                                                                    </option>
                                                                ))}
                                                            </Input>
                                                        </div>
                                                    </Col>
                                                </Row>
                                            </TabPane>

                                            <TabPane tabId="2">
                                                <h5 className="mb-3"><i className="bx bx-info-circle me-1"></i> {t("Personal Info")}</h5>
                                                <Row className="g-3">
                                                    <Col lg={3}>
                                                        <div>
                                                            <Label htmlFor="firstName" className="form-label">{t("First Name")}</Label>
                                                            <Input
                                                                type="text"
                                                                id="firstName"
                                                                name="firstName"
                                                                className="form-control"
                                                                placeholder={t("Enter First name")}
                                                                onChange={formik.handleChange}
                                                                onBlur={formik.handleBlur}
                                                                value={formik.values.firstName || ""}
                                                                invalid={formik.touched.firstName && formik.errors.firstName ? true : false}
                                                            />
                                                            {formik.touched.firstName && formik.errors.firstName ? (
                                                                <FormFeedback type="invalid">{formik.errors.firstName}</FormFeedback>
                                                            ) : null}
                                                        </div>
                                                    </Col>
                                                    <Col lg={3}>
                                                        <div>
                                                            <Label htmlFor="lastName" className="form-label">{t("Last Name")}</Label>
                                                            <Input type="text" id="lastName" name="lastName" className="form-control" placeholder={t("Enter Last Name")} onChange={formik.handleChange} value={formik.values.lastName || ""} />
                                                        </div>
                                                    </Col>
                                                    <Col lg={3}>
                                                        <div>
                                                            <Label htmlFor="mobileNo" className="form-label">{t("Mobile No")}</Label>
                                                            <Input type="text" id="mobileNo" name="mobileNo" className="form-control" placeholder={t("Enter Mobile No")} onChange={formik.handleChange} value={formik.values.mobileNo || ""} />
                                                        </div>
                                                    </Col>
                                                    <Col lg={3}>
                                                        <div>
                                                            <Label htmlFor="birthDate" className="form-label">{t("Birth Date")}</Label>
                                                            <Input type="date" id="birthDate" name="birthDate" className="form-control" placeholder={t("Enter Birth Date")} onChange={formik.handleChange} value={formik.values.birthDate || ""} />
                                                        </div>
                                                    </Col>

                                                    <Col lg={4}>
                                                        <div>
                                                            <Label htmlFor="address1" className="form-label">{t("Address line 1")}</Label>
                                                            <Input type="text" id="address1" name="address1" className="form-control" placeholder={t("Enter Your House no./ Flate no.")} onChange={formik.handleChange} value={formik.values.address1 || ""} />
                                                        </div>
                                                    </Col>
                                                    <Col lg={6}>
                                                        <div>
                                                            <Label htmlFor="landmark" className="form-label">{t("Landmark")}</Label>
                                                            <Input type="text" id="landmark" name="landmark" className="form-control" placeholder={t("Enter a LandMark")} onChange={formik.handleChange} value={formik.values.landmark || ""} />
                                                        </div>
                                                    </Col>
                                                    <Col lg={4}>
                                                        <div>
                                                            <Label htmlFor="city" className="form-label">{t("City")}</Label>
                                                            <Input type="text" id="city" name="city" className="form-control" placeholder={t("Enter City")} onChange={formik.handleChange} value={formik.values.city || ""} />
                                                        </div>
                                                    </Col>
                                                    <Col lg={4}>
                                                        <div>
                                                            <Label htmlFor="state" className="form-label">{t("State")}</Label>
                                                            <Input type="text" id="state" name="state" className="form-control" placeholder={t("Enter State")} onChange={formik.handleChange} value={formik.values.state || ""} />
                                                        </div>
                                                    </Col>
                                                    <Col lg={4}>
                                                        <div>
                                                            <Label htmlFor="country" className="form-label">{t("Country")}</Label>
                                                            <Input type="text" id="country" name="country" className="form-control" placeholder={t("Enter Country")} onChange={formik.handleChange} value={formik.values.country || ""} />
                                                        </div>
                                                    </Col>
                                                </Row>
                                            </TabPane>

                                            <TabPane tabId="3">
                                                <h5 className="mb-3"><i className="bx bx-link me-1"></i> {t("Social Links")}</h5>
                                                <Row className="g-3">
                                                    <Col lg={6}>
                                                        <div>
                                                            <Label htmlFor="twitter" className="form-label">{t("Twitter")}</Label>
                                                            <Input type="text" id="twitter" name="twitter" className="form-control" placeholder={t("Twitter")} onChange={formik.handleChange} value={formik.values.twitter || ""} />
                                                        </div>
                                                    </Col>
                                                    <Col lg={6}>
                                                        <div>
                                                            <Label htmlFor="facebook" className="form-label">{t("Facebook")}</Label>
                                                            <Input type="text" id="facebook" name="facebook" className="form-control" placeholder={t("Facebook")} onChange={formik.handleChange} value={formik.values.facebook || ""} />
                                                        </div>
                                                    </Col>
                                                    <Col lg={6}>
                                                        <div>
                                                            <Label htmlFor="instagram" className="form-label">{t("Instagram")}</Label>
                                                            <Input type="text" id="instagram" name="instagram" className="form-control" placeholder={t("Instagram")} onChange={formik.handleChange} value={formik.values.instagram || ""} />
                                                        </div>
                                                    </Col>
                                                    <Col lg={6}>
                                                        <div>
                                                            <Label htmlFor="linkedin" className="form-label">{t("Linkedin")}</Label>
                                                            <Input type="text" id="linkedin" name="linkedin" className="form-control" placeholder={t("Linkedin")} onChange={formik.handleChange} value={formik.values.linkedin || ""} />
                                                        </div>
                                                    </Col>
                                                </Row>
                                            </TabPane>
                                        </TabContent>
                                    </CardBody>

                                    <CardFooter>
                                        <Row>
                                            <Col md={3} className="d-flex align-items-center">
                                                <Link to="/user-list" className="btn btn-primary w-md">{t("Back to list")}</Link>
                                            </Col>
                                            <Col md={9} className="d-flex justify-content-end gap-2 mt-3 mt-md-0">
                                                <Button type="submit" color="primary" disabled={loading} className="w-md">
                                                    {loading ? "Saving..." : (isEdit ? "Update User" : "Create User")}
                                                </Button>
                                                <button type="reset" onClick={formik.handleReset} className="btn btn-light w-md">{t("Cancel")}</button>
                                            </Col>
                                        </Row>
                                    </CardFooter>
                                </Form>
                            </Card>
                        </Col>
                    </Row>
                </Container>
            </div>
        </React.Fragment>
    );
};

export default AddEditUser;
