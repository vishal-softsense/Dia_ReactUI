import React, { Fragment, useEffect, useRef, useState } from "react";
import { CardBody, Col, Row, Table } from "reactstrap";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import useViewportTableHeight from "../../helpers/useViewportTableHeight";

// In-memory cache (scoped per company + route) so returning from Edit/View back to any List
// keeps the exact scroll position, page, pageSize, sort, and column/global filters.
const tableViewStateCache = new Map();

const getTableCacheKey = (pathname, persistKey) => {
  let companyScope = "";
  try {
    const raw = sessionStorage.getItem("authUser") || localStorage.getItem("authUser");
    if (raw) {
      const parsed = JSON.parse(raw);
      companyScope = String(
        parsed?.companyId || parsed?.CompanyId || parsed?.data?.companyId || parsed?.userId || ""
      );
    }
  } catch {
    // ignore storage errors
  }
  const routeKey = persistKey || String(pathname || "").toLowerCase();
  return `${companyScope}::${routeKey}`;
};

import {
  // Table as ReactTable,
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  flexRender
} from '@tanstack/react-table';

import { rankItem } from '@tanstack/match-sorter-utils';

import {
  ProductsGlobalFilter,
  CustomersGlobalFilter,
  OrderGlobalFilter,
  ContactsGlobalFilter,
  CompaniesGlobalFilter,
  LeadsGlobalFilter,
  CryptoOrdersGlobalFilter,
  InvoiceListGlobalSearch,
  TicketsListGlobalFilter,
  NFTRankingGlobalFilter,
  TaskListGlobalFilter,
} from "../../Components/Common/GlobalSearchFilter";

// Column Filter
const isColumnStickyLeft = (col) => {
  if (!col) return false;
  const colDef = col.columnDef || col;
  return (
    colDef.sticky === "left" ||
    colDef.meta?.sticky === "left" ||
    (typeof colDef.className === "string" && (
      colDef.className.includes("table-sticky-left") ||
      colDef.className.includes("sticky-col-left")
    )) ||
    col.id === "selection" ||
    col.id === "select"
  );
};

const Filter = ({
  column,
  // table
}) => {
  const columnFilterValue = column.getFilterValue();
  const placeholder =
    typeof column.columnDef.header === "string" ? column.columnDef.header : "";

  return (
    <>
      <DebouncedInput
        type="text"
        value={(columnFilterValue ?? '')}
        onChange={(value) => column.setFilterValue(value)}
        placeholder={placeholder}
        className="form-control form-control-sm mt-1"
        style={{ height: "24px", fontSize: "11px", padding: "1px 6px" }}
        debounce={100}
        list={column.id + 'list'}
        id={`filter-${column.id}`}
      />
    </>
  );
};


