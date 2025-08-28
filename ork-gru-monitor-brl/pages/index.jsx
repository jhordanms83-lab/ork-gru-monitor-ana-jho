
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from "recharts";

const ROTA = {
  fromIata: "ORK",
  toIata: "GRU",
  depart: "17/04/2026",
  return: "06/05/2026",
  adults: 2,
  currency: "BRL",
};

const TEQUILA_ENDPOINT = "https://api.tequila.kiwi.com/v2/search";

function buildSearchUrl(params) {
  const {
    fromIata, toIata, depart, ret, adults, currency,
    maxStopovers = 3, limit = 10, sort = "price",
  } = params;
  const usp = new URLSearchParams({
    fly_from: fromIata,
    fly_to: toIata,
    date_from: depart,
    date_to: depart,
    return_from: ret,
    return_to: ret,
    adults: String(adults),
    curr: currency,
    sort,
    limit: String(limit),
    one_for_city: "0",
    max_stopovers: String(maxStopovers),
  });
  return `${TEQUILA_ENDPOINT}?${usp.toString()}`;
}

function fmtMoney(n, currency = "BRL") {
  if (n == null) return "—";
  try {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(n);
  } catch {
    return `${n} ${currency}`;
  }
}

function epochOrIsoToLocal(s) {
  try {
    if (!s) return "—";
    let d;
    if (typeof s === "string") d = new Date(s);
    else if (typeof s === "number") d = new Date(s * 1000);
    else return "—";
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/Sao_Paulo",
    }).format(d);
  } catch {
    return String(s);
  }
}

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = 880;
    o.connect(g);
    g.connect(ctx.destination);
    g.gain.value = 0.05;
    o.start();
    setTimeout(() => { o.stop(); ctx.close(); }, 600);
  } catch {}
}

