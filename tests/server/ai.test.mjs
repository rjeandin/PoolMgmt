import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

function setup(provider = 'gemini') {
  const w = world();
  const owner = w.as(OWNER);
  w.g.touchLogin(owner);
  const p = w.g.createPool(owner, { name: 'Desjoyaux', volume_m3: 48 });
  w.g.inviteAccount(owner, 'u@gmail.com');
  w.g.inviteMember(owner, p.id, 'u@gmail.com', 'user');
  w.g.inviteAccount(owner, 'r@gmail.com');
  w.g.inviteMember(owner, p.id, 'r@gmail.com', 'reader');
  w.g.saveAiSettings(owner, { provider, gemini_key: 'AIza-test-key-123', claude_key: 'sk-ant-test-key-123' });
  return { ...w, p, owner, user: w.as('u@gmail.com'), reader: w.as('r@gmail.com') };
}
const gemini = (text, extra = {}) => ({ status: 200, text: JSON.stringify({
  candidates: [{ content: { parts: [{ text }] }, ...extra }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 200 } }) });
const claude = (content, stop = 'end_turn', usage = {}) => ({ status: 200, text: JSON.stringify({
  content, stop_reason: stop, usage: { input_tokens: 1000, output_tokens: 500, ...usage } }) });
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/58BAwAI/AL+hc2rNAAAAABJRU5ErkJggg==';

test('réglages : propriétaire seul, clés jamais renvoyées', () => {
  const { g, owner, user } = setup();
  const s = g.getAiSettings(owner);
  assert.equal(s.has_gemini_key, true);
  assert.ok(!JSON.stringify(s).includes('AIza-test-key-123'));
  assert.throws(() => g.getAiSettings(user), codeIs('FORBIDDEN'));
  assert.throws(() => g.saveAiSettings(owner, { provider: 'openai' }), codeIs('VALIDATION'));
  assert.throws(() => g.saveAiSettings(owner, { cap_pool: -1 }), codeIs('VALIDATION'));
  assert.throws(() => g.saveAiSettings(owner, { gemini_key: 'a b' }), codeIs('VALIDATION'));
  g.saveAiSettings(owner, { gemini_key: null });
  assert.equal(g.getAiSettings(owner).has_gemini_key, false);
  // Réponse de l'API : la clé n'apparaît nulle part
  const r = g.handle({ action: 'saveAiSettings', clientVersion: g.APP_VERSION, payload: { claude_key: 'sk-ant-other-key-456' } }, owner, { verify: () => ({ email: OWNER }) });
  assert.ok(!JSON.stringify(r).includes('sk-ant-other-key-456'));
});

test('lecture d\'image (Gemini) : valeurs validées, rien d\'enregistré, usage journalisé', () => {
  const w = setup();
  const att = w.g.uploadAttachment(w.user, w.p.id, { mime: 'image/png', base64: PNG, kind: 'measurement_photo' });
  w.http.handler = () => gemini(JSON.stringify({ source: 'spintouch', taken_at: '2026-08-11T09:30', values: [
    { param: 'ph', value: 7.9 }, { param: 'phos', value: 3705 }, { param: 'cc', value: 1.1 }, { param: 'fc', value: 999 }, { param: 'zz', value: 1 }],
    unreadable: ['Cuivre'], note: '' }));
  const r = w.g.aiReadImage(w.user, w.p.id, att.id);
  assert.deepEqual({ ...r.values }, { ph: 7.9, phos: 3705 });
  assert.equal(r.source, 'spintouch');
  assert.equal(r.taken_at, '2026-08-11T09:30');
  assert.ok(r.unreadable.includes('Chlore libre'));
  const call = w.http.calls[0];
  assert.match(call.url, /generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-flash-latest:generateContent/);
  assert.equal(call.headers['x-goog-api-key'], 'AIza-test-key-123');
  assert.equal(call.body.contents[0].parts[0].inline_data.mime_type, 'image/png');
  assert.equal(w.store.select('ai_usage').length, 1);
  assert.equal(w.store.select('ai_usage')[0].kind, 'image');
  assert.throws(() => w.g.aiReadImage(w.reader, w.p.id, att.id), codeIs('FORBIDDEN'));
});

