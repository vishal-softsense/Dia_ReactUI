import React, { useEffect } from "react";
import { Navigate, Route } from "react-router-dom";
import { getLoggedinUser, setAuthorization } from "../helpers/api_helper";
import { useDispatch } from "react-redux";

import { useProfile } from "../Components/Hooks/UserHooks";

import { logoutUser } from "../slices/auth/login/thunk";

const AuthProtected = (props) =>{
  const dispatch = useDispatch();
  const { userProfile, loading, token } = useProfile();
  const hasValidSession = Boolean(getLoggedinUser());
  
  useEffect(() => {
    if (userProfile && !loading && token && hasValidSession) {
      setAuthorization(token);
    } else if (!hasValidSession || (!userProfile && loading && !token)) {
      dispatch(logoutUser());
    }
  }, [token, userProfile, loading, hasValidSession, dispatch]);

  /*
    Navigate is un-auth access protected routes via url
    */

  if (!hasValidSession || (!userProfile && loading && !token)) {
    return (
      <Navigate to={{ pathname: "/", state: { from: props.location } }} />
    );
  }

  return <>{props.children}</>;
};

const AccessRoute = ({ component: Component, ...rest }) => {
  return (
    <Route
      {...rest}
      render={props => {
        return (<> <Component {...props} /> </>);
      }}
    />
  );
};

export { AuthProtected, AccessRoute };