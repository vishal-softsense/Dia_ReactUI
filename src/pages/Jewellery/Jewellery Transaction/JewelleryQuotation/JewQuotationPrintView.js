import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { Button, Container } from "reactstrap";
import { toast, ToastContainer } from "react-toastify";

import { getJewelleryQuotationPrintView } from "../../../../helpers/fakebackend_helper";
import {
  getCachedReportCompany,
  getReportCompanySettings,
  resolveCompanyLogoUrl
} from "../../../../helpers/reportCompanyDefaults";
import JewSalePrintUsaFormat, {
  waitForPrintThumbImages
} from "../../../../printFormats/mixSale/JewSalePrintUsaFormat";
import { getVal } from "../../../../printFormats/shared/printUtils";

const JewQuotationPrintView = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const invNo =
    searchParams.get("InvNo") ||
    searchParams.get("invNo") ||
    searchParams.get("ID") ||
    searchParams.get("Id") ||
    "";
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
        toast.warning(t("Quotation number is required."));
        return;
      }
      setLoading(true);
      try {
        const res = await getJewelleryQuotationPrintView(invNo);
        if (res?.success || res?.Success) {
          setData(res.Data || res.data || null);
        } else {
          toast.error(res?.Data || res?.data || t("Failed to load quotation print view."));
        }
      } catch (err) {
        console.error(err);
        toast.error(t("Failed to load quotation print view."));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [invNo, t]);

  const items = useMemo(() => data?.items || data?.Items || [], [data]);

  const totals = useMemo(() => {
    let qty = 0;
    let amount = 0;
    items.forEach((it) => {
      qty += Number(getVal(it, "Qty", "qty", "Pcs", "pcs")) || 0;
      amount += Number(getVal(it, "Amount", "amount", "JewelleryFAmount", "jewelleryFAmount")) || 0;
    });
    return { qty, amount };
  }, [items]);

  const logoUrl = resolveCompanyLogoUrl(company?.companyLogo);
  const invDisplay = getVal(data, "InvNo", "invNo") || invNo;
  const partyDisplay = String(getVal(data, "PartyName", "partyName") || "")
    .replace(/\s+/g, "_")
    .replace(/[\\/]/g, "");
  const pdfFileName = partyDisplay
    ? `JewQuotation_${invDisplay}_${partyDisplay}`
    : `JewQuotation_${invDisplay || "Print"}`;

  const handlePrint = async () => {
    const prevTitle = document.title;
    document.title = pdfFileName;
    await waitForPrintThumbImages("quotation-print-area");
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
            <Link to="/jewquat/jew-quat-list" className="btn btn-soft-secondary btn-sm">
              {t("Back to List")}
            </Link>
          </div>
          <div className="text-center text-muted py-5">{t("No data found for this Quotation.")}</div>
          <ToastContainer autoClose={2000} />
        </Container>
      </div>
    );
  }

  return (
    <React.Fragment>
      <div className="page-content quotation-print-page">
        <Container fluid>
          <div className="d-flex justify-content-between align-items-center mb-3 d-print-none flex-wrap gap-2">
            <Link to="/jewquat/jew-quat-list" className="btn btn-soft-secondary btn-sm">
              {t("Back to List")}
            </Link>
            <Button color="primary" size="sm" onClick={handlePrint}>
              <i className="ri-printer-line me-1" />
              {t("Print")}
            </Button>
          </div>

          <div
            id="quotation-print-area"
            className="quotation-print-sheet"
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
            <JewSalePrintUsaFormat
              data={data}
              items={items}
              totals={totals}
              company={company}
              logoUrl={logoUrl}
              documentTitle="JEWELLERY QUOTATION"
              numberLabel="Quotation # :"
              showPaymentInstructions
              overflowThreshold={5}
            />
          </div>
        </Container>

        <style>{`
          .page-break { page-break-after: always; break-after: page; }
          .mix-sale-print-page-next { margin-top: 24px; }
          @media print {
            @page { size: A4 portrait; margin: 0; }
            html, body {
              background: #fff !important;
              margin: 0 !important;
              padding: 0 !important;
              height: auto !important;
              overflow: hidden !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .page-content,
            .quotation-print-page,
            .main-content,
            .container-fluid {
              padding: 0 !important;
              margin: 0 !important;
              max-width: 100% !important;
              width: 100% !important;
            }
            body * { visibility: hidden !important; }
            #quotation-print-area,
            #quotation-print-area * {
              visibility: visible !important;
            }
            #quotation-print-area {
              position: relative !important;
              left: auto !important;
              top: auto !important;
              width: 100% !important;
              max-width: 100% !important;
              margin: 0 !important;
              padding: 8mm 10mm !important;
              border: none !important;
              border-radius: 0 !important;
              box-shadow: none !important;
              box-sizing: border-box !important;
            }
            .mix-sale-print-page-next {
              margin-top: 0 !important;
              padding-top: 8mm !important;
            }
            .mix-sale-print-page {
              height: auto !important;
              min-height: 254mm !important;
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            .d-print-none { display: none !important; }
          }
        `}</style>
      </div>
      <ToastContainer autoClose={2000} />
    </React.Fragment>
  );
};

export default JewQuotationPrintView;

