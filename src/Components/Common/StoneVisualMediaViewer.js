import React, { useEffect, useMemo, useState } from "react";
import { Nav, NavItem, NavLink } from "reactstrap";
import classnames from "classnames";
import { api } from "../../config";
import { extractGoogleDriveFileId, toGoogleDriveCdnLink, toGoogleDriveVideoPreviewEmbedUrl } from "../../helpers/googleDriveMedia";

const PLACEHOLDER_TOKENS = new Set([
  "0",
  "0.0",
  "0.00",
  "null",
  "undefined",
  "none",
  "na",
  "n/a",
  "nil",
  "-",
  "--",
  "false",
  "#",
]);

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogg)(\?|#|$)/i;
const SAFE_HOST_PATH_RE = /^[a-z0-9.-]+\.[a-z]{2,}(?::\d+)?(\/|$)/i;

/**
 * Normalizes a stone media / certificate / DNA URL from legacy DB rows.
 * Rejects empty / placeholder values (e.g. "0", "null", "-") and relative SPA routes
 * so an iframe never falls back to rendering our own DiaJewSoft React app.
 */
export function normalizeStoneMediaUrl(rawValue, mediaType = "link") {
  const trimmed = String(rawValue ?? "").trim();
  if (!trimmed) return "";
  if (PLACEHOLDER_TOKENS.has(trimmed.toLowerCase())) return "";
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) return "";
  if (/^(javascript|vbscript):/i.test(trimmed)) return "";

  if (mediaType === "image" && /^data:image\//i.test(trimmed)) {
    return trimmed;
  }

  // Convert Google Drive share links / file IDs into direct image or video preview URLs
  const driveFileId = extractGoogleDriveFileId(trimmed);
  if (driveFileId) {
    return mediaType === "video"
      ? toGoogleDriveVideoPreviewEmbedUrl(driveFileId)
      : mediaType === "image"
        ? toGoogleDriveCdnLink(driveFileId)
        : `https://drive.google.com/file/d/${driveFileId}/view`;
  }

  let candidate = trimmed.replace(/\\/g, "/");
  if (/^\/\//.test(candidate)) {
    candidate = `https:${candidate}`;
  } else if (!/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
    if (SAFE_HOST_PATH_RE.test(candidate)) {
      candidate = `https://${candidate}`;
    } else if (/^\/(upload|diamondimages|crreport|excelfolder|media|assets)\//i.test(candidate)) {
      const apiBase = String(api?.API_URL || "").replace(/\/$/, "");
      if (!apiBase) return "";
      candidate = `${apiBase}${candidate}`;
    } else {
      // Bare/relative SPA path (would resolve to localhost React app inside <iframe>)
      return "";
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    if (typeof window !== "undefined" && parsed.origin === window.location.origin) {
      // Guard against same-origin SPA catch-all routes loading DiaJewSoft inside the viewer
      const apiOrigin = api?.API_URL ? new URL(api.API_URL, window.location.origin).origin : "";
      if (parsed.origin !== apiOrigin) {
        return "";
      }
    }
    return parsed.href;
  } catch {
    return "";
  }
}

const pickMediaUrl = (detail, keys, mediaType) => {
  if (!detail) return "";
  for (const k of keys) {
    const resolved = normalizeStoneMediaUrl(detail[k], mediaType);
    if (resolved) return resolved;
  }
  return "";
};

const StoneVisualMediaViewer = ({ detail, activeTabId, onTabChange, t }) => {
  const [imageError, setImageError] = useState(false);

  const mediaTabs = useMemo(() => {
    const imageSrc = pickMediaUrl(detail, ["imagePath", "ImagePath"], "image");
    const videoSrc = pickMediaUrl(
      detail,
      ["videoPath", "VideoPath", "b2bVideoPath", "B2BVideoPath", "b2cVideoPath", "B2CVideoPath"],
      "video"
    );
    const heartsSrc = pickMediaUrl(detail, ["heartsImagePath", "HeartsImagePath"], "image");
    const arrowsSrc = pickMediaUrl(detail, ["arrowsImagePath", "ArrowsImagePath"], "image");
    const assetSrc = pickMediaUrl(detail, ["assetImagePath", "AssetImagePath"], "image");

    return [
      imageSrc && { id: "image", label: t("Image"), src: imageSrc, type: VIDEO_EXT_RE.test(imageSrc) ? "video-file" : "image" },
      videoSrc && { id: "video", label: t("Video"), src: videoSrc, type: VIDEO_EXT_RE.test(videoSrc) ? "video-file" : "video" },
      heartsSrc && { id: "hearts", label: t("Hearts"), src: heartsSrc, type: "image" },
      arrowsSrc && { id: "arrows", label: t("Arrows"), src: arrowsSrc, type: "image" },
      assetSrc && { id: "asset", label: t("Asset"), src: assetSrc, type: "image" },
    ].filter(Boolean);
  }, [detail, t]);

  const activeTab = mediaTabs.find((tab) => tab.id === activeTabId) || mediaTabs[0] || null;

  useEffect(() => {
    setImageError(false);
  }, [activeTab?.id, activeTab?.src]);

  return (
    <>
      {mediaTabs.length > 1 && (
        <Nav tabs className="mb-3 nav-tabs-custom">
          {mediaTabs.map((tab) => (
            <NavItem key={tab.id}>
              <NavLink
                className={classnames({ active: activeTab?.id === tab.id })}
                style={{ cursor: "pointer" }}
                onClick={() => onTabChange(tab.id)}
              >
                {tab.label}
              </NavLink>
            </NavItem>
          ))}
        </Nav>
      )}

      {activeTab?.type === "video-file" && activeTab?.src ? (
        <div className="border rounded p-1 bg-dark text-center mb-3">
          <video
            key={activeTab.src}
            src={activeTab.src}
            controls
            playsInline
            className="w-100 rounded"
            style={{ height: "260px", objectFit: "contain", background: "#000" }}
          />
        </div>
      ) : activeTab?.type === "video" && activeTab?.src ? (
        <div className="border rounded p-1 bg-light text-center mb-3">
          <iframe
            key={activeTab.src}
            src={activeTab.src}
            title="Stone video viewer"
            className="w-100 rounded"
            style={{ height: "260px", border: "0" }}
            allow="autoplay; encrypted-media; fullscreen"
            allowFullScreen
          />
          <div className="text-end px-2 pt-1">
            <a
              href={activeTab.src}
              target="_blank"
              rel="noopener noreferrer"
              className="small text-primary text-decoration-underline"
            >
              {t("Open Video in New Tab")}
            </a>
          </div>
        </div>
      ) : activeTab?.src && !imageError ? (
        <div className="mb-3 border rounded p-1 text-center bg-light">
          <img
            src={activeTab.src}
            alt="Stone visual"
            className="img-fluid rounded"
            style={{ maxHeight: "280px", objectFit: "contain" }}
            onError={() => setImageError(true)}
          />
        </div>
      ) : (
        <div className="mb-3 border rounded py-4 text-center text-muted bg-light">
          <i className="ri-image-line fs-24 mb-1 d-block" />
          {t("No visual media available")}
        </div>
      )}
    </>
  );
};

export default StoneVisualMediaViewer;
