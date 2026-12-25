import React, { useEffect, useState, useCallback, useRef, useMemo } from "react";
import {
  Container,
  Button,
  Input,
  DropdownToggle,
  DropdownMenu,
  Dropdown,
  DropdownItem,
  Row,
  Col,
  Card,
  CardBody,
  UncontrolledDropdown,
  Nav,
  NavItem,
  NavLink,
  TabContent,
  TabPane,
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter
} from "reactstrap";
import { Link } from "react-router-dom";
import SimpleBar from "simplebar-react";
import classnames from "classnames";
import Picker, { Theme } from "emoji-picker-react";
import { useSelector } from "react-redux";
import FeatherIcon from "feather-icons-react";
import PerfectScrollbar from "react-perfect-scrollbar";
import "react-perfect-scrollbar/dist/css/styles.css";
import { toast, ToastContainer } from "react-toastify";
import { useTranslation } from "react-i18next";

import PersonalInfo from "./PersonalInfo";
import userDummyImage from "../../assets/images/users/user-dummy-img.jpg";
import { layoutModeTypes } from "../../Components/constants/layout";
import { api } from "../../config";
import {
  getChatInit,
  getChatHistory,
  getChatUserDetails,
  sendChatMessage,
  uploadChatFile,
  markChatRead,
  deleteChatMessage
} from "../../helpers/fakebackend_helper";
import {
  ensureChatHubConnected,
  subscribeChatHub
} from "../../helpers/chatHubConnection";

const ALLOWED_EXTENSIONS = new Set([
  "jpg", "jpeg", "png", "gif", "webp",
  "pdf",
  "mp4", "webm", "ogg",
  "xlsx", "xls", "docx", "doc", "txt"
]);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const resolveAssetUrl = (path) => {
  if (!path || typeof path !== "string") return "";
  const trimmed = path.trim();
  if (!trimmed || trimmed === "/") return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const clean = trimmed.replace(/^~\//, "/");
  const baseUrl = (api.API_URL || "").replace(/\/$/, "");
  const imgUrl = (api.IMAGE_URL || "").replace(/\/$/, "");
  if (clean.startsWith("/Upload/") || clean.startsWith("Upload/")) {
    return `${baseUrl}${clean.startsWith("/") ? "" : "/"}${clean}`;
  }
  const hostBase = imgUrl || baseUrl;
  return `${hostBase}${clean.startsWith("/") ? "" : "/"}${clean}`;
};

const getVal = (obj, ...keys) => {
  if (!obj) return undefined;
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null) return obj[k];
    const camel = k.charAt(0).toLowerCase() + k.slice(1);
    const pascal = k.charAt(0).toUpperCase() + k.slice(1);
    if (obj[camel] !== undefined && obj[camel] !== null) return obj[camel];
    if (obj[pascal] !== undefined && obj[pascal] !== null) return obj[pascal];
  }
  return undefined;
};

const normalizeUser = (u) => ({
  userID: Number(getVal(u, "UserID", "userID", "userId")) || 0,
  userName: String(getVal(u, "UserName", "userName") || "").trim(),
  designation: String(getVal(u, "Designation", "designation") || "").trim(),
  profileImage: String(getVal(u, "ProfileImage", "profileImage") || "").trim(),
  unreadCount: Number(getVal(u, "UnreadCount", "unreadCount")) || 0,
  isOnline: Boolean(getVal(u, "IsOnline", "isOnline")),
  lastMessage: String(getVal(u, "LastMessage", "lastMessage") || ""),
  lastMessageTime: getVal(u, "LastMessageTime", "lastMessageTime") || null
});

const normalizeMessage = (m) => ({
  messageId: Number(getVal(m, "MessageId", "messageId", "MessageID")) || 0,
  senderId: Number(getVal(m, "SenderId", "senderId", "SenderID")) || 0,
  receiverId: Number(getVal(m, "ReceiverId", "receiverId", "ReceiverID")) || 0,
  messageText: String(getVal(m, "MessageText", "messageText", "Message", "message") || ""),
  dateSent: getVal(m, "DateSent", "dateSent") || new Date().toISOString(),
  senderName: String(getVal(m, "SenderName", "senderName") || ""),
  senderPic: String(getVal(m, "SenderPic", "senderPic") || ""),
  senderRole: String(getVal(m, "SenderRole", "senderRole") || ""),
  isRead: Boolean(getVal(m, "IsRead", "isRead")),
  fileLink: getVal(m, "FileLink", "fileLink") || ""
});

const formatMsgTime = (val) => {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
};

const formatDateLabel = (val) => {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const getAttachmentMeta = (fileLink, messageText) => {
  const cleanLink = String(fileLink || "").trim();
  if (!cleanLink || cleanLink === "/") return null;
  const resolvedUrl = resolveAssetUrl(cleanLink);
  const fromLink = cleanLink.split("/").pop() || "Attachment";
  const fileName = messageText && messageText.trim() ? messageText.trim() : fromLink;
  const ext = (fileName.includes(".") ? fileName : fromLink).split(".").pop().toLowerCase();
  let kind = "file";
  if (["jpg", "jpeg", "png", "gif", "webp"].includes(ext)) kind = "image";
  else if (["mp4", "webm", "ogg"].includes(ext)) kind = "video";
  return { kind, ext, fileName, resolvedUrl };
};

const renderHighlightedText = (text, query, isCurrentMatch) => {
  if (!query || !query.trim()) return text;
  const q = query.trim();
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = String(text || "").split(new RegExp(`(${escaped})`, "gi"));
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark
        key={idx}
        className={isCurrentMatch ? "bg-warning text-dark px-1 rounded" : "bg-warning-subtle text-dark px-1 rounded"}
      >
        {part}
      </mark>
    ) : (
      part
    )
  );
};

