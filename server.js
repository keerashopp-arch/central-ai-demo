
const http = require("http");
const crypto = require("crypto");

const states = new Map();

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === "/oauth/start") {
    const state = crypto.randomBytes(32).toString("hex");

    states.set(state, Date.now());

    const authUrl = new URL(
      "https://auth.mercadolivre.com.br/authorization"
    );

    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("client_id", process.env.ML_APP_ID);
    authUrl.searchParams.set("redirect_uri", process.env.ML_REDIRECT_URI);
    authUrl.searchParams.set("state", state);

    res.writeHead(302, { Location: authUrl.toString() });
    return res.end();
  }

  if (url.pathname === "/oauth/callback") {
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");

    const created = states.get(state);

    if (!code || !created || Date.now() - created > 600000) {
      res.writeHead(400);
      return res.end("Autorizacao invalida ou expirada.");
    }

    states.delete(state);

    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Codigo OAuth recebido com sucesso!");
  }

  res.writeHead(200);
  res.end("Central AI online");
});

server.listen(process.env.PORT || 3000);