// Global Filter
const DebouncedInput = ({
  value: initialValue,
  onChange,
  debounce = 500,
  className,
  id,
  ...props
}) => {
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    setValue(initialValue);
  }, [initialValue]);

  useEffect(() => {
    if (value === initialValue) return;
    const timeout = setTimeout(() => {
      onChange(value);
    }, debounce);

    return () => clearTimeout(timeout);
  }, [debounce, value, initialValue]);

  return (
    <input
      {...props}
      value={value}
      id={id || "search-bar-0"}
      className={className || "form-control search"}
      onChange={(e) => setValue(e.target.value)}
    />
  );
};
const TableContainer = ({
  columns,
  data,
  isGlobalFilter,
  isProductsFilter,
  isCustomerFilter,
  isOrderFilter,
  isContactsFilter,
  isCompaniesFilter,
  isLeadsFilter,
  isCryptoOrdersFilter,
  isInvoiceListFilter,
  isTicketsListFilter,
  isNFTRankingFilter,
  isTaskListFilter,
  customPageSize,
  customPageSizes,
  tableClass,
  theadClass,
  trClass,
  thClass,
  divClass,
  SearchPlaceholder,
  isPagination = true,
  isShowEntries = true,
  getRowClass,
  renderSubRows,
  maxHeight,
  persistState = true,
  persistKey,
  onFilteredRowsChange,
}) => {
  const { t } = useTranslation();
  const location = useLocation();
  const shouldPersist = persistState !== false && isPagination !== false;
  const cacheKey = shouldPersist ? getTableCacheKey(location?.pathname, persistKey) : null;
  const initialSavedRef = useRef(undefined);
  if (initialSavedRef.current === undefined) {
    initialSavedRef.current = cacheKey ? (tableViewStateCache.get(cacheKey) || null) : null;
  }
  const initialSaved = initialSavedRef.current;

  const [columnFilters, setColumnFilters] = useState(() =>
    Array.isArray(initialSaved?.columnFilters) ? initialSaved.columnFilters : []
  );
  const [globalFilter, setGlobalFilter] = useState(() =>
    typeof initialSaved?.globalFilter === "string" ? initialSaved.globalFilter : ""
  );
  const [sorting, setSorting] = useState(() =>
    Array.isArray(initialSaved?.sorting) ? initialSaved.sorting : []
  );
  const scrollContainerRef = useRef(null);
  const paginationRef = useRef(null);
  const computedMaxHeight = useViewportTableHeight(scrollContainerRef, {
    footerRef: isPagination ? paginationRef : null,
    maxHeight,
    bottomGap: 2,
    deps: [isGlobalFilter, isShowEntries, isPagination, data?.length],
  });

  const [pagination, setPagination] = useState(() => ({
    pageIndex: Number.isInteger(initialSaved?.pagination?.pageIndex)
      ? Math.max(0, initialSaved.pagination.pageIndex)
      : 0,
    pageSize: initialSaved?.pagination?.pageSize || customPageSize || 10,
  }));

  const pendingScrollRef = useRef(
    initialSaved
      ? {
          scrollTop: Number(initialSaved.scrollTop) || 0,
          scrollLeft: Number(initialSaved.scrollLeft) || 0,
          windowScrollY: Number(initialSaved.windowScrollY) || 0,
        }
      : null
  );
  const latestScrollRef = useRef({
    scrollTop: Number(initialSaved?.scrollTop) || 0,
    scrollLeft: Number(initialSaved?.scrollLeft) || 0,
    windowScrollY: Number(initialSaved?.windowScrollY) || 0,
  });
  const latestStateRef = useRef({
    columnFilters,
    globalFilter,
    sorting,
    pagination,
  });
  latestStateRef.current = { columnFilters, globalFilter, sorting, pagination };

  const table = useReactTable({
    columns,
    data,
    state: {
      columnFilters,
      globalFilter,
      sorting,
      pagination,
    },
    onColumnFiltersChange: setColumnFilters,
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    autoResetPageIndex: false,
    globalFilterFn: 'includesString',
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel()
  });

  const {
    getHeaderGroups,
    getRowModel,
    getCanPreviousPage,
    getCanNextPage,
    getPageOptions,
    setPageIndex,
    nextPage,
    previousPage,
    setPageSize,
    getState
  } = table;

  const sortedFilteredRows = table.getSortedRowModel().rows;
  const lastFilteredOriginalRef = useRef(null);
  useEffect(() => {
    if (typeof onFilteredRowsChange !== "function") return;
    const nextOriginals = sortedFilteredRows.map((r) => r.original);
    const prev = lastFilteredOriginalRef.current;
    if (
      prev &&
      prev.length === nextOriginals.length &&
      prev.every((item, idx) => item === nextOriginals[idx])
    ) {
      return;
    }
    lastFilteredOriginalRef.current = nextOriginals;
    onFilteredRowsChange(nextOriginals);
  }, [onFilteredRowsChange, sortedFilteredRows]);

  const totalPages = getPageOptions().length;
  const currentPage = getState().pagination.pageIndex;
  
  const getVisiblePages = () => {
    if (totalPages <= 3) {
      return getPageOptions();
    }
    if (currentPage === 0) {
      return [0, 1, 2];
    } else if (currentPage === totalPages - 1) {
      return [totalPages - 3, totalPages - 2, totalPages - 1];
    } else {
      return [currentPage - 1, currentPage, currentPage + 1];
    }
  };

  const prevCustomPageSizeRef = useRef(customPageSize);
  useEffect(() => {
    if (!customPageSize) return;
    const changed = prevCustomPageSizeRef.current !== customPageSize;
    prevCustomPageSizeRef.current = customPageSize;
    if (changed || !initialSaved?.pagination?.pageSize) {
      setPageSize(customPageSize);
    }
  }, [customPageSize, setPageSize, initialSaved]);

  // Clamp restored pageIndex if data shrank (e.g. after deleting last row on last page)
  useEffect(() => {
    if (data?.length > 0 && totalPages > 0 && currentPage >= totalPages) {
      setPagination(prev => ({ ...prev, pageIndex: Math.max(0, totalPages - 1) }));
    }
  }, [data?.length, totalPages, currentPage]);

  // Reset to first page only when filters change after initial mount (not when restoring saved filters)
  const didMountFiltersRef = useRef(false);
  useEffect(() => {
    if (!didMountFiltersRef.current) {
      didMountFiltersRef.current = true;
      return;
    }
    setPagination(prev => ({ ...prev, pageIndex: 0 }));
  }, [globalFilter, columnFilters]);

  // Persist table state (pagination, filters, sorting) continuously
  useEffect(() => {
    if (!cacheKey) return;
    const scrollPos = pendingScrollRef.current || latestScrollRef.current;
    tableViewStateCache.set(cacheKey, {
      columnFilters,
      globalFilter,
      sorting,
      pagination,
      ...scrollPos,
    });
  }, [cacheKey, columnFilters, globalFilter, sorting, pagination]);

  // Track inner table scroll + window scroll continuously and save on unmount
  useEffect(() => {
    if (!cacheKey) return;
    const el = scrollContainerRef.current;
    const saveScroll = () => {
      if (pendingScrollRef.current) return;
      const curEl = scrollContainerRef.current;
      const nextScroll = {
        scrollTop: curEl ? curEl.scrollTop : 0,
        scrollLeft: curEl ? curEl.scrollLeft : 0,
        windowScrollY:
          typeof window !== "undefined"
            ? (window.scrollY || document.documentElement?.scrollTop || 0)
            : 0,
      };
      latestScrollRef.current = nextScroll;
      tableViewStateCache.set(cacheKey, {
        ...latestStateRef.current,
        ...nextScroll,
      });
    };

    if (el) el.addEventListener("scroll", saveScroll, { passive: true });
    window.addEventListener("scroll", saveScroll, { passive: true });
    return () => {
      if (el) el.removeEventListener("scroll", saveScroll);
      window.removeEventListener("scroll", saveScroll);
      const finalScroll = pendingScrollRef.current || latestScrollRef.current;
      tableViewStateCache.set(cacheKey, {
        ...latestStateRef.current,
        ...finalScroll,
      });
    };
  }, [cacheKey]);

  // Restore saved scroll position once rows & container height are laid out
  useEffect(() => {
    if (!cacheKey || !pendingScrollRef.current) return;
    if (!data || data.length === 0) return;
    const el = scrollContainerRef.current;
    if (!el) return;

    let raf1 = 0;
    let raf2 = 0;
    const target = pendingScrollRef.current;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const curEl = scrollContainerRef.current;
        if (curEl) {
          curEl.scrollTop = target.scrollTop;
          curEl.scrollLeft = target.scrollLeft;
        }
        if (target.windowScrollY > 0) {
          window.scrollTo(0, target.windowScrollY);
        }
        latestScrollRef.current = {
          scrollTop: curEl ? curEl.scrollTop : target.scrollTop,
          scrollLeft: curEl ? curEl.scrollLeft : target.scrollLeft,
          windowScrollY: target.windowScrollY,
        };
        pendingScrollRef.current = null;
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [cacheKey, data?.length, computedMaxHeight]);

  return (
    <Fragment>
      {isGlobalFilter && (
        <div className="pb-2 mb-2 border-bottom" style={{ borderColor: "var(--vz-border-color, rgba(135, 138, 153, 0.18))" }}>
          <form>
            <Row className="align-items-center g-2">
              {isShowEntries && (
                <Col sm={12} md="auto">
                  <div className="d-flex align-items-center">
                    <span className="me-2 text-muted text-uppercase">{t("Show")}</span>
                    <select
                      className="form-select form-select-sm w-auto"
                      value={getState().pagination.pageSize}
                      onChange={(e) => setPageSize(Number(e.target.value))}
                    >
                      {(customPageSizes || [10, 25, 50, 100]).map(pageSize => (
                        <option key={pageSize} value={pageSize}>
                          {pageSize}
                        </option>
                      ))}
                      <option value={999999}>{t("All")}</option>
                    </select>
                    <span className="ms-2 text-muted text-uppercase">{t("Entries")}</span>
                  </div>
                </Col>
              )}
              {isProductsFilter && (
                <ProductsGlobalFilter />
              )}
              {isCustomerFilter && (
                <CustomersGlobalFilter />
              )}
              {isOrderFilter && (
                <OrderGlobalFilter />
              )}
              {isContactsFilter && (
                <ContactsGlobalFilter />
              )}
              {isCompaniesFilter && (
                <CompaniesGlobalFilter />
              )}
              {isLeadsFilter && (
                <LeadsGlobalFilter />
              )}
              {isCryptoOrdersFilter && (
                <CryptoOrdersGlobalFilter />
              )}
              {isInvoiceListFilter && (
                <InvoiceListGlobalSearch />
              )}
              {isTicketsListFilter && (
                <TicketsListGlobalFilter />
              )}
              {isNFTRankingFilter && (
                <NFTRankingGlobalFilter />
              )}
              {isTaskListFilter && (
                <TaskListGlobalFilter />
              )}

              <Col sm={12} md className="d-flex justify-content-md-end mt-1 mt-md-0">
                <div className="search-box d-inline-block w-100 w-md-auto" style={{ maxWidth: "280px" }}>
                  <input
                    type="text"
                    className="form-control form-control-sm search"
                    style={{ height: "32px" }}
                    value={globalFilter ?? ''}
                    onChange={e => setGlobalFilter(e.target.value)}
                    placeholder={SearchPlaceholder || "Search..."}
                  />
                  <i className="bx bx-search-alt search-icon"></i>
                </div>
              </Col>
            </Row>
          </form>
        </div>
      )}


      <style>{`
        .table-container-scroll > table {
          margin-bottom: 0 !important;
        }
        .table-container-scroll thead th {
          background-color: var(--vz-tertiary-bg, #f3f6f9) !important;
          padding: 6px 8px !important;
          font-size: 12px;
          line-height: 1.25;
          vertical-align: middle;
        }
        .table-container-scroll thead th > div:first-child {
          white-space: nowrap;
        }
        .table-container-scroll tbody td {
          padding: 5px 8px !important;
          line-height: 1.25;
          vertical-align: middle;
        }
        .table-container-scroll tfoot th,
        .table-container-scroll tfoot td {
          background-color: var(--vz-tertiary-bg, #f2f2f2) !important;
          padding: 6px 8px !important;
        }
        [data-bs-theme="dark"] .table-container-scroll thead th {
          background-color: #25292e !important;
        }
        [data-bs-theme="dark"] .table-container-scroll tfoot th,
        [data-bs-theme="dark"] .table-container-scroll tfoot td {
          background-color: #25292e !important;
        }
        .table-sticky-left {
          position: sticky !important;
          left: 0 !important;
          border-right: 1px solid #dee2e6 !important;
          box-shadow: 3px 0 5px -2px rgba(0,0,0,0.18) !important;
        }
        thead th.table-sticky-left {
          z-index: 6 !important;
          background-color: #f3f6f9 !important;
        }
        tbody td.table-sticky-left {
          z-index: 3 !important;
          background-color: #ffffff !important;
        }
        .table-striped > tbody > tr:nth-of-type(odd) > td.table-sticky-left {
          background-color: #f8f9fa !important;
        }
        .table-hover > tbody > tr:hover > td.table-sticky-left {
          background-color: #f3f6f9 !important;
        }
        tbody tr.table-selected-row > td.table-sticky-left,
        tbody tr.table-active > td.table-sticky-left {
          background-color: #e8f0fe !important;
        }
        tfoot th.table-sticky-left,
        tfoot td.table-sticky-left {
          z-index: 6 !important;
          background-color: #f2f2f2 !important;
        }
        [data-bs-theme="dark"] thead th.table-sticky-left {
          background-color: #25292e !important;
          border-right-color: #32383e !important;
        }
        [data-bs-theme="dark"] tbody td.table-sticky-left {
          background-color: #1a1d21 !important;
          border-right-color: #32383e !important;
        }
        [data-bs-theme="dark"] .table-striped > tbody > tr:nth-of-type(odd) > td.table-sticky-left {
          background-color: #24282c !important;
        }
        [data-bs-theme="dark"] .table-hover > tbody > tr:hover > td.table-sticky-left {
          background-color: #2a2f34 !important;
        }
        [data-bs-theme="dark"] tbody tr.table-selected-row > td.table-sticky-left,
        [data-bs-theme="dark"] tbody tr.table-active > td.table-sticky-left {
          background-color: rgba(64, 81, 137, 0.35) !important;
        }
        [data-bs-theme="dark"] tfoot th.table-sticky-left,
        [data-bs-theme="dark"] tfoot td.table-sticky-left {
          background-color: #25292e !important;
          border-right-color: #32383e !important;
        }
      `}</style>
      <div
        ref={scrollContainerRef}
        className={`${divClass || "table-responsive"} table-container-scroll`.trim()}
        style={{ maxHeight: computedMaxHeight, overflowY: "auto", overflowX: "auto" }}
      >
        <Table hover className={tableClass}>
          <thead className={theadClass} style={{ position: "sticky", top: 0, zIndex: 4 }}>
            {getHeaderGroups().map((headerGroup) => (
              <tr className={trClass} key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const isSticky = isColumnStickyLeft(header.column);
                  return (
                    <th
                      key={header.id}
                      className={`${thClass || ""} ${header.column.columnDef.className || ""} ${isSticky ? "table-sticky-left" : ""}`.trim()}
                      style={{
                        ...(header.column.columnDef.headerStyle || {}),
                        ...(header.column.columnDef.style || {}),
                        ...(isSticky
                          ? {
                              position: "sticky",
                              left: 0,
                              zIndex: 6,
                              backgroundColor: "#f3f6f9",
                              borderRight: "1px solid #dee2e6",
                              boxShadow: "3px 0 5px -2px rgba(0,0,0,0.18)",
                            }
                          : {}),
                      }}
                    >
                      {header.isPlaceholder ? null : (
                        <React.Fragment>
                          <div
                            className={`d-flex align-items-center ${isSticky ? 'justify-content-center' : ''} ${header.column.getCanSort() ? 'cursor-pointer' : ''}`}
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {flexRender(
                              header.column.columnDef.header,
                              header.getContext()
                            )}
                            {header.column.getCanSort() && (
                              <span className="ms-2">
                                {{
                                  asc: <i className="mdi mdi-chevron-up text-muted"></i>,
                                  desc: <i className="mdi mdi-chevron-down text-muted"></i>,
                                }[header.column.getIsSorted()] ?? <i className="mdi mdi-unfold-more-horizontal text-muted"></i>}
                              </span>
                            )}
                          </div>
                          {header.column.getCanFilter() ? (
                            <div className="mt-1">
                              <Filter column={header.column} table={table} />
                            </div>
                          ) : null}
                        </React.Fragment>
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>

          <tbody>
              {getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={table.getVisibleLeafColumns().length} className="text-center py-5 text-muted fw-semibold fs-14">
                  {t("No Data Found")}
                </td>
              </tr>
            ) : (
            getRowModel().rows.map((row) => {
              const customRowClass = getRowClass ? getRowClass(row) : "";
              return (
                <Fragment key={row.id}>
                  <tr className={`${trClass || ""} ${customRowClass}`.trim()}>
                    {row.getVisibleCells().map((cell) => {
                      const isSticky = isColumnStickyLeft(cell.column);
                      return (
                        <td
                          key={cell.id}
                          className={`${cell.column.columnDef.className || ""} ${isSticky ? "table-sticky-left" : ""}`.trim()}
                          style={{
                            ...(cell.column.columnDef.cellStyle || {}),
                            ...(cell.column.columnDef.style || {}),
                            ...(isSticky
                              ? {
                                  position: "sticky",
                                  left: 0,
                                  zIndex: 3,
                                  backgroundColor: "#ffffff",
                                  borderRight: "1px solid #dee2e6",
                                  boxShadow: "3px 0 5px -2px rgba(0,0,0,0.18)",
                                }
                              : {}),
                          }}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  {(() => {
                    if (!renderSubRows) return null;
                    const subRows = renderSubRows(row);
                    if (!subRows) return null;
                    
                    return React.Children.map(subRows, (tr) => {
                      if (!React.isValidElement(tr)) return tr;
                      
                      const newChildren = React.Children.map(tr.props.children, (td, idx) => {
                        if (!React.isValidElement(td)) return td;
                        const column = row.getVisibleCells()[idx]?.column;
                        const colClassName = column?.columnDef?.className || "";
                        const isSticky = isColumnStickyLeft(column);
                        const finalClass = `${td.props.className || ""} ${colClassName} ${isSticky ? "table-sticky-left" : ""}`.trim();
                        return React.cloneElement(td, {
                          className: finalClass,
                          style: {
                            ...(td.props.style || {}),
                            ...(isSticky
                              ? {
                                  position: "sticky",
                                  left: 0,
                                  zIndex: 3,
                                  backgroundColor: "#ffffff",
                                  borderRight: "1px solid #dee2e6",
                                  boxShadow: "3px 0 5px -2px rgba(0,0,0,0.18)",
                                }
                              : {}),
                          }
                        });
                      });
                      
                      return React.cloneElement(tr, {}, newChildren);
                    });
                  })()}
                </Fragment>
              );
            }))}
          </tbody>
          {table.getFooterGroups() && table.getFooterGroups().some(group => group.headers.some(h => h.column.columnDef.footer)) && (
            <tfoot className="table-light" style={{ position: "sticky", bottom: 0, backgroundColor: "var(--vz-light, #f2f2f2)", zIndex: 4, borderTop: "2px solid var(--vz-border-color)" }}>
              {table.getFooterGroups().map(footerGroup => (
                <tr key={footerGroup.id}>
                  {footerGroup.headers.map(header => {
                    const isSticky = isColumnStickyLeft(header.column);
                    return (
                      <th
                        key={header.id}
                        className={`${header.column.columnDef.className || ""} ${isSticky ? "table-sticky-left" : ""}`.trim()}
                        style={{
                          ...(header.column.columnDef.footerStyle || {}),
                          ...(header.column.columnDef.style || {}),
                          ...(isSticky
                            ? {
                                position: "sticky",
                                left: 0,
                                zIndex: 6,
                                backgroundColor: "#f2f2f2",
                                borderRight: "1px solid #dee2e6",
                                boxShadow: "3px 0 5px -2px rgba(0,0,0,0.18)",
                              }
                            : {}),
                        }}
                      >
                        {header.isPlaceholder
                          ? null
                          : flexRender(
                              header.column.columnDef.footer,
                              header.getContext()
                            )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </tfoot>
          )}
        </Table>
      </div>

      {isPagination && (
        <div
          ref={paginationRef}
          style={{ backgroundColor: "transparent", paddingTop: "8px", paddingBottom: "2px", borderTop: "1px solid var(--vz-border-color, #e9ebec)" }}
        >
        <Row className="align-items-center mt-0 g-2 text-center text-sm-start">
          <div className="col-sm">
            <div className="text-muted">
              {t("Showing")} <span className="fw-semibold">
                {table.getFilteredRowModel().rows.length === 0 ? 0 : (getState().pagination.pageIndex * getState().pagination.pageSize) + 1}
              </span> {t("to")} <span className="fw-semibold">
                {Math.min((getState().pagination.pageIndex + 1) * getState().pagination.pageSize, table.getFilteredRowModel().rows.length)}
              </span> {t("of")} <span className="fw-semibold">{table.getFilteredRowModel().rows.length}</span> {t("entries")}
              {(() => {
                const childCount = table.getFilteredRowModel().rows.reduce((acc, row) => {
                  const children = row.original?.childRecords || [];
                  return acc + children.length;
                }, 0);
                return childCount > 0 ? ` (${childCount})` : "";
              })()}
            </div>
          </div>
          <div className="col-sm-auto">
            <ul className="pagination pagination-separated pagination-md justify-content-center justify-content-sm-start mb-0">
              <li className={!getCanPreviousPage() ? "page-item disabled" : "page-item"}>
                <Link to="#" className="page-link" onClick={(e) => { e.preventDefault(); previousPage(); }}>{t("Previous")}</Link>
              </li>
              {getVisiblePages().map((item, key) => (
                <React.Fragment key={key}>
                  <li className={getState().pagination.pageIndex === item ? "page-item active" : "page-item"}>
                    <Link to="#" className="page-link" onClick={(e) => { e.preventDefault(); setPageIndex(item); }}>{item + 1}</Link>
                  </li>
                </React.Fragment>
              ))}
              <li className={!getCanNextPage() ? "page-item disabled" : "page-item"}>
                <Link to="#" className="page-link" onClick={(e) => { e.preventDefault(); nextPage(); }}>{t("Next")}</Link>
              </li>
            </ul>
          </div>
        </Row>
        </div>
      )}
    </Fragment>
  );
};

export default TableContainer;
