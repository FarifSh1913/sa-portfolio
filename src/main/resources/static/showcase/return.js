(() => {
    // Navigation state only; catalog records are never cached here.
    const script = document.currentScript;
    const context = new URL(script.src).pathname.replace(/\/showcase\/return\.js$/, '');
    const home = context + '/';
    try {
        const saved = JSON.parse(sessionStorage.getItem('integra.catalog.last:' + home) || 'null');
        if (!saved || typeof saved.url !== 'string') return;
        const url = new URL(saved.url, location.origin);
        const localPath = url.pathname.slice(context.length);
        if (url.origin !== location.origin || !url.pathname.startsWith(home)
                || !(localPath === '/' || /^\/industries\/\d+$/.test(localPath))) return;
        for (const a of document.querySelectorAll('a[href]')) {
            if (a.origin === location.origin && a.pathname === home && !a.search) {
                a.href = url.pathname + url.search;
            }
        }
    } catch (_) { /* Storage may be disabled: the root link remains usable. */ }
})();
