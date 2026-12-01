/**
 * files.js — Browser file helpers (download + upload) in one place.
 *
 * Every export/import action in the app (PGN, profile JSON, content JSON,
 * model JSON) goes through these two functions so blob-URL cleanup and
 * FileReader error handling are implemented once.
 */

export function downloadFile(filename, content, mime = 'application/json') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Could not read ${file?.name || 'that file'}.`));
    reader.readAsText(file);
  });
}

export function datedFilename(prefix, extension) {
  return `${prefix}-${new Date().toISOString().slice(0, 10)}.${extension}`;
}
