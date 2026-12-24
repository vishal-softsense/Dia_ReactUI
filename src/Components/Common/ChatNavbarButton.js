import React, { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { UncontrolledTooltip } from "reactstrap";
import { useTranslation } from "react-i18next";
import { getChatUnreadCount } from "../../helpers/fakebackend_helper";
import { ensureChatHubConnected, subscribeChatHub } from "../../helpers/chatHubConnection";
import { getLoggedinUser } from "../../helpers/api_helper";

const ChatNavbarButton = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshUnreadCount = useCallback(async () => {
    const user = getLoggedinUser();
    if (!user?.token) return;
    try {
      const res = await getChatUnreadCount();
      if (res?.success || res?.Success) {
        const val = Number(res.Data ?? res.data ?? 0);
        setUnreadCount(Number.isFinite(val) ? val : 0);
      }
    } catch {
      // Fail silently on topbar polling/init
    }
  }, []);

  useEffect(() => {
    refreshUnreadCount();
    ensureChatHubConnected();

    const unsubUnread = subscribeChatHub("UnreadCountUpdated", (count) => {
      const val = Number(count ?? 0);
      setUnreadCount(Number.isFinite(val) ? val : 0);
    });

    const unsubState = subscribeChatHub("ConnectionStateChanged", (state) => {
      if (state === "connected") {
        refreshUnreadCount();
      }
    });

    const handleLocalUnread = (e) => {
      if (typeof e?.detail === "number") {
        setUnreadCount(e.detail);
      } else {
        refreshUnreadCount();
      }
    };
    window.addEventListener("dia:chat-unread-updated", handleLocalUnread);

    return () => {
      unsubUnread();
      unsubState();
      window.removeEventListener("dia:chat-unread-updated", handleLocalUnread);
    };
  }, [refreshUnreadCount]);

  return (
    <div className="ms-1 topbar-head-dropdown header-item">
      <button
        type="button"
        id="topbar-chat-icon-btn"
        onClick={() => navigate("/apps-chat")}
        className="btn btn-icon btn-topbar btn-ghost-secondary rounded-circle position-relative"
        aria-label={t("Chat")}
      >
        <i className="bx bx-message-square-dots fs-22" />
        {unreadCount > 0 && (
          <span
            id="chatNotificationBadge"
            className="position-absolute topbar-badge fs-10 translate-middle badge rounded-pill bg-danger"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
            <span className="visually-hidden">unread messages</span>
          </span>
        )}
      </button>
      <UncontrolledTooltip placement="bottom" target="topbar-chat-icon-btn">
        {t("Chat")}
      </UncontrolledTooltip>
    </div>
  );
};

export default ChatNavbarButton;
