import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { Button, Container } from "reactstrap";
import { toast, ToastContainer } from "react-toastify";

import { getMixSalePrintView } from "../../../../helpers/fakebackend_helper";
import {
  getCachedReportCompany,
  getReportCompanySettings,
  resolveCompanyLogoUrl
} from "../../../../helpers/reportCompanyDefaults";
import { getVal } from "../../../../printFormats/shared/printUtils";
import { resolvePrintComponent } from "../../../../printFormats/registry";
import MixSalePrintUsaFormat, { MixSaleDubaiSingleFormat } from "../../../../printFormats/mixSale/MixSalePrintUsaFormat";
import JewSalePrintUsaFormat, {
  isJewelleryMixRow,
  waitForPrintThumbImages
} from "../../../../printFormats/mixSale/JewSalePrintUsaFormat";

const MixSalePrintView = () => {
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
      const c = await getReportCompanySettings({ forceRefresh: true });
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
        const res = await getMixSalePrintView(invNo);
        if (res?.success || res?.Success) {
          setData(res.Data || res.data || null);
        } else {
          toast.error(res?.Data || res?.data || t("Failed to load print view."));
        }
      } catch (err) {
        console.error(err);
        toast.error(t("Failed to load print view."));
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
    let grossWt = 0;
    let tdc = 0;
    let amount = 0;
    items.forEach((it) => {
      qty += Number(getVal(it, "Pcs", "pcs", "Qty", "qty")) || 0;
      wt += Number(getVal(it, "Carats", "carats", "Weight", "weight")) || 0;
      grossWt += Number(getVal(it, "GrossWeight", "grossWeight")) || 0;
      tdc += Number(getVal(it, "TotalDiamondCarat", "totalDiamondCarat")) || 0;
      amount +=
        Number(getVal(it, "Amount", "amount", "MasterCurrencyAmount", "masterCurrencyAmount")) || 0;
    });
    return { qty, wt, grossWt, tdc, amount };
  }, [items]);

  const isPureJewellery = useMemo(
    () => items.length > 0 && items.every(isJewelleryMixRow),
    [items]
  );
  const hasAnyJewellery = useMemo(
    () => items.some(isJewelleryMixRow),
    [items]
  );
  const logoUrl = resolveCompanyLogoUrl(company?.companyLogo);
  const formatParam = searchParams.get("format") || searchParams.get("Format") || "";
  const saleFormat = formatParam || company?.mixSalePrintFormat || "Mix Sale Invoice General Format";
  const ResolvedFormat = resolvePrintComponent("mixSale", saleFormat) || MixSalePrintUsaFormat;
  // Pure Jewellery always prints exact MVC Jewellery_SaleUSA_Print.
  // Mixed (Diamonds + Jewellery): General Format handles both; Formats 2/3/4 auto-switch to Jewellery format so photos & weights show.
  const FormatComponent =
    isPureJewellery ||
    (hasAnyJewellery &&
      ResolvedFormat !== MixSalePrintUsaFormat &&
      ResolvedFormat !== MixSaleDubaiSingleFormat)
      ? JewSalePrintUsaFormat
      : ResolvedFormat;
  const invDisplay = getVal(data, "InvNo", "invNo") || invNo;
  const partyDisplay = String(getVal(data, "PartyName", "partyName") || "")
    .replace(/ /g, "_")
    .replace(/\//g, "")
    .replace(/\\/g, "");
  // Save as PDF: Sale_{InvNo}_{Party}.pdf
  const pdfFileName = partyDisplay
    ? `Sale_${invDisplay}_${partyDisplay}`
    : `Sale_${invDisplay || "Print"}`;

  const handlePrint = async () => {
    const prevTitle = document.title;
    document.title = pdfFileName;
    await waitForPrintThumbImages("mix-sale-print-area");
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

  return (
    <React.Fragment>
      <div className="page-content mix-sale-print-page">
        <Container fluid>
          <div className="d-flex justify-content-between align-items-center mb-3 d-print-none flex-wrap gap-2">
            <Link to="/mixform/mixformlist" className="btn btn-soft-secondary btn-sm">
              {t("Back to List")}
            </Link>
            <Button color="primary" size="sm" onClick={handlePrint}>
              <i className="ri-printer-line me-1" />
              {t("Print")}
            </Button>
          </div>

          <div
            id="mix-sale-print-area"
            className="mix-sale-print-sheet"
            style={{
              background: "#fff",
              padding: 16,
              border: "1px solid #dee2e6",
              borderRadius: 8,
              width: "100%",
              maxWidth: FormatComponent === ResolvedFormat && !isPureJewellery && saleFormat === "Mix Sale InvoiceUSA_Format" ? 830 : 960,
              margin: "0 auto"
            }}
          >
            <FormatComponent
              data={data}
              items={items}
              totals={totals}
              company={company}
              logoUrl={logoUrl}
            />
          </div>
        </Container>

        <style>{`
          .page-break { page-break-after: always; break-after: page; }
          .mix-sale-print-page-next { margin-top: 24px; }
          @media print {
            @page { size: A4 portrait; margin: ${FormatComponent === JewSalePrintUsaFormat ? "0" : "7mm 9mm"}; }
            html, body {
              background: #fff !important;
              background-color: #fff !important;
              color-scheme: light !important;
            }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              height: auto !important;
              overflow: visible !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .page-content,
            .mix-sale-print-page,
            .main-content,
            .container-fluid {
              padding: 0 !important;
              margin: 0 !important;
              max-width: 100% !important;
              width: 100% !important;
            }
            body * { visibility: hidden !important; }
            #mix-sale-print-area,
            #mix-sale-print-area * {
              visibility: visible !important;
            }
            #mix-sale-print-area {
              position: absolute !important;
              left: 0 !important;
              top: 0 !important;
              width: 100% !important;
              max-width: 100% !important;
              margin: 0 !important;
              padding: ${FormatComponent === JewSalePrintUsaFormat ? "8mm 10mm" : "0"} !important;
              border: none !important;
              border-radius: 0 !important;
              box-shadow: none !important;
              background: #fff !important;
              color: #000 !important;
              box-sizing: border-box !important;
            }
            #mix-sale-print-area:not(:has(.ps-usa-root)) th {
              background-color: #BFBFBF !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            #mix-sale-print-area .ps-usa-root th {
              background-color: #cccccc !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            #mix-sale-print-area .mix-sale-item-thumb {
              width: 54px !important;
              height: 38px !important;
              max-width: 100% !important;
              object-fit: contain !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            #mix-sale-print-area .mix-sale-item-thumb.jew-sale-item-thumb {
              width: 90px !important;
              height: 65px !important;
            }
            #mix-sale-print-area .mix-sale-usa-root {
              zoom: 0.92 !important;
            }
            #mix-sale-print-area .mix-sale-usa-page {
              display: flex !important;
              flex-direction: column !important;
              min-height: 298mm !important;
              box-sizing: border-box !important;
            }
            #mix-sale-print-area .mix-sale-usa-bottom-wrap {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
              margin-top: auto !important;
              padding-top: 6px !important;
            }
            #mix-sale-print-area .mix-sale-usa-address-box {
              height: 110px !important;
              max-height: 110px !important;
              padding: 6px 12px 6px 10px !important;
            }
            #mix-sale-print-area .mix-sale-usa-page-full .mix-sale-usa-address-box {
              height: 112px !important;
              max-height: 112px !important;
              padding: 6px 12px 6px 10px !important;
            }
            #mix-sale-print-area .mix-sale-usa-page-dense-last .mix-sale-usa-address-box {
              height: 94px !important;
              max-height: 94px !important;
              padding: 4px 10px 4px 8px !important;
            }
            #mix-sale-print-area .mix-sale-usa-info {
              height: auto !important;
              max-height: none !important;
              margin: 6px 0 !important;
              font-size: 10px !important;
              line-height: 1.28 !important;
              overflow: visible !important;
            }
            #mix-sale-print-area .mix-sale-usa-page .mix-sale-usa-items .mix-sale-item-row:not(.mix-sale-item-row-img) td,
            #mix-sale-print-area .mix-sale-usa-page .mix-sale-usa-items .mix-sale-empty-row:not(.mix-sale-item-row-img) td {
              height: 22px !important;
              line-height: 1.25 !important;
              padding-top: 2px !important;
              padding-bottom: 2px !important;
            }
            #mix-sale-print-area .mix-sale-usa-page-full .mix-sale-usa-items .mix-sale-item-row:not(.mix-sale-item-row-img) td,
            #mix-sale-print-area .mix-sale-usa-page-full .mix-sale-usa-items .mix-sale-empty-row:not(.mix-sale-item-row-img) td {
              height: 28px !important;
              line-height: 1.3 !important;
            }
            #mix-sale-print-area .mix-sale-usa-page-dense-last .mix-sale-usa-items .mix-sale-item-row td {
              height: 19px !important;
              line-height: 1.2 !important;
              padding-top: 1px !important;
              padding-bottom: 1px !important;
            }
            #mix-sale-print-area .mix-sale-print-page-next,
            #mix-sale-print-area .page-break + * {
              margin-top: 0 !important;
              padding-top: 7mm !important;
            }
            #mix-sale-print-area .mix-sale-usa-page:last-child,
            #mix-sale-print-area .jew-sale-usa-page:last-child,
            #mix-sale-print-area .parcel-sale-usa2-page:last-child {
              page-break-after: avoid !important;
              break-after: avoid !important;
            }
            #mix-sale-print-area .mix-sale-usa-footer-block,
            #mix-sale-print-area .jew-sale-usa-footer-block,
            #mix-sale-print-area .parcel-sale-usa2-footer-block {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
              margin-top: auto !important;
              padding-top: 8px !important;
            }
            #mix-sale-print-area .parcel-sale-usa2-root {
              zoom: 0.92 !important;
            }
            #mix-sale-print-area .parcel-sale-usa2-page {
              display: flex !important;
              flex-direction: column !important;
              min-height: 298mm !important;
              box-sizing: border-box !important;
            }
            #mix-sale-print-area .parcel-sale-usa2-address-box {
              height: 116px !important;
              max-height: 116px !important;
              padding: 6px 12px 6px 10px !important;
            }
            #mix-sale-print-area .parcel-sale-usa2-info {
              height: auto !important;
              max-height: none !important;
              overflow: visible !important;
              margin: 7px 0 !important;
              font-size: 10.5px !important;
              line-height: 1.3 !important;
            }
            #mix-sale-print-area .parcel-sale-usa2-items .parcel-sale-usa2-item-row td,
            #mix-sale-print-area .parcel-sale-usa2-items .parcel-sale-usa2-empty-row td {
              height: 22px !important;
              line-height: 1.25 !important;
              padding-top: 2px !important;
              padding-bottom: 2px !important;
            }
            .page-break {
              page-break-after: always !important;
              break-after: page !important;
            }
            .d-print-none,
            .navbar-menu,
            .app-menu,
            .navbar-header,
            .footer,
            .vertical-menu,
            #page-topbar,
            .page-title-box,
            .Toastify {
              display: none !important;
              visibility: hidden !important;
              height: 0 !important;
              margin: 0 !important;
              padding: 0 !important;
            }
          }
          @media screen and (max-width: 767px) {
            .mix-sale-print-sheet {
              overflow-x: auto !important;
              display: block !important;
            }
          }
        `}</style>
        <ToastContainer autoClose={2000} />
      </div>
    </React.Fragment>
  );
};

export default MixSalePrintView;
