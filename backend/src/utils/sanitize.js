import { Types } from 'mongoose';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function stripUnsafeMongoKeys(input) {
  if (Array.isArray(input)) {
    return input.map((item) => stripUnsafeMongoKeys(item));
  }

  if (input !== null && typeof input === 'object' && !(input instanceof Date)) {
    const cleanObj = {};
    for (const [key, value] of Object.entries(input)) {
      if (FORBIDDEN_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
        continue;
      }
      cleanObj[key] = stripUnsafeMongoKeys(value);
    }
    return cleanObj;
  }

  return input;
}

export function sanitizePlainText(value, maxLength, allowNewlines = false) {
  if (typeof value !== 'string') {
    return '';
  }

  const cleaned = allowNewlines
    ? value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    : value.replace(/[\x00-\x1F\x7F]/g, '');

  return cleaned.trim().slice(0, maxLength);
}

export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isValidObjectId(id) {
  if (typeof id !== 'string') {
    return false;
  }
  const trimmed = id.trim();
  if (!Types.ObjectId.isValid(trimmed)) {
    return false;
  }
  return new Types.ObjectId(trimmed).toHexString() === trimmed.toLowerCase();
}
