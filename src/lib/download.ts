type Format = 'json' | 'txt' | 'md' | 'csv';
const mime = { json: 'application/json', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv' };

export function downloadText(prefix: string, format: Format, body: string) {
    const blob = new Blob([format === 'csv' ? '\uFEFF' : '', body], { type: mime[format] + ';charset=utf-8' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    try {
        link.href = url;
        link.download = prefix + '-' + new Date().toISOString().slice(0, 10) + '.' + format;
        document.body.append(link);
        link.click();
    } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}
