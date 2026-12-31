import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { Button, Container } from "reactstrap";
import { toast, ToastContainer } from "react-toastify";

import { getMixPurchaseReturnPrintView } from "../../../../helpers/fakebackend_helper";
import {
  getCachedReportCompany,
  getReportCompanySettings,
  resolveCompanyLogoUrl
} from "../../../../helpers/reportCompanyDefaults";
import MixPurPrintUsaFormat from "../../../../printFormats/mixPurchase/MixPurPrintUsaFormat";
import JewSalePrintUsaFormat, {
  isJewelleryMixRow,
  waitForPrintThumbImages
} from "../../../../printFormats/mixSale/JewSalePrintUsaFormat";
import { getVal } from "../../../../printFormats/shared/printUtils";

// MVC MixPurchaseReturn/MixPurRtnPrintInv → MixPurRtnPrint_USA.cshtml
const MixPurchaseReturnPrintView = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const invNo =
    searchParams.get("ID") ||
    searchParams.get("Id") ||
    searchParams.get("InvNo") ||
    searchParams.get("invNo") ||
    "";
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [company, setCompany] = useState(() => getCachedReportCompany());

  useEffect(() => {
    const load = async () => {
      // persist:false — print must not overwrite shared company/report settings cache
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
        const res = await getMixPurchaseReturnPrintView(invNo);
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
  }, [invNo, t]);

  const items = useMemo(() => data?.items || data?.Items || [], [data]);
  const totals = useMemo(() => {
    let qty = 0;
    let wt = 0;
    let amount = 0;
    items.forEach((it) => {
      qty += Number(getVal(it, "Qty", "qty", "Pcs", "pcs")) || 0;
      wt += Number(getVal(it, "Weight", "weight", "Carats", "carats")) || 0;
      // MVC MixPurRtnPrint_USA: MasterCurrencyAmount (API maps Amount from that)
      amount += Number(getVal(it, "Amount", "amount")) || 0;
    });
    return { qty, wt, amount };
  }, [items]);

  const hasAnyJewellery = useMemo(
    () => items.some(isJewelleryMixRow),
    [items]
  );

  const logoUrl = resolveCompanyLogoUrl(company?.companyLogo);
  const invDisplay = getVal(data, "InvNo", "invNo") || invNo;
  const partyDisplay = String(getVal(data, "PartyName", "partyName") || "")
    .replace(/ /g, "_")
    .replace(/\//g, "")
    .replace(/\\/g, "");
  // Save as PDF: PurchaseReturn_{InvNo}_{Party}.pdf
  const pdfFileName = partyDisplay
    ? `PurchaseReturn_${invDisplay}_${partyDisplay}`
    : `PurchaseReturn_${invDisplay || "Print"}`;

  const handlePrint = async () => {
    const prevTitle = document.title;
    document.title = pdfFileName;
    await waitForPrintThumbImages("mix-pur-rtn-print-area");
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 500);
  };

  document.title = pdfFileName;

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
            <Link to="/MixPurchaseReturn/mixpurchasereturnlist" className="btn btn-soft-secondary btn-sm">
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
      <div className="page-content mix-pur-rtn-print-page">
        <Container fluid>
          <div className="d-flex justify-content-between align-items-center mb-3 d-print-none flex-wrap gap-2">
            <Link to="/MixPurchaseReturn/mixpurchasereturnlist" className="btn btn-soft-secondary btn-sm">
              {t("Back to List")}
            </Link>
            <Button color="primary" size="sm" onClick={handlePrint}>
              <i className="ri-printer-line me-1" />
              {t("Print")}
            </Button>
          </div>

          <div
            id="mix-pur-rtn-print-area"
            className="mix-pur-rtn-print-sheet"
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
                documentTitle="JEWELLERY PURCHASE RETURN"
                numberLabel="Invoice # :"
                showPaymentInstructions
                overflowThreshold={5}
              />
            ) : (
              <MixPurPrintUsaFormat
                data={data}
                items={items}
                totals={totals}
                company={company}
                logoUrl={logoUrl}
                heading="PURCHASE RETURN"
                variant="usa"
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
          /* MVC MixPurRtnPrint_USA — Verdana 13px */
          .mix-pur-rtn-print-sheet,
          .mix-pur-rtn-print-sheet * {
            font-family: Verdana, Arial, sans-serif !important;
          }
          .mix-pur-rtn-print-sheet {
            font-size: 13px;
            color: #000;
          }
          @media print {
            /* Match MVC Rotativa Letter + 8mm 10mm margins (A4 margin:0 for Jewellery) */
            @page { size: ${hasAnyJewellery ? "A4 portrait" : "Letter portrait"}; margin: ${hasAnyJewellery ? "0" : "8mm 10mm"}; }
            html, body {
              background: #fff !important;
              margin: 0 !important;
              padding: 0 !important;
              overflow: visible !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .page-content,
            .mix-pur-rtn-print-page,
            .main-content,
            .container-fluid {
              margin: 0 !important;
              padding: 0 !important;
              width: 100% !important;
              max-width: 100% !important;
            }
            body * { visibility: hidden !important; }
            #mix-pur-rtn-print-area,
            #mix-pur-rtn-print-area * {
              visibility: visible !important;
            }
            #mix-pur-rtn-print-area {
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
            }
            #mix-pur-rtn-print-area * {
              font-family: Verdana, Arial, sans-serif !important;
            }
            /* MVC return title is 24px */
            #mix-pur-rtn-print-area .mix-pur-title {
              font-size: 24px !important;
            }
            #mix-pur-rtn-print-area .mix-pur-company-name {
              font-size: 14px !important;
            }
            #mix-pur-rtn-print-area .mix-pur-company-detail {
              font-size: 12px !important;
            }
            #mix-pur-rtn-print-area .mix-pur-addr-line {
              font-size: 12px !important;
            }
            #mix-pur-rtn-print-area table {
              border-collapse: collapse !important;
            }
            #mix-pur-rtn-print-area th {
              background-color: #c0c0c0 !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            #mix-pur-rtn-print-area td,
            #mix-pur-rtn-print-area th {
              box-sizing: border-box !important;
            }
            #mix-pur-rtn-print-area .mix-pur-item-row td {
              height: auto !important;
              min-height: 18px !important;
              max-height: none !important;
              line-height: 1.25 !important;
              padding-top: 2px !important;
              padding-bottom: 2px !important;
            }
            #mix-pur-rtn-print-area .mix-pur-item-row td:not(.mix-pur-stock-cell) {
              font-size: 12px !important;
            }
            #mix-pur-rtn-print-area .mix-pur-item-row td.mix-pur-desc-cell,
            #mix-pur-rtn-print-area .mix-pur-item-row td.mix-pur-stock-cell {
              white-space: normal !important;
              overflow-wrap: anywhere !important;
              word-break: normal !important;
              overflow: visible !important;
              text-overflow: clip !important;
            }
            #mix-pur-rtn-print-area .mix-pur-empty-row td {
              height: 18px !important;
              line-height: 1.2 !important;
              padding-top: 0 !important;
              padding-bottom: 0 !important;
            }
            #mix-pur-rtn-print-area .mix-pur-address-box {
              min-height: 120px !important;
              height: auto !important;
            }
            #mix-pur-rtn-print-area .mix-pur-footer {
              margin-top: 24px !important;
            }
            #mix-pur-rtn-print-area .mix-sale-item-thumb.jew-sale-item-thumb {
              width: 90px !important;
              height: 65px !important;
              max-width: 100% !important;
              object-fit: contain !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            #mix-pur-rtn-print-area .jew-sale-usa-page:last-child {
              page-break-after: avoid !important;
              break-after: avoid !important;
            }
            #mix-pur-rtn-print-area .jew-sale-usa-footer-block {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            /* Second+ pages handled by @page margin */
            #mix-pur-rtn-print-area .mix-pur-print-page-next {
              margin-top: 0 !important;
              padding-top: 0 !important;
            }
            .d-print-none,
            .navbar-menu,
            .app-menu,
            .navbar-header,
            .footer,
            .vertical-menu,
            #page-topbar,
            .page-title-box {
              display: none !important;
              visibility: hidden !important;
            }
          }
          @media screen and (max-width: 767px) {
            .mix-pur-rtn-print-sheet {
              padding: 12px !important;
            }
          }
        `}</style>
        <ToastContainer autoClose={2000} />
      </div>
    </React.Fragment>
  );
};

export default MixPurchaseReturnPrintView;