test('plafonds : par utilisateur, par piscine, e-mail au propriétaire une seule fois', () => {
  const w = setup();
  w.g.saveAiSettings(w.owner, { cap_user: 2, cap_pool: 3 });
  w.http.handler = () => gemini('Diagnostic\n- ok');
  w.g.aiExpert(w.user, w.p.id, {});
  w.g.aiExpert(w.user, w.p.id, {});
  assert.throws(() => w.g.aiExpert(w.user, w.p.id, {}), codeIs('QUOTA'));
  assert.throws(() => w.g.aiExpert(w.user, w.p.id, {}), codeIs('QUOTA'));
  assert.equal(w.mails.filter((m) => /quota IA/i.test(m.subject)).length, 1);
  w.g.aiExpert(w.owner, w.p.id, {}); // le propriétaire n'a pas de plafond personnel
  assert.throws(() => w.g.aiExpert(w.owner, w.p.id, {}), codeIs('QUOTA'), 'plafond de la piscine');
  w.days(1);
  w.g.aiExpert(w.user, w.p.id, {});
  assert.equal(w.http.calls.length, 4);
});

test('analyse approfondie (Claude) : en-têtes, contexte, effort, fallbacks, budget en €', () => {
  const w = setup('claude');
  w.g.addMeasurement(w.user, w.p.id, { source: 'manual', values: { ph: 7.9, fc: 0.5 } });
  w.http.handler = () => claude([{ type: 'thinking', thinking: '' }, { type: 'text', text: 'Diagnostic\n- pH trop haut' }]);
  const r = w.g.aiExpert(w.user, w.p.id, { days: [{ date: '2026-12-14', tmax: 9, tmin: 2, rain: 0, code: 3, evil: '<x>' }], advice: ['pH trop haut (7,9)'] });
  assert.match(r.text, /pH trop haut/);
  const c = w.http.calls[0];
  assert.equal(c.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(c.headers['x-api-key'], 'sk-ant-test-key-123');
  assert.equal(c.headers['anthropic-version'], '2026-10-21');
  assert.equal(c.body.model, 'claude-opus-5-5');
  assert.equal(c.body.output_config.effort, 'medium');
  assert.equal(c.body.fallbacks, 'default');
  assert.equal(c.body.thinking, undefined);
  const text = c.body.messages[0].content[0].text;
  assert.match(text, /"ph":7\.9/);
  assert.match(text, /pH trop haut \(7,9\)/);
  assert.ok(!text.includes('evil'));
  // 1000 × 3,7 + 500 × 18,5 par million = 0,01295 €
  assert.equal(Number(w.store.select('ai_usage')[0].cost_eur), 0.01295);
  // Chaque appel réserve 0,05 € avant de partir, puis la réservation est remplacée par le coût réel.
  w.g.saveAiSettings(w.owner, { cap_eur: 0.07 });
  w.g.aiExpert(w.user, w.p.id, {});
  assert.throws(() => w.g.aiExpert(w.user, w.p.id, {}), codeIs('QUOTA'));
});

test('budget en € : deux appels simultanés ne dépassent pas le budget', () => {
  const w = setup('claude');
  w.g.saveAiSettings(w.owner, { cap_eur: 0.08 });
  const ctx = w.user;
  w.g.aiReserve(ctx, w.p.id); // premier appel en cours, pas encore terminé
  assert.throws(() => w.g.aiReserve(ctx, w.p.id), codeIs('QUOTA'));
});

test('fiche automatique (Claude, recherche web, pause_turn) : champs bornés et sources', () => {
  const w = setup('claude');
  let n = 0;
  w.http.handler = () => (n++ === 0
    ? claude([{ type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'Chlorilong Summer' } },
      { type: 'web_search_tool_result', tool_use_id: 's1', content: [{ type: 'web_search_result', url: 'https://www.bayrol.fr/chlorilong', title: 'Bayrol' }, { url: 'javascript:alert(1)' }] }],
    'pause_turn', { server_tool_use: { web_search_requests: 1 } })
    : claude([{ type: 'text', text: 'Voici : ```json\n{"name":"Chlorilong Summer","brand":"Bayrol","category":"chlorine_slow","form":"tablet","active_ingredient":"trichloro-isocyanurique","concentration":"90 %","ref_dose":"1 galet de 250 g pour 25 m³ par semaine","notes":"","found":true}\n```' }]));
  const r = w.g.aiLookup(w.owner, w.p.id, { kind: 'product', query: 'Bayrol Chlorilong Summer' });
  assert.equal(r.fields.category, 'chlorine_slow');
  assert.equal(r.fields.form, 'tablet');
  assert.deepEqual([...r.sources.map((s) => s.url)], ['https://www.bayrol.fr/chlorilong']);
  assert.equal(w.http.calls.length, 2);
  assert.equal(w.http.calls[0].body.tools[0].type, 'web_search_20260318');
  assert.equal(w.http.calls[1].body.messages[1].role, 'assistant');
  assert.equal(Number(w.store.select('ai_usage')[0].searches), 1);
  assert.throws(() => w.g.aiLookup(w.user, w.p.id, { kind: 'product', query: 'x y' }), codeIs('FORBIDDEN'));
  assert.throws(() => w.g.aiLookup(w.owner, w.p.id, { kind: 'pump', query: 'x y' }), codeIs('VALIDATION'));
  n = 1;
  w.http.handler = () => claude([{ type: 'text', text: '{"model":"Zodiac Alpha iQ","cycle_min":99999,"notes":"fond, parois"}' }]);
  const robot = w.g.aiLookup(w.owner, w.p.id, { kind: 'robot', query: 'Zodiac Alpha iQ' });
  assert.deepEqual({ ...robot.fields }, { notes: 'fond, parois', model: 'Zodiac Alpha iQ', cycle_min: null });
});

