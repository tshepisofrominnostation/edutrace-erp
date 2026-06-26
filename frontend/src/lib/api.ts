// ============================================================
// API Client — Axios instance configured for EduTrace backend
// ============================================================
// All API calls go through this single axios instance.
// It automatically attaches the JWT from localStorage and
// redirects to /login if the server returns 401.
// ============================================================

import axios from 'axios';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

// ─── Request interceptor ──────────────────────────────────────
// Runs before every API call — adds the auth token if it exists.
api.interceptors.request.use((config) => {
  const token = typeof window !== 'undefined'
    ? localStorage.getItem('edutrace_token')
    : null;

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ─── Response interceptor ─────────────────────────────────────
// Runs after every response — handles 401 globally so we don't
// need to check for auth errors in every component.
api.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.status === 401 && typeof window !== 'undefined') {
      localStorage.removeItem('edutrace_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);
