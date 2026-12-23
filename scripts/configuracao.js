'use strict';

// Sem carregar HTTP, banco ou e-mail: a mesma validação serve à inicialização e aos testes.
function validarConfiguracao(env) {
  const producao = String(env.NODE_ENV || 'development').toLowerCase() === 'production';
  const segredo = String(env.AUTH_SECRET || '').trim();
  if (producao && (!segredo || segredo.length < 32 || /desenvolvimento|troque|altere|change|exemplo|example/i.test(segredo))) {
    throw new Error('Defina AUTH_SECRET com pelo menos 32 caracteres aleatórios antes de iniciar em produção.');
  }
  for (const [nome, padrao, minimo, maximo] of [
    ['AUTH_EXPIRES_SECONDS', 28800, 300, 604800], ['TRUST_PROXY_HOPS', 0, 0, 2],
    ['DB_CONNECTION_LIMIT', 10, 1, 50], ['DB_QUEUE_LIMIT', 50, 1, 1000]
  ]) {
    const valor = Number(env[nome] || padrao);
    if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
      throw new Error(`${nome} deve estar entre ${minimo} e ${maximo}.`);
    }
  }
  const resposta = String(env.SMTP_REPLY_TO || '').trim();
  if (resposta && (resposta.length < 5 || resposta.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resposta))) {
    throw new Error('SMTP_REPLY_TO deve conter um endereço de e-mail válido.');
  }
  if (!producao) return;
  if (![env.FRONTEND_URL, env.CORS_ORIGIN].every(value => {
    try { return new URL(value).protocol === 'https:'; } catch { return false; }
  })) throw new Error('FRONTEND_URL e CORS_ORIGIN devem usar HTTPS em produção.');
  if (String(env.DB_USER || 'root').toLowerCase() === 'root' || String(env.DB_PASSWORD || '').length < 12) {
    throw new Error('Use um usuário MySQL dedicado e DB_PASSWORD forte em produção.');
  }
  if (!env.SMTP_USER || !env.SMTP_PASSWORD || !env.SMTP_FROM) {
    throw new Error('Configure SMTP_USER, SMTP_PASSWORD e SMTP_FROM em produção.');
  }
}

module.exports = { validarConfiguracao };
