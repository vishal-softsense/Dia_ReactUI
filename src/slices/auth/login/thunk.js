//Include Both Helper File with needed methods
import { getFirebaseBackend } from "../../../helpers/firebase_helper";
import {
  postFakeLogin,
  postJwtLogin,
  postApiLogin,
  postSocialLogin,
} from "../../../helpers/fakebackend_helper";

import {
  loginStart,
  loginSuccess,
  showSubscriptionModal,
  clearSubscriptionModal,
  logoutUserSuccess,
  apiError,
  reset_login_flag
} from './reducer';
import { clearCachedReportCompany } from "../../../helpers/reportCompanyDefaults";
import { clearCachedCaratFormat, setCachedCaratFormats } from "../../../helpers/caratFormatDefaults";
import { clearCachedItemNameFormat, setCachedItemNameFormat } from "../../../helpers/itemNameFormatDefaults";

const persistAndCompleteLogin = (rawData, credentials, rememberMe, dispatch, history) => {
  clearCachedReportCompany({ dispatchEvent: false });
  clearCachedItemNameFormat({ dispatchEvent: false });
  const loginUserObj = rawData.user || rawData.User || {};
  const loginItemNameFormat = loginUserObj.itemNameFormat ?? loginUserObj.ItemNameFormat;
  if (loginItemNameFormat !== undefined && loginItemNameFormat !== null) {
    setCachedItemNameFormat(loginItemNameFormat, { dispatchEvent: false });
  }
  const loginDefaultFormat = loginUserObj.caratFormatNew || loginUserObj.CaratFormatNew;
  const loginSolitaireFormat =
    loginUserObj.solitaireCaratFormat || loginUserObj.SolitaireCaratFormat || loginDefaultFormat;
  const loginParcelFormat =
    loginUserObj.parcelCaratFormat || loginUserObj.ParcelCaratFormat || loginDefaultFormat;
  clearCachedCaratFormat({ dispatchEvent: false });
  if (loginDefaultFormat || loginSolitaireFormat || loginParcelFormat) {
    setCachedCaratFormats(
      {
        defaultFormat: loginDefaultFormat || loginParcelFormat || loginSolitaireFormat,
        solitaire: loginSolitaireFormat,
        parcel: loginParcelFormat,
      },
      { dispatchEvent: false }
    );
  }
  const normalizedData = {
    ...rawData,
    token: rawData.token || rawData.Token,
    user: loginUserObj,
  };
  if (rememberMe) {
    localStorage.setItem("authUser", JSON.stringify(normalizedData));
    localStorage.setItem("rememberedUser", JSON.stringify({
      companyid: credentials.companyid,
      username: credentials.username
    }));
  } else {
    sessionStorage.setItem("authUser", JSON.stringify(normalizedData));
    localStorage.setItem("authUser", JSON.stringify(normalizedData));
    localStorage.removeItem("rememberedUser");
  }
  dispatch(loginSuccess(normalizedData));
  history('/welcome');
};

export const loginUser = (user, history, rememberMe) => async (dispatch) => {
  try {
    dispatch(loginStart());
    let response = postApiLogin({
      CompanyId: user.companyid,
      Username: user.username,
      Password: user.password
    });

    var data = await response;

    if (data) {
      const subscriptionStatus = String(
        data.subscriptionStatus || data.SubscriptionStatus || ""
      ).toLowerCase();
      const isExpired =
        Boolean(data.isSubscriptionExpired ?? data.IsSubscriptionExpired) ||
        subscriptionStatus === "expired" ||
        data.success === false ||
        data.Success === false;
      const showWarning =
        Boolean(data.showSubscriptionWarning ?? data.ShowSubscriptionWarning) ||
        subscriptionStatus === "expiring";
      const subscriptionMessage =
        data.subscriptionMessage ||
        data.SubscriptionMessage ||
        data.message ||
        data.Message ||
        "";
      const companyValidity = data.companyValidity || data.CompanyValidity || "";

      if (isExpired) {
        dispatch(
          showSubscriptionModal({
            status: "expired",
            message:
              subscriptionMessage ||
              "Your validity is expired.Please Contact developer team to renew your subscription.",
            companyValidity,
            pendingAuth: null,
          })
        );
        return;
      }

      if (showWarning) {
        dispatch(
          showSubscriptionModal({
            status: "expiring",
            message:
              subscriptionMessage ||
              `Your validity will expired on : ${companyValidity}. Please Contact developer team to renew your subscription.`,
            companyValidity,
            pendingAuth: {
              rawData: data,
              credentials: {
                companyid: user.companyid,
                username: user.username,
              },
              rememberMe: Boolean(rememberMe),
            },
          })
        );
        return;
      }

      persistAndCompleteLogin(data, user, rememberMe, dispatch, history);
    }
  } catch (error) {
    dispatch(apiError(error));
  }
};

export const confirmSubscriptionPopup = (history) => (dispatch, getState) => {
  const { subscriptionModal, pendingAuth } = getState().Login || {};
  const isExpiring = subscriptionModal?.status === "expiring";
  dispatch(clearSubscriptionModal());
  if (isExpiring && pendingAuth?.rawData) {
    persistAndCompleteLogin(
      pendingAuth.rawData,
      pendingAuth.credentials || {},
      Boolean(pendingAuth.rememberMe),
      dispatch,
      history
    );
  }
};

export const dismissSubscriptionPopup = () => (dispatch) => {
  dispatch(clearSubscriptionModal());
};

export const logoutUser = () => async (dispatch) => {
  try {
    sessionStorage.removeItem("authUser");
    localStorage.removeItem("authUser");
    sessionStorage.removeItem("sidebar_menu_data");
    localStorage.removeItem("sidebar_menu_data");
    clearCachedReportCompany({ dispatchEvent: false });
    clearCachedCaratFormat({ dispatchEvent: false });
    let fireBaseBackend = getFirebaseBackend();
    if (process.env.REACT_APP_DEFAULTAUTH === "firebase") {
      const response = fireBaseBackend.logout;
      dispatch(logoutUserSuccess(response));
    } else {
      dispatch(logoutUserSuccess(true));
    }

  } catch (error) {
    dispatch(apiError(error));
  }
};

export const socialLogin = (type, history) => async (dispatch) => {
  try {
    let response;

    if (process.env.REACT_APP_DEFAULTAUTH === "firebase") {
      const fireBaseBackend = getFirebaseBackend();
      response = fireBaseBackend.socialLoginUser(type);
    }
    //  else {
      //   response = postSocialLogin(data);
      // }
      
      const socialdata = await response;
    if (socialdata) {
      sessionStorage.setItem("authUser", JSON.stringify(response));
      localStorage.setItem("authUser", JSON.stringify(response));
      dispatch(loginSuccess(response));
      history('/welcome')
    }

  } catch (error) {
    dispatch(apiError(error));
  }
};

export const resetLoginFlag = () => async (dispatch) => {
  try {
    const response = dispatch(reset_login_flag());
    return response;
  } catch (error) {
    dispatch(apiError(error));
  }
};
