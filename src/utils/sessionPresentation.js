export function formatSessionDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'ระยะเวลาที่กำหนด';
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes === 0) return `${Math.ceil(seconds)} วินาที`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return [hours ? `${hours} ชั่วโมง` : '', minutes ? `${minutes} นาที` : '']
    .filter(Boolean).join(' ');
}
