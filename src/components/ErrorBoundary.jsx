import { Component } from 'react';
import { logger } from '../utils/logger';
import './ErrorBoundary.css';

export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    logger.error('app.render_failed', error, { scope: this.props.scope, componentStack: info.componentStack });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <section className="render-error" role="alert">
      <h2>ไม่สามารถแสดงหน้านี้ได้</h2>
      <p>เกิดข้อผิดพลาดระหว่างแสดงผล กรุณาโหลดหน้าใหม่ หากยังพบปัญหา โปรดติดต่อผู้ดูแลระบบ</p>
      <p>การโหลดหน้าใหม่จะล้างข้อมูลที่ยังไม่ได้บันทึกในหน้านี้</p>
      <button type="button" onClick={() => window.location.reload()}>โหลดหน้าใหม่</button>
    </section>;
  }
}
