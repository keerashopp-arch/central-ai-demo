CENTRAL AI - BACKEND INICIAL MERCADO LIVRE

Arquivos:
- package.json: comando de inicialização.
- server.js: página inicial, OAuth, troca e renovação de tokens e status.

IMPORTANTE: esta versão conecta e valida a autorização OAuth. Ainda NÃO cria, edita ou publica anúncios.

Variáveis no Railway:
ML_APP_ID = Client ID / App ID do Mercado Livre
ML_CLIENT_SECRET = Client Secret do Mercado Livre
TOKEN_ENCRYPTION_KEY = chave aleatória com 64 caracteres hexadecimais
APP_BASE_URL = https://central-ai-demo-production.up.railway.app
ML_REDIRECT_URI = https://central-ai-demo-production.up.railway.app/oauth/callback
DATA_DIR = /data

É necessário criar um Volume no Railway montado em /data para persistir os tokens.
No DevCenter, cadastre exatamente o ML_REDIRECT_URI acima.
Não habilite PKCE nesta primeira versão.
Nunca envie Client Secret ou tokens pelo chat nem os coloque no GitHub.
