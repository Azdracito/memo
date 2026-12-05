/* Thème clair / sombre / système. Chargé de façon bloquante dans <head> pour éviter un flash de la mauvaise couleur. */
window.memoTheme = (t) => {
  const forced = t === 'light' || t === 'dark';
  document.documentElement.style.colorScheme = forced ? t : '';
  const C = { light: '#ffffff', dark: '#28292c' };
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.content = forced ? C[t] : m.media.includes('dark') ? C.dark : C.light;
  });
};
try { window.memoTheme(JSON.parse(localStorage.getItem('memo.prefs') || '{}').theme); } catch {}
