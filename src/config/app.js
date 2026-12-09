// ============================================
// Application / System Configuration
// ============================================

import { readRuntimeConfig } from './runtime';

const runtimeConfig = readRuntimeConfig();

export const APP_CONFIG = {
  NAME: runtimeConfig.APP_NAME,
  ENVIRONMENT: runtimeConfig.APP_ENV,
  LOG_LEVEL: runtimeConfig.LOG_LEVEL,
  SHORT_NAME: 'FM',
  SUBTITLE: 'จัดการออเดอร์ · พิมพ์เอกสาร · จัดส่งพัสดุ',
  VERSION: '1.0.0',
  ORDERS: {
    PAGINATION: {
      DEFAULT_PAGE_SIZE: 10,
      PAGE_SIZE_OPTIONS: [10, 20, 50],
    },
  },
};
