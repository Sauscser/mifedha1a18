export const downloadPdf = (fileUrl: string, fileName: string) => {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    throw new Error('Browser downloads are not available in this environment.');
  }

  const link = document.createElement('a');
  link.href = fileUrl;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(fileUrl), 60_000);
};

export const discardPdfDownload = (fileUrl: string) => {
  if (typeof URL !== 'undefined') URL.revokeObjectURL(fileUrl);
};
