
export default async function handler(req, res) {
  try {
    const params = new URLSearchParams({
      fly_from: 'ORK',
      fly_to: 'GRU',
      date_from: '17/04/2026',
      date_to: '17/04/2026',
      return_from: '06/05/2026',
      return_to: '06/05/2026',
      adults: '2',
      curr: 'BRL',
      sort: 'price',
      limit: '5',
      one_for_city: '0',
      max_stopovers: '3',
    });

    const r = await fetch('https://api.tequila.kiwi.com/v2/search?' + params.toString(), {
      headers: { apikey: process.env.KIWI_API_KEY || '' },
    });

    if (!r.ok) {
      const txt = await r.text();
      console.error('Tequila error', r.status, txt);
      return res.status(r.status).json({ ok: false, error: 'tequila_request_failed' });
    }

    const json = await r.json();
    const flights = Array.isArray(json?.data) ? json.data : [];
    const best = flights.sort((a,b) => (a?.price ?? 0) - (b?.price ?? 0))[0]?.price ?? null;

    const target = Number(process.env.TARGET_PRICE_BRL || '0');
    const alertEmail = process.env.ALERT_EMAIL || '';

    // Send email via Resend if configured and target met
    if (best != null && target > 0 && best <= target && process.env.RESEND_API_KEY && alertEmail) {
      const payload = {
        from: 'Alertas Voos <alerts@seu-dominio.com>',
        to: alertEmail,
        subject: 'Preço-alvo atingido (ORK ⇄ GRU)',
        html: `<p>Melhor tarifa: <strong>BRL ${best}</strong></p>
               <p>Datas: ORK→GRU 17/04/2026 · GRU→ORK 06/05/2026 (2 adultos)</p>`,
      };
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
    }

    return res.status(200).json({ ok: true, best });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false, error: 'unexpected_error' });
  }
}
