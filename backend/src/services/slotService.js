const AppError = require('../utils/AppError');

function formatDate(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function localDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function localTimeString(date = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(date);
}

function weekdayFor(dateString) {
  return new Date(`${dateString}T00:00:00.000Z`).getUTCDay();
}

function validateDate(dateString) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) throw new AppError('Date must use YYYY-MM-DD format', 400);
  const date = new Date(`${dateString}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || formatDate(date) !== dateString) throw new AppError('Invalid date', 400);
  if (dateString < localDateString()) throw new AppError('Cannot book a past date', 400);
  return date;
}

function buildSlots(timings, dateString, bookedTimes = [], now = new Date()) {
  const date = validateDate(dateString);
  const weekday = weekdayFor(dateString);
  const days = timings.days || [];
  const offDays = timings.offDays || [];
  if (offDays.includes(weekday) || !days.includes(weekday)) return [];

  const start = timings.start;
  const end = timings.end;
  const interval = Number(timings.slotMinutes);
  if (!/^\d{2}:\d{2}$/.test(start || '') || !/^\d{2}:\d{2}$/.test(end || '') || !Number.isInteger(interval) || interval < 5) {
    throw new AppError('Doctor schedule is not configured correctly', 500);
  }
  const [startHour, startMinute] = start.split(':').map(Number);
  const [endHour, endMinute] = end.split(':').map(Number);
  let cursor = startHour * 60 + startMinute;
  const finish = endHour * 60 + endMinute;
  const blocked = new Set([...(timings.breaks || []), ...bookedTimes].map((time) => String(time).slice(0, 5)));
  const today = localDateString(now);
  const currentTime = localTimeString(now);
  const slots = [];
  while (cursor + interval <= finish) {
    const time = `${String(Math.floor(cursor / 60)).padStart(2, '0')}:${String(cursor % 60).padStart(2, '0')}`;
    if (!blocked.has(time) && (dateString !== today || time > currentTime)) slots.push(time);
    cursor += interval;
  }
  return slots;
}

module.exports = { buildSlots, validateDate, localDateString };
