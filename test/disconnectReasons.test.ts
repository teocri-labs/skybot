import assert from 'node:assert/strict'
import { test } from 'node:test'
import { explainConnectError, explainKick, kickText } from '../src/adapter/disconnectReasons.ts'

test('kick text comes out of chat components, JSON or not', () => {
  assert.equal(kickText('{"translate":"multiplayer.disconnect.not_whitelisted"}'), 'multiplayer.disconnect.not_whitelisted')
  assert.equal(kickText({ text: '', extra: [{ text: 'You are banned' }, ' for griefing'] }), 'You are banned  for griefing')
  assert.equal(kickText('Server closed'), 'Server closed')
})

test('common kicks get a hint', () => {
  assert.match(explainKick('{"translate":"multiplayer.disconnect.not_whitelisted"}'), /whitelist add/)
  assert.match(explainKick('{"translate":"multiplayer.disconnect.unverified_username"}'), /MC_AUTH=microsoft/)
  assert.match(explainKick({ translate: 'multiplayer.disconnect.outdated_client', with: ['26.3'] }), /ViaBackwards/)
  assert.equal(explainKick('Server closed'), 'Server closed')
})

test('connection errors name the likely cause', () => {
  const err = (code: string) => Object.assign(new Error(code), { code })
  assert.match(explainConnectError(err('ECONNREFUSED'), 'localhost', 25565), /server\/start\.sh/)
  assert.match(explainConnectError(err('ECONNREFUSED'), 'play.example.net', 25565), /MC_PORT/)
  assert.match(explainConnectError(err('EAI_FAIL'), 'server-pc', 25565), /Check MC_HOST/)
  assert.match(explainConnectError(err('EAI_FAIL'), 'bot@example.com', 25565), /looks like an email/)
  assert.match(explainConnectError(err('ETIMEDOUT'), '100.64.0.7', 25565), /tailscale status/)
  assert.match(explainConnectError(new Error('No data available for version 26.2'), 'x', 1), /ViaProxy/)
  assert.match(explainConnectError(new Error('Server version \'26.3\' is not supported.'), 'x', 1), /ViaProxy/)
})
