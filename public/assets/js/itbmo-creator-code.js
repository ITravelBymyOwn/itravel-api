(() => {
  const params = new URLSearchParams(location.search);
  const normalize = value => String(value || '').trim().toUpperCase();
  const validPromo = code => /^[A-Z0-9_-]{1,80}$/.test(code);
  const validCreator = code => /^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code);
  const direct = normalize(params.get('promo'));
  const creator = normalize(params.get('creator'));
  const medium = params.get('utm_medium');
  const sourceParam = params.get('utm_source');
  const source = ['youtube','instagram','tiktok','website','creator'].includes(sourceParam) ? sourceParam : 'creator';
  const websitePlacement = params.get('utm_content');
  const validWebsite = source!=='website' || (typeof websitePlacement==='string' && /^[a-z0-9][a-z0-9._-]{0,59}$/.test(websitePlacement));
  const explicit = validWebsite && validCreator(direct) && direct === creator &&
    medium === 'creator' && params.get('utm_campaign') === 'creator_partnership';
  const nonCommissionReferral=medium==='referral'&&params.get('utm_campaign')==='partner_referral'&&/^[a-z0-9][a-z0-9._-]{0,59}$/.test(sourceParam||'')&&/^[a-z0-9][a-z0-9._-]{0,59}$/.test(websitePlacement||'')&&!params.has('promo')&&!params.has('creator');
  const key = 'itbmo_creator_link_v1';
  const lifetime = 24 * 60 * 60 * 1000;
  let remembered = null;
  try {
    if (explicit) sessionStorage.setItem(key,JSON.stringify({code:direct,expires:Date.now()+lifetime}));
    else if (nonCommissionReferral || params.has('promo') || params.has('creator')) sessionStorage.removeItem(key);
    else {
      const entry = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (validCreator(entry?.code) && Number.isFinite(entry.expires) &&
          entry.expires>Date.now() && entry.expires<=Date.now()+lifetime) remembered=entry.code;
      else sessionStorage.removeItem(key);
    }
  } catch (_) { /* URL continues to work when storage is disabled. */ }
  const foundation = window.ITBMOFoundation;
  if (nonCommissionReferral) {
    // A referral is a marketing touch, never a discount or commission entitlement.
    const touch={source:sourceParam,medium:'referral',campaign:'partner_referral',content:websitePlacement,landing_page:location.pathname};
    foundation?.captureAttribution?.(touch);
    foundation?.track?.('planner_open',{...touch,campaign_key:touch.campaign,channel:'website',placement:websitePlacement});
    void foundation?.syncAttribution?.();
    return;
  }
  const code = validPromo(direct) ? direct : (!params.has('promo') && !params.has('creator') ? remembered : '');
  if (!code) return;
  if (explicit) {
    // Capture marketing context separately from commercial attribution, which
    // remains dependent on server-validated promotion redemption and payment.
    const touch={source,medium:'creator',campaign:'creator_partnership',creator:code,landing_page:location.pathname,...(source==='website'?{content:websitePlacement}:{})};
    foundation?.captureAttribution?.(touch);
    foundation?.track?.('planner_open',{...touch,campaign_key:touch.campaign,channel:source,promotion_code:code,...(source==='website'?{placement:websitePlacement}:{})});
    void foundation?.syncAttribution?.();
  } else if (validPromo(direct) && !params.has('creator')) {
    // Preserve historic promo-only link visit counting.
    foundation?.track?.('planner_open',{medium:'creator',promotion_code:code});
  }
  const input = document.getElementById('checkout-promo-input');
  if (input && !input.value) input.value = code;
  // No automatic redemption: the buyer retains control of Apply and checkout.
})();
