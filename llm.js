// IA (Claude) para a versao nuvem. Le cerebro.md + knowledge.md desta pasta.
const fs = require("fs");
const path = require("path");
const API_KEY = process.env.ANTHROPIC_API_KEY || "";
const MODEL = process.env.MODEL || "claude-haiku-4-5-20251001";
function ler(p) { try { return fs.readFileSync(path.join(__dirname, p), "utf8"); } catch (e) { return ""; } }
const CEREBRO = ler("cerebro.md");
const KB = ler("knowledge.md");
const SYSTEM =
  CEREBRO +
  "\n\n# BASE DE CONHECIMENTO COMPLETA\n" + KB +
  "\n\n# DATA DE HOJE\n" + new Date().toLocaleDateString("pt-BR", { timeZone: "America/Maceio" }) +
  "\n\n# FORMATO OBRIGATORIO\nResponda SEMPRE com um unico JSON valido, nada fora dele:\n" +
  '{"resposta":"texto ao hospede, no idioma dele","encaminhar":true|false,"nota_antonio":"se encaminhar=true, resumo curto em portugues para o Antonio; senao vazio"}\n' +
  "Nunca revele que e uma IA. Nunca deixe 'resposta' vazia. Em caso de decisao humana, encaminhar=true e diga ao hospede 'vou verificar e ja lhe retorno'.";

async function gerarResposta(historico, extra) {
  if (!API_KEY) return { resposta: null, encaminhar: true, nota_antonio: "IA sem chave" };
  let system = SYSTEM;
  if (extra) system += "\n\n# CONTEXTO ATUAL\n" + extra;
  const ctrl = new AbortController(); const to = setTimeout(function(){ctrl.abort();}, 30000);
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODEL, max_tokens: 700, system: system, messages: historico }),
      signal: ctrl.signal,
    });
    clearTimeout(to);
    if (!r.ok) { const t = await r.text().catch(function(){return "";}); return { resposta: null, encaminhar: true, nota_antonio: "IA HTTP " + r.status + ": " + t.slice(0,120) }; }
    const j = await r.json();
    const text = (j.content && j.content[0] && j.content[0].text || "").trim();
    try { const js = text.slice(text.indexOf("{"), text.lastIndexOf("}")+1); const p = JSON.parse(js);
      return { resposta: p.resposta||null, encaminhar: !!p.encaminhar, nota_antonio: p.nota_antonio||"" };
    } catch(e){ return { resposta: text||null, encaminhar: false, nota_antonio: "" }; }
  } catch(e){ clearTimeout(to); return { resposta: null, encaminhar: true, nota_antonio: "IA indisponivel: "+e.message }; }
}
module.exports = { gerarResposta: gerarResposta };
