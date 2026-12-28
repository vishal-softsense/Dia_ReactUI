import React from "react";
import { Col, FormGroup, Label } from "reactstrap";
import Select from "react-select";
import { getNameDropdownOptions, resolveMasterNameValue } from "../../../helpers/masterLookupHelper";

const LOCATION_FIELD_CONFIG = [
    { key: "city", listKey: "city", label: "City", placeholder: "Select City" },
    { key: "state", listKey: "state", label: "State", placeholder: "Select State" },
    { key: "country", listKey: "country", label: "Country", placeholder: "Select Country" },
];

const MENU_PORTAL_STYLE = { menuPortal: (base) => ({ ...base, zIndex: 9999 }) };

/**
 * Shared searchable City / State / Country dropdown group for Solitaire Item Master Add & Edit forms.
 */
const LocationDropdownFields = ({ form, dropdowns, onChange, t }) => (
    <>
        <hr className="my-3 text-muted" />
        {LOCATION_FIELD_CONFIG.map(({ key, listKey, label, placeholder }) => {
            const list = dropdowns?.[listKey] || [];
            const currentValue = form?.[key] || "";
            const resolvedValue = resolveMasterNameValue(currentValue, list);
            const options = getNameDropdownOptions(list, resolvedValue);
            const selectedOption =
                options.find(
                    (opt) => opt.value.toLowerCase() === String(resolvedValue).trim().toLowerCase()
                ) || null;

            return (
                <Col md={4} key={key}>
                    <FormGroup>
                        <Label>{t(label)}</Label>
                        <Select
                            value={selectedOption}
                            onChange={(selected) => onChange(key, selected ? selected.value : "")}
                            options={options}
                            placeholder={t(placeholder)}
                            isSearchable={true}
                            isClearable={true}
                            classNamePrefix="react-select"
                            menuPortalTarget={document.body}
                            styles={MENU_PORTAL_STYLE}
                        />
                    </FormGroup>
                </Col>
            );
        })}
    </>
);

export default LocationDropdownFields;
