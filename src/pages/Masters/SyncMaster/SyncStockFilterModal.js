import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Row,
  Col,
  Button,
  Nav,
  NavItem,
  NavLink,
  TabContent,
  TabPane,
  Label,
  Input,
  FormGroup,
  Spinner,
  Badge
} from "reactstrap";
import Select, { components } from "react-select";
import classnames from "classnames";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import {
  getParcelStockSearchDropdowns,
  getParcelLots,
  getSolitaireLots,
  buildSyncWhereCondition
} from "../../../helpers/fakebackend_helper";

const debounce = (func, delay) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      func(...args);
    }, delay);
  };
};

const formatLocalDate = (date) => {
  if (!date) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const createInitialSyncFilters = () => ({
  date: formatLocalDate(new Date()),
  filterSize: "Sort On Shape-Size-Color-Clarity-LotNo",
  shapeGroup: [],
  shape: [],
  colorGroup: [],
  color: [],
  clarity: [],
  size: [],
  rough: [],
  prop: [],
  pol: [],
  sym: [],
  lab: [],
  fl: [],
  milky: [],
  luster: [],
  nts: [],
  shade: [],
  flColor: [],
  ha: [],
  location: [],
  itemGroup: [],
  pair: [],
  boxNm: [],
  category: [],
  instruction: [],
  productType: [],
  status: "All",
  hideTempMixingLot: false,
  show: "All",
  holdUnHold: "All",
  stoneTypes: "All",
  ctsFrm: "",
  ctsTo: "",
  backFrm: "",
  backTo: "",
  priceFrm: "",
  priceTo: "",
  lotFrm: "",
  lotTo: "",
  tDepthFrm: "",
  tDepthTo: "",
  tablePerFrm: "",
  tablePerTo: "",
  caFrm: "",
  caTo: "",
  chFrm: "",
  chTo: "",
  phFrm: "",
  phTo: "",
  paFrm: "",
  paTo: "",
  purCheck: false,
  frmPurchaseDate: "",
  toPurchaseDate: "",
  revCheck: false,
  frmReviseDate: "",
  toReviseDate: "",
  newArrCheck: false,
  frmNewArrivalDate: "",
  toNewArrivalDate: "",
  webRevCheck: false,
  frmWebRevisedDate: "",
  toWebRevisedDate: "",
  unholdCheck: false,
  frmUnholdDate: "",
  toUnholdDate: "",
  labCheck: false,
  frmLabDate: "",
  toLabDate: "",
  lotNo: "",
  filters: "LotNo",
  backPer: "",
  backPlusMinus: "",
  ratePer: "",
  ratePlusMinus: ""
});

const parseSqlInList = (rawList) => {
  if (!rawList) return [];
  const results = [];
  const regex = /'((?:[^']|'')*)'/g;
  let match;
  while ((match = regex.exec(rawList)) !== null) {
    results.push(match[1].replace(/''/g, "'"));
  }
  return results;
};

