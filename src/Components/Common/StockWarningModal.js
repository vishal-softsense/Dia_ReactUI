import React, { useEffect, useRef } from "react";
import { Modal, ModalBody } from "reactstrap";

const StockWarningModal = ({
  open,
  title = "Warning!",
  message,
  confirmText = "OK",
  isConfirm = false,
  yesText = "Yes",
  noText = "No",
  onConfirm,
  onCancel,
  onClose,
}) => {
  const noBtnRef = useRef(null);
  const okBtnRef = useRef(null);

  const focusDefaultButton = () => {
    if (isConfirm) {
      noBtnRef.current?.focus();
    } else {
      okBtnRef.current?.focus();
    }
  };

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => focusDefaultButton());
    return () => cancelAnimationFrame(raf);
  }, [open, isConfirm]);

  return (
    <Modal
      isOpen={open}
      toggle={isConfirm ? onCancel || onClose : onClose}
      centered
      autoFocus={false}
      onOpened={focusDefaultButton}
      contentClassName="border-0 shadow-lg"
      style={{ maxWidth: "400px" }}
    >
      <ModalBody className="text-center p-4">
        <div
          className="mx-auto mb-3 d-flex align-items-center justify-content-center"
          style={{
            width: "64px",
            height: "64px",
            borderRadius: "50%",
            border: "3px solid #f27474",
            color: "#f27474",
            fontSize: "28px",
            fontWeight: 700,
            lineHeight: 1,
          }}
        >
          <i className="ri-close-line" />
        </div>
        <h4
          className="mb-2"
          style={{
            fontWeight: 600,
            color: "var(--vz-heading-color, var(--vz-body-color, #495057))",
          }}
        >
          {title}
        </h4>
        <p
          className="mb-4"
          style={{
            fontSize: "14px",
            color: "var(--vz-secondary-color, var(--vz-body-color, #878a99))",
          }}
        >
          {message}
        </p>
        <div className="d-flex justify-content-center gap-2">
          {isConfirm ? (
            <>
              <button
                type="button"
                className="btn btn-success text-white"
                onClick={onConfirm}
                style={{
                  minWidth: "92px",
                  backgroundColor: "#13d17c",
                  borderColor: "#13d17c",
                  fontWeight: 600,
                }}
              >
                {yesText}
              </button>
              <button
                ref={noBtnRef}
                type="button"
                className="btn btn-danger text-white"
                onClick={onCancel || onClose}
                style={{
                  minWidth: "92px",
                  backgroundColor: "#f27474",
                  borderColor: "#f27474",
                  fontWeight: 600,
                }}
              >
                {noText}
              </button>
            </>
          ) : (
            <button
              ref={okBtnRef}
              type="button"
              className="btn btn-success text-white"
              onClick={onClose}
              style={{
                minWidth: "92px",
                backgroundColor: "#13d17c",
                borderColor: "#13d17c",
                fontWeight: 600,
              }}
            >
              {confirmText}
            </button>
          )}
        </div>
      </ModalBody>
    </Modal>
  );
};

export default StockWarningModal;
