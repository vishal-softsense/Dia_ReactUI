import axios from "axios";
import { api } from "../config";

// default
axios.defaults.baseURL = api.API_URL;
// content type
axios.defaults.headers.post["Content-Type"] = "application/json";

const clearAuthSession = () => {
  sessionStorage.removeItem("authUser");
  localStorage.removeItem("authUser");
  sessionStorage.removeItem("sidebar_menu_data");
  localStorage.removeItem("sidebar_menu_data");
  delete axios.defaults.headers.common["Authorization"];
};

const isJwtExpired = (token) => {
  if (!token || typeof token !== "string") return true;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const base64Url = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const pad = base64Url.length % 4;
    const base64 = pad ? base64Url + "=".repeat(4 - pad) : base64Url;
    const payload = JSON.parse(atob(base64));
    return typeof payload?.exp === "number" && payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
};

const getLoggedinUser = () => {
  try {
    const raw = sessionStorage.getItem("authUser") || localStorage.getItem("authUser");
    if (!raw) return null;
    const user = JSON.parse(raw);
    const token = user?.token || user?.accessToken || user?.data?.accessToken || null;
    if (!user || !token || isJwtExpired(token)) {
      clearAuthSession();
      return null;
    }
    return user;
  } catch {
    clearAuthSession();
    return null;
  }
};

// content type
// Dynamically inject token before every request to prevent stale token issues
axios.interceptors.request.use(function (config) {
  const user = getLoggedinUser();
  if (user && user.token) {
    config.headers.Authorization = `Bearer ${user.token}`;
  }
  return config;
}, function (error) {
  return Promise.reject(error);
});

// intercepting to capture errors
axios.interceptors.response.use(
  function (response) {
    return response.data ? response.data : response;
  },
  function (error) {
    // Any status codes that falls outside the range of 2xx cause this function to trigger
    let message;
    const status = error.response?.status || error.status;
    switch (status) {
      case 500:
        message = "Internal Server Error";
        if (typeof error.response?.data === "string" && error.response.data.trim()) {
          message = error.response.data;
        } else {
          message = error.response?.data?.Data || error.response?.data?.data || error.response?.data?.message || error.response?.data?.Message || "Internal Server Error";
        }
        break;
      case 401: {
        const reqUrl = String(error.config?.url || "").toLowerCase();
        const isLoginRequest = reqUrl.includes("/api/login");
        message = error.response?.data?.message || error.response?.data?.Message || "Invalid credentials";
        if (!isLoginRequest) {
          clearAuthSession();
          message = "Session expired. Please login again.";
          if (
            typeof window !== "undefined" &&
            window.location.pathname !== "/" &&
            window.location.pathname !== "/login"
          ) {
            window.location.replace("/");
          }
        }
        break;
      }
      case 404:
        message = "Sorry! the data you are looking for could not be found";
        break;
      default:
        if (error.response?.data?.errors) {
          const valErrors = error.response.data.errors;
          message = Object.keys(valErrors)
            .map(key => `${key}: ${valErrors[key].join(", ")}`)
            .join(" | ");
        } else {
          message = error.response?.data?.message || error.response?.data?.Message || error.message || error;
        }
    }
    return Promise.reject(message);
  }
);
/**
 * Sets the default authorization
 * @param {*} token
 */
const setAuthorization = (token) => {
  axios.defaults.headers.common["Authorization"] = "Bearer " + token;
};

class APIClient {
  /**
   * Fetches data from given url
   */

  //  get = (url, params) => {
  //   return axios.get(url, params);
  // };
  get = (url, params) => {
    let response;

    let paramKeys = [];

    if (params) {
      Object.keys(params).map(key => {
        paramKeys.push(key + '=' + params[key]);
        return paramKeys;
      });

      const queryString = paramKeys && paramKeys.length ? paramKeys.join('&') : "";
      response = axios.get(`${url}?${queryString}`, params);
    } else {
      response = axios.get(`${url}`, params);
    }

    return response;
  };
  /**
   * post given data to url
   */
  create = (url, data, config) => {
    return axios.post(url, data, config);
  };
  /**
   * Updates data
   */
  update = (url, data) => {
    return axios.patch(url, data);
  };

  put = (url, data) => {
    return axios.put(url, data);
  };
  /**
   * Delete
   */
  delete = (url, config) => {
    return axios.delete(url, { ...config });
  };
}
export { APIClient, setAuthorization, getLoggedinUser, clearAuthSession };