export default function HomePage() {
  const [apiKey, setApiKey] = useState(() => (typeof window !== "undefined" && localStorage.getItem("tequila_api_key")) || "");
  const [targetPrice, setTargetPrice] = useState(() => (typeof window !== "undefined" && localStorage.getItem("target_price_brl")) || "");
  const [freqMin, setFreqMin] = useState(() => Number((typeof window !== "undefined" && localStorage.getItem("freq_min")) || 10));
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState("");
  const [resultados, setResultados] = useState([]);
  const [melhorPreco, setMelhorPreco] = useState(null);
  const [ultimoCheck, setUltimoCheck] = useState(null);
  const [historico, setHistorico] = useState(() => {
    try {
      return (typeof window !== "undefined" && JSON.parse(localStorage.getItem("price_history_brl") || "[]")) || [];
    } catch {
      return [];
    }
  });
  const [countdown, setCountdown] = useState(0);
  const timerMonitor = useRef(null);
  const timerTick = useRef(null);
  const ultimoAlertaRef = useRef(null);

  useEffect(() => { if (typeof window !== "undefined") localStorage.setItem("tequila_api_key", apiKey || ""); }, [apiKey]);
  useEffect(() => { if (typeof window !== "undefined") localStorage.setItem("target_price_brl", targetPrice || ""); }, [targetPrice]);
  useEffect(() => { if (typeof window !== "undefined") localStorage.setItem("freq_min", String(freqMin || 10)); }, [freqMin]);
  useEffect(() => { if (typeof window !== "undefined") localStorage.setItem("price_history_brl", JSON.stringify(historico || [])); }, [historico]);

  const url = useMemo(() => buildSearchUrl({
    fromIata: ROTA.fromIata,
    toIata: ROTA.toIata,
    depart: ROTA.depart,
    ret: ROTA.return,
    adults: ROTA.adults,
    currency: ROTA.currency,
  }), []);

  async function requisitarPermissaoNotificacoes() {
    try {
      if (!("Notification" in window)) return;
      if (Notification.permission === "granted") return;
      await Notification.requestPermission();
    } catch {}
  }

  async function buscarPrecos() {
    setLoading(true);
    setErro("");
    try {
      const res = await fetch(url, { headers: { apikey: apiKey } });
      if (!res.ok) throw new Error(`Erro na requisição (${res.status}). Verifique a chave de API e CORS.`);
      const json = await res.json();
      const voos = Array.isArray(json?.data) ? json.data : [];
      const ordenados = [...voos].sort((a, b) => (a?.price ?? 0) - (b?.price ?? 0));
      const top = ordenados.slice(0, 5);
      setResultados(top);
      const best = top[0]?.price ?? null;
      setMelhorPreco(best);
      setUltimoCheck(Date.now());
      setHistorico((prev) => [...prev, { t: Date.now(), price: best }].slice(-500));

      const alvo = Number(targetPrice);
      if (best != null && alvo > 0 && best <= alvo && ultimoAlertaRef.current !== best) {
        ultimoAlertaRef.current = best;
        try {
          beep();
          if ("Notification" in window && Notification.permission === "granted") {
            const deep = top[0]?.deep_link || window.location.href;
            const n = new Notification("Preço-alvo atingido!", {
              body: `Melhor tarifa: ${fmtMoney(best, ROTA.currency)} — clique para abrir`,
            });
            n.onclick = () => window.open(deep, "_blank");
          }
        } catch {}
      }
    } catch (e) {
      setErro(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }

  function iniciarMonitoramento() {
    requisitarPermissaoNotificacoes();
    if (timerMonitor.current) clearInterval(timerMonitor.current);
    if (timerTick.current) clearInterval(timerTick.current);
    setIsMonitoring(true);
    setCountdown(freqMin * 60);
    timerMonitor.current = setInterval(() => { buscarPrecos(); setCountdown(freqMin * 60); }, Math.max(1, freqMin) * 60000);
    timerTick.current = setInterval(() => { setCountdown((c) => (c > 0 ? c - 1 : 0)); }, 1000);
    buscarPrecos();
  }

  function pararMonitoramento() {
    setIsMonitoring(false);
    if (timerMonitor.current) clearInterval(timerMonitor.current);
    if (timerTick.current) clearInterval(timerTick.current);
    timerMonitor.current = null;
    timerTick.current = null;
  }

  const dadosGrafico = useMemo(() => historico.map((p) => ({
    time: new Date(p.t).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }),
    price: p.price ?? null,
  })), [historico]);

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header>
          <h1 className="text-2xl font-extrabold">Monitor de Passagens</h1>
          <p className="text-gray-600 mt-1">
            ORK → GRU em <strong>{ROTA.depart}</strong> · GRU → ORK em <strong>{ROTA.return}</strong> · {ROTA.adults} adultos · {ROTA.currency}
          </p>
        </header>

        <div className="bg-white rounded-2xl shadow-sm border p-4">
          <label className="text-sm font-medium">Chave da Tequila API</label>
          <input type="password" placeholder="cole sua chave" value={apiKey} onChange={(e) => setApiKey(e.target.value)} className="w-full rounded-xl border px-3 py-2" />

          <div className="mt-4 grid grid-cols-3 gap-3">
            <div>
              <label className="text-sm font-medium">Preço-alvo (BRL)</label>
              <input type="number" value={targetPrice} onChange={(e) => setTargetPrice(e.target.value)} className="w-full rounded-xl border px-3 py-2" />
            </div>
            <div>
              <label className="text-sm font-medium">Checar a cada (min)</label>
              <input type="number" value={freqMin} onChange={(e) => setFreqMin(Number(e.target.value))} className="w-full rounded-xl border px-3 py-2" />
            </div>
            <button onClick={buscarPrecos} className="rounded-xl bg-gray-900 text-white px-4 py-2 mt-6">
              {loading ? "Carregando…" : "Testar busca"}
            </button>
          </div>

          <div className="mt-4 flex gap-3 items-center">
            {!isMonitoring ? (
              <button onClick={iniciarMonitoramento} disabled={!apiKey} className="rounded-xl bg-emerald-600 text-white px-4 py-2">Iniciar monitoramento</button>
            ) : (
              <button onClick={pararMonitoramento} className="rounded-xl bg-rose-600 text-white px-4 py-2">Parar</button>
            )}
            <span className="text-sm text-gray-600">
              {isMonitoring ? `Próxima busca em ${Math.floor(countdown / 60)}m ${countdown % 60}s` : "Monitoramento parado"}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border p-4">
          <h2 className="font-semibold mb-3">Melhores tarifas</h2>
          {erro && <div className="text-red-600 text-sm mb-3">{erro}</div>}
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-gray-600">
                <th>Itinerário</th><th>Ida</th><th>Volta</th><th>Paradas</th><th>Aéreas</th><th>Preço</th><th>Link</th>
              </tr>
            </thead>
            <tbody>
              {resultados.length === 0 ? <tr><td colSpan={7}>Nenhum resultado ainda</td></tr> : resultados.map((r, i) => {
                const segs = Array.isArray(r?.route) ? r.route : [];
                const out = segs.find(s => s?.return === 0);
                const ret = segs.find(s => s?.return === 1);
                const stops = Math.max(0, segs.length - 2);
                const airlines = Array.isArray(r?.airlines) ? r.airlines.join(", ") : "—";
                return (
                  <tr key={i} className="border-t">
                    <td>ORK → GRU → ORK</td>
                    <td>{epochOrIsoToLocal(out?.local_departure)}</td>
                    <td>{epochOrIsoToLocal(ret?.local_departure)}</td>
                    <td>{stops}</td>
                    <td>{airlines}</td>
                    <td className="font-semibold">{fmtMoney(r?.price, ROTA.currency)}</td>
                    <td>{r?.deep_link ? <a href={r.deep_link} target="_blank" className="text-emerald-700 underline">Abrir</a> : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border p-4">
          <h2 className="font-semibold mb-3">Histórico de preços</h2>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={historico.map((p) => ({ time: new Date(p.t).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }), price: p.price ?? null }))}>
              <XAxis dataKey="time" hide tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip formatter={(v) => fmtMoney(v, ROTA.currency)} />
              <Line type="monotone" dataKey="price" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <footer className="text-xs text-gray-500">
          <p>Back-end com CRON (Vercel):</p>
          <p>O endpoint <code>/api/monitor</code> roda no servidor e dispara alerta quando o preço ≤ <code>TARGET_PRICE_BRL</code>.</p>
        </footer>
      </div>
    </div>
  );
}
