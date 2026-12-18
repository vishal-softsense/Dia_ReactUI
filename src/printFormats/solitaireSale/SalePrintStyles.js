import React from "react";

const SalePrintStyles = ({
  printAreaId = "sale-print-area",
  sheetClass = "sale-print-sheet",
  isLandscape = false,
  saleFormat = ""
}) => {
  const isDubai = String(saleFormat || "").toLowerCase().includes("dubai");
  const pageSize = isLandscape
    ? isDubai ? "A4 landscape" : "Letter landscape"
    : isDubai ? "A4 portrait" : "Letter portrait";

  return (
    <style>{`
      .page-break { page-break-after: always; break-after: page; }
      #${printAreaId}.${sheetClass} {
        background: #fff !important;
        color: #000 !important;
        --vz-body-color: #000;
        --bs-body-color: #000;
        --vz-heading-color: #000;
        --bs-heading-color: #000;
      }
      .sale-usa-f1-root,
      .sale-usa-f1-root *,
      .sale-usa-f2-root,
      .sale-usa-f2-root *,
      .sale-usa-root,
      .sale-usa-root *,
      .sale-india-root,
      .sale-india-root *,
      .sale-dubai-local-root,
      .sale-dubai-local-root *:not(.sale-black-banner),
      .sale-dubai-export-root,
      .sale-dubai-export-root *:not(.sale-black-banner),
      .sale-dubai-nbf-root,
      .sale-dubai-nbf-root *:not(.sale-black-banner) {
        font-family: Verdana, Arial, Helvetica, sans-serif;
        color: #000 !important;
      }
      .sale-black-banner {
        background: #000 !important;
        color: #fff !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .sale-black-banner * {
        color: #fff !important;
      }
      @media print {
        @page { size: ${pageSize}; margin: 6mm; }
        html, body {
          background: #fff !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          margin: 0 !important;
          padding: 0 !important;
        }
        body * { visibility: hidden !important; }
        #${printAreaId},
        #${printAreaId} * {
          visibility: visible !important;
        }
        #${printAreaId} {
          position: absolute !important;
          left: 0 !important;
          top: 0 !important;
          width: 100% !important;
          max-width: 100% !important;
          margin: 0 !important;
          padding: 0 !important;
          border: none !important;
          border-radius: 0 !important;
          box-shadow: none !important;
          background: #fff !important;
          color: #000 !important;
        }
        .sale-usa-root {
          zoom: 0.9 !important;
        }
        .sale-usa-f1-root {
          zoom: 0.82 !important;
        }
        .sale-usa-f2-root {
          zoom: 0.88 !important;
        }
        .sale-dubai-local-root {
          zoom: 0.86 !important;
        }
        .sale-dubai-export-root {
          zoom: 0.78 !important;
        }
        .sale-india-root {
          zoom: 0.95 !important;
        }
        .sale-dubai-nbf-root {
          zoom: 0.90 !important;
          width: 100% !important;
          max-width: 100% !important;
          padding: 0 !important;
          border: none !important;
          border-radius: 0 !important;
          box-sizing: border-box !important;
          overflow: visible !important;
        }
        .sale-usa-f2-page {
          display: flex !important;
          flex-direction: column !important;
          min-height: 11.7in !important;
          box-sizing: border-box !important;
        }
        .sale-dubai-local-page {
          display: flex !important;
          flex-direction: column !important;
          min-height: 316mm !important;
          box-sizing: border-box !important;
        }
        .sale-dubai-export-page,
        .sale-dubai-nbf-page {
          min-height: 0 !important;
          height: auto !important;
          box-sizing: border-box !important;
          overflow: visible !important;
        }
        .sale-usa-f2-footer-block,
        .sale-dubai-local-footer {
          margin-top: auto !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        .sale-dubai-export-footer,
        .sale-india-footer,
        .sale-dubai-nbf-footer {
          margin-top: 0 !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          page-break-before: avoid !important;
          break-before: avoid !important;
        }
        .sale-usa-f1-page.page-break,
        .sale-usa-f2-page.page-break,
        .sale-usa-page.page-break,
        .sale-india-page.page-break,
        .sale-dubai-local-page.page-break,
        .sale-dubai-export-page.page-break,
        .sale-dubai-nbf-page.page-break {
          page-break-after: always !important;
          break-after: page !important;
        }
        .sale-usa-f1-header {
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        #${printAreaId} thead {
          display: table-header-group !important;
        }
        #${printAreaId} .sale-usa-f1-item-table,
        #${printAreaId} .sale-usa-f2-item-table {
          page-break-inside: auto;
        }
        #${printAreaId} .sale-dubai-nbf-items {
          width: 100% !important;
          border-collapse: collapse !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        #${printAreaId} .sale-dubai-nbf-edge {
          width: 2px !important;
          min-width: 2px !important;
          max-width: 2px !important;
          padding: 0 !important;
          background: #454545 !important;
          border: none !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        #${printAreaId} .sale-usa-f1-footer,
        #${printAreaId} .sale-usa-f1-sign,
        #${printAreaId} .sale-usa-f1-totals-row,
        #${printAreaId} .sale-usa-f1-totals-row td {
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          page-break-before: avoid !important;
          break-before: avoid !important;
        }
        #${printAreaId} .sale-usa-f2-payment,
        #${printAreaId} .sale-usa-f2-sign,
        #${printAreaId} .sale-usa-f2-totals-row,
        #${printAreaId} .sale-usa-f2-totals-row td {
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        #${printAreaId} .sale-usa-footer {
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          page-break-before: avoid !important;
          break-before: avoid !important;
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
        }
      }
      @media screen and (max-width: 767px) {
        .${sheetClass} {
          overflow-x: auto !important;
          display: block !important;
        }
      }
    `}</style>
  );
};

export default SalePrintStyles;
