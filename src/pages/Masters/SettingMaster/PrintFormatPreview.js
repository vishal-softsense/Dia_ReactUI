import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button, Container } from "reactstrap";
import { useTranslation } from "react-i18next";

import {
  getCachedReportCompany,
  getReportCompanySettings,
  resolveCompanyLogoUrl
} from "../../../helpers/reportCompanyDefaults";
import PrintDocumentStyles from "../../../printFormats/shared/PrintDocumentStyles";
import {
  FALLBACK_MEMO_CONDITIONS,
  FALLBACK_USA_MEMO_INFORMATION
} from "../../../printFormats/shared/printUtils";
import SalePrintStyles from "../../../printFormats/solitaireSale/SalePrintStyles";
import { isLandscapePrintFormat, resolvePrintComponent, resolvePrintModule } from "../../../printFormats/registry";
import { getPrintFormatSample } from "../../../printFormats/samplePreviewData";

const FALLBACK_SALE_CONDITIONS =
  "\"The diamonds herein invoiced have been purchased from legitimate sources not involved in funding conflict and in compliance with United Nations resolutions. The seller hereby guarantees that these diamonds are conflict free, based on personal knowledge and/or written guarantees provided by the supplier of these diamonds\"";

const PrintFormatPreview = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const settingName = searchParams.get("setting") || "";
  const formatName = searchParams.get("format") || "";
  const [loadedCompany, setLoadedCompany] = useState(() => getCachedReportCompany());

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const fresh = await getReportCompanySettings({ forceRefresh: true });
        if (active && fresh) {
          setLoadedCompany(fresh);
        }
      } catch {
        /* keep cached fallback */
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const company = useMemo(() => {
    const cached = loadedCompany || {};
    return {
      ...cached,
      companyName: cached.companyName || "Sample Company",
      companyAddress: cached.companyAddress || "Sample Address Line 1",
      companyPhone: cached.companyPhone || "000-000-0000",
      companyEmail: cached.companyEmail || "sample@company.com",
      memoConditions: cached.memoConditions || FALLBACK_MEMO_CONDITIONS,
      saleConditions: cached.saleConditions || FALLBACK_SALE_CONDITIONS,
      information: cached.information || FALLBACK_USA_MEMO_INFORMATION
    };
  }, [loadedCompany]);

  const moduleKey = resolvePrintModule(settingName);
  const isJewPreview = typeof moduleKey === "string" && moduleKey.startsWith("jew");
  const sample = getPrintFormatSample(moduleKey);
  const FormatComponent = resolvePrintComponent(moduleKey, formatName, { itemCount: sample.items.length });
  const isLandscape = isLandscapePrintFormat(formatName);
  const isSolitaireSaleModule = moduleKey === "solitaireSale";
  const isLetterFormat =
    formatName === "Solitaire Memo India_Single Format" ||
    formatName === "Solitaire Memo USA_SiglePage Format" ||
    formatName === "Solitaire Memo" ||
    formatName === "Parcel Memo USA_SiglePage Format" ||
    formatName === "MixMemoUSA_Stella" ||
    (formatName === "MixMemoUSA" && sample.items.length >= 11) ||
    formatName === "Solitaire Sale Invoice USA_Format1" ||
    formatName === "Solitaire Sale Invoice USA_Format2" ||
    formatName === "Solitaire Sale Invoice USA" ||
    formatName === "Solitaire Sale Invoice India" ||
    formatName === "Parcel Sale Invoice USA" ||
    formatName === "Parcel Sale USA" ||
    formatName === "Parcel Sale USA_Format2" ||
    moduleKey === "solitairePurchase" ||
    moduleKey === "solitaireConsignmentIn" ||
    moduleKey === "mixPurchase";
  const printPageSize = isLetterFormat ? "Letter" : "A4";
  const isMixSaleFormat = moduleKey === "mixSale";
  const isParcelSaleUsa2 = formatName === "Parcel Sale USA_Format2";
  const isIndiaSingle =
    formatName === "Solitaire Memo India_Single Format" ||
    formatName === "Parcel Memo India_Single Format" ||
    formatName === "Mix Memo India_Single Format";
  const isUsaSingle =
    formatName === "Solitaire Memo USA_SiglePage Format" ||
    formatName === "Parcel Memo USA_UpAndDownDual Format" ||
    formatName === "Parcel Memo USA_SiglePage Format" ||
    formatName === "MixMemoUSA_Stella" ||
    formatName === "MixMemoUSA" ||
    formatName === "MixMemoDual" ||
    formatName === "Mix Memo Dubai Single Fomat" ||
    formatName === "Mix Memo Dubai Single Format";
  const isClassic = formatName === "Solitaire Memo";
  const isClassicSinglePage = isClassic && sample.items.length >= 11;
  const isClassicDual = isClassic && !isClassicSinglePage;
  const hasSelfPaperSheet = isIndiaSingle || isUsaSingle || isClassic || isLandscape;
  const logoUrl = resolveCompanyLogoUrl(company.companyLogo);

  document.title = `Preview | ${formatName || "Print Format"}`;

  return (
    <React.Fragment>
      <div className="page-content">
        <Container fluid>
          <div className="d-flex justify-content-between align-items-center mb-3 d-print-none flex-wrap gap-2">
            <div>
              <Link to="/PrintFormat/PrintFormat" className="btn btn-soft-secondary btn-sm me-2">
                {t("Back to Print Format")}
              </Link>
              <span className="text-muted small">
                {settingName} — {formatName} (sample records)
              </span>
            </div>
            <Button color="primary" size="sm" onClick={() => window.print()}>
              <i className="ri-printer-line me-1" />
              {t("Print")}
            </Button>
          </div>

          <div
            id="print-format-preview-area"
            className={
              isIndiaSingle
                ? "india-single-print-host"
                : isUsaSingle
                  ? "usa-single-print-host"
                  : isClassicSinglePage
                    ? "single-page-print-host"
                    : isClassicDual
                      ? "classic-print-host"
                      : isLandscape
                        ? "india-dual-print-host"
                        : "preview-paper-sheet"
            }
            style={
              !hasSelfPaperSheet && FormatComponent
                ? {
                  background: "#fff",
                  color: "#000",
                  padding: 16,
                  border: "1px solid #dee2e6",
                  borderRadius: 8,
                  width: "100%",
                  maxWidth: 960,
                  margin: "0 auto",
                  boxShadow: "0 2px 8px rgba(0, 0, 0, 0.12)"
                }
                : undefined
            }
          >
            {FormatComponent ? (
              <FormatComponent
                data={sample.data}
                items={sample.items}
                totals={sample.totals}
                company={company}
                logoUrl={logoUrl}
              />
            ) : (
              <div className="text-center text-muted py-5">
                {t("This print format is not registered yet.")}
              </div>
            )}
          </div>
        </Container>
        {isSolitaireSaleModule ? (
          <SalePrintStyles
            printAreaId="print-format-preview-area"
            sheetClass="preview-paper-sheet"
            isLandscape={isLandscape}
            saleFormat={formatName}
          />
        ) : (
          <PrintDocumentStyles
            printAreaId="print-format-preview-area"
            landscape={isLandscape}
            pageSize={printPageSize}
            extraPrintCss={
              isIndiaSingle
                ? `
            #print-format-preview-area.india-single-print-host {
              width: 100% !important;
              max-width: 100% !important;
              margin: 0 !important;
              padding: 0 !important;
              background: #fff !important;
              overflow: visible !important;
            }
            #print-format-preview-area .india-single-print-container,
            #print-format-preview-area .india-single-page,
            #print-format-preview-area .header-box {
              overflow: visible !important;
            }
            #print-format-preview-area .top-shree {
              background: #fff !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              z-index: 10 !important;
            }
          `
                : isUsaSingle
                  ? `
            #print-format-preview-area.usa-single-print-host {
              width: 100% !important;
              max-width: 100% !important;
              margin: 0 !important;
              padding: 0 !important;
              background: #fff !important;
              overflow: visible !important;
            }
            #print-format-preview-area .usa-single-print-container {
              zoom: 0.94 !important;
            }
            #print-format-preview-area .usa-single-sheet {
              display: flex !important;
              flex-direction: column !important;
              min-height: 266mm !important;
            }
            #print-format-preview-area .invoice-top-table th,
            #print-format-preview-area .invoice-item-table th,
            #print-format-preview-area .parcel-usa-items th {
              background-color: #c0c0c0 !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
          `
                  : isClassicSinglePage
                    ? `
            @page {
              size: Letter portrait;
              margin: 10mm;
            }
            #print-format-preview-area .sp-data-table th,
            #print-format-preview-area .sp-memo-box th,
            #print-format-preview-area th {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
          `
                    : isJewPreview
                      ? `
            @page {
              size: A4 portrait;
              margin: 0;
            }
            #print-format-preview-area {
              padding: 8mm 10mm !important;
            }
            #print-format-preview-area .jew-sale-usa-page:last-child {
              page-break-after: avoid !important;
              break-after: avoid !important;
            }
          `
                      : isMixSaleFormat
                        ? `
            #print-format-preview-area .mix-sale-usa-root {
              zoom: 0.90 !important;
            }
          `
                        : isParcelSaleUsa2
                          ? `
            #print-format-preview-area .parcel-sale-usa2-root {
              zoom: 0.90 !important;
            }
          `
                          : ""
            }
          />
        )}
        <style>{`
          @media screen {
            #print-format-preview-area.preview-paper-sheet {
              background: #fff !important;
              color: #000 !important;
              --vz-body-color: #000;
              --bs-body-color: #000;
              --vz-heading-color: #000;
              --bs-heading-color: #000;
            }
            .usa-single-print-host,
            .classic-print-host,
            .single-page-print-host {
              display: flex;
              justify-content: center;
              background: #e9eef2;
              padding: 16px 12px 28px;
              border-radius: 6px;
            }
            .india-single-print-host,
            .india-dual-print-host {
              background: #e9eef2;
              padding: 16px 12px 24px;
              border-radius: 6px;
            }
            [data-bs-theme="dark"] .usa-single-print-host,
            [data-bs-theme="dark"] .classic-print-host,
            [data-bs-theme="dark"] .single-page-print-host,
            [data-bs-theme="dark"] .india-single-print-host,
            [data-bs-theme="dark"] .india-dual-print-host {
              background: #262a2f;
              border: 1px solid #32383e;
            }
          }
        `}</style>
      </div>
    </React.Fragment>
  );
};

export default PrintFormatPreview;
