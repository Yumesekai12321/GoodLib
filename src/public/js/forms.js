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

if (batchForm) {
  const input = batchForm.elements.copyCodes;
  const output = batchForm.querySelector('[data-batch-count]');
  function updateBatchCount() {
    const count = input.value.trim().split(/\s+/u).filter(Boolean).length;
    const message = count + ' mã đã nhập';
    if (output.value !== message) output.value = message;
  }
  input.addEventListener('input', updateBatchCount);
  updateBatchCount();
}

// A page restored from the browser's back/forward cache must remain usable.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) window.location.reload();
});

const userForm = document.querySelector('[data-user-form]');
if (userForm) {
  const roleSelect = userForm.elements.role;
  const modeSelect = userForm.elements.reader_mode;
  const readerSections = userForm.querySelectorAll('[data-user-reader-fields]');
  const existingFields = userForm.querySelectorAll('[data-reader-existing]');
  const newFields = userForm.querySelectorAll('[data-reader-new]');

  function setContainerHidden(nodes, hidden) {
    nodes.forEach((node) => {
      node.hidden = hidden;
      node.querySelectorAll('input, select, textarea, button').forEach((control) => {
        control.disabled = hidden;
      });
    });
  }

  function syncUserReaderFields() {
    const isReader = roleSelect?.value === 'READER';
    const isNewMode = modeSelect?.value === 'new';
    setContainerHidden(readerSections, !isReader);
    setContainerHidden(existingFields, !isReader || isNewMode);
    setContainerHidden(newFields, !isReader || !isNewMode);
  }

  roleSelect?.addEventListener('change', syncUserReaderFields);
  modeSelect?.addEventListener('change', syncUserReaderFields);
  syncUserReaderFields();
}
