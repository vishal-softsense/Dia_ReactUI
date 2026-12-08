import { createSlice } from "@reduxjs/toolkit";

export const initialState = {
  user: {},
  error: "", // for error message
  loading: false,
  isUserLogout: false,
  errorMsg: false, // for error
  subscriptionModal: {
    isOpen: false,
    status: "",
    message: "",
    companyValidity: "",
  },
  pendingAuth: null,
};

const loginSlice = createSlice({
  name: "login",
  initialState,
  reducers: {
    loginStart(state) {
      state.loading = true;
      state.error = "";
      state.errorMsg = false;
      state.subscriptionModal = {
        isOpen: false,
        status: "",
        message: "",
        companyValidity: "",
      };
      state.pendingAuth = null;
    },
    apiError(state, action) {
      state.error = action.payload && action.payload.data ? action.payload.data : (action.payload?.message || action.payload || "An error occurred during login.");
      state.loading = false;
      state.isUserLogout = false;
      state.errorMsg = true;
    },
    loginSuccess(state, action) {
      state.user = action.payload
      state.loading = false;
      state.errorMsg = false;
      state.subscriptionModal = {
        isOpen: false,
        status: "",
        message: "",
        companyValidity: "",
      };
      state.pendingAuth = null;
    },
    showSubscriptionModal(state, action) {
      state.loading = false;
      state.error = "";
      state.errorMsg = false;
      state.subscriptionModal = {
        isOpen: true,
        status: action.payload?.status || "",
        message: action.payload?.message || "",
        companyValidity: action.payload?.companyValidity || "",
      };
      state.pendingAuth = action.payload?.pendingAuth || null;
    },
    clearSubscriptionModal(state) {
      state.loading = false;
      state.subscriptionModal = {
        isOpen: false,
        status: "",
        message: "",
        companyValidity: "",
      };
      state.pendingAuth = null;
    },
    logoutUserSuccess(state, action) {
      state.isUserLogout = true
    },
    reset_login_flag(state) {
      state.error = null
      state.loading = false;
      state.errorMsg = false;
    }
  },
});

export const {
  loginStart,
  apiError,
  loginSuccess,
  showSubscriptionModal,
  clearSubscriptionModal,
  logoutUserSuccess,
  reset_login_flag
} = loginSlice.actions

export default loginSlice.reducer;