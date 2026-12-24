import React from "react";
import {
  Button,
  Offcanvas,
  OffcanvasBody
} from "reactstrap";
import Img9 from "../../assets/images/small/img-9.jpg";
import dummyImage from "../../assets/images/users/user-dummy-img.jpg";

const getFileIconClass = (fileName = "") => {
  const ext = String(fileName).split(".").pop().toLowerCase();
  if (["jpg", "jpeg", "png", "gif", "webp"].includes(ext)) return "ri-image-2-line text-success";
  if (["mp4", "webm", "ogg"].includes(ext)) return "ri-video-line text-primary";
  if (ext === "pdf") return "ri-file-pdf-line text-danger";
  if (["xls", "xlsx"].includes(ext)) return "ri-file-excel-2-line text-success";
  if (["doc", "docx"].includes(ext)) return "ri-file-word-2-line text-info";
  return "ri-file-text-line text-secondary";
};

const AttachmentRow = ({ attachment }) => {
  const name = attachment.fileName || attachment.messageText || "Attachment";
  const url = attachment.resolvedUrl || "#";

  return (
    <div className="border rounded border-dashed p-2">
      <div className="d-flex align-items-center">
        <div className="flex-shrink-0 me-3">
          <div className="avatar-xs">
            <div className="avatar-title bg-light rounded fs-20">
              <i className={getFileIconClass(name)} />
            </div>
          </div>
        </div>
        <div className="flex-grow-1 overflow-hidden">
          <h5 className="fs-13 mb-1">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-body text-truncate d-block"
            >
              {name}
            </a>
          </h5>
          <div className="text-muted fs-11">{attachment.dateLabel || ""}</div>
        </div>
        <div className="flex-shrink-0 ms-2">
          <a
            href={url}
            download={name}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-icon text-muted btn-sm fs-18"
            title="Download"
          >
            <i className="ri-download-2-line" />
          </a>
        </div>
      </div>
    </div>
  );
};

const PersonalInfo = ({
  show,
  onCloseClick,
  currentuser,
  cuurentiseImg,
  userDetail,
  isOnline,
  attachments = []
}) => {
  const fullName = [userDetail?.firstName, userDetail?.lastName].filter(Boolean).join(" ").trim();
  const displayName = fullName || userDetail?.userName || currentuser || "User";
  const roleText = userDetail?.designation || "Team Member";
  const mobileText = userDetail?.mobileNo || "-";
  const emailText = userDetail?.email || "-";

  return (
    <Offcanvas
      isOpen={show}
      direction="end"
      className="offcanvas-end border-0"
      toggle={onCloseClick}
    >
      <OffcanvasBody className="offcanvas-body profile-offcanvas p-0">
        <div className="team-cover">
          <img src={Img9} alt="" className="img-fluid" />
        </div>
        <div className="p-1 pb-4 pt-0">
          <div className="team-settings">
            <div className="row g-0">
              <div className="col">
                <div className="btn nav-btn">
                  <Button
                    onClick={onCloseClick}
                    color=""
                    className="btn-close btn-close-white"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="p-3 text-center">
          <img
            src={cuurentiseImg || dummyImage}
            alt={displayName}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = dummyImage;
            }}
            className="avatar-lg img-thumbnail rounded-circle mx-auto profile-img"
            style={{ objectFit: "cover" }}
          />
          <div className="mt-3">
            <h5 className="fs-16 mb-1">{displayName}</h5>
            {userDetail?.userName && displayName !== userDetail.userName && (
              <p className="text-muted fs-12 mb-1">@{userDetail.userName}</p>
            )}
            <p className="text-muted mb-1 fs-13">{roleText}</p>
            <p className="text-muted mb-0 fs-13">
              <i
                className={`ri-checkbox-blank-circle-fill me-1 align-bottom ${
                  isOnline ? "text-success" : "text-muted"
                }`}
              />
              {isOnline ? "Online" : "Offline"}
            </p>
          </div>
        </div>

        <div className="border-top border-top-dashed p-3">
          <h5 className="fs-15 mb-3">Personal Details</h5>
          <div className="mb-3">
            <p className="text-muted text-uppercase fw-medium fs-12 mb-1">
              Username
            </p>
            <h6>{userDetail?.userName || currentuser || "-"}</h6>
          </div>
          <div className="mb-3">
            <p className="text-muted text-uppercase fw-medium fs-12 mb-1">
              Number
            </p>
            <h6>{mobileText}</h6>
          </div>
          <div className="mb-3">
            <p className="text-muted text-uppercase fw-medium fs-12 mb-1">
              Email
            </p>
            <h6>{emailText}</h6>
          </div>
          <div>
            <p className="text-muted text-uppercase fw-medium fs-12 mb-1">
              Role / Designation
            </p>
            <h6 className="mb-0">{roleText}</h6>
          </div>
        </div>

        <div className="border-top border-top-dashed p-3">
          <h5 className="fs-15 mb-3">Shared Files ({attachments.length})</h5>
          {attachments.length === 0 ? (
            <p className="text-muted fs-13 mb-0">No shared attachments yet.</p>
          ) : (
            <div className="vstack gap-2">
              {attachments.map((att, key) => (
                <AttachmentRow attachment={att} key={att.messageId || key} />
              ))}
            </div>
          )}
        </div>
      </OffcanvasBody>
    </Offcanvas>
  );
};

export default PersonalInfo;
