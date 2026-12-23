'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validarConfiguracao } = require('../scripts/configuracao');



const baseProducao = {
  ...process.env,
  NODE_ENV: 'production',
  AUTH_SECRET: 'uma-chave-realmente-aleatoria-com-mais-de-32-caracteres',
  FRONTEND_URL: 'https://autoassis.exemplo.com',
  CORS_ORIGIN: 'https://autoassis.exemplo.com',
  DB_USER: 'autoassis_app',
  DB_PASSWORD: 'senha-de-banco-forte-2026',
  SMTP_USER: 'smtp@exemplo.com',
  SMTP_PASSWORD: 'senha-smtp-forte',
  SMTP_FROM: 'Auto+Assis <smtp@exemplo.com>',
  SMTP_REPLY_TO: 'suporte@exemplo.com'
};

test('produção rejeita segredo de autenticação fraco', () => {
  assert.throws(() => validarConfiguracao({ ...baseProducao, AUTH_SECRET: 'curta' }), /AUTH_SECRET/i);
});
test('produção exige HTTPS', () => {
  assert.throws(() => validarConfiguracao({ ...baseProducao, FRONTEND_URL: 'http://autoassis.exemplo.com' }), /HTTPS/i);
});
test('produção aceita configuração mínima segura', () => {
  assert.doesNotThrow(() => validarConfiguracao(baseProducao));
});
test('rejeita SMTP_REPLY_TO inválido quando configurado', () => {
  assert.throws(() => validarConfiguracao({ ...baseProducao, SMTP_REPLY_TO: 'resposta-invalida' }), /SMTP_REPLY_TO/i);
});
test('inicialização real rejeita segredo fraco antes de carregar banco e HTTP', () => {
  const resultado = require('node:child_process').spawnSync(process.execPath, ['server.js'], {
    cwd: require('node:path').join(__dirname, '..'), env: { ...baseProducao, AUTH_SECRET: 'curta' },
    encoding: 'utf8', timeout: 30_000
  });
  assert.ifError(resultado.error);
  assert.equal(resultado.status, 1);
  assert.match(resultado.stderr, /AUTH_SECRET/i);
});
