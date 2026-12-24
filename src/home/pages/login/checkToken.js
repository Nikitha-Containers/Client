import { jwtDecode } from "jwt-decode";
export function isTokenExpired(token) {
  try {
    const { exp } = jwtDecode(token);
    return !Number.isFinite(exp) || exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}
