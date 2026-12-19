import apiOrigin from "./apiOrigin";
import axios from "axios";

const server = axios.create({
  imageURL: "http://localhost:8001",
  baseURL: "http://localhost:8001",
});

server.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default server;
