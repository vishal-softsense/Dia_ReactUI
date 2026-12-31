import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { Button, Container } from "reactstrap";
import { toast, ToastContainer } from "react-toastify";

import {
  getMixConsignmentPrintView,
  getMixConsignmentCurrentStatusPrint
} from "../../../../helpers/fakebackend_helper";
import {
  getCachedReportCompany,
  getReportCompanySettings,
  resolveCompanyLogoUrl
} from "../../../../helpers/reportCompanyDefaults";
import MixPurPrintUsaFormat from "../../../../printFormats/mixPurchase/MixPurPrintUsaFormat";
import MixMemoUsaFormat from "../../../../printFormats/mixMemo/MixMemoUsaFormat";
import JewSalePrintUsaFormat, {
  isJewelleryMixRow,
  waitForPrintThumbImages
} from "../../../../printFormats/mixSale/JewSalePrintUsaFormat";
import { getVal } from "../../../../printFormats/shared/printUtils";

// MVC MixConsignment/MixConsignmentPrintInv → MixConsignmentPrint_USA
// MVC MixConsignment/parmixconsignmentcurrent → ParcelConsignmentPending (Cur Status)
const MixConsignmentPrintView = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const invNo =
    searchParams.get("ID") ||
    searchParams.get("Id") ||
    searchParams.get("InvNo") ||
    searchParams.get("invNo") ||
    "";
  const isCurrentStatus =
    searchParams.get("currentStatus") === "1" ||
    searchParams.get("CurrentStatus") === "1" ||
    (typeof window !== "undefined" &&
      String(window.location?.pathname || "")
        .toLowerCase()
        .includes("parmixconsignmentcurrent"));
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [company, setCompany] = useState(() => getCachedReportCompany());

  useEffect(() => {
    const load = async () => {
      const c = await getReportCompanySettings({ forceRefresh: true, persist: false });
      setCompany(c);
    };
    load();
  }, []);

  useEffect(() => {
    const load = async () => {
      if (!invNo) {
        setLoading(false);
        toast.warning(t("Invoice number is required."));
        return;
      }
      setLoading(true);
      try {
        const res = isCurrentStatus
          ? await getMixConsignmentCurrentStatusPrint(invNo)
          : await getMixConsignmentPrintView(invNo);
        if (res?.success || res?.Success) {
          setData(res.Data || res.data || null);
        } else {
          toast.error(res?.Data || res?.data || t("No data found for this Invoice."));
        }
      } catch (err) {
        console.error(err);
        toast.error(err?.response?.data?.Data || err?.message || t("No data found for this Invoice."));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [invNo, isCurrentStatus, t]);

  const items = useMemo(() => data?.items || data?.Items || [], [data]);
  const totals = useMemo(() => {
    let qty = 0;
    let wt = 0;
    let balanceWt = 0;
    let amount = 0;
    items.forEach((it) => {
      qty += Number(getVal(it, "Qty", "qty", "Pcs", "pcs")) || 0;
      wt += Number(getVal(it, "Weight", "weight", "Carats", "carats")) || 0;
      balanceWt += Number(getVal(it, "Balance", "balance")) || 0;
      amount += isCurrentStatus
        ? Number(getVal(it, "BalanceAmt", "balanceAmt", "Amount", "amount")) || 0
        : Number(getVal(it, "Amount", "amount")) || 0;
    });
    return { qty, wt, balanceWt, amount };
  }, [items, isCurrentStatus]);

  const hasAnyJewellery = useMemo(
    () => items.some(isJewelleryMixRow),
    [items]
  );

  const logoUrl = resolveCompanyLogoUrl(company?.companyLogo);
  const invDisplay = String(
    getVal(data, "InvNo", "invNo", "ID", "Id", "Inv") || invNo || ""
  ).trim();
  const partyDisplay = String(
    getVal(data, "PartyName", "partyName", "Party", "party", "AccGrpName") || ""
  )
    .trim()
    .replace(/ /g, "_")
    .replace(/\//g, "")
    .replace(/\\/g, "");
  // Save as PDF: MemoIn_{InvNo}_{Party}.pdf
  const pdfFileName = isCurrentStatus
    ? partyDisplay
      ? `MemoInCurrentStatus_${invDisplay}_${partyDisplay}`
      : `MemoInCurrentStatus_${invDisplay || "Print"}`
    : partyDisplay
      ? `MemoIn_${invDisplay}_${partyDisplay}`
      : `MemoIn_${invDisplay || "Print"}`;

  const handlePrint = async () => {
    // Keep title as PDF name for Chrome "Save as PDF" (do not restore early)
    document.title = pdfFileName;
    await waitForPrintThumbImages("mix-cons-print-area");
    window.print();
  };

  useEffect(() => {
    if (!loading && data) {
      document.title = pdfFileName;
    }
  }, [loading, data, pdfFileName]);

  if (loading) {
    return (
      <div className="page-content">
        <Container fluid>
          <div className="text-center text-muted py-5">{t("Loading...")}</div>
        </Container>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page-content">
        <Container fluid>
          <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
            <Link to="/mixconsignmentform/mixconsignmentformlist" className="btn btn-soft-secondary btn-sm">
              {t("Back to List")}
            </Link>
          </div>
          <div className="text-center text-muted py-5">{t("No data found for this Invoice.")}</div>
          <ToastContainer autoClose={2000} />
        </Container>
      </div>
    );
  }

  return (
    <React.Fragment>
      <div className="page-content mix-cons-print-page">
        <Container fluid>
          <div className="d-flex justify-content-between align-items-center mb-3 d-print-none flex-wrap gap-2">
            <Link to="/mixconsignmentform/mixconsignmentformlist" className="btn btn-soft-secondary btn-sm">
              {t("Back to List")}
            </Link>
            <Button color="primary" size="sm" onClick={handlePrint}>
              <i className="ri-printer-line me-1" />
              {t("Print")}
            </Button>
          </div>

          <div
            id="mix-cons-print-area"
            className="mix-cons-print-sheet"
            style={{
              background: "#fff",
              padding: 16,
              border: "1px solid #dee2e6",
              borderRadius: 8,
              width: "100%",
              maxWidth: 960,
              margin: "0 auto"
            }}
          >
            {hasAnyJewellery ? (
              <JewSalePrintUsaFormat
                data={data}
                items={items}
                totals={totals}
                company={company}
                logoUrl={logoUrl}
                documentTitle="JEWELLERY MEMO IN"
                numberLabel="Invoice # :"
                showPaymentInstructions={false}
                overflowThreshold={7}
              />
            ) : isCurrentStatus ? (
              <MixMemoUsaFormat
                data={data}
                items={items}
                totals={totals}
                company={company}
                logoUrl={logoUrl}
                isCurrentStatus
                title="MEMO IN"
                curStatusPageSize={25}
              />
            ) : (
              <MixPurPrintUsaFormat
                data={data}
                items={items}
                totals={totals}
                company={company}
                logoUrl={logoUrl}
                heading="MEMO IN"
                variant="consignment"
              />
            )}
          </div>
        </Container>

        <style>{`
          .page-break { page-break-after: always; break-after: page; }
          .mix-pur-print-page-next {
            margin-top: 24px;
            padding-top: 10px;
          }
          .mix-memo-print-page-next {
            margin-top: 16px;
            padding-top: 8px;
          }
          .mix-cons-print-sheet,
          .mix-cons-print-sheet * {
            font-family: Verdana, Arial, sans-serif !important;
          }
          .mix-cons-print-sheet .mix-pur-meta-table,
          .mix-cons-print-sheet .mix-pur-meta-table * {
            font-family: Calibri, Verdana, Arial, sans-serif !important;
          }
          .mix-cons-print-sheet {
            font-size: 13px;
            color: #000;
          }
          .mix-cons-print-sheet .mix-pur-meta-table,
          .mix-cons-print-sheet .mix-pur-item-table {
            table-layout: fixed !important;
            width: 100% !important;
            border-collapse: collapse !important;
            box-sizing: border-box !important;
          }
          .mix-cons-print-sheet .mix-pur-item-table {
            border-left: 1px solid #000 !important;
            border-right: 1px solid #000 !important;
            border-bottom: 1px solid #000 !important;
          }
          .mix-cons-print-sheet .mix-pur-item-row td {
            height: 20px;
            min-height: 20px;
            vertical-align: middle;
            box-sizing: border-box !important;
          }
          .mix-cons-print-sheet .mix-pur-empty-row td {
            height: 20px;
            vertical-align: middle;
            box-sizing: border-box !important;
          }
          #mix-cons-print-area .mix-memo-footer.footer-section {
            margin-bottom: 16px;
            padding-bottom: 12px;
          }
          #mix-cons-print-area .footer-powered {
            padding-top: 4px;
            padding-bottom: 8px;
          }
          @media print {
            @page { size: ${hasAnyJewellery ? "A4 portrait" : "Letter portrait"}; margin: ${hasAnyJewellery ? "0" : "7mm 8mm"}; }
            html, body {
              background: #fff !important;
              margin: 0 !important;
              padding: 0 !important;
              height: auto !important;
              overflow: visible !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              margin: 0 !important;
              padding: 0 !important;
            }
            /* Hide app chrome — avoid visibility:hidden (leaves blank UI after print) */
            .d-print-none,
            .Toastify,
            .navbar-header,
            .app-menu,
            .navbar-menu,
            .vertical-menu,
            .footer,
            #page-topbar,
            .topnav {
              display: none !important;
            }
            .page-content,
            .mix-cons-print-page,
            .main-content,
            .container-fluid {
              padding: 0 !important;
              margin: 0 !important;
              max-width: 100% !important;
              width: 100% !important;
              background: #fff !important;
            }
            #mix-cons-print-area {
              position: relative !important;
              left: auto !important;
              top: auto !important;
              width: 100% !important;
              max-width: 100% !important;
              margin: 0 !important;
              padding: ${hasAnyJewellery ? "8mm 10mm" : "0"} !important;
              border: none !important;
              border-radius: 0 !important;
              box-shadow: none !important;
              background: #fff !important;
              color: #000 !important;
              box-sizing: border-box !important;
              font-family: Verdana, Arial, sans-serif !important;
              font-size: 13px !important;
              ${hasAnyJewellery ? "" : (isCurrentStatus ? "zoom: 0.86;" : "")}
            }
            /* Allow natural multi-page flow for GENERAL MEMO IN */
            #mix-cons-print-area .mix-pur-print-page-block {
              page-break-inside: auto !important;
              break-inside: auto !important;
              margin: 0 !important;
              padding: 0 !important;
            }
            #mix-cons-print-area .mix-sale-item-thumb.jew-sale-item-thumb {
              width: 90px !important;
              height: 65px !important;
              max-width: 100% !important;
              object-fit: contain !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            #mix-cons-print-area .jew-sale-usa-page:last-child {
              page-break-after: avoid !important;
              break-after: avoid !important;
            }
            #mix-cons-print-area .jew-sale-usa-footer-block {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            #mix-cons-print-area .mix-pur-print-page-next {
              margin: 0 !important;
              padding: 0 !important;
            }
            #mix-cons-print-area .mix-pur-title {
              font-size: 22px !important;
            }
            #mix-cons-print-area .mix-memo-title {
              font-size: 24px !important;
            }
            #mix-cons-print-area .mix-pur-company-name {
              font-size: 11px !important;
            }
            #mix-cons-print-area .mix-memo-company-name {
              font-size: 14px !important;
            }
            #mix-cons-print-area .mix-pur-party-name {
              font-size: 11.5px !important;
              letter-spacing: 0.6px !important;
            }
            #mix-cons-print-area .mix-pur-company-detail,
            #mix-cons-print-area .mix-pur-addr-line {
              font-size: 9.5px !important;
            }
            #mix-cons-print-area .mix-pur-address-box {
              min-height: 92px !important;
              height: auto !important;
              border: 1px solid #000 !important;
              border-radius: 10px !important;
              padding: 6px 14px 6px 10px !important;
              box-sizing: border-box !important;
            }
            #mix-cons-print-area .mix-pur-address-box legend {
              float: none !important;
              font-weight: bold !important;
              font-size: 11px !important;
              line-height: 1.2 !important;
              padding: 0 10px !important;
              width: auto !important;
              margin-left: 10px !important;
              margin-bottom: 2px !important;
              background: #fff !important;
              border: none !important;
            }
            #mix-cons-print-area .mix-pur-address-box div {
              font-size: 9.5px !important;
              line-height: 1.35 !important;
              margin-bottom: 2px !important;
            }
            #mix-cons-print-area .mix-pur-meta-table,
            #mix-cons-print-area .mix-pur-meta-table * {
              font-family: Calibri, Verdana, Arial, sans-serif !important;
            }
            #mix-cons-print-area .mix-pur-meta-table th,
            #mix-cons-print-area .mix-pur-meta-table td {
              font-size: 11px !important;
              height: auto !important;
              min-height: 18px !important;
              line-height: 1.2 !important;
              padding: 2px 6px !important;
              border: 1px solid #000 !important;
              box-sizing: border-box !important;
            }
            #mix-cons-print-area .mix-pur-item-table thead th {
              font-size: 10.5px !important;
              padding: 3px 2px !important;
              border: 1px solid #000 !important;
              background-color: #c0c0c0 !important;
              box-sizing: border-box !important;
            }
            #mix-cons-print-area .mix-pur-item-row td {
              height: 20px !important;
              min-height: 20px !important;
              max-height: none !important;
              line-height: 1.15 !important;
              padding-top: 1.5px !important;
              padding-bottom: 1.5px !important;
              padding-left: 6px !important;
              padding-right: 6px !important;
              border-left: 1px solid #000 !important;
              border-right: 1px solid #000 !important;
              border-top: none !important;
              border-bottom: none !important;
              box-sizing: border-box !important;
            }
            #mix-cons-print-area .mix-pur-item-row td.mix-pur-stock-cell,
            #mix-cons-print-area .mix-pur-item-row td.mix-pur-desc-cell {
              padding-left: 4px !important;
              padding-right: 4px !important;
            }
            #mix-cons-print-area .mix-pur-item-row td:not(.mix-pur-stock-cell) {
              font-size: 10px !important;
            }
            #mix-cons-print-area .mix-pur-item-row td.mix-pur-desc-cell,
            #mix-cons-print-area .mix-pur-item-row td.mix-pur-stock-cell {
              white-space: normal !important;
              overflow-wrap: anywhere !important;
              word-break: normal !important;
              overflow: visible !important;
              text-overflow: clip !important;
            }
            #mix-cons-print-area .mix-pur-empty-row td {
              height: 20px !important;
              line-height: 1.15 !important;
              padding-top: 0 !important;
              padding-bottom: 0 !important;
              padding-left: 6px !important;
              padding-right: 6px !important;
              font-size: 10px !important;
              border-left: 1px solid #000 !important;
              border-right: 1px solid #000 !important;
              border-top: none !important;
              border-bottom: none !important;
              box-sizing: border-box !important;
            }
            #mix-cons-print-area .mix-pur-total-row td {
              border-top: 1px solid #000 !important;
              border-bottom: 1px solid #000 !important;
              border-left: 1px solid #000 !important;
              border-right: 1px solid #000 !important;
              box-sizing: border-box !important;
            }
            #mix-cons-print-area .mix-pur-signature,
            #mix-cons-print-area .mix-pur-footer {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
              page-break-before: avoid !important;
              break-before: avoid !important;
            }
            #mix-cons-print-area .mix-memo-usa-page {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            #mix-cons-print-area .mix-memo-usa-page:not(.mix-memo-print-page-next) {
              margin: 0 !important;
              padding: 0 !important;
            }
            /* Page 2+ — top gap like MVC @page margin (10mm) */
            #mix-cons-print-area .mix-memo-print-page-next {
              margin: 0 !important;
              padding: 8mm 0 0 0 !important;
            }
            #mix-cons-print-area .mix-memo-usa-logo {
              width: 90px !important;
              max-width: 100% !important;
              height: auto !important;
              max-height: none !important;
              object-fit: contain !important;
              display: block !important;
            }
            #mix-cons-print-area .mix-memo-address-box {
              height: 88px !important;
              max-height: 88px !important;
              padding: 3px 8px 4px 6px !important;
              margin: 0 !important;
            }
            #mix-cons-print-area .mix-memo-usa-info {
              margin: 3px 0 !important;
              font-size: 9px !important;
              line-height: 1.25 !important;
              text-align: justify !important;
              max-height: none !important;
              height: auto !important;
              overflow: visible !important;
              white-space: normal !important;
            }
            #mix-cons-print-area .mix-memo-usa-items thead {
              display: table-row-group !important;
            }
            #mix-cons-print-area .mix-memo-usa-items .mix-memo-item-row td,
            #mix-cons-print-area .mix-memo-usa-items .mix-memo-empty-row td {
              height: 14px !important;
              max-height: 14px !important;
              line-height: 14px !important;
              padding-top: 0 !important;
              padding-bottom: 0 !important;
              font-size: 9px !important;
            }
            #mix-cons-print-area .mix-memo-usa-items thead th {
              padding: 1px 0 !important;
              font-size: 9px !important;
            }
            #mix-cons-print-area .mix-memo-usa-footer-block {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
              margin-top: 22px !important;
            }
            #mix-cons-print-area .mix-memo-footer.footer-section {
              margin-top: 8px !important;
              margin-bottom: 24px !important;
              padding: 6px 4px 16px 4px !important;
            }
            #mix-cons-print-area .mix-memo-footer.footer-section td {
              padding: 4px 6px !important;
            }
            #mix-cons-print-area .footer-powered {
              padding-left: 4px !important;
              padding-top: 4px !important;
              padding-bottom: 8px !important;
            }
            #mix-cons-print-area .mix-memo-usa-signature {
              margin-top: 18px !important;
            }
            #mix-cons-print-area .mix-memo-usa-conditions {
              margin: 6px 0 !important;
              font-size: 10px !important;
              line-height: 1.35 !important;
              text-align: justify !important;
              max-height: none !important;
              height: auto !important;
              overflow: visible !important;
              white-space: normal !important;
            }
          }
        `}</style>
        <ToastContainer autoClose={2000} />
      </div>
    </React.Fragment>
  );
};

export default MixConsignmentPrintView;
