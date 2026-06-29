/**
 * Backend na nuvem - Pousada Humaita
 * WhatsApp oficial via 360dialog (coexistencia) + IA (Claude) + previsao do tempo.
 * Recebe mensagens por webhook (POST /webhook) e responde pela API do 360dialog.
 *
 * Variaveis de ambiente: ver .env.example
 * (audio e HotelFlow entram nas proximas etapas)
 */
try { require("dotenv").config(); } catch (e) {}
const http = require("http");
const { gerarResposta } = require("./llm");
const clima = require("./clima");

const PORT = process.env.PORT || 8080;
const VERIFY_TOKEN = process.env.WEBHOOK_VERIFY_TOKEN || "humaita-webhook";
const D360_KEY = process.env.D360_API_KEY || "";
const D360_URL = process.env.D360_BASE_URL || "https://waba-v2.360dialog.io";
const OWNER_NUMBER = (process.env.OWNER_NUMBER || "").replace(/\D/g, "");
const HOLDING = process.env.HOLDING_MESSAGE || "Ola! Recebemos a sua mensagem. Ja estamos verificando e retornamos em instantes.";

const CLIMA_KW = ["chovendo","vai chover","esta chovendo","chuva","previsao","tempo hoje","como esta o tempo","clima","faz sol","ensolarado","esta sol","temperatura","esta quente","esta frio"];
function norm(s){return (s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");}

function log(){ console.log("[" + new Date().toISOString() + "]", Array.prototype.join.call(arguments," ")); }

// memoria por contato
const memoria = new Map();
function getHist(n){ if(!memoria.has(n)) memoria.set(n,[]); return memoria.get(n); }
function pushHist(n,role,content){ const h=getHist(n); h.push({role:role,content:content}); while(h.length>16) h.shift(); }

// envia texto pelo 360dialog
async function enviar(to, body){
  if(!D360_KEY){ log("SEM D360_API_KEY - nao enviei:", body.slice(0,60)); return; }
  try{
    const r = await fetch(D360_URL + "/messages", {
      method:"POST",
      headers:{ "D360-API-KEY": D360_KEY, "Content-Type":"application/json" },
      body: JSON.stringify({ messaging_product:"whatsapp", recipient_type:"individual", to: to, type:"text", text:{ body: body, preview_url:false } }),
    });
    if(!r.ok){ const t=await r.text().catch(function(){return "";}); log("ERRO envio 360:", r.status, t.slice(0,150)); }
  }catch(e){ log("ERRO envio 360 (rede):", e.message); }
}

async function avisarOwner(nome, numero, conteudo, motivo){
  if(!OWNER_NUMBER) return;
  const aviso = "*Pousada Humaita - precisa de voce*\n\n" + (nome?nome+" ":"") + "(+"+numero+")\n" + conteudo + "\n\nMotivo: "+motivo+"\nResponder: https://wa.me/"+numero;
  await enviar(OWNER_NUMBER, aviso);
}

async function processarMensagem(m, contatoNome){
  const from = m.from;
  const num = (from||"").replace(/\D/g,"");
  if(!num || num === OWNER_NUMBER) return;
  let texto = "";
  if(m.type === "text" && m.text) texto = (m.text.body||"").trim();
  // (audio: proxima etapa - por enquanto encaminha)
  if(!texto){
    await enviar(from, HOLDING);
    await avisarOwner(contatoNome, num, "["+(m.type||"midia")+" enviado pelo hospede]", "midia_recebida");
    return;
  }
  log("MSG de", (contatoNome||num), ":", texto);
  pushHist(num,"user",texto);
  let extra=null; const t=norm(texto);
  if(CLIMA_KW.some(function(k){return t.includes(norm(k));})){
    const prev = await clima.previsaoHoje().catch(function(){return null;});
    if(prev) extra="Previsao do tempo agora: "+prev;
  }
  const r = await gerarResposta(getHist(num), extra);
  // delay para parecer humano (na nuvem, o "digitando" via 360dialog entra numa proxima etapa)
  await new Promise(function(res){ setTimeout(res, parseInt(process.env.RESPONSE_DELAY_MS||"8000",10)); });
  if(r.resposta){ await enviar(from, r.resposta); pushHist(num,"assistant",r.resposta); log("-> IA respondeu"+(r.encaminhar?" + encaminhou":"")); }
  else { await enviar(from, HOLDING); }
  if(r.encaminhar){ await avisarOwner(contatoNome, num, r.nota_antonio || ('"'+texto+'"'), "ia_encaminhou"); }
}

function tratarWebhook(body){
  try{
    const entry = body.entry || [];
    entry.forEach(function(e){
      (e.changes||[]).forEach(function(c){
        const v = c.value || {};
        const nomes = {};
        (v.contacts||[]).forEach(function(ct){ if(ct.wa_id) nomes[ct.wa_id] = ct.profile && ct.profile.name; });
        (v.messages||[]).forEach(function(m){ processarMensagem(m, nomes[m.from] || ""); });
      });
    });
  }catch(e){ log("ERRO tratarWebhook:", e.message); }
}

const server = http.createServer(function(req,res){
  if(req.method==="GET" && req.url.startsWith("/webhook")){
    const u = new URL(req.url, "http://x");
    const mode = u.searchParams.get("hub.mode");
    const token = u.searchParams.get("hub.verify_token");
    const challenge = u.searchParams.get("hub.challenge");
    if(mode==="subscribe" && token===VERIFY_TOKEN){ res.writeHead(200); res.end(challenge||"ok"); return; }
    res.writeHead(200); res.end("ok"); return;
  }
  if(req.method==="POST" && req.url.startsWith("/webhook")){
    let data=""; req.on("data",function(ch){ data+=ch; if(data.length>2e6) req.destroy(); });
    req.on("end",function(){ res.writeHead(200); res.end("EVENT_RECEIVED"); try{ tratarWebhook(JSON.parse(data||"{}")); }catch(e){ log("JSON invalido"); } });
    return;
  }
  res.writeHead(200); res.end("Pousada Humaita - backend no ar");
});
server.listen(PORT, function(){ log("Servidor no ar na porta "+PORT+". Webhook: /webhook"); });
