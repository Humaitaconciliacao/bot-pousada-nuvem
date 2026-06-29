// Previsao do tempo de hoje para Japaratinga/AL via Open-Meteo (gratuito, sem chave).
const LAT = -9.0846, LON = -35.2497;
const WCODE = {
  0: "ceu limpo", 1: "predominantemente limpo", 2: "parcialmente nublado", 3: "nublado",
  45: "nevoeiro", 48: "nevoeiro", 51: "garoa fraca", 53: "garoa", 55: "garoa forte",
  56: "garoa congelante", 57: "garoa congelante", 61: "chuva fraca", 63: "chuva", 65: "chuva forte",
  66: "chuva congelante", 67: "chuva congelante", 71: "neve", 73: "neve", 75: "neve",
  80: "pancadas de chuva", 81: "pancadas de chuva", 82: "pancadas fortes de chuva",
  95: "trovoadas", 96: "trovoadas com granizo", 99: "trovoadas com granizo",
};

async function previsaoHoje() {
  const url = "https://api.open-meteo.com/v1/forecast?latitude=" + LAT + "&longitude=" + LON +
    "&current=temperature_2m,precipitation,weather_code" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
    "&timezone=America%2FMaceio&forecast_days=1";
  const ctrl = new AbortController();
  const to = setTimeout(function () { ctrl.abort(); }, 8000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    clearTimeout(to);
    if (!r.ok) return null;
    const j = await r.json();
    const d = j.daily || {}, cur = j.current || {};
    const cod = d.weather_code && d.weather_code[0];
    const desc = WCODE[cod] || "tempo variavel";
    const tmax = d.temperature_2m_max ? Math.round(d.temperature_2m_max[0]) : null;
    const tmin = d.temperature_2m_min ? Math.round(d.temperature_2m_min[0]) : null;
    const chuva = d.precipitation_probability_max != null ? d.precipitation_probability_max[0] : null;
    const tnow = cur.temperature_2m != null ? Math.round(cur.temperature_2m) : null;
    let m = "Previsao para hoje em Japaratinga: " + desc;
    if (tmin != null && tmax != null) m += ", entre " + tmin + " e " + tmax + " graus";
    if (tnow != null) m += " (agora cerca de " + tnow + " graus)";
    if (chuva != null) m += ". Chance de chuva hoje: " + chuva + "%";
    m += ".";
    return m;
  } catch (e) {
    clearTimeout(to);
    return null;
  }
}

module.exports = { previsaoHoje: previsaoHoje };
