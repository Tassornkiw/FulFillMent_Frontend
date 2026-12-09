import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { readRuntimeConfig } from './config/runtime'

const root = createRoot(document.getElementById('root'))

async function startApp() {
  try {
    const config = readRuntimeConfig()
    // Validate before importing modules that construct API endpoints.
    const [{ default: App }, { logger, registerGlobalErrorLogging }, { default: ErrorBoundary }] = await Promise.all([
      import('./App.jsx'),
      import('./utils/logger'),
      import('./components/ErrorBoundary'),
    ])
    registerGlobalErrorLogging()
    logger.info('app.started', { mode: import.meta.env.MODE, environment: config.APP_ENV })
    root.render(<StrictMode><ErrorBoundary scope="app"><App /></ErrorBoundary></StrictMode>)
  } catch (error) {
    root.render(
      <main className="startup-error" role="alert">
        <h1>ไม่สามารถเปิดระบบได้</h1>
        <p>{error.message}</p>
        <p>กรุณาติดต่อผู้ดูแลระบบเพื่อแก้ไขการตั้งค่า แล้วโหลดหน้าใหม่</p>
      </main>,
    )
  }
}

void startApp()
