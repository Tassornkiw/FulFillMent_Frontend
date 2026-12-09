import { useRef } from 'react';

import { formatLocalDateTime, isValidLocalDateTime, parseDayFirstDateTime } from '../utils/localDateTime';
import './DayFirstDateTimeInput.css';

export default function DayFirstDateTimeInput({ label, value, onChange }) {
  const picker = useRef(null);
  const valid = Boolean(value && isValidLocalDateTime(value));
  const display = valid ? formatLocalDateTime(value) : value;
  return <div className="dayfirst-datetime-field">
    <label>{label}
      <span className="dayfirst-datetime-controls">
        <input type="text" placeholder="dd/mm/yyyy HH:mm" maxLength={16} value={display} aria-invalid={Boolean(value && !valid)} onChange={event => {
          const text = event.target.value;
          onChange(parseDayFirstDateTime(text) || text);
        }} />
      </span>
    </label>
    <button className="dayfirst-datetime-button" type="button" aria-label={`${label} เลือกวันที่และเวลา`} onClick={() => picker.current?.showPicker?.()}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 11h18" /></svg>
    </button>
    <input className="dayfirst-datetime-picker" ref={picker} type="datetime-local" step="60" tabIndex={-1} aria-label={`${label} ปฏิทิน`} value={valid ? value : ''} onChange={event => onChange(event.target.value)} />
  </div>;
}
