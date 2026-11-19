export const normalizeSearch = (value) => value.normalize('NFC').toLocaleLowerCase('vi-VN');
export const normalizeIsbn = (value) =>
  value.replace(/[\s\p{Dash_Punctuation}]+/gu, '').toUpperCase();
