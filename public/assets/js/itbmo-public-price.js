(() => {
  const locale=window.ITBMOLocale;
  if(!locale)return;

  const localizedPage = ['pricing','home','planner','sample','terms','resources','how','destinations','destination-detail','about','collaborate'].some(section =>
    document.documentElement.hasAttribute('data-preview-'+section+'-language'));

  function render(element,offer,lang) {
    if(!element)return;
    const price=locale.checkoutOffer({currency:'USD',...offer},lang,{allowFree:true,includeDraft:localizedPage});
    element.textContent=price?.current||'—';
    if(!price?.regular)return;
    const detail=document.createElement('small');
    detail.className='itbmo-price-promotion';
    const comparison=document.createElement('del');
    comparison.textContent=price.regular;
    detail.append(price.before,comparison,price.after);
    element.append(' ',detail);
  }
  window.ITBMOPrice = { render };

  const prices = document.querySelectorAll('[data-itbmo-price]');
  if (!prices.length) return;
  const lang = localizedPage
    ? locale.language(document.documentElement.lang) || 'en'
    : locale.publicLanguage(document.documentElement.lang,'es');
  let pending = false;
  async function refreshPrice() {
    if (pending || document.hidden) return;
    pending = true;
    try {
      const response = await fetch('/api/payment?action=pricing', { cache: 'no-store' });
      if (!response.ok) return;
      const offer = await response.json();
      if (!/^\d+\.\d{2}$/.test(offer?.base_price)) return;
      for (const element of prices) render(element, offer, lang);
    } catch {
      // Keep the server-rendered offer if a background refresh fails.
    } finally {
      pending = false;
    }
  }
  refreshPrice();
  document.addEventListener('visibilitychange', refreshPrice);
  window.setInterval(refreshPrice, 60_000);
})();