test('erreurs du fournisseur : message clair, appel journalisé en erreur', () => {
  const w = setup();
  w.http.handler = () => ({ status: 401, text: '{}' });
  assert.throws(() => w.g.aiExpert(w.user, w.p.id, {}), (e) => e.code === 'AI_ERROR' && /Clé IA refusée/.test(e.message));
  w.http.handler = () => ({ status: 200, text: 'pas du json' });
  assert.throws(() => w.g.aiExpert(w.user, w.p.id, {}), codeIs('AI_ERROR'));
  w.http.handler = () => { throw new Error('Timeout'); };
  assert.throws(() => w.g.aiExpert(w.user, w.p.id, {}), (e) => e.code === 'AI_ERROR' && /ne répond pas/.test(e.message));
  assert.deepEqual([...w.store.select('ai_usage').map((u) => u.status === 'ok')], [false, false, false]);
  w.g.saveAiSettings(w.owner, { gemini_key: null });
  assert.throws(() => w.g.aiExpert(w.user, w.p.id, {}), (e) => e.code === 'AI_ERROR' && /non configurée/.test(e.message));
  assert.equal(w.g.getPoolDetails(w.user, w.p.id).ai_enabled, false);
});

test('test de configuration et usage du mois', () => {
  const w = setup();
  w.http.handler = () => gemini('OK');
  assert.equal(w.g.aiTest(w.owner).reply, 'OK');
  const u = w.g.aiUsage(w.owner);
  assert.equal(u.today.calls, 1);
  assert.equal(u.month.length, 1);
  assert.throws(() => w.g.aiUsage(w.user), codeIs('FORBIDDEN'));
});

test('relecture : échec d\'e-mail au quota sans effet, coût partiel compté', () => {
  const w = setup('claude');
  w.g.saveAiSettings(w.owner, { cap_user: 0 });
  // e-mail en panne : le message de quota arrive quand même
  const ctx = { ...w.user, mailer: { send: () => { throw new Error('quota mail'); } } };
  assert.throws(() => w.g.aiExpert(ctx, w.p.id, {}), codeIs('QUOTA'));
  w.g.saveAiSettings(w.owner, { cap_user: 10 });
  let n = 0;
  w.http.handler = () => (n++ === 0 ? claude([{ type: 'text', text: '' }], 'pause_turn', { server_tool_use: { web_search_requests: 1 } }) : { status: 500, text: '' });
  assert.throws(() => w.g.aiLookup(w.owner, w.p.id, { kind: 'product', query: 'Phos-Out' }), codeIs('AI_ERROR'));
  const u = w.store.select('ai_usage').at(-1);
  assert.equal(Number(u.tokens_in), 1000);
  assert.equal(Number(u.searches), 1);
  assert.ok(Number(u.cost_eur) > 0);
});
