// ============================================
// API Configuration & Endpoints
// ============================================

import { readRuntimeConfig } from './runtime';

// config.js is the only source of environment-specific settings.
const runtimeConfig = readRuntimeConfig();
export const API_BASE_URL = runtimeConfig.API_BASE_URL;
export const API_TIMEOUT_MS = runtimeConfig.API_TIMEOUT_SECONDS * 1000;
export const API_LONG_TIMEOUT_MS = runtimeConfig.API_LONG_TIMEOUT_SECONDS * 1000;

// รวม Endpoint URLs ทั้งหมดไว้ที่จุดเดียว เพื่อง่ายต่อการดูแลและแก้ไขในอนาคต
export const API_ENDPOINTS = {
  AUTH: {
    ME: `${API_BASE_URL}/User/me`,
    LOGOUT: `${API_BASE_URL}/User/logout`,
    LOGIN: `${API_BASE_URL}/User/login`,
    ACTIVITY: `${API_BASE_URL}/User/activity`,
    REAUTHENTICATE: `${API_BASE_URL}/User/reauthenticate`,
  },
  REPORTS: {
    PICK_LISTS: `${API_BASE_URL}/api/reports/pick-lists`,
    PICK_LIST: pickListNo => `${API_BASE_URL}/api/reports/pick-lists/${encodeURIComponent(pickListNo)}`,
    SHIPPING_LABELS: `${API_BASE_URL}/api/reports/shipping-labels`,
    SHIPPING_LABEL_REPRINT: `${API_BASE_URL}/api/reports/shipping-labels/reprint`,
    SHIPPING_LABEL: orderId => `${API_BASE_URL}/api/reports/shipping-labels/${encodeURIComponent(orderId)}`,
    SHIPPING_LABEL_PREVIEW: `${API_BASE_URL}/api/reports/shipping-labels/preview`,
  },
  ORDERS: {
    ALL: `${API_BASE_URL}/Order`,
  },
  AMAZE: {
    LOGIN: `${API_BASE_URL}/integrations/amaze/login`,
    ORDERS: `${API_BASE_URL}/integrations/amaze/orders`,
    ENSURE_WAYBILLS: `${API_BASE_URL}/integrations/amaze/orders/ensure-waybills`,
  },
};






