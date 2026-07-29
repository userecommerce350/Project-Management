import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_BASEURL || 'https://project-management-theta-amber.vercel.app',
});

export default api;
