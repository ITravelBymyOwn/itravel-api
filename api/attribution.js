import { newEventId, resolveSession, supabaseFetch } from './_lib/itbmo-foundation.js';

const ALLOWED_FIELDS = [
  'source','medium','campaign','content','term','creator','referral','landing_page','referrer'
];

function cleanTouch(input={}) {
  const output = {};
  for (const key of ALLOWED_FIELDS) {
    const value = input?.[key];
    if (value === undefined || value === null || value === '') continue;
    output[key] = String(value).slice(0,300);
  }
  return output;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok:false, code:'METHOD_NOT_ALLOWED' });
  try {
    const body = req.body || {};
    const firstTouch = cleanTouch(body.first_touch);
    const lastTouch = cleanTouch(body.last_touch);
    if (!Object.keys(firstTouch).length && !Object.keys(lastTouch).length) {
      return res.status(400).json({ ok:false, code:'ATTRIBUTION_EMPTY' });
    }

    const session = await resolveSession(body.session_token);
    if (body.session_token && !session) return res.status(401).json({ ok:false, code:'ATTRIBUTION_SESSION_INVALID' });
    const attributionId = String(body.attribution_id || newEventId());
    const anonymousId = String(body.anonymous_id || '');
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(attributionId) || !/^[a-zA-Z0-9_-]{1,80}$/.test(anonymousId))
      return res.status(400).json({ ok:false, code:'ATTRIBUTION_IDENTIFIER_INVALID' });

    try {
      // Insert without replacing an earlier browser or authenticated touch.
      const inserted = await supabaseFetch('/attributions?on_conflict=attribution_id', {
        method:'POST',
        headers:{ Prefer:'resolution=ignore-duplicates,return=representation' },
        body:JSON.stringify({
          attribution_id:attributionId,
          anonymous_id:anonymousId,
          user_id:session?.user_id || null,
          session_id:session?.id || null,
          first_touch:Object.keys(firstTouch).length ? firstTouch : lastTouch,
          last_meaningful_touch:Object.keys(lastTouch).length ? lastTouch : firstTouch,
          updated_at:new Date().toISOString()
        })
      });
      if (inserted?.length) return res.status(201).json({ ok:true, attribution_id:attributionId, persisted:true });
      // Only the same anonymous browser may claim an unowned touch. An
      // authenticated owner may update last touch, but never first touch.
      // Compare-and-set guards against stale anonymous requests and races.
      const path='/attributions?attribution_id=eq.'+encodeURIComponent(attributionId)+
        '&anonymous_id=eq.'+encodeURIComponent(anonymousId)+
        (session?.user_id
          ? '&or=(user_id.is.null,user_id.eq.'+encodeURIComponent(session.user_id)+')'
          : '&user_id=is.null');
      const updated=await supabaseFetch(path,{
        method:'PATCH',
        headers:{ Prefer:'return=representation' },
        body:JSON.stringify({
          ...(session?.user_id ? {user_id:session.user_id,session_id:session.id} : {}),
          ...(Object.keys(lastTouch).length ? {last_meaningful_touch:lastTouch} : {}),
          updated_at:new Date().toISOString()
        })
      });
      if (!updated?.length) return res.status(409).json({ ok:false, code:'ATTRIBUTION_OWNERSHIP_CONFLICT', persisted:false });
      return res.status(200).json({ ok:true, attribution_id:attributionId, persisted:true });
    } catch (error) {
      // Only a missing relation is a migration issue; never disguise a
      // network, permission or integrity failure as a successful write.
      if (error?.status !== 404 || !/PGRST205|42P01/.test(String(error?.data || ''))) throw error;
      return res.status(202).json({
        ok:true,
        attribution_id:attributionId,
        persisted:false,
        migration_required:true
      });
    }
  } catch (error) {
    console.error('ITBMO Attribution error:', error);
    return res.status(500).json({ ok:false, code:'ATTRIBUTION_WRITE_FAILED' });
  }
}
