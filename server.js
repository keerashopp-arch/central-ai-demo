const http = require("http");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const BASE = process.env.APP_BASE_URL || "https://central-ai-demo-production.up.railway.app";
const REDIRECT = process.env.ML_REDIRECT_URI || `${BASE}/oauth/callback`;
const DIR = process.env.DATA_DIR || "/data";
const FILE = path.join(DIR, "mercadolivre.enc");
const states = new Map();

function reply(res, code, body, type="text/html; charset=utf-8") {
  res.writeHead(code, {"Content-Type":type,"Cache-Control":"no-store"});
  res.end(body);
}
function key() {
  if (!/^[a-fA-F0-9]{64}$/.test(process.env.TOKEN_ENCRYPTION_KEY || "")) throw new Error("Configure TOKEN_ENCRYPTION_KEY com 64 caracteres hexadecimais.");
  return Buffer.from(process.env.TOKEN_ENCRYPTION_KEY,"hex");
}
function save(data) {
  fs.mkdirSync(DIR,{recursive:true});
  const iv=crypto.randomBytes(12), c=crypto.createCipheriv("aes-256-gcm",key(),iv);
  const enc=Buffer.concat([c.update(JSON.stringify(data),"utf8"),c.final()]);
  const tmp=FILE+".tmp";
  fs.writeFileSync(tmp,Buffer.concat([iv,c.getAuthTag(),enc]),{mode:0o600});
  fs.renameSync(tmp,FILE);
}
function load() {
  if (!fs.existsSync(FILE)) return null;
  const b=fs.readFileSync(FILE), d=crypto.createDecipheriv("aes-256-gcm",key(),b.subarray(0,12));
  d.setAuthTag(b.subarray(12,28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]).toString());
}
async function tokenRequest(values) {
  const r=await fetch("https://api.mercadolibre.com/oauth/token",{method:"POST",headers:{"Accept":"application/json","Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(values)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(j.message||j.error_description||j.error||`HTTP ${r.status}`);
  return j;
}
async function validTokens() {
  let t=load();
  if(!t || Date.now()<t.expires_at-60000) return t;
  const n=await tokenRequest({grant_type:"refresh_token",client_id:process.env.ML_APP_ID,client_secret:process.env.ML_CLIENT_SECRET,refresh_token:t.refresh_token});
  t={...n,expires_at:Date.now()+Number(n.expires_in||21600)*1000}; save(t); return t;
}
const html=`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Central AI</title><style>body{background:#101018;color:#f5f5f7;font:16px Arial;display:grid;place-items:center;min-height:95vh;margin:0;padding:20px}main{max-width:580px;background:#1b1b27;border:1px solid #39394a;border-radius:18px;padding:28px}p{color:#bbb;line-height:1.5}.status{padding:14px;background:#292938;border-radius:9px;margin:20px 0}a.btn{display:inline-block;background:#ff7900;color:#111;padding:14px 18px;border-radius:9px;text-decoration:none;font-weight:bold}</style><main><h1>Central AI</h1><p>Central de integração com o Mercado Livre.</p><div class="status" id="s">Verificando conexão...</div><a class="btn" href="/oauth/start">Conectar minha conta do Mercado Livre</a><p>Esta versão valida a autorização. A criação e edição de anúncios será uma próxima etapa.</p></main><script>fetch('/api/status').then(r=>r.json()).then(x=>s.textContent=x.connected?'Conta do Mercado Livre autorizada.':'Mercado Livre ainda não conectado.').catch(()=>s.textContent='Não foi possível verificar.')</script></html>`;

http.createServer(async(req,res)=>{
  const u=new URL(req.url,BASE);
  if(req.method==="GET"&&u.pathname==="/") {
    const existingPage=path.join(process.cwd(),"index.html");
    if(fs.existsSync(existingPage)) return reply(res,200,fs.readFileSync(existingPage,"utf8"));
    return reply(res,200,html);
  }
  if(req.method==="GET"&&u.pathname==="/health") return reply(res,200,JSON.stringify({ok:true}),"application/json");
  if(req.method==="GET"&&u.pathname==="/api/status"){
    try { const t=load(); return reply(res,200,JSON.stringify({connected:!!t,user_id:t?.user_id||null}),"application/json"); }
    catch(e){return reply(res,500,JSON.stringify({connected:false,error:e.message}),"application/json");}
  }
  if(req.method==="GET"&&u.pathname==="/oauth/start"){
    if(!process.env.ML_APP_ID||!process.env.ML_CLIENT_SECRET) return reply(res,500,"Configure ML_APP_ID e ML_CLIENT_SECRET nas variáveis do Railway.");
    const state=crypto.randomBytes(32).toString("hex"); states.set(state,Date.now());
    const a=new URL("https://auth.mercadolivre.com.br/authorization");
    a.searchParams.set("response_type","code"); a.searchParams.set("client_id",process.env.ML_APP_ID);
    a.searchParams.set("redirect_uri",REDIRECT); a.searchParams.set("state",state);
    res.writeHead(302,{Location:a.toString(),"Cache-Control":"no-store"}); return res.end();
  }
  if(req.method==="GET"&&u.pathname==="/oauth/callback"){
    if(u.searchParams.get("error")) return reply(res,400,"Autorização não concluída: "+u.searchParams.get("error").replace(/[<>&"]/g,""));
    const code=u.searchParams.get("code"), state=u.searchParams.get("state"), created=states.get(state);
    if(!code||!created||Date.now()-created>600000){states.delete(state);return reply(res,400,"Autorização inválida ou expirada. Volte e tente novamente.");}
    states.delete(state);
    try{
      const t=await tokenRequest({grant_type:"authorization_code",client_id:process.env.ML_APP_ID,client_secret:process.env.ML_CLIENT_SECRET,code,redirect_uri:REDIRECT});
      save({...t,expires_at:Date.now()+Number(t.expires_in||21600)*1000});
      return reply(res,200,"<h2>Mercado Livre conectado!</h2><p>Tokens armazenados criptografados.</p><a href='/'>Voltar à Central AI</a>");
    }catch(e){console.error("OAuth:",e.message);return reply(res,502,"Falha ao concluir a conexão. Confira as credenciais e o Redirect URI no Railway. Detalhe: "+e.message);}
  }
  return reply(res,404,"Página não encontrada.");
}).listen(PORT,"0.0.0.0",()=>console.log("Central AI online na porta "+PORT));
