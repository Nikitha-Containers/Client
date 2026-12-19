import apiOrigin from "./apiOrigin";
import axios from "axios";

const server = axios.create({
  imageURL: apiOrigin,
  baseURL: apiOrigin,
});

server.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default server;
