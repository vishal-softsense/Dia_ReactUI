import React from "react";

export const SOFTSENSE_URL = "https://softsense.in/";

const FOOTER_LINK_STYLE = {
  color: "inherit",
  textDecoration: "none",
  cursor: "pointer"
};

/**
 * Renders footer text as React nodes where any occurrence of "SoftOnCloud"
 * (case-insensitive) is a clickable link to https://softsense.in/.
 * Preserves exact typography in both browser preview and Chrome Print-to-PDF.
 */
export function renderCompanyFooter(text, fallback = "") {
  const raw = String(text ?? "").trim() || fallback;
  if (!raw) return null;

  const parts = raw.split(/(SoftOnCloud)/gi);
  if (parts.length === 1) return raw;

  return parts.map((part, idx) =>
    part.toLowerCase() === "softoncloud" ? (
      <a
        key={idx}
        href={SOFTSENSE_URL}
        target="_blank"
        rel="noopener noreferrer"
        style={FOOTER_LINK_STYLE}
      >
        {part}
      </a>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

/**
 * Escapes footer text for raw HTML print documents and turns any "SoftOnCloud"
 * occurrence into a clickable link to https://softsense.in/.
 */
export function renderCompanyFooterHtml(text, fallback = "") {
  const raw = String(text ?? "").trim() || fallback;
  if (!raw) return "";

  const escaped = raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

  return escaped.replace(
    /(SoftOnCloud)/gi,
    `<a href="${SOFTSENSE_URL}" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:none;cursor:pointer;">$1</a>`
  );
}