const parseWhereConditionToFilters = (whereStr) => {
  const next = createInitialSyncFilters();
  const src = String(whereStr || "").trim();
  if (!src) return next;

  if (/CurStatus\s*=\s*'Sold'/i.test(src)) next.show = "Sold";
  else if (/totcarats\s*\+\s*memoIn\s*>\s*0\.05/i.test(src)) next.show = "Unsold";

  if (/\bNotShow\s*=\s*1\b/i.test(src)) next.holdUnHold = "Hold";
  else if (/\bNotShow\s*=\s*0\b/i.test(src)) next.holdUnHold = "Unhold";

  if (/\bsinglepcs\s*=\s*1\b/i.test(src)) next.stoneTypes = "Single";
  else if (/\bsinglepcs\s*=\s*0\b/i.test(src)) next.stoneTypes = "Parcel";

  if (/LotNo\s*<>\s*'TempMixingLot'/i.test(src)) next.hideTempMixingLot = true;

  if (/onhand\s*>\s*0\.01\s+And\s+CurStatus\s+in\s*\('S'\)/i.test(src)) next.status = "OnHand";
  else if (/CurStatus\s+in\s*\('M','I','L','PS'\)\s*OR\s*ISNULL\(MemoOut,\s*0\)\s*>\s*0/i.test(src)) next.status = "OnHand + OnMemo";
  else if (/CurStatus\s+in\s*\('M','I','L','PS'\)/i.test(src)) next.status = "OnMemo";
  else if (/CurStatus\s+in\s*\('S','I'\)/i.test(src)) next.status = "OnHand&Int.Memo";
  else if (/CurStatus\s+in\s*\('S','MI'\)/i.test(src)) next.status = "OnHand + Memo In";
  else if (/onhand\s*>\s*0\.01\s+And\s+CurStatus\s+in\s*\('S','PH'\)/i.test(src)) next.status = "OnHand + Party Hold";
  else if (/CurStatus\s+in\s*\('MI'\)/i.test(src)) next.status = "Memo In";
  else if (/CurStatus\s+in\s*\('PH'\)/i.test(src)) next.status = "Party Hold";
  else if (/CurStatus\s+not\s+in\s*\('PH'\)/i.test(src)) next.status = "All - Party Hold";

  const inMappings = [
    ["ShapeGroupId", "shapeGroup"],
    ["Shp", "shape"],
    ["ColorGroupId", "colorGroup"],
    ["Col", "color"],
    ["Size", "size"],
    ["Cla", "clarity"],
    ["Prop", "prop"],
    ["Pol", "pol"],
    ["Sym", "sym"],
    ["Cert", "lab"],
    ["RoughId", "rough"],
    ["HA", "ha"],
    ["City", "location"],
    ["\\[Ml\\.\\]", "milky"],
    ["\\[LS\\.\\]", "luster"],
    ["\\[Nts\\.\\]", "nts"],
    ["Shade", "shade"],
    ["FLColor", "flColor"],
    ["ItemgroupId", "itemGroup"],
    ["BoxName", "boxNm"],
    ["Category", "category"],
    ["Instruction", "instruction"],
    ["ProductType", "productType"]
  ];

  inMappings.forEach(([colPattern, stateKey]) => {
    const rx = new RegExp(`\\bAnd\\s+${colPattern}\\s+In\\s*\\(([^)]*)\\)`, "i");
    const m = src.match(rx);
    if (m && m[1]) {
      next[stateKey] = parseSqlInList(m[1]);
    }
  });

  if (/\bAnd\s+FL\s+IS\s+NULL\b/i.test(src)) {
    next.fl = ["IS_NULL"];
  } else {
    const flMatch = src.match(/\bAnd\s+FL\s+In\s*\(([^)]*)\)/i);
    if (flMatch && flMatch[1]) next.fl = parseSqlInList(flMatch[1]);
  }

  const rangeMappings = [
    [/TotCarats\s*\+\s*MemoIn\)\),3,1\)\s+between\s+([-+]?\d*\.?\d+)\s+And\s+([-+]?\d*\.?\d+)/i, "ctsFrm", "ctsTo"],
    [/\(Back\s+between\s+([-+]?\d*\.?\d+)\s+And\s+([-+]?\d*\.?\d+)\)/i, "backFrm", "backTo"],
    [/\(Rate\s+between\s+([-+]?\d*\.?\d+)\s+And\s+([-+]?\d*\.?\d+)\)/i, "priceFrm", "priceTo"],
    [/\(ItemSrno\s+between\s+([-+]?\d+)\s+And\s+([-+]?\d+)\)/i, "lotFrm", "lotTo"],
    [/\(TDep\s+between\s+([-+]?\d*\.?\d+)\s+And\s+([-+]?\d*\.?\d+)\)/i, "tDepthFrm", "tDepthTo"],
    [/\(\[Tab%\]\s+between\s+([-+]?\d*\.?\d+)\s+And\s+([-+]?\d*\.?\d+)\)/i, "tablePerFrm", "tablePerTo"],
    [/\(CA\s+between\s+([-+]?\d*\.?\d+)\s+And\s+([-+]?\d*\.?\d+)\)/i, "caFrm", "caTo"],
    [/\(CH\s+between\s+([-+]?\d*\.?\d+)\s+And\s+([-+]?\d*\.?\d+)\)/i, "chFrm", "chTo"],
    [/\(PH\s+between\s+([-+]?\d*\.?\d+)\s+And\s+([-+]?\d*\.?\d+)\)/i, "phFrm", "phTo"],
    [/\(PA\s+between\s+([-+]?\d+)\s+And\s+([-+]?\d+)\)/i, "paFrm", "paTo"]
  ];

  rangeMappings.forEach(([rx, frmKey, toKey]) => {
    const m = src.match(rx);
    if (m) {
      next[frmKey] = m[1];
      next[toKey] = m[2];
    }
  });

  const dateMappings = [
    ["PDate", "purCheck", "frmPurchaseDate", "toPurchaseDate"],
    ["RDate", "revCheck", "frmReviseDate", "toReviseDate"],
    ["NewDate", "newArrCheck", "frmNewArrivalDate", "toNewArrivalDate"],
    ["WebRDate", "webRevCheck", "frmWebRevisedDate", "toWebRevisedDate"],
    ["UnholdDate", "unholdCheck", "frmUnholdDate", "toUnholdDate"],
    ["GRecDate", "labCheck", "frmLabDate", "toLabDate"]
  ];

  dateMappings.forEach(([col, chkKey, frmKey, toKey]) => {
    const rx = new RegExp(`convert\\(date,${col},111\\)\\s+Between\\s+'([^']+)'\\s+And\\s+'([^']+)'`, "i");
    const m = src.match(rx);
    if (m) {
      next[chkKey] = true;
      next[frmKey] = m[1];
      next[toKey] = m[2];
    }
  });

  const lotPatterns = [
    [/AND\s+\(LotNo\s+IN\s*\(([^)]+)\)\)/i, "LotNo"],
    [/AND\s+\(LotNo\s+NOT\s+IN\s*\(([^)]+)\)\)/i, "LotNoNot"],
    [/AND\s+\(LotNo\s+Like\s*\('([^']*?)%'\)\)/i, "LotNoLike"],
    [/AND\s+\(\[C\.No\.\]\s+IN\s*\(([^)]+)\)\)/i, "CertNo"],
    [/AND\s+\(\[C\.No\.\]\s+NOT\s+IN\s*\(([^)]+)\)\)/i, "CertNoNot"],
    [/AND\s+\(ItemSrNo\s+IN\s*\(([^)]+)\)\)/i, "SrNo"],
    [/AND\s+\(ItemSrNo\s+NOT\s+IN\s*\(([^)]+)\)\)/i, "SrNoNot"],
    [/AND\s+\(Kapan\s+IN\s*\(([^)]+)\)\)/i, "KapanNo"],
    [/AND\s+\(Kapan\s+NOT\s+IN\s*\(([^)]+)\)\)/i, "KapanNoNot"],
    [/AND\s+\(Packet\s+IN\s*\(([^)]+)\)\)/i, "PacketNo"],
    [/AND\s+\(Packet\s+NOT\s+IN\s*\(([^)]+)\)\)/i, "PacketNoNot"]
  ];

  for (const [rx, filterMode] of lotPatterns) {
    const m = src.match(rx);
    if (m) {
      next.filters = filterMode;
      if (filterMode === "LotNoLike") {
        next.lotNo = String(m[1] || "").replace(/''/g, "'").split("','").join("\n");
      } else {
        next.lotNo = parseSqlInList(m[1]).join("\n");
      }
      break;
    }
  }

  return next;
};

const CustomOption = (props) => (
  <components.Option {...props}>
    <div className="d-flex align-items-center gap-2" style={{ cursor: "pointer" }}>
      <input
        type="checkbox"
        className="form-check-input mt-0"
        checked={props.isSelected}
        onChange={() => null}
        style={{ cursor: "pointer" }}
      />
      <span style={{ fontSize: "13px" }}>{props.label}</span>
    </div>
  </components.Option>
);

const CustomMenuList = (props) => {
  const { selectProps } = props;
  const { onSelectAll, isAllSelected, t } = selectProps;

  return (
    <components.MenuList {...props}>
      <div
        className="px-3 py-2 border-bottom d-flex align-items-center gap-2 select-all-row"
        style={{
          cursor: "pointer",
          background: "var(--vz-tertiary-bg, #f8f9fa)",
          borderColor: "var(--vz-border-color, #dee2e6)"
        }}
        onClick={onSelectAll}
      >
        <input
          type="checkbox"
          className="form-check-input"
          checked={isAllSelected}
          onChange={() => null}
          style={{ cursor: "pointer" }}
        />
        <span
          className="fw-semibold text-uppercase"
          style={{ fontSize: "12px", color: "var(--vz-body-color, #495057)" }}
        >
          {t("SELECT ALL")}
        </span>
      </div>
      {props.children}
    </components.MenuList>
  );
};

