(() => {
  const menu = document.getElementById('planner-admin-menu');
  const logout = document.getElementById('topbar-account-logout');
  const tokenKey = 'itbmo_session_token';
  let checkedToken;
  let requestVersion = 0;

  function syncLanguage() {
    const requested = new URLSearchParams(location.search).get('lang');
    const es = (document.documentElement.lang || requested || 'en').startsWith('es');
    const label = document.getElementById('planner-admin-label');
    const accounting = document.getElementById('planner-accounting-link');
    const collaborators = document.getElementById('planner-creators-link');
    label.textContent = es ? 'Administración' : 'Administration';
    accounting.textContent = 'Contabilidad';
    accounting.lang = 'es';
    collaborators.textContent = es ? 'Colaboradores' : 'Creators';
    collaborators.href = '/creator-portal.html?lang=' + (es ? 'es' : 'en');
  }

  async function update(force = false) {
    let token;
    try {
      if (!sessionStorage.getItem('itbmo_guest_session_token')) token = localStorage.getItem(tokenKey);
    } catch {}
    if (!force && token === checkedToken) return;
    checkedToken = token;
    const version = ++requestVersion;
    if (!force || !token) {
      menu.open = false;
      menu.hidden = true;
    }
    if (!token) return;
    try {
      const response = await fetch('/api/accounting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ action: 'access' })
      });
      const allowed = response.ok && (await response.json()).ok;
      if (version === requestVersion) menu.hidden = !allowed;
    } catch {
      if (version === requestVersion) menu.hidden = true;
    }
  }

  syncLanguage();
  new MutationObserver(syncLanguage).observe(document.documentElement, { attributeFilter: ['lang'] });
  new MutationObserver(() => { void update(); }).observe(logout, { attributeFilter: ['hidden', 'style'] });
  window.addEventListener('storage', event => { if (event.key === tokenKey || event.key === null) void update(); });
  window.addEventListener('pageshow', event => { if (event.persisted) void update(true); });
  window.addEventListener('focus', () => { void update(true); });
  document.addEventListener('click', event => { if (!menu.contains(event.target)) menu.open = false; });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      event.preventDefault();
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
  menu.querySelector('nav').addEventListener('click', () => { menu.open = false; });
  void update();
})();
