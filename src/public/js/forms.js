document.querySelector('[data-error-summary]')?.focus();
document.querySelectorAll('[data-save-form]').forEach((form) => {
  form.addEventListener('submit', () => {
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = 'Đang lưu…';
  });
});

const scanForm = document.querySelector('[data-borrow-scan]');
scanForm?.elements.readerCode.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing) return;
  event.preventDefault();
  const { copyCode } = scanForm.elements;
  copyCode.value = '';
  copyCode.focus();
});

const batchForm = document.querySelector('[data-batch-scan]');
batchForm?.elements.readerCode.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing) return;
  event.preventDefault();
  batchForm.elements.copyCodes.focus();
});

// A page restored from the browser's back/forward cache must remain usable.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) window.location.reload();
});
