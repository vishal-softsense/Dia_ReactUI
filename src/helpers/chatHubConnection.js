import * as signalR from "@microsoft/signalr";
import { api } from "../config";
import { getLoggedinUser } from "./api_helper";

let connection = null;
let startPromise = null;
const eventHandlers = {
  ReceiveMessage: new Set(),
  MessagesRead: new Set(),
  MessageDeleted: new Set(),
  UnreadCountUpdated: new Set(),
  UserPresenceChanged: new Set(),
  ConnectionStateChanged: new Set()
};

const emitLocal = (eventName, payload) => {
  const listeners = eventHandlers[eventName];
  if (!listeners) return;
  listeners.forEach((cb) => {
    try {
      cb(payload);
    } catch (err) {
      console.error(`[ChatHub] Listener error on ${eventName}:`, err);
    }
  });
};

const getToken = () => {
  const user = getLoggedinUser();
  return user?.token || user?.accessToken || user?.data?.accessToken || "";
};

const createConnection = () => {
  const baseUrl = (api.API_URL || "").replace(/\/$/, "");
  const hubUrl = `${baseUrl}/chatHub`;

  const conn = new signalR.HubConnectionBuilder()
    .withUrl(hubUrl, {
      accessTokenFactory: () => getToken()
    })
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .configureLogging(signalR.LogLevel.Warning)
    .build();

  conn.on("ReceiveMessage", (msg) => emitLocal("ReceiveMessage", msg));
  conn.on("MessagesRead", (payload) => emitLocal("MessagesRead", payload));
  conn.on("MessageDeleted", (payload) => emitLocal("MessageDeleted", payload));
  conn.on("UnreadCountUpdated", (count) => emitLocal("UnreadCountUpdated", count));
  conn.on("UserPresenceChanged", (payload) => emitLocal("UserPresenceChanged", payload));

  conn.onreconnecting(() => emitLocal("ConnectionStateChanged", "reconnecting"));
  conn.onreconnected(() => emitLocal("ConnectionStateChanged", "connected"));
  conn.onclose(() => emitLocal("ConnectionStateChanged", "disconnected"));

  return conn;
};

export const ensureChatHubConnected = async () => {
  const token = getToken();
  if (!token) return null;

  if (!connection) {
    connection = createConnection();
  }

  if (connection.state === signalR.HubConnectionState.Connected) {
    return connection;
  }

  if (startPromise) {
    return startPromise;
  }

  startPromise = (async () => {
    try {
      if (connection.state === signalR.HubConnectionState.Disconnected) {
        await connection.start();
        emitLocal("ConnectionStateChanged", "connected");
      }
      return connection;
    } catch (err) {
      console.warn("[ChatHub] Connection failed:", err?.message || err);
      emitLocal("ConnectionStateChanged", "disconnected");
      return null;
    } finally {
      startPromise = null;
    }
  })();

  return startPromise;
};

export const subscribeChatHub = (eventName, handler) => {
  const set = eventHandlers[eventName];
  if (!set || typeof handler !== "function") return () => {};
  set.add(handler);
  return () => {
    set.delete(handler);
  };
};

export const stopChatHub = async () => {
  if (!connection) return;
  try {
    await connection.stop();
  } catch (err) {
    console.warn("[ChatHub] Stop error:", err);
  } finally {
    connection = null;
    startPromise = null;
    emitLocal("ConnectionStateChanged", "disconnected");
  }
};