const CustomValueContainer = ({ children, ...props }) => {
  const { selectProps } = props;
  const numSelected = selectProps.value ? selectProps.value.length : 0;
  const showSelectedText = numSelected > 0 && !selectProps.menuIsOpen;

  return (
    <components.ValueContainer {...props}>
      {showSelectedText && (
        <div
          className="position-absolute"
          style={{
            color: "var(--vz-body-color, #495057)",
            fontSize: "13px",
            left: "10px",
            pointerEvents: "none"
          }}
        >
          {numSelected} Selected
        </div>
      )}
      {children}
    </components.ValueContainer>
  );
};

const SyncStockFilterModal = ({
  isOpen,
  toggle,
  providerName,
  initialWhereCondition,
  onApply
}) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState("1");
  const [masterDropdowns, setMasterDropdowns] = useState({});
  const [loadingDropdowns, setLoadingDropdowns] = useState(false);
  const [lotOptions, setLotOptions] = useState([]);
  const [loadingLots, setLoadingLots] = useState(false);
  const [lotSearchValue, setLotSearchValue] = useState("");
  const [filters, setFilters] = useState(createInitialSyncFilters);
  const [previewSql, setPreviewSql] = useState("");
  const [buildingSql, setBuildingSql] = useState(false);

  const customStyles = useMemo(() => ({
    control: (provided) => ({
      ...provided,
      backgroundColor: "var(--vz-secondary-bg, #fff)",
      borderColor: "var(--vz-border-color, #ced4da)",
      color: "var(--vz-body-color, #495057)",
      minHeight: "34px"
    }),
    menu: (provided) => ({
      ...provided,
      backgroundColor: "var(--vz-secondary-bg, #fff)",
      color: "var(--vz-body-color, #495057)",
      border: "1px solid var(--vz-border-color, #dee2e6)",
      zIndex: 1060
    }),
    menuPortal: (base) => ({ ...base, zIndex: 9999 }),
    multiValue: (provided) => ({
      ...provided,
      backgroundColor: "transparent"
    })
  }), []);

  useEffect(() => {
    if (!isOpen) return;
    setFilters(parseWhereConditionToFilters(initialWhereCondition));
    setPreviewSql(String(initialWhereCondition || "").trim());
    setActiveTab("1");
  }, [isOpen, initialWhereCondition]);

  useEffect(() => {
    if (!isOpen || Object.keys(masterDropdowns).length > 0) return;

    const fetchDropdowns = async () => {
      setLoadingDropdowns(true);
      try {
        const response = await getParcelStockSearchDropdowns();
        if (response?.success || response?.Success) {
          const rawData = response.data || response.Data || [];
          const dict = {};
          const seenByType = {};
          rawData.forEach((item) => {
            const rawType = item.type || item.Type || "";
            const type = rawType.toUpperCase();
            if (!dict[type]) {
              dict[type] = [];
              seenByType[type] = new Set();
            }
            const isClassification = type === "CATEGORY" || type === "PRODUCTTYPE";
            const val = isClassification
              ? String(item.id || item.ID || item.name || item.Name || "").trim()
              : (item.name || item.Name);
            if (isClassification && (!val || seenByType[type].has(val))) return;
            if (!isClassification && seenByType[type].has(val)) return;
            seenByType[type].add(val);
            dict[type].push({
              value: val,
              label: item.textName || item.TextName || item.name || item.Name || val
            });
          });
          setMasterDropdowns(dict);
        } else {
          toast.error(t("Failed to load stock filter dropdowns."));
        }
      } catch (err) {
        toast.error(t("Error loading dropdown data: ") + (err?.message || err));
      } finally {
        setLoadingDropdowns(false);
      }
    };

    fetchDropdowns();
  }, [isOpen, masterDropdowns, t]);

  const fetchLotsList = useCallback(async (search = "", stoneType = "All") => {
    setLoadingLots(true);
    try {
      let rawLots = [];
      if (stoneType === "Single") {
        const res = await getSolitaireLots(search);
        rawLots = Array.isArray(res) ? res : (res?.data || res?.Data || []);
      } else if (stoneType === "Parcel") {
        const res = await getParcelLots(search);
        rawLots = Array.isArray(res) ? res : (res?.data || res?.Data || []);
      } else {
        const [parcelRes, solitaireRes] = await Promise.allSettled([
          getParcelLots(search),
          getSolitaireLots(search)
        ]);
        const parcelArr = parcelRes.status === "fulfilled"
          ? (Array.isArray(parcelRes.value) ? parcelRes.value : (parcelRes.value?.data || parcelRes.value?.Data || []))
          : [];
        const solitaireArr = solitaireRes.status === "fulfilled"
          ? (Array.isArray(solitaireRes.value) ? solitaireRes.value : (solitaireRes.value?.data || solitaireRes.value?.Data || []))
          : [];
        rawLots = [...parcelArr, ...solitaireArr];
      }

      const seen = new Set();
      const formatted = [];
      rawLots.forEach((item) => {
        const value = item.name || item.Name || item.id || item.ID || "";
        if (!value || seen.has(value)) return;
        seen.add(value);
        formatted.push({
          value,
          label: String(item.text || item.TextName || value).toUpperCase()
        });
      });
      setLotOptions(formatted);
    } catch (err) {
      console.error("Error loading sync filter lots list:", err);
    } finally {
      setLoadingLots(false);
    }
  }, []);

  const debouncedFetchLotsList = useMemo(
    () => debounce((search, stoneType) => fetchLotsList(search, stoneType), 300),
    [fetchLotsList]
  );

  useEffect(() => {
    if (!isOpen) return;
    fetchLotsList("", filters.stoneTypes);
  }, [isOpen, filters.stoneTypes, fetchLotsList]);

  const selectedLotValues = useMemo(() => {
    return filters.lotNo
      ? filters.lotNo.split("\n").map(v => v.trim()).filter(Boolean)
      : [];
  }, [filters.lotNo]);

  const isAllSelected = useMemo(() => {
    if (lotOptions.length === 0) return false;
    return lotOptions.every(option => selectedLotValues.includes(option.value));
  }, [lotOptions, selectedLotValues]);

  const selectValue = useMemo(() => {
    return selectedLotValues.map(val => {
      const match = lotOptions.find(o => o.value === val);
      return match || { value: val, label: val.toUpperCase() };
    });
  }, [lotOptions, selectedLotValues]);

  const handleSelectAllLots = () => {
    const currentOptionValues = lotOptions.map(o => o.value);
    if (isAllSelected) {
      const remaining = selectedLotValues.filter(val => !currentOptionValues.includes(val));
      setFilters(prev => ({ ...prev, lotNo: remaining.join("\n") }));
    } else {
      const merged = Array.from(new Set([...selectedLotValues, ...currentOptionValues]));
      setFilters(prev => ({ ...prev, lotNo: merged.join("\n") }));
    }
  };

  const handleLotDropdownChange = (selectedOptions) => {
    const selectedValues = selectedOptions ? selectedOptions.map(o => o.value) : [];
    setFilters(prev => ({ ...prev, lotNo: selectedValues.join("\n") }));
  };

  const handleSelectChange = (name, selectedOptions) => {
    setFilters(prev => ({
      ...prev,
      [name]: selectedOptions ? selectedOptions.map(o => o.value) : []
    }));
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFilters(prev => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value
    }));
    if (name === "lotNo") {
      debouncedFetchLotsList(value, filters.stoneTypes);
    }
  };

  const getOptions = (typeKey) => masterDropdowns[typeKey.toUpperCase()] || [];

  const stockSubTypeOptions = useMemo(
    () => [
      { value: "Polished", label: t("Polished") },
      { value: "Makeble", label: t("Makeble") },
      { value: "Rough", label: t("Rough") }
    ],
    [t]
  );

  const classificationFilterConfigs = [
    {
      name: "category",
      label: t("Stock Type"),
      placeholder: t("Select Category"),
      options: getOptions("CATEGORY"),
      isLoading: loadingDropdowns
    },
    {
      name: "instruction",
      label: t("Stock SubType"),
      placeholder: t("Select Stock SubType"),
      options: stockSubTypeOptions,
      isLoading: false
    },
    {
      name: "productType",
      label: t("Grown / Process Type"),
      placeholder: t("Select Product Type"),
      options: getOptions("PRODUCTTYPE"),
      isLoading: loadingDropdowns
    }
  ];

  const buildApiPayload = () => {
    const payload = { ...filters };
    const numericFields = [
      "ctsFrm", "ctsTo", "backFrm", "backTo", "priceFrm", "priceTo",
      "lotFrm", "lotTo", "tDepthFrm", "tDepthTo", "tablePerFrm", "tablePerTo",
      "caFrm", "caTo", "chFrm", "chTo", "phFrm", "phTo", "paFrm", "paTo",
      "backPer", "ratePer", "backPlusMinus", "ratePlusMinus"
    ];
    numericFields.forEach((field) => {
      if (payload[field] === "" || payload[field] === null || payload[field] === undefined) {
        payload[field] = 0;
      } else {
        const val = parseFloat(payload[field]);
        payload[field] = Number.isNaN(val) ? 0 : val;
      }
    });

    payload.proportion = payload.prop;
    payload.polish = payload.pol;
    payload.symmetry = payload.sym;
    payload.fluorescence = payload.fl;
    payload.natts = payload.nts;

    payload.purchaseChkBox = payload.purCheck;
    payload.reviseCheckBox = payload.revCheck;
    payload.newArrivalChkBox = payload.newArrCheck;
    payload.webRevisedChkBox = payload.webRevCheck;
    payload.unholdDateChkBox = payload.unholdCheck;
    payload.labDateChkBox = payload.labCheck;

    delete payload.prop;
    delete payload.pol;
    delete payload.sym;
    delete payload.fl;
    delete payload.nts;
    delete payload.purCheck;
    delete payload.revCheck;
    delete payload.newArrCheck;
    delete payload.webRevCheck;
    delete payload.unholdCheck;
    delete payload.labCheck;

    return payload;
  };

  const generateCondition = async (applyToParent = false) => {
    setBuildingSql(true);
    try {
      const response = await buildSyncWhereCondition(buildApiPayload());
      if (response && (response.Success || response.success)) {
        const data = response.Data || response.data || {};
        const whereCondition = String(data.whereCondition ?? data.WhereCondition ?? "").trim();
        setPreviewSql(whereCondition);
        if (whereCondition.length > 500) {
          toast.warning(t("Generated WhereCondition exceeds 500 characters ({{len}}). Please narrow your selection.", { len: whereCondition.length }));
          return;
        }
        if (applyToParent) {
          onApply(whereCondition);
          toggle();
        }
      } else {
        toast.error(response?.Message || response?.message || t("Failed to build stock filter condition."));
      }
    } catch (err) {
      toast.error(t("Error building stock filter condition: ") + (err?.message || err));
    } finally {
      setBuildingSql(false);
    }
  };

  const handleClear = () => {
    setFilters(createInitialSyncFilters());
    setPreviewSql("");
  };

  return (
    <Modal isOpen={isOpen} toggle={toggle} size="xl" scrollable>
      <ModalHeader toggle={toggle} className="bg-light">
        <div className="d-flex align-items-center gap-2">
          <i className="ri-filter-3-line text-primary fs-18"></i>
          <span>{t("Stock Sync Filters")} {providerName ? `- ${providerName}` : ""}</span>
        </div>
      </ModalHeader>
      <ModalBody>
        {/* Top Priority Filters + Enter Lot No */}
        <Row className="g-3 mb-3">
          <Col lg={8} md={8}>
            {/* Row 1: Stock Till Date | Show | Hold/UnHold | Single / Parcel | Sorting */}
            <Row className="g-3 mb-3">
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Stock Till Date")}</Label>
                <input
                  type="date"
                  className="form-control form-control-sm"
                  style={{ height: "35px" }}
                  value={filters.date}
                  onChange={(e) => setFilters(prev => ({ ...prev, date: e.target.value }))}
                />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Show")}</Label>
                <Input type="select" name="show" value={filters.show} onChange={handleInputChange}>
                  <option value="All">{t("All")}</option>
                  <option value="Sold">{t("Sold")}</option>
                  <option value="Unsold">{t("Unsold")}</option>
                </Input>
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Hold/UnHold")}</Label>
                <Input type="select" name="holdUnHold" value={filters.holdUnHold} onChange={handleInputChange}>
                  <option value="All">{t("All")}</option>
                  <option value="Hold">{t("Hold")}</option>
                  <option value="Unhold">{t("Unhold")}</option>
                </Input>
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Single / Parcel")}</Label>
                <Input type="select" name="stoneTypes" value={filters.stoneTypes} onChange={handleInputChange}>
                  <option value="All">{t("All")}</option>
                  <option value="Single">{t("Single")}</option>
                  <option value="Parcel">{t("Parcel")}</option>
                </Input>
              </Col>
              <Col lg={4} md={8}>
                <Label className="fw-medium">{t("Sorting")}</Label>
                <Input type="select" name="filterSize" value={filters.filterSize} onChange={handleInputChange}>
                  <option value="Sort On LAB-Shape-Size-Color-Clarity-LotNo">{t("Sort On LAB-Shape-Size-Color-Clarity-LotNo")}</option>
                  <option value="Sort On LAB-Shape-Color-Size-Clarity-LotNo">{t("Sort On LAB-Shape-Color-Size-Clarity-LotNo")}</option>
                  <option value="Sort On LAB-Shape-Size-Clarity-Color-LotNo">{t("Sort On LAB-Shape-Size-Clarity-Color-LotNo")}</option>
                  <option value="Sort On Shape-LAB-Size-Color-Clarity-LotNo">{t("Sort On Shape-LAB-Size-Color-Clarity-LotNo")}</option>
                  <option value="Sort On Shape-LAB-Color-Size-Clarity-LotNo">{t("Sort On Shape-LAB-Color-Size-Clarity-LotNo")}</option>
                  <option value="Sort On Shape-LAB-Size-Clarity-Color-LotNo">{t("Sort On Shape-LAB-Size-Clarity-Color-LotNo")}</option>
                  <option value="Sort On Shape-Size-Clarity-Color-LotNo">{t("Sort On Shape-Size-Clarity-Color-LotNo")}</option>
                  <option value="Sort On Shape-Size-Color-Clarity-LotNo">{t("Sort On Shape-Size-Color-Clarity-LotNo")}</option>
                  <option value="Sort On Shape-Size-Color-Clarity-Cut-Polish-Sym-Fl">{t("Sort On Shape-Size-Color-Clarity-Cut-Polish-Sym-Fl")}</option>
                  <option value="Sort On Kapan-LotNo">{t("Sort On Kapan-LotNo")}</option>
                  <option value="Sort On ItemCode">{t("Sort On ItemCode")}</option>
                  <option value="Sort On Item Serial No">{t("Sort On Item Serial No")}</option>
                  <option value="Sort On Stone Status & Lotno">{t("Sort On Stone Status & Lotno")}</option>
                  <option value="Sort On Size Wise">{t("Sort On Size Wise")}</option>
                  <option value="Sort On Size-Color-Clarity-Lotno">{t("Sort On Size-Color-Clarity-Lotno")}</option>
                  <option value="Sort On ItemGroup Wise">{t("Sort On ItemGroup Wise")}</option>
                  <option value="Sort On Shape-Size-Clarity-Color">{t("Sort On Shape-Size-Clarity-Color")}</option>
                </Input>
              </Col>
            </Row>

            {/* Row 2: Back % | Back +- | Rate % | Rate +- | Status */}
            <Row className="g-3 mb-3">
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Back %")}</Label>
                <Input type="number" step="0.01" name="backPer" value={filters.backPer} onChange={handleInputChange} placeholder={t("Back %")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Back +-")}</Label>
                <Input type="number" step="0.01" name="backPlusMinus" value={filters.backPlusMinus} onChange={handleInputChange} placeholder={t("Back +-")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Rate %")}</Label>
                <Input type="number" step="0.01" name="ratePer" value={filters.ratePer} onChange={handleInputChange} placeholder={t("Rate %")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Rate +-")}</Label>
                <Input type="number" step="0.01" name="ratePlusMinus" value={filters.ratePlusMinus} onChange={handleInputChange} placeholder={t("Rate +-")} />
              </Col>
              <Col lg={4} md={8}>
                <Label className="fw-medium">{t("Status")}</Label>
                <Input type="select" name="status" value={filters.status} onChange={handleInputChange}>
                  <option value="All">{t("All")}</option>
                  <option value="OnHand">{t("On Hand")}</option>
                  <option value="OnMemo">{t("OnMemo")}</option>
                  <option value="OnHand + OnMemo">{t("OnHand + OnMemo")}</option>
                  <option value="OnHand&Int.Memo">{t("OnHand & Int.Memo")}</option>
                  <option value="OnHand + Memo In">{t("OnHand + Memo In")}</option>
                  <option value="OnHand + Party Hold">{t("OnHand + Party Hold")}</option>
                  <option value="Memo In">{t("Memo In")}</option>
                  <option value="Party Hold">{t("Party Hold")}</option>
                  <option value="All - Party Hold">{t("All - Party Hold")}</option>
                </Input>
              </Col>
            </Row>
            <div className="alert alert-info py-2 px-3 mb-0 fs-12">
              <i className="ri-information-line me-1 align-middle"></i>
              {t("Show / Hold / Single-Parcel default to All so they do not conflict with the sync job's built-in condition (NotShow = 0, SinglePcs = 1, B2BUpload = 1). Note: Stock Till Date, Sorting, Back %, and Rate % are report display options and are not written to SQL WhereCondition.")}
            </div>
          </Col>

          <Col lg={4} md={4}>
            <FormGroup className="mb-0">
              <Label className="fw-medium mb-1">{t("Enter Lot No")}</Label>
              <Input
                type="select"
                name="filters"
                value={filters.filters}
                onChange={handleInputChange}
                className="mb-2"
              >
                <option value="LotNo">{t("LotNo")}</option>
                <option value="LotNoNot">{t("LotNo Not")}</option>
                <option value="LotNoLike">{t("LotNo Like")}</option>
                <option value="CertNo">{t("CertNo")}</option>
                <option value="CertNoNot">{t("CertNo Not")}</option>
                <option value="SrNo">{t("SrNo")}</option>
                <option value="SrNoNot">{t("SrNo Not")}</option>
                <option value="KapanNo">{t("KapanNo")}</option>
                <option value="KapanNoNot">{t("KapanNo Not")}</option>
                <option value="PacketNo">{t("PacketNo")}</option>
                <option value="PacketNoNot">{t("PacketNo Not")}</option>
              </Input>
              <Input
                type="textarea"
                name="lotNo"
                rows="3"
                value={filters.lotNo}
                onChange={handleInputChange}
                placeholder={t("Search by lot no")}
                className="mb-2"
                style={{ resize: "none" }}
              />
              <Label className="fw-medium mb-1">{t("Show Lot No")}</Label>
              <Select
                isMulti
                name="syncShowLotNo"
                options={lotOptions}
                value={selectValue}
                onChange={handleLotDropdownChange}
                inputValue={lotSearchValue}
                onInputChange={(newValue, actionMeta) => {
                  if (actionMeta.action === "input-change") {
                    setLotSearchValue(newValue);
                    debouncedFetchLotsList(newValue, filters.stoneTypes);
                  } else if (actionMeta.action === "menu-close") {
                    setLotSearchValue("");
                    debouncedFetchLotsList("", filters.stoneTypes);
                  }
                }}
                placeholder={t("Select Lot No")}
                isLoading={loadingLots}
                classNamePrefix="react-select"
                closeMenuOnSelect={false}
                components={{
                  Option: CustomOption,
                  MenuList: CustomMenuList,
                  MultiValue: () => null,
                  ValueContainer: CustomValueContainer
                }}
                isAllSelected={isAllSelected}
                onSelectAll={handleSelectAllLots}
                t={t}
                isSearchable={true}
                hideSelectedOptions={false}
                styles={customStyles}
              />
              <div className="form-check mt-2">
                <Input
                  type="checkbox"
                  className="form-check-input"
                  id="syncHideTempMixingLot"
                  name="hideTempMixingLot"
                  checked={!!filters.hideTempMixingLot}
                  onChange={handleInputChange}
                />
                <Label check htmlFor="syncHideTempMixingLot" className="fw-medium mb-0 fs-12">
                  {t("Disable previewing TempMixingLot")}
                </Label>
              </div>
            </FormGroup>
          </Col>
        </Row>

        <Nav pills className="nav-pills-custom nav-success mb-3 bg-light p-1 rounded-3">
          <NavItem style={{ flex: 1, textAlign: "center" }}>
            <NavLink
              className={classnames({ active: activeTab === "1" })}
              onClick={() => setActiveTab("1")}
              style={{ cursor: "pointer", borderRadius: "6px" }}
            >
              <i className="ri-settings-4-line align-middle me-1"></i>
              {t("Basic & Grading Search")}
            </NavLink>
          </NavItem>
          <NavItem style={{ flex: 1, textAlign: "center" }}>
            <NavLink
              className={classnames({ active: activeTab === "2" })}
              onClick={() => setActiveTab("2")}
              style={{ cursor: "pointer", borderRadius: "6px" }}
            >
              <i className="ri-numbers-line align-middle me-1"></i>
              {t("Numeric Search")}
            </NavLink>
          </NavItem>
          <NavItem style={{ flex: 1, textAlign: "center" }}>
            <NavLink
              className={classnames({ active: activeTab === "3" })}
              onClick={() => setActiveTab("3")}
              style={{ cursor: "pointer", borderRadius: "6px" }}
            >
              <i className="ri-calendar-line align-middle me-1"></i>
              {t("Date Search")}
            </NavLink>
          </NavItem>
        </Nav>

        <TabContent activeTab={activeTab}>
          <TabPane tabId="1">
            <Row className="g-3 mb-3">
              <div className="col-lg col-md-4 col-sm-6">
                <Label className="fw-medium">{t("Shape")}</Label>
                <Select isMulti name="shape" options={getOptions("SHAPE")} value={getOptions("SHAPE").filter(o => filters.shape.includes(o.value))} onChange={sel => handleSelectChange("shape", sel)} placeholder={t("Shape")} isLoading={loadingDropdowns} styles={customStyles} />
              </div>
              <div className="col-lg col-md-4 col-sm-6">
                <Label className="fw-medium">{t("Color Group")}</Label>
                <Select isMulti name="colorGroup" options={getOptions("COLORGROUP")} value={getOptions("COLORGROUP").filter(o => filters.colorGroup.includes(o.value))} onChange={sel => handleSelectChange("colorGroup", sel)} placeholder={t("ColorGroup")} isLoading={loadingDropdowns} styles={customStyles} />
              </div>
              <div className="col-lg col-md-4 col-sm-6">
                <Label className="fw-medium">{t("Color")}</Label>
                <Select isMulti name="color" options={getOptions("COLOR")} value={getOptions("COLOR").filter(o => filters.color.includes(o.value))} onChange={sel => handleSelectChange("color", sel)} placeholder={t("Color")} isLoading={loadingDropdowns} styles={customStyles} />
              </div>
              <div className="col-lg col-md-4 col-sm-6">
                <Label className="fw-medium">{t("Size")}</Label>
                <Select isMulti name="size" options={getOptions("SIZE")} value={getOptions("SIZE").filter(o => filters.size.includes(o.value))} onChange={sel => handleSelectChange("size", sel)} placeholder={t("Size")} isLoading={loadingDropdowns} styles={customStyles} />
              </div>
              <div className="col-lg col-md-4 col-sm-6">
                <Label className="fw-medium">{t("Clarity")}</Label>
                <Select isMulti name="clarity" options={getOptions("CLARITY")} value={getOptions("CLARITY").filter(o => filters.clarity.includes(o.value))} onChange={sel => handleSelectChange("clarity", sel)} placeholder={t("Clarity")} isLoading={loadingDropdowns} styles={customStyles} />
              </div>
            </Row>

            <Row className="g-3 mb-3">
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Property")}</Label>
                <Select isMulti name="prop" options={getOptions("Proportion")} value={getOptions("Proportion").filter(o => filters.prop.includes(o.value))} onChange={sel => handleSelectChange("prop", sel)} placeholder={t("Proportion")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Polish")}</Label>
                <Select isMulti name="pol" options={getOptions("POLISH")} value={getOptions("POLISH").filter(o => filters.pol.includes(o.value))} onChange={sel => handleSelectChange("pol", sel)} placeholder={t("Polish")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Sym.")}</Label>
                <Select isMulti name="sym" options={getOptions("Symmetry")} value={getOptions("Symmetry").filter(o => filters.sym.includes(o.value))} onChange={sel => handleSelectChange("sym", sel)} placeholder={t("Symmetry")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Lab")}</Label>
                <Select isMulti name="lab" options={getOptions("LAB")} value={getOptions("LAB").filter(o => filters.lab.includes(o.value))} onChange={sel => handleSelectChange("lab", sel)} placeholder={t("LAB")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Rough")}</Label>
                <Select isMulti name="rough" options={getOptions("ROUGH")} value={getOptions("ROUGH").filter(o => filters.rough.includes(o.value))} onChange={sel => handleSelectChange("rough", sel)} placeholder={t("Rough")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("HA")}</Label>
                <Select isMulti name="ha" options={getOptions("HA")} value={getOptions("HA").filter(o => filters.ha.includes(o.value))} onChange={sel => handleSelectChange("ha", sel)} placeholder={t("HA")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
            </Row>

            <Row className="g-3 mb-3">
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Location")}</Label>
                <Select isMulti name="location" options={getOptions("LOCATION")} value={getOptions("LOCATION").filter(o => filters.location.includes(o.value))} onChange={sel => handleSelectChange("location", sel)} placeholder={t("Location")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Flou.")}</Label>
                <Select isMulti name="fl" options={getOptions("Fluorescence")} value={getOptions("Fluorescence").filter(o => filters.fl.includes(o.value))} onChange={sel => handleSelectChange("fl", sel)} placeholder={t("Fluorescence")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Milky")}</Label>
                <Select isMulti name="milky" options={getOptions("MILKY")} value={getOptions("MILKY").filter(o => filters.milky.includes(o.value))} onChange={sel => handleSelectChange("milky", sel)} placeholder={t("Milky")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Luster")}</Label>
                <Select isMulti name="luster" options={getOptions("LUSTER")} value={getOptions("LUSTER").filter(o => filters.luster.includes(o.value))} onChange={sel => handleSelectChange("luster", sel)} placeholder={t("Luster")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Natts")}</Label>
                <Select isMulti name="nts" options={getOptions("Natts")} value={getOptions("Natts").filter(o => filters.nts.includes(o.value))} onChange={sel => handleSelectChange("nts", sel)} placeholder={t("Natts")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Shade")}</Label>
                <Select isMulti name="shade" options={getOptions("SHADE")} value={getOptions("SHADE").filter(o => filters.shade.includes(o.value))} onChange={sel => handleSelectChange("shade", sel)} placeholder={t("Shade")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
            </Row>

            <Row className="g-3 mb-3">
              <Col lg={3} md={6}>
                <Label className="fw-medium">{t("FL Color")}</Label>
                <Select isMulti name="flColor" options={getOptions("FLCOLOR")} value={getOptions("FLCOLOR").filter(o => filters.flColor.includes(o.value))} onChange={sel => handleSelectChange("flColor", sel)} placeholder={t("FlColor")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
              <Col lg={3} md={6}>
                <Label className="fw-medium">{t("Group")}</Label>
                <Select isMulti name="itemGroup" options={getOptions("ITEMGROUP")} value={getOptions("ITEMGROUP").filter(o => filters.itemGroup.includes(o.value))} onChange={sel => handleSelectChange("itemGroup", sel)} placeholder={t("ItemGroup")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
              <Col lg={3} md={6}>
                <Label className="fw-medium">{t("Pair")}</Label>
                <Select isMulti name="pair" options={getOptions("PAIR")} value={getOptions("PAIR").filter(o => filters.pair.includes(o.value))} onChange={sel => handleSelectChange("pair", sel)} placeholder={t("Pair")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
              <Col lg={3} md={6}>
                <Label className="fw-medium">{t("Box Name")}</Label>
                <Select isMulti name="boxNm" options={getOptions("BoxName")} value={getOptions("BoxName").filter(o => filters.boxNm.includes(o.value))} onChange={sel => handleSelectChange("boxNm", sel)} placeholder={t("BoxName")} isLoading={loadingDropdowns} styles={customStyles} />
              </Col>
            </Row>

            <Row className="g-3 mb-3">
              {classificationFilterConfigs.map(cfg => (
                <Col lg={4} md={4} key={cfg.name}>
                  <Label className="fw-medium">{cfg.label}</Label>
                  <Select
                    isMulti
                    name={cfg.name}
                    options={cfg.options}
                    value={cfg.options.filter(o => filters[cfg.name].includes(o.value))}
                    onChange={sel => handleSelectChange(cfg.name, sel)}
                    placeholder={cfg.placeholder}
                    isLoading={cfg.isLoading}
                    styles={customStyles}
                  />
                </Col>
              ))}
            </Row>

            <Row className="g-3 mb-3">
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Carats From")}</Label>
                <Input type="number" step="0.001" name="ctsFrm" value={filters.ctsFrm} onChange={handleInputChange} placeholder={t("Carats From")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Carats To")}</Label>
                <Input type="number" step="0.001" name="ctsTo" value={filters.ctsTo} onChange={handleInputChange} placeholder={t("Carats To")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Back From")}</Label>
                <Input type="number" step="0.01" name="backFrm" value={filters.backFrm} onChange={handleInputChange} placeholder={t("Back From")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Back To")}</Label>
                <Input type="number" step="0.01" name="backTo" value={filters.backTo} onChange={handleInputChange} placeholder={t("Back To")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Price From")}</Label>
                <Input type="number" step="0.01" name="priceFrm" value={filters.priceFrm} onChange={handleInputChange} placeholder={t("Price From")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Price To")}</Label>
                <Input type="number" step="0.01" name="priceTo" value={filters.priceTo} onChange={handleInputChange} placeholder={t("Price To")} />
              </Col>
            </Row>

            <Row className="g-3">
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Lotno From")}</Label>
                <Input type="number" name="lotFrm" value={filters.lotFrm} onChange={handleInputChange} placeholder={t("Lotno From")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Lotno To")}</Label>
                <Input type="number" name="lotTo" value={filters.lotTo} onChange={handleInputChange} placeholder={t("Lotno To")} />
              </Col>
            </Row>
          </TabPane>

          <TabPane tabId="2">
            <Row className="g-3">
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("T.Depth% From")}</Label>
                <Input type="number" step="0.01" name="tDepthFrm" value={filters.tDepthFrm} onChange={handleInputChange} placeholder={t("T.Depth% From")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("T.Depth% To")}</Label>
                <Input type="number" step="0.01" name="tDepthTo" value={filters.tDepthTo} onChange={handleInputChange} placeholder={t("T.Depth% To")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Table% From")}</Label>
                <Input type="number" step="0.01" name="tablePerFrm" value={filters.tablePerFrm} onChange={handleInputChange} placeholder={t("Table% From")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("Table% To")}</Label>
                <Input type="number" step="0.01" name="tablePerTo" value={filters.tablePerTo} onChange={handleInputChange} placeholder={t("Table% To")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("CA From")}</Label>
                <Input type="number" step="0.01" name="caFrm" value={filters.caFrm} onChange={handleInputChange} placeholder={t("CA From")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("CA To")}</Label>
                <Input type="number" step="0.01" name="caTo" value={filters.caTo} onChange={handleInputChange} placeholder={t("CA To")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("CH From")}</Label>
                <Input type="number" step="0.01" name="chFrm" value={filters.chFrm} onChange={handleInputChange} placeholder={t("CH From")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("CH To")}</Label>
                <Input type="number" step="0.01" name="chTo" value={filters.chTo} onChange={handleInputChange} placeholder={t("CH To")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("PH From")}</Label>
                <Input type="number" step="0.01" name="phFrm" value={filters.phFrm} onChange={handleInputChange} placeholder={t("PH From")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("PH To")}</Label>
                <Input type="number" step="0.01" name="phTo" value={filters.phTo} onChange={handleInputChange} placeholder={t("PH To")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("PA From")}</Label>
                <Input type="number" step="0.01" name="paFrm" value={filters.paFrm} onChange={handleInputChange} placeholder={t("PA From")} />
              </Col>
              <Col lg={2} md={4}>
                <Label className="fw-medium">{t("PA To")}</Label>
                <Input type="number" step="0.01" name="paTo" value={filters.paTo} onChange={handleInputChange} placeholder={t("PA To")} />
              </Col>
            </Row>
          </TabPane>

          <TabPane tabId="3">
            <Row className="g-3">
              {[
                { chk: "purCheck", id: "syncPurCheck", label: "Filter Purchase Date", frm: "frmPurchaseDate", to: "toPurchaseDate", frmLabel: "Purchase Date From", toLabel: "Purchase Date To" },
                { chk: "revCheck", id: "syncRevCheck", label: "Filter Revise Date", frm: "frmReviseDate", to: "toReviseDate", frmLabel: "Revise Date From", toLabel: "Revise Date To" },
                { chk: "newArrCheck", id: "syncNewArrCheck", label: "Filter New Arrival Date", frm: "frmNewArrivalDate", to: "toNewArrivalDate", frmLabel: "New Arrival From", toLabel: "New Arrival To" },
                { chk: "webRevCheck", id: "syncWebRevCheck", label: "Filter Web Revised Date", frm: "frmWebRevisedDate", to: "toWebRevisedDate", frmLabel: "Web Revised From", toLabel: "Web Revised To" },
                { chk: "unholdCheck", id: "syncUnholdCheck", label: "Filter Unhold Date", frm: "frmUnholdDate", to: "toUnholdDate", frmLabel: "Unhold Date From", toLabel: "Unhold Date To" },
                { chk: "labCheck", id: "syncLabCheck", label: "Filter Lab Date", frm: "frmLabDate", to: "toLabDate", frmLabel: "Lab Date From", toLabel: "Lab Date To" }
              ].map((d) => (
                <Col lg={4} md={6} key={d.chk}>
                  <div className="form-check mb-2">
                    <Input
                      type="checkbox"
                      className="form-check-input"
                      id={d.id}
                      name={d.chk}
                      checked={!!filters[d.chk]}
                      onChange={handleInputChange}
                    />
                    <Label className="form-check-label fw-bold" htmlFor={d.id}>
                      {t(d.label)}
                    </Label>
                  </div>
                  {filters[d.chk] && (
                    <Row className="g-2">
                      <Col sm={6}>
                        <Label className="fw-medium fs-12">{t(d.frmLabel)}</Label>
                        <input
                          type="date"
                          className="form-control form-control-sm"
                          style={{ height: "35px" }}
                          value={filters[d.frm]}
                          onChange={(e) => setFilters(prev => ({ ...prev, [d.frm]: e.target.value }))}
                        />
                      </Col>
                      <Col sm={6}>
                        <Label className="fw-medium fs-12">{t(d.toLabel)}</Label>
                        <input
                          type="date"
                          className="form-control form-control-sm"
                          style={{ height: "35px" }}
                          value={filters[d.to]}
                          onChange={(e) => setFilters(prev => ({ ...prev, [d.to]: e.target.value }))}
                        />
                      </Col>
                    </Row>
                  )}
                </Col>
              ))}
            </Row>
          </TabPane>
        </TabContent>

        {/* SQL Condition Preview */}
        <div className="mt-4 pt-3 border-top">
          <div className="d-flex justify-content-between align-items-center mb-1">
            <Label className="form-label fw-semibold mb-0">
              {t("Generated SQL WhereCondition")}
            </Label>
            <Badge color={previewSql.length > 500 ? "danger" : "light"} className={previewSql.length > 500 ? "" : "text-muted border"}>
              {previewSql.length} / 500
            </Badge>
          </div>
          <Input
            type="textarea"
            rows="2"
            readOnly
            value={previewSql}
            placeholder={t("Click 'Preview SQL' or 'Apply Filter' to generate WhereCondition")}
            className="bg-light font-monospace fs-12"
          />
        </div>
      </ModalBody>
      <ModalFooter className="d-flex justify-content-between">
        <div className="d-flex gap-2">
          <Button color="light" type="button" onClick={handleClear} disabled={buildingSql}>
            {t("Clear Filters")}
          </Button>
          <Button color="soft-info" type="button" onClick={() => generateCondition(false)} disabled={buildingSql}>
            {buildingSql ? <Spinner size="sm" className="me-1" /> : <i className="ri-code-s-slash-line me-1"></i>}
            {t("Preview SQL")}
          </Button>
        </div>
        <div className="d-flex gap-2">
          <Button color="secondary" type="button" onClick={toggle} disabled={buildingSql}>
            {t("Cancel")}
          </Button>
          <Button color="primary" type="button" onClick={() => generateCondition(true)} disabled={buildingSql}>
            {buildingSql ? <Spinner size="sm" className="me-1" /> : <i className="ri-check-line me-1"></i>}
            {t("Apply Filter")}
          </Button>
        </div>
      </ModalFooter>
    </Modal>
  );
};

export default SyncStockFilterModal;
