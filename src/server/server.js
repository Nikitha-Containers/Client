import { apiUrl, imageUrl } from "./endpoints";
import axios from "axios";
import { endSession } from "../home/pages/login/authSession";

const server = axios.create({ imageURL: imageUrl, baseURL: apiUrl });
const origins = new Set(
  [apiUrl, imageUrl].map((url) => new URL(url, location.origin).origin),
);
server.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("token");
  const url = new URL(server.getUri(config), location.origin);
  if (!origins.has(url.origin)) throw new Error("Unexpected service origin");
  if (token && !["/user/login", "/user/verify-otp"].includes(config.url)) {
    config.headers.Authorization = "Bearer " + token;
  }
  return config;
});
server.interceptors.response.use(
  (res) => res,
  (error) => {
    const token = sessionStorage.getItem("token");
    if (
      error.response?.status === 401 &&
      token &&
      error.config?.headers?.Authorization === "Bearer " + token
    )
      endSession();
    return Promise.reject(error);
  },
);
export default server;
