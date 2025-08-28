# ORK ⇄ GRU Monitor (BRL) — Next.js + CRON

Monitor de passagens **Cork (ORK)** ⇄ **São Paulo/Guarulhos (GRU)** com datas fixas:
- Ida: **17/04/2026**
- Volta: **06/05/2026**
- **2 adultos**
- Moeda **BRL**

Front-end mostra melhores tarifas e histórico. Back-end (endpoint `/api/monitor`) é agendado por CRON (Vercel) para enviar alertas mesmo sem o navegador aberto.

## Passo a passo (Vercel)
1. Faça login no **Vercel** e crie um **New Project** a partir deste repositório (ou suba o ZIP).
2. Em **Settings → Environment Variables**, crie:
   - `KIWI_API_KEY` — sua chave da Tequila (gratuita em https://tequila.kiwi.com).
   - `TARGET_PRICE_BRL` — preço-alvo em BRL (ex.: `4500`).
   - `ALERT_EMAIL` — e-mail que receberá o alerta.
   - (Opcional) `RESEND_API_KEY` — para envio de e-mail automático via Resend.
3. O arquivo `vercel.json` já agenda o CRON a cada **15 min** (`*/15 * * * *`).
4. Faça **Deploy**. 
5. Teste: acesse `https://SEU-APP.vercel.app/api/monitor` — retorna `{ ok: true, best: <preco> }`. Se `best <= TARGET_PRICE_BRL`, é disparado o e-mail (se `RESEND_API_KEY` estiver configurado).

## Rodar localmente
```bash
npm i
npm run dev
```
Depois abra http://localhost:3000

## Observações
- O front solicita a **chave da Tequila** no campo de texto (fica apenas no localStorage do navegador).
- Se tiver CORS no front, use o CRON/back-end (já contorna).
