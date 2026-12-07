import assert from 'node:assert/strict';

export function formFields(html, ...names) {
  return Object.fromEntries(
    names.map((name) => {
      const value = html.match(new RegExp(`name="${name}" value="([^"]+)"`))?.[1];
      assert.ok(value, `Expected hidden form field ${name}`);
      return [name, value];
    }),
  );
}
