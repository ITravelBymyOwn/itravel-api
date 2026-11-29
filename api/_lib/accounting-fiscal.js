const cabysCatalog = 'https://api.hacienda.go.cr/docs';

// TRIBU-CR activities were confirmed by ITBMO. Each transaction still needs its own tax treatment.
export const accountingFiscalProfile = {
  version: '2026-11-28',
  country: 'CR',
  activity: {
    code: '6311.0',
    catalog: 'TRIBU-CR (CIIU Rev. 4)',
    label: 'Procesamiento de datos, hospedaje y actividades conexas',
    source_url: 'https://www.hacienda.go.cr/ClasificacionActividadesEconomicas.html',
    business_description: 'Servicio de acceso a una aplicación web propia para generar itinerarios personalizados, con cobro por generación.'
  },
  affiliate_activity: {
    code: '7310.0',
    label: 'Publicidad',
    source_url: 'https://www.hacienda.go.cr/ClasificacionActividadesEconomicas.html'
  },
  itinerary_cabys: {
    code: '8439200000000',
    label: 'Servicios de programas informáticos (software) en línea (on-line), n.c.p.',
    source_url: cabysCatalog,
    catalog_vat_percent: 13
  },
  affiliate_cabys: {
    code: '8361900000000',
    label: 'Servicios de publicidad, n.c.p.',
    source_url: cabysCatalog
  },
  categories: {
    income: ['Ventas de itinerarios', 'Comisiones de afiliados', 'Reembolsos y ajustes de ventas', 'Otros ingresos'],
    expense: ['Infraestructura y software', 'Publicidad', 'Comisiones de pago', 'Comisiones a colaboradores',
      'Servicios profesionales', 'Reembolsos y ajustes de gastos', 'Otros gastos']
  }
};


// This endpoint only reports the presence and format of configuration. It never returns issuer details or secrets.
export function accountingFiscalReadiness(env = process.env) {
  let issuer;
  try { issuer = JSON.parse(env.ITBMO_CR_FISCAL_ISSUER || 'null'); } catch { issuer = null; }
  const present = value => typeof value === 'string' && Boolean(value.trim());
  const location = issuer?.location;
  const issuerConfigured = Boolean(
    present(issuer?.legal_name) && /^(01|02|03|04)$/.test(issuer?.id_type || '') &&
    /^[0-9]{9,12}$/.test(issuer?.id_number || '') &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(issuer?.email || '') &&
    /^[1-7]$/.test(location?.province || '') && /^[0-9]{2}$/.test(location?.canton || '') &&
    /^[0-9]{2}$/.test(location?.district || '') && present(location?.address)
  );
  return {
    xml_version: '4.4',
    issuer_configured: issuerConfigured,
    numbering_configured: /^[0-9]{3}$/.test(env.ITBMO_CR_FISCAL_BRANCH || '') &&
      /^[0-9]{5}$/.test(env.ITBMO_CR_FISCAL_TERMINAL || '') &&
      env.ITBMO_CR_FISCAL_BRANCH !== '000' && env.ITBMO_CR_FISCAL_TERMINAL !== '00000',
    sandbox_credentials_configured: present(env.ITBMO_CR_FE_SANDBOX_USERNAME) &&
      present(env.ITBMO_CR_FE_SANDBOX_PASSWORD),
    sandbox_key_configured: present(env.ITBMO_CR_FE_SANDBOX_P12_BASE64) &&
      /^[0-9]{4}$/.test(env.ITBMO_CR_FE_SANDBOX_PIN || ''),
    automatic_issuance: false
  };
}
