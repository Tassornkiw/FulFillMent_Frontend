export function isValidLocalDateTime(value) {
  if (!value) return true;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return false;
  const [, year, month, day, hour, minute] = match;
  const date = new Date(value);
  return date.getFullYear() === Number(year) && date.getMonth() + 1 === Number(month)
    && date.getDate() === Number(day) && date.getHours() === Number(hour)
    && date.getMinutes() === Number(minute);
}

export function parseDayFirstDateTime(text) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/.exec(text);
  if (!match) return null;
  const [, day, month, year, hour, minute] = match;
  const value = `${year}-${month}-${day}T${hour}:${minute}`;
  return isValidLocalDateTime(value) ? value : null;
}

// API Order timestamps are local wall-clock text; formatting must not shift the timezone.
export function formatLocalDateTime(value) {
  if (!value) return '-';
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}` : value;
}
