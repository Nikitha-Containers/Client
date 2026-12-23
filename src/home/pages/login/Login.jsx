import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Button, IconButton, TextField } from "@mui/material";
import Visibility from "@mui/icons-material/VisibilityOutlined";
import VisibilityOff from "@mui/icons-material/VisibilityOffOutlined";
import Brand from "../../components/Brand";
import server from "../../../server/server";
import "../../pages/pagestyle.scss";
import GoogleAuth from "./GoogleAuth";
import { setSession } from "./authSession";

function Login() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const [getLoginVal, setLoginVal] = useState({
    empID: "",
    password: "",
  });

  const [getLoginDetails, setLoginDetails] = useState("");
  const [getAuthPage, setAuthPage] = useState(false);
  // Custom function start here

  const handleLogin = async (e) => {
    e.preventDefault();

    if (!getLoginVal.empID || !getLoginVal.password) {
      setLoginDetails("Please fill all fields");
      return;
    }

    try {
      setLoading(true);

      const res = await server.post("/user/login", {
        empID: getLoginVal?.empID,
        password: getLoginVal?.password,
      });

      // OTP Required For Admin
      if (res?.data?.success && res.data.requiredOTP) {
        sessionStorage.setItem("adminID", res.data.adminID);
        sessionStorage.setItem("otpChallenge", res.data.challenge || "");
        setAuthPage(true);
        return;
      }

      // Normal Login
      if (res.data.success && !res.data.requiredOTP) {
        setSession(res?.data);
        navigate("/");
      }
    } catch (error) {
      setLoginDetails(error.response?.data?.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const [visible, setVisible] = useState(false);

  return (
    <div className="nk-signin">
      <section className="nk-panel">
        <div className="nk-art" aria-hidden="true">
          <div className="nk-tins">
            <i />
            <i />
            <i />
          </div>
          <div>DESIGN　 /　 PLANNING　 /　 PRODUCTION</div>
        </div>
        <div className="nk-auth">
          <Brand />
          {getAuthPage ? (
            <GoogleAuth />
          ) : (
            <form onSubmit={handleLogin}>
              <h1>Sign in</h1>
              <p>Use your employee ID to access your workspace.</p>
              {getLoginDetails && (
                <Alert severity="error">{getLoginDetails}</Alert>
              )}
              <TextField
                label="Employee ID"
                autoComplete="username"
                fullWidth
                value={getLoginVal.empID}
                onChange={(e) =>
                  setLoginVal({ ...getLoginVal, empID: e.target.value })
                }
              />
              <TextField
                label="Password"
                type={visible ? "text" : "password"}
                autoComplete="current-password"
                fullWidth
                value={getLoginVal.password}
                onChange={(e) =>
                  setLoginVal({ ...getLoginVal, password: e.target.value })
                }
                InputProps={{
                  endAdornment: (
                    <IconButton
                      aria-label={visible ? "Hide password" : "Show password"}
                      onClick={() => setVisible(!visible)}
                      edge="end"
                    >
                      {visible ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  ),
                }}
              />
              <Button
                type="submit"
                variant="contained"
                disabled={loading}
                fullWidth
                sx={{ py: 1.5 }}
              >
                {loading ? "Signing in…" : "Sign in"}
              </Button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}

export default Login;