const Chat = () => {
  const { t } = useTranslation();
  const layoutModeType = useSelector((state) => state.Layout?.layoutModeType);
  const isDarkMode =
    (layoutModeType ||
      (typeof document !== "undefined"
        ? document.documentElement.getAttribute("data-bs-theme")
        : "")) === layoutModeTypes.DARKMODE;
  const userChatShow = useRef(null);
  const fileInputRef = useRef(null);
  const emojiPickerRef = useRef(null);
  const emojiBtnRef = useRef(null);
  const selectedUserIdRef = useRef(0);
  const currentUserIdRef = useRef(0);
  const messagesRef = useRef([]);

  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(true);
  const [unauthorizedMsg, setUnauthorizedMsg] = useState("");
  const [currentUser, setCurrentUser] = useState({ userID: 0, userName: "", designation: "", profileImage: "" });
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [customActiveTab, setCustomActiveTab] = useState("1");

  const [selectedUserId, setSelectedUserId] = useState(0);
  const [messages, setMessages] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [curMessage, setCurMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [emojiPicker, setEmojiPicker] = useState(false);
  const [reply, setReply] = useState(null);

  const [searchMenu, setSearchMenu] = useState(false);
  const [messageSearchQuery, setMessageSearchQuery] = useState("");
  const [currentMatchIdx, setCurrentMatchIdx] = useState(-1);

  const [isInfoDetails, setIsInfoDetails] = useState(false);
  const [selectedUserDetail, setSelectedUserDetail] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [copyBanner, setCopyBanner] = useState(false);
  const [messageBox, setMessageBox] = useState(null);

  useEffect(() => {
    selectedUserIdRef.current = selectedUserId;
  }, [selectedUserId]);

  useEffect(() => {
    currentUserIdRef.current = currentUser.userID;
  }, [currentUser.userID]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    if (!emojiPicker) return;
    const handleOutside = (e) => {
      if (
        emojiPickerRef.current?.contains(e.target) ||
        emojiBtnRef.current?.contains(e.target)
      ) {
        return;
      }
      setEmojiPicker(false);
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setEmojiPicker(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [emojiPicker]);

  const removeMessageAndSyncSidebar = useCallback((messageId, targetUserId) => {
    if (!messageId) return;
    const next = messagesRef.current.filter((m) => m.messageId !== messageId);
    messagesRef.current = next;
    setMessages(next);

    if (targetUserId > 0) {
      const last = next[next.length - 1];
      setUsers((prev) =>
        prev.map((u) =>
          u.userID === targetUserId
            ? {
                ...u,
                lastMessage: last ? last.messageText || (last.fileLink ? "Attachment" : "") : "",
                lastMessageTime: last ? last.dateSent : null
              }
            : u
        )
      );
    }
  }, []);

  const selectedUser = useMemo(
    () => users.find((u) => u.userID === selectedUserId) || null,
    [users, selectedUserId]
  );

  const scrollToBottom = useCallback(() => {
    if (messageBox) {
      setTimeout(() => {
        if (messageBox) {
          messageBox.scrollTop = messageBox.scrollHeight + 1000;
        }
      }, 40);
    }
  }, [messageBox]);

  // Initial load of users + current user + SignalR subscription
  const loadChatInit = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getChatInit();
      if (!(res?.success || res?.Success)) {
        const msg = res?.Data || res?.data || t("You are not authorized to perform this task.");
        setAuthorized(false);
        setUnauthorizedMsg(typeof msg === "string" ? msg : t("Failed to load chat."));
        return;
      }

      const d = res.Data || res.data || {};
      const cu = normalizeUser(d.CurrentUser || d.currentUser || {});
      const list = (d.Users || d.users || []).map(normalizeUser);
      setCurrentUser(cu);
      setUsers(list);
      setAuthorized(true);

      const totalUnread = Number(d.TotalUnreadCount ?? d.totalUnreadCount ?? 0);
      window.dispatchEvent(new CustomEvent("dia:chat-unread-updated", { detail: totalUnread }));
    } catch (err) {
      console.error("[Chat] Init failed:", err);
      toast.error(typeof err === "string" ? err : t("Failed to initialize chat."));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadChatInit();
    ensureChatHubConnected();
  }, [loadChatInit]);

  // Live SignalR event handlers
  useEffect(() => {
    const unsubReceive = subscribeChatHub("ReceiveMessage", async (rawMsg) => {
      const msg = normalizeMessage(rawMsg);
      const myId = currentUserIdRef.current;
      const activeId = selectedUserIdRef.current;
      const otherPartyId = msg.senderId === myId ? msg.receiverId : msg.senderId;

      // Update sidebar lastMessage & unread counts
      setUsers((prev) =>
        prev.map((u) => {
          if (u.userID !== otherPartyId) return u;
          const isIncoming = msg.senderId !== myId;
          const isActiveChat = activeId === otherPartyId;
          return {
            ...u,
            lastMessage: msg.messageText || (msg.fileLink ? "Attachment" : ""),
            lastMessageTime: msg.dateSent,
            unreadCount: isIncoming && !isActiveChat ? u.unreadCount + 1 : u.unreadCount
          };
        })
      );

      // Append to current conversation if it belongs here
      if (activeId > 0 && otherPartyId === activeId) {
        setMessages((prev) => {
          if (prev.some((x) => x.messageId === msg.messageId)) return prev;
          return [...prev, msg];
        });
        scrollToBottom();

        // Mark read immediately if we are viewing this sender's chat
        if (msg.senderId === activeId && !msg.isRead) {
          try {
            await markChatRead({ senderId: activeId });
          } catch {
            // ignore
          }
        }
      }
    });

    const unsubRead = subscribeChatHub("MessagesRead", (payload) => {
      const readerId = Number(getVal(payload, "ReaderId", "readerId")) || 0;
      const ids = getVal(payload, "MessageIds", "messageIds") || [];
      if (!Array.isArray(ids) || ids.length === 0) return;
      const idSet = new Set(ids.map(Number));
      if (selectedUserIdRef.current === readerId) {
        setMessages((prev) =>
          prev.map((m) => (idSet.has(m.messageId) ? { ...m, isRead: true } : m))
        );
      }
    });

    const unsubDelete = subscribeChatHub("MessageDeleted", (payload) => {
      const messageId = Number(getVal(payload, "MessageId", "messageId")) || 0;
      const senderId = Number(getVal(payload, "SenderId", "senderId")) || 0;
      const receiverId = Number(getVal(payload, "ReceiverId", "receiverId")) || 0;
      if (!messageId) return;

      const myId = currentUserIdRef.current;
      const activeId = selectedUserIdRef.current;
      const otherPartyId = senderId === myId ? receiverId : senderId;
      removeMessageAndSyncSidebar(messageId, activeId > 0 && otherPartyId === activeId ? activeId : 0);
    });

    const unsubPresence = subscribeChatHub("UserPresenceChanged", (payload) => {
      const userId = Number(getVal(payload, "UserId", "userId")) || 0;
      const isOnline = Boolean(getVal(payload, "IsOnline", "isOnline"));
      if (!userId) return;
      setUsers((prev) =>
        prev.map((u) => (u.userID === userId ? { ...u, isOnline } : u))
      );
    });

    return () => {
      unsubReceive();
      unsubRead();
      unsubDelete();
      unsubPresence();
    };
  }, [scrollToBottom, removeMessageAndSyncSidebar]);

  // Open a conversation & mark unread messages as read
  const openUserChat = async (user) => {
    if (!user?.userID) return;
    setSelectedUserId(user.userID);
    setSelectedUserDetail(null);
    setMessageSearchQuery("");
    setCurrentMatchIdx(-1);
    setEmojiPicker(false);
    setReply(null);

    if (window.innerWidth < 992 && userChatShow.current) {
      userChatShow.current.classList.add("user-chat-show");
    }

    setLoadingHistory(true);
    try {
      const res = await getChatHistory(user.userID);
      if (res?.success || res?.Success) {
        const rows = (res.Data || res.data || []).map(normalizeMessage);
        setMessages(rows);
        scrollToBottom();
      } else {
        toast.error(res?.Data || res?.data || t("Failed to load chat history."));
      }

      if (user.unreadCount > 0) {
        const readRes = await markChatRead({ senderId: user.userID });
        setUsers((prev) =>
          prev.map((u) => (u.userID === user.userID ? { ...u, unreadCount: 0 } : u))
        );
        if (typeof readRes?.totalUnread === "number") {
          window.dispatchEvent(
            new CustomEvent("dia:chat-unread-updated", { detail: readRes.totalUnread })
          );
        }
      }
    } catch (err) {
      console.error("[Chat] History failed:", err);
      toast.error(t("Failed to load chat history."));
    } finally {
      setLoadingHistory(false);
    }
  };

  const backToUserChat = () => {
    if (userChatShow.current) {
      userChatShow.current.classList.remove("user-chat-show");
    }
  };

  const handleOpenUserDetails = async () => {
    if (!selectedUserId) return;
    setIsInfoDetails(true);
    try {
      const res = await getChatUserDetails(selectedUserId);
      if (res?.success || res?.Success) {
        const d = res.Data || res.data || {};
        setSelectedUserDetail({
          userID: Number(getVal(d, "UserID", "userID")) || selectedUserId,
          userName: getVal(d, "UserName", "userName") || selectedUser?.userName || "",
          firstName: getVal(d, "FirstName", "firstName") || "",
          lastName: getVal(d, "LastName", "lastName") || "",
          mobileNo: getVal(d, "MobileNo", "mobileNo") || "",
          designation: getVal(d, "Designation", "designation") || selectedUser?.designation || "",
          profileImage: getVal(d, "ProfileImage", "profileImage") || selectedUser?.profileImage || "",
          email: getVal(d, "Email", "email") || ""
        });
      }
    } catch {
      // keep fallback info from selectedUser
    }
  };

  const handleSendMessage = async (e) => {
    if (e) e.preventDefault();
    if (!selectedUserId || sending) return;

    const trimmed = curMessage.trim();
    if (!trimmed) return;

    if (selectedUserId === currentUser.userID) {
      toast.warning(t("You cannot send a message to yourself."));
      return;
    }

    const finalText = reply
      ? `[Reply to ${reply.senderName}: "${reply.messageText.slice(0, 40)}"] ${trimmed}`
      : trimmed;

    setSending(true);
    try {
      const res = await sendChatMessage({
        ReceiverId: selectedUserId,
        ReceiverName: selectedUser?.userName || "",
        Message: finalText,
        FileLink: ""
      });

      if (res?.success || res?.Success) {
        const saved = normalizeMessage(res.Data || res.data);
        setMessages((prev) =>
          prev.some((x) => x.messageId === saved.messageId) ? prev : [...prev, saved]
        );
        setUsers((prev) =>
          prev.map((u) =>
            u.userID === selectedUserId
              ? { ...u, lastMessage: saved.messageText, lastMessageTime: saved.dateSent }
              : u
          )
        );
        setCurMessage("");
        setEmojiPicker(false);
        setReply(null);
        scrollToBottom();
      } else {
        toast.warning(res?.Data || res?.data || t("Failed to send message."));
      }
    } catch (err) {
      console.error("[Chat] Send error:", err);
      toast.error(typeof err === "string" ? err : t("Failed to send message."));
    } finally {
      setSending(false);
    }
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file || !selectedUserId) return;

    const ext = (file.name.split(".").pop() || "").toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      toast.warning(
        t("Only JPG, PNG, GIF, WEBP, PDF, MP4, WEBM, OGG, Excel, Word, or TXT files are allowed.")
      );
      event.target.value = "";
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      toast.warning(t("File is too large. Max allowed size is 10 MB."));
      event.target.value = "";
      return;
    }

    let folderName = "UploadFiles";
    if (["jpg", "jpeg", "png", "gif", "webp"].includes(ext)) folderName = "UploadImages";
    else if (ext === "pdf") folderName = "UploadPdf";
    else if (["mp4", "webm", "ogg"].includes(ext)) folderName = "UploadVideos";

    const formData = new FormData();
    formData.append("file", file);
    formData.append("folderName", folderName);

    setUploading(true);
    try {
      const uploadRes = await uploadChatFile(formData);
      const fileLink = uploadRes?.fileLink || uploadRes?.FileLink;
      if (!(uploadRes?.success || uploadRes?.Success) || !fileLink) {
        toast.error(uploadRes?.Data || uploadRes?.data || t("File upload failed."));
        return;
      }

      const saveRes = await sendChatMessage({
        ReceiverId: selectedUserId,
        ReceiverName: selectedUser?.userName || "",
        Message: file.name,
        FileLink: fileLink
      });

      if (saveRes?.success || saveRes?.Success) {
        const saved = normalizeMessage(saveRes.Data || saveRes.data);
        setMessages((prev) =>
          prev.some((x) => x.messageId === saved.messageId) ? prev : [...prev, saved]
        );
        setUsers((prev) =>
          prev.map((u) =>
            u.userID === selectedUserId
              ? { ...u, lastMessage: file.name, lastMessageTime: saved.dateSent }
              : u
          )
        );
        scrollToBottom();
      } else {
        toast.error(saveRes?.Data || saveRes?.data || t("Failed to save file message."));
      }
    } catch (err) {
      console.error("[Chat] File upload error:", err);
      toast.error(typeof err === "string" ? err : t("Error uploading file."));
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const handleDeleteMessage = (msgOrId) => {
    const msg =
      typeof msgOrId === "object" && msgOrId !== null
        ? msgOrId
        : messages.find((m) => m.messageId === msgOrId);
    if (!msg?.messageId) return;
    setDeleteTarget(msg);
  };

  const handleConfirmDelete = async () => {
    const messageId = deleteTarget?.messageId;
    if (!messageId || deleting) return;

    setDeleting(true);
    try {
      const res = await deleteChatMessage(messageId);
      if (res?.success || res?.Success) {
        removeMessageAndSyncSidebar(messageId, selectedUserId);
        setDeleteTarget(null);
        toast.success(t("Message deleted."));
      } else {
        toast.warning(res?.Data || res?.data || t("Failed to delete message."));
      }
    } catch (err) {
      toast.error(typeof err === "string" ? err : t("Failed to delete message."));
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyMessage = (msg) => {
    navigator.clipboard.writeText(msg.messageText || "");
    setCopyBanner(true);
    setTimeout(() => setCopyBanner(false), 2000);
  };

  // Search messages in current conversation (with prev/next scroll navigation like legacy Chat.js)
  const matchedMessageIds = useMemo(() => {
    const q = messageSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return messages
      .filter((m) => String(m.messageText || "").toLowerCase().includes(q))
      .map((m) => m.messageId);
  }, [messages, messageSearchQuery]);

  useEffect(() => {
    if (matchedMessageIds.length > 0) {
      setCurrentMatchIdx(0);
    } else {
      setCurrentMatchIdx(-1);
    }
  }, [matchedMessageIds]);

  const scrollToMatchedMessage = useCallback(
    (index) => {
      if (index < 0 || index >= matchedMessageIds.length) return;
      const targetId = matchedMessageIds[index];
      const el = document.getElementById(`chat-msg-${targetId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    },
    [matchedMessageIds]
  );

  const handlePrevMatch = () => {
    if (matchedMessageIds.length === 0) return;
    const nextIdx = (currentMatchIdx - 1 + matchedMessageIds.length) % matchedMessageIds.length;
    setCurrentMatchIdx(nextIdx);
    scrollToMatchedMessage(nextIdx);
  };

  const handleNextMatch = () => {
    if (matchedMessageIds.length === 0) return;
    const nextIdx = (currentMatchIdx + 1) % matchedMessageIds.length;
    setCurrentMatchIdx(nextIdx);
    scrollToMatchedMessage(nextIdx);
  };

  // Filtered user list + A-Z Contacts grouping
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.userName.toLowerCase().includes(q) ||
        u.designation.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const groupedContacts = useMemo(() => {
    const sorted = [...filteredUsers].sort((a, b) => a.userName.localeCompare(b.userName));
    const map = new Map();
    sorted.forEach((u) => {
      const letter = (u.userName.charAt(0) || "#").toUpperCase();
      if (!map.has(letter)) map.set(letter, []);
      map.get(letter).push(u);
    });
    return Array.from(map.entries()).map(([title, contacts]) => ({ title, contacts }));
  }, [filteredUsers]);

  // Shared attachments in open conversation (for PersonalInfo Offcanvas)
  const conversationAttachments = useMemo(() => {
    return messages
      .filter((m) => m.fileLink && m.fileLink.trim() !== "" && m.fileLink.trim() !== "/")
      .map((m) => {
        const meta = getAttachmentMeta(m.fileLink, m.messageText);
        return {
          messageId: m.messageId,
          fileName: meta?.fileName || m.messageText,
          resolvedUrl: meta?.resolvedUrl || resolveAssetUrl(m.fileLink),
          dateLabel: `${formatDateLabel(m.dateSent)} ${formatMsgTime(m.dateSent)}`
        };
      })
      .reverse();
  }, [messages]);

  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const onEmojiClick = (emojiObj) => {
    if (emojiObj?.emoji) {
      setCurMessage((prev) => prev + emojiObj.emoji);
    }
  };

  document.title = "Chat | DiaJewSoft";

  if (!authorized && !loading) {
    return (
      <div className="page-content">
        <Container fluid>
          <Card>
            <CardBody className="text-center py-5">
              <i className="ri-lock-line fs-48 text-warning mb-2 d-block" />
              <h5 className="mb-1">{t("Access Restricted")}</h5>
              <p className="text-muted mb-0">{unauthorizedMsg || t("You are not authorized to access Chat.")}</p>
            </CardBody>
          </Card>
        </Container>
      </div>
    );
  }

  return (
    <React.Fragment>
      <div className="page-content">
        <Container fluid>
          <div className="chat-wrapper d-lg-flex gap-1 mx-n4 mt-n4 p-1">
            {/* Left Sidebar */}
            <div className="chat-leftsidebar">
              <div className="px-4 pt-4 mb-3">
                <div className="d-flex align-items-center mb-3">
                  <div className="flex-shrink-0 chat-user-img online align-self-center me-2 ms-0">
                    <div className="avatar-xs">
                      <img
                        src={resolveAssetUrl(currentUser.profileImage) || userDummyImage}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = userDummyImage;
                        }}
                        className="rounded-circle avatar-xs"
                        style={{ objectFit: "cover" }}
                        alt={currentUser.userName || "Me"}
                      />
                    </div>
                    <span className="user-status" />
                  </div>
                  <div className="flex-grow-1 overflow-hidden">
                    <h5 className="mb-0 text-truncate fs-15">
                      {currentUser.userName || t("Chats")}
                    </h5>
                    <small className="text-muted text-truncate d-block">
                      {currentUser.designation || t("Online")}
                    </small>
                  </div>
                </div>

                <div className="search-box">
                  <input
                    id="search-user"
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className="form-control bg-light border-light"
                    placeholder={t("Search users...")}
                  />
                  <i className="ri-search-2-line search-icon" />
                </div>
              </div>

              <Nav tabs className="nav nav-tabs nav-tabs-custom nav-success nav-justified mb-3">
                <NavItem>
                  <NavLink
                    style={{ cursor: "pointer" }}
                    className={classnames({ active: customActiveTab === "1" })}
                    onClick={() => setCustomActiveTab("1")}
                  >
                    {t("Chats")}
                  </NavLink>
                </NavItem>
                <NavItem>
                  <NavLink
                    style={{ cursor: "pointer" }}
                    className={classnames({ active: customActiveTab === "2" })}
                    onClick={() => setCustomActiveTab("2")}
                  >
                    {t("Contacts")}
                  </NavLink>
                </NavItem>
              </Nav>

              <TabContent activeTab={customActiveTab} className="text-muted">
                <TabPane tabId="1" id="chats">
                  <SimpleBar className="chat-room-list pt-3" style={{ margin: "-16px 0px 0px" }}>
                    <div className="d-flex align-items-center px-4 mb-2">
                      <div className="flex-grow-1">
                        <h4 className="mb-0 fs-11 text-muted text-uppercase">
                          {t("Direct Messages")}
                        </h4>
                      </div>
                    </div>

                    <div className="chat-message-list">
                      {loading ? (
                        <div className="text-center text-muted py-4 fs-13">{t("Loading users...")}</div>
                      ) : filteredUsers.length === 0 ? (
                        <div className="text-center text-muted py-4 fs-13">{t("No Users Found")}</div>
                      ) : (
                        <ul className="list-unstyled chat-list chat-user-list users-list" id="userList">
                          {filteredUsers.map((chat) => {
                            const avatarSrc = resolveAssetUrl(chat.profileImage);
                            return (
                              <li
                                key={chat.userID}
                                className={selectedUserId === chat.userID ? "active" : ""}
                              >
                                <Link
                                  to="#"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    openUserChat(chat);
                                  }}
                                >
                                  <div className="d-flex align-items-center">
                                    <div
                                      className={`flex-shrink-0 chat-user-img ${
                                        chat.isOnline ? "online" : ""
                                      } align-self-center me-2 ms-0`}
                                    >
                                      <div className="avatar-xxs">
                                        {avatarSrc ? (
                                          <img
                                            src={avatarSrc}
                                            onError={(e) => {
                                              e.currentTarget.onerror = null;
                                              e.currentTarget.src = userDummyImage;
                                            }}
                                            className="rounded-circle img-fluid userprofile"
                                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                            alt=""
                                          />
                                        ) : (
                                          <div className="avatar-title rounded-circle bg-primary text-white userprofile">
                                            {(chat.userName || "U").charAt(0).toUpperCase()}
                                          </div>
                                        )}
                                      </div>
                                      <span className="user-status" />
                                    </div>
                                    <div className="flex-grow-1 overflow-hidden">
                                      <p className="text-truncate mb-0">{chat.userName}</p>
                                      <small className="text-muted text-truncate d-block fs-11">
                                        {chat.lastMessage || chat.designation || "\u00A0"}
                                      </small>
                                    </div>
                                    {chat.unreadCount > 0 && (
                                      <div className="flex-shrink-0 ms-1">
                                        <span className="badge bg-danger text-white rounded-pill px-2">
                                          {chat.unreadCount}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </SimpleBar>
                </TabPane>

                <TabPane tabId="2" id="contacts">
                  <SimpleBar className="chat-room-list pt-3" style={{ margin: "-16px 0px 0px" }}>
                    <div className="sort-contact">
                      {groupedContacts.length === 0 ? (
                        <div className="text-center text-muted py-4 fs-13">{t("No Users Found")}</div>
                      ) : (
                        groupedContacts.map((group) => (
                          <div className="mt-3" key={group.title}>
                            <div className="contact-list-title">{group.title}</div>
                            <ul className="list-unstyled contact-list">
                              {group.contacts.map((contact) => {
                                const avatarSrc = resolveAssetUrl(contact.profileImage);
                                return (
                                  <li
                                    key={contact.userID}
                                    style={{ cursor: "pointer" }}
                                    onClick={() => {
                                      setCustomActiveTab("1");
                                      openUserChat(contact);
                                    }}
                                  >
                                    <div className="d-flex align-items-center">
                                      <div className="flex-shrink-0 me-2">
                                        <div className="avatar-xxs">
                                          {avatarSrc ? (
                                            <img
                                              src={avatarSrc}
                                              onError={(e) => {
                                                e.currentTarget.onerror = null;
                                                e.currentTarget.src = userDummyImage;
                                              }}
                                              className="img-fluid rounded-circle"
                                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                              alt=""
                                            />
                                          ) : (
                                            <span className="avatar-title rounded-circle bg-primary fs-10 text-white">
                                              {(contact.userName || "U").charAt(0).toUpperCase()}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                      <div className="flex-grow-1 overflow-hidden">
                                        <p className="text-truncate contactlist-name mb-0">
                                          {contact.userName}
                                        </p>
                                        {contact.designation && (
                                          <small className="text-muted fs-11">{contact.designation}</small>
                                        )}
                                      </div>
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        ))
                      )}
                    </div>
                  </SimpleBar>
                </TabPane>
              </TabContent>
            </div>

            {/* Right Conversation Area */}
            <div className="user-chat w-100 overflow-hidden" ref={userChatShow}>
              {!selectedUser ? (
                <div className="d-flex flex-column align-items-center justify-content-center h-100 text-muted p-4" style={{ minHeight: "75vh" }}>
                  <div className="avatar-lg mb-3">
                    <div className="avatar-title rounded-circle bg-primary-subtle text-primary fs-36">
                      <i className="bx bx-message-square-dots" />
                    </div>
                  </div>
                  <h5 className="mb-1">{t("Select a User to Start Chatting")}</h5>
                  <p className="text-muted mb-0 fs-13">
                    {t("Choose a team member from the left list to view history or send messages and files.")}
                  </p>
                </div>
              ) : (
                <div className="chat-content d-lg-flex">
                  <div className="w-100 overflow-hidden position-relative">
                    <div className="position-relative">
                      {/* Chat Topbar */}
                      <div className="p-3 user-chat-topbar">
                        <Row className="align-items-center">
                          <Col sm={6} xs={8}>
                            <div className="d-flex align-items-center">
                              <div className="flex-shrink-0 d-block d-lg-none me-3">
                                <Link
                                  to="#"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    backToUserChat();
                                  }}
                                  className="user-chat-remove fs-18 p-1"
                                >
                                  <i className="ri-arrow-left-s-line align-bottom" />
                                </Link>
                              </div>
                              <div className="flex-grow-1 overflow-hidden">
                                <div className="d-flex align-items-center">
                                  <div
                                    className={`flex-shrink-0 chat-user-img ${
                                      selectedUser.isOnline ? "online" : ""
                                    } user-own-img align-self-center me-3 ms-0`}
                                    style={{ cursor: "pointer" }}
                                    onClick={handleOpenUserDetails}
                                  >
                                    <img
                                      src={resolveAssetUrl(selectedUser.profileImage) || userDummyImage}
                                      onError={(e) => {
                                        e.currentTarget.onerror = null;
                                        e.currentTarget.src = userDummyImage;
                                      }}
                                      className="rounded-circle avatar-xs"
                                      style={{ objectFit: "cover" }}
                                      alt=""
                                    />
                                    <span className="user-status" />
                                  </div>
                                  <div className="flex-grow-1 overflow-hidden">
                                    <h5 className="text-truncate mb-0 fs-16">
                                      <Link
                                        to="#"
                                        onClick={(e) => {
                                          e.preventDefault();
                                          handleOpenUserDetails();
                                        }}
                                        className="text-reset username"
                                      >
                                        {selectedUser.userName}
                                      </Link>
                                    </h5>
                                    <p className="text-truncate text-muted fs-13 mb-0 userStatus">
                                      <small>
                                        {selectedUser.isOnline ? t("Online") : t("Offline")}
                                        {selectedUser.designation ? ` · ${selectedUser.designation}` : ""}
                                      </small>
                                    </p>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </Col>
                          <Col sm={6} xs={4}>
                            <ul className="list-inline user-chat-nav text-end mb-0">
                              <li className="list-inline-item m-0">
                                <Dropdown
                                  isOpen={searchMenu}
                                  toggle={() => {
                                    const next = !searchMenu;
                                    setSearchMenu(next);
                                    if (!next) {
                                      setMessageSearchQuery("");
                                      setCurrentMatchIdx(-1);
                                    }
                                  }}
                                >
                                  <DropdownToggle
                                    className="btn btn-ghost-secondary btn-icon"
                                    tag="button"
                                    title={t("Search messages")}
                                  >
                                    <FeatherIcon icon="search" className="icon-sm" />
                                  </DropdownToggle>
                                  <DropdownMenu className="p-2 dropdown-menu-end dropdown-menu-lg" style={{ minWidth: 280 }}>
                                    <div className="d-flex align-items-center gap-1">
                                      <div className="search-box flex-grow-1">
                                        <Input
                                          value={messageSearchQuery}
                                          onChange={(e) => setMessageSearchQuery(e.target.value)}
                                          type="text"
                                          className="form-control bg-light border-light"
                                          placeholder={t("Search messages...")}
                                        />
                                        <i className="ri-search-2-line search-icon" />
                                      </div>
                                      <Button
                                        size="sm"
                                        color="light"
                                        disabled={matchedMessageIds.length === 0}
                                        onClick={handlePrevMatch}
                                        title={t("Previous match")}
                                      >
                                        <i className="ri-arrow-up-s-line" />
                                      </Button>
                                      <Button
                                        size="sm"
                                        color="light"
                                        disabled={matchedMessageIds.length === 0}
                                        onClick={handleNextMatch}
                                        title={t("Next match")}
                                      >
                                        <i className="ri-arrow-down-s-line" />
                                      </Button>
                                    </div>
                                    {messageSearchQuery.trim() && (
                                      <div className="text-muted fs-11 mt-1 px-1">
                                        {matchedMessageIds.length > 0
                                          ? `${currentMatchIdx + 1} / ${matchedMessageIds.length} matches`
                                          : t("No matches found")}
                                      </div>
                                    )}
                                  </DropdownMenu>
                                </Dropdown>
                              </li>

                              <li className="list-inline-item m-0">
                                <button
                                  type="button"
                                  className="btn btn-ghost-secondary btn-icon"
                                  onClick={handleOpenUserDetails}
                                  title={t("User Details")}
                                >
                                  <FeatherIcon icon="info" className="icon-sm" />
                                </button>
                              </li>
                            </ul>
                          </Col>
                        </Row>
                      </div>

                      {/* Messages List */}
                      <div className="position-relative" id="users-chat">
                        <div className="chat-conversation p-3 p-lg-4" id="chat-conversation">
                          <PerfectScrollbar containerRef={(ref) => setMessageBox(ref)}>
                            {loadingHistory ? (
                              <div className="text-center text-muted py-5 fs-13">{t("Loading messages...")}</div>
                            ) : messages.length === 0 ? (
                              <div className="text-center text-muted py-5 fs-13">
                                {t("No messages yet. Say hello!")}
                              </div>
                            ) : (
                              <ul className="list-unstyled chat-conversation-list" id="users-conversation">
                                {messages.map((message, idx) => {
                                  const isSentByMe = message.senderId === currentUser.userID;
                                  const att = getAttachmentMeta(message.fileLink, message.messageText);
                                  const isCurrentSearchMatch =
                                    currentMatchIdx >= 0 &&
                                    matchedMessageIds[currentMatchIdx] === message.messageId;
                                  const prevDate = idx > 0 ? formatDateLabel(messages[idx - 1].dateSent) : "";
                                  const curDate = formatDateLabel(message.dateSent);
                                  const showDateDivider = curDate && curDate !== prevDate;

                                  return (
                                    <React.Fragment key={message.messageId || idx}>
                                      {showDateDivider && (
                                        <li className="text-center my-2">
                                          <span className="badge bg-light text-muted fs-11 px-2 py-1">
                                            {curDate}
                                          </span>
                                        </li>
                                      )}
                                      <li
                                        id={`chat-msg-${message.messageId}`}
                                        className={isSentByMe ? "chat-list right" : "chat-list left"}
                                      >
                                        <div className="conversation-list">
                                          {!isSentByMe && (
                                            <div className="chat-avatar">
                                              <img
                                                src={
                                                  resolveAssetUrl(message.senderPic || selectedUser.profileImage) ||
                                                  userDummyImage
                                                }
                                                onError={(e) => {
                                                  e.currentTarget.onerror = null;
                                                  e.currentTarget.src = userDummyImage;
                                                }}
                                                alt=""
                                              />
                                            </div>
                                          )}

                                          <div className="user-chat-content">
                                            <div className="ctext-wrap">
                                              <div className="ctext-wrap-content">
                                                {att ? (
                                                  <div>
                                                    {att.kind === "image" && (
                                                      <div className="mb-1">
                                                        <img
                                                          src={att.resolvedUrl}
                                                          alt={att.fileName}
                                                          className="rounded img-fluid"
                                                          style={{ maxWidth: 220, cursor: "pointer" }}
                                                          onClick={() => setPreviewImage(att)}
                                                        />
                                                      </div>
                                                    )}
                                                    {att.kind === "video" && (
                                                      <div className="mb-1">
                                                        <video
                                                          controls
                                                          style={{ maxWidth: 260, borderRadius: 8 }}
                                                        >
                                                          <source src={att.resolvedUrl} type={`video/${att.ext}`} />
                                                        </video>
                                                      </div>
                                                    )}
                                                    <div className="d-flex align-items-center gap-2">
                                                      <span className="fs-13 fw-medium">
                                                        {renderHighlightedText(
                                                          att.fileName,
                                                          messageSearchQuery,
                                                          isCurrentSearchMatch
                                                        )}
                                                      </span>
                                                      <a
                                                        href={att.resolvedUrl}
                                                        download={att.fileName}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="btn btn-sm btn-soft-primary py-0 px-2"
                                                      >
                                                        <i className="ri-download-2-line me-1" />
                                                        {t("Download")}
                                                      </a>
                                                    </div>
                                                  </div>
                                                ) : (
                                                  <p className="mb-0 ctext-content" style={{ whiteSpace: "pre-wrap" }}>
                                                    {renderHighlightedText(
                                                      message.messageText,
                                                      messageSearchQuery,
                                                      isCurrentSearchMatch
                                                    )}
                                                  </p>
                                                )}
                                              </div>

                                              <UncontrolledDropdown className="align-self-start message-box-drop">
                                                <DropdownToggle href="#" className="btn nav-btn" tag="a">
                                                  <i className="ri-more-2-fill" />
                                                </DropdownToggle>
                                                <DropdownMenu>
                                                  <DropdownItem
                                                    href="#"
                                                    onClick={(e) => {
                                                      e.preventDefault();
                                                      setReply(message);
                                                    }}
                                                  >
                                                    <i className="ri-reply-line me-2 text-muted align-bottom" />
                                                    {t("Reply")}
                                                  </DropdownItem>
                                                  <DropdownItem
                                                    href="#"
                                                    onClick={(e) => {
                                                      e.preventDefault();
                                                      handleCopyMessage(message);
                                                    }}
                                                  >
                                                    <i className="ri-file-copy-line me-2 text-muted align-bottom" />
                                                    {t("Copy")}
                                                  </DropdownItem>
                                                  {isSentByMe && (
                                                    <DropdownItem
                                                      href="#"
                                                      className="text-danger"
                                                      onClick={(e) => {
                                                        e.preventDefault();
                                                        handleDeleteMessage(message);
                                                      }}
                                                    >
                                                      <i className="ri-delete-bin-5-line me-2 align-bottom" />
                                                      {t("Delete")}
                                                    </DropdownItem>
                                                  )}
                                                </DropdownMenu>
                                              </UncontrolledDropdown>
                                            </div>

                                            <div className="conversation-name">
                                              <small className="text-muted time">
                                                {formatMsgTime(message.dateSent)}
                                              </small>{" "}
                                              {isSentByMe && (
                                                <>
                                                  <span
                                                    className={
                                                      message.isRead
                                                        ? "text-info check-message-icon"
                                                        : "text-muted check-message-icon"
                                                    }
                                                    title={message.isRead ? "Read" : "Sent"}
                                                  >
                                                    <i
                                                      className={
                                                        message.isRead
                                                          ? "ri-check-double-line align-bottom"
                                                          : "ri-check-line align-bottom"
                                                      }
                                                    />
                                                  </span>
                                                  <button
                                                    type="button"
                                                    className="btn btn-link p-0 ms-1 text-danger opacity-75 delete-message-icon"
                                                    style={{ lineHeight: 1, fontSize: "13px" }}
                                                    title={t("Delete message")}
                                                    onClick={() => handleDeleteMessage(message)}
                                                  >
                                                    <i className="ri-delete-bin-5-line align-bottom" />
                                                  </button>
                                                </>
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                      </li>
                                    </React.Fragment>
                                  );
                                })}
                              </ul>
                            )}
                          </PerfectScrollbar>
                        </div>

                        {copyBanner && (
                          <div
                            className="alert alert-warning alert-dismissible copyclipboard-alert px-4 fade show d-block"
                            role="alert"
                          >
                            {t("Message copied")}
                          </div>
                        )}

                        {emojiPicker && (
                          <div className="pickerEmoji" ref={emojiPickerRef}>
                            <Picker
                              theme={isDarkMode ? Theme.DARK : Theme.LIGHT}
                              width={320}
                              height={380}
                              lazyLoadEmojis={true}
                              onEmojiClick={onEmojiClick}
                            />
                          </div>
                        )}
                      </div>

                      {/* Chat Input Section */}
                      <div className="chat-input-section p-3 p-lg-4">
                        <form id="chatinput-form" onSubmit={handleSendMessage}>
                          <Row className="g-0 align-items-center">
                            <div className="col-auto">
                              <div className="chat-input-links me-2 d-flex align-items-center gap-1">
                                <div className="links-list-item">
                                  <button
                                    ref={emojiBtnRef}
                                    type="button"
                                    className="btn btn-link text-decoration-none emoji-btn"
                                    id="emoji-btn"
                                    onClick={() => setEmojiPicker((p) => !p)}
                                    title={t("Emoji")}
                                  >
                                    <i className="bx bx-smile align-middle" />
                                  </button>
                                </div>
                                <div className="links-list-item">
                                  <button
                                    type="button"
                                    className="btn btn-link text-decoration-none"
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={uploading}
                                    title={t("Attach File")}
                                  >
                                    <i className={uploading ? "ri-loader-4-line ri-spin align-middle" : "ri-attachment-2 align-middle"} />
                                  </button>
                                  <input
                                    ref={fileInputRef}
                                    type="file"
                                    style={{ display: "none" }}
                                    onChange={handleFileChange}
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="col">
                              <input
                                type="text"
                                value={curMessage}
                                onKeyDown={onKeyDown}
                                onChange={(e) => setCurMessage(e.target.value)}
                                className="form-control chat-input bg-light border-light"
                                id="chat-input"
                                placeholder={t("Type your message...")}
                                disabled={sending || uploading}
                              />
                            </div>

                            <div className="col-auto">
                              <div className="chat-input-links ms-2">
                                <div className="links-list-item">
                                  <Button
                                    type="submit"
                                    color="success"
                                    disabled={sending || uploading || !curMessage.trim()}
                                    className="chat-send waves-effect waves-light"
                                  >
                                    <i className="ri-send-plane-2-fill align-bottom" />
                                  </Button>
                                </div>
                              </div>
                            </div>
                          </Row>
                        </form>
                      </div>

                      {reply && (
                        <div className="replyCard show">
                          <Card className="mb-0">
                            <CardBody className="py-3">
                              <div className="replymessage-block mb-0 d-flex align-items-start">
                                <div className="flex-grow-1">
                                  <h5 className="conversation-name">{reply.senderName}</h5>
                                  <p className="mb-0">{reply.messageText}</p>
                                </div>
                                <div className="flex-shrink-0">
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-link mt-n2 me-n3 fs-18"
                                    onClick={() => setReply(null)}
                                  >
                                    <i className="bx bx-x align-middle" />
                                  </button>
                                </div>
                              </div>
                            </CardBody>
                          </Card>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Container>
      </div>

      <PersonalInfo
        show={isInfoDetails}
        onCloseClick={() => setIsInfoDetails(false)}
        currentuser={selectedUser?.userName || ""}
        cuurentiseImg={resolveAssetUrl(selectedUser?.profileImage) || userDummyImage}
        userDetail={selectedUserDetail}
        isOnline={!!selectedUser?.isOnline}
        attachments={conversationAttachments}
      />

      <Modal isOpen={!!previewImage} toggle={() => setPreviewImage(null)} centered size="lg">
        <ModalHeader toggle={() => setPreviewImage(null)}>
          {previewImage?.fileName || "Image Preview"}
        </ModalHeader>
        <ModalBody className="text-center">
          {previewImage && (
            <img
              src={previewImage.resolvedUrl}
              alt={previewImage.fileName}
              className="img-fluid rounded"
              style={{ maxHeight: "70vh" }}
            />
          )}
        </ModalBody>
      </Modal>

      <Modal
        isOpen={!!deleteTarget}
        toggle={() => !deleting && setDeleteTarget(null)}
        centered
        size="sm"
      >
        <ModalHeader toggle={() => !deleting && setDeleteTarget(null)}>
          {t("Delete Message")}
        </ModalHeader>
        <ModalBody>
          <p className="text-muted mb-2 fs-13">
            {t("Are you sure you want to delete this message?")}
          </p>
          {deleteTarget?.messageText && (
            <div className="p-2 bg-light rounded fs-12 text-truncate">
              {deleteTarget.messageText}
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button
            color="light"
            size="sm"
            disabled={deleting}
            onClick={() => setDeleteTarget(null)}
          >
            {t("Cancel")}
          </Button>
          <Button
            color="danger"
            size="sm"
            disabled={deleting}
            onClick={handleConfirmDelete}
          >
            {deleting ? t("Deleting...") : t("Delete")}
          </Button>
        </ModalFooter>
      </Modal>

      <ToastContainer autoClose={2000} />
    </React.Fragment>
  );
};

export default Chat;
