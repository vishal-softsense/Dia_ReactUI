import React from "react";
import ParcelUsaCopy, { ParcelUsaPrintSheet } from "./ParcelUsaCopy";

const UsaSinglePageFormat = ({ data, items, totals, company, logoUrl }) => {
  const list = items || [];
  const pageSize = 45;
  const totalPages = Math.ceil(list.length / pageSize) || 1;

  return (
    <ParcelUsaPrintSheet>
      {Array.from({ length: totalPages }).map((_, pageIdx) => {
        const pageItems = list.slice(pageIdx * pageSize, (pageIdx + 1) * pageSize);
        const startRow = pageIdx * pageSize + 1;
        const isLastPage = pageIdx === totalPages - 1;
        return (
          <div
            key={pageIdx}
            className={`parcel-usa-page${isLastPage ? " parcel-usa-page-last" : " page-break"}`}
          >
            <ParcelUsaCopy
              data={data}
              items={pageItems}
              totals={totals}
              company={company}
              logoUrl={logoUrl}
              copyTitle="OFFICE COPY"
              startRow={startRow}
              padTo={pageSize}
              showAttendee={false}
              isLastPage={isLastPage}
            />
          </div>
        );
      })}
    </ParcelUsaPrintSheet>
  );
};

export default UsaSinglePageFormat;
