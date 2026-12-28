// IA : réglages (propriétaire), plafonds journaliers, fournisseurs Gemini et Claude (spec § 9),
// lecture d'image, analyse approfondie et fiche automatique (spec § 7.2).
// Les clés restent dans les propriétés du script (ctx.secrets) et ne sont jamais renvoyées à la page.

var AI_PROVIDERS = ['gemini', 'claude'];
var AI_DEFAULTS = {
  provider: 'gemini',
  gemini_model: 'gemini-flash-latest',
  claude_model: 'claude-opus-5-5',
  cap_pool: 20, cap_user: 10, cap_total: 50, cap_eur: 0.5,
  // € par million de jetons (entrée, sortie) et € par recherche web. Gemini gratuit : 0.
  price_gemini_in: 0, price_gemini_out: 0, price_gemini_search: 0,
  price_claude_in: 3.7, price_claude_out: 18.5, price_claude_search: 0.0093,
};
var AI_KEY_NAMES = { gemini: 'GEMINI_API_KEY', claude: 'ANTHROPIC_API_KEY' };
var AI_LOOKUP_KINDS = ['product', 'robot', 'heat_pump', 'ph_regulation', 'treatment', 'cover'];
var AI_IMAGE_SOURCES = ['spintouch', 'scuba3s', 'iopool', 'strip', 'other'];

function aiSettings(ctx) {
  var raw = ctx.secrets.get('AI_SETTINGS');
  var s = {};
  try { s = raw ? JSON.parse(raw) : {}; } catch (e) { s = {}; }
  return Object.assign({}, AI_DEFAULTS, s);
}

function aiKey(ctx, provider) {
  return ctx.secrets.get(AI_KEY_NAMES[provider]) || '';
}

function aiEnabled(ctx) {
  return !!aiKey(ctx, aiSettings(ctx).provider);
}

/** Réglages pour l'écran Admin : jamais la valeur des clés, seulement leur présence. */
function getAiSettings(ctx) {
  requireOwner(ctx);
  var s = aiSettings(ctx);
  return Object.assign({}, s, { has_gemini_key: !!aiKey(ctx, 'gemini'), has_claude_key: !!aiKey(ctx, 'claude'), prompt_version: PROMPT_VERSION });
}

function saveAiSettings(ctx, p) {
  requireOwner(ctx);
  p = p || {};
  var s = aiSettings(ctx);
  if (p.provider !== undefined) { check(AI_PROVIDERS.indexOf(p.provider) >= 0, 'Fournisseur inconnu'); s.provider = p.provider; }
  ['gemini_model', 'claude_model'].forEach(function (k) {
    if (p[k] === undefined) return;
    check(typeof p[k] === 'string' && /^[a-z0-9][a-z0-9.\-]{2,59}$/.test(p[k]), 'Nom de modèle invalide');
    s[k] = p[k];
  });
  [['cap_pool', 0, 1000], ['cap_user', 0, 1000], ['cap_total', 0, 5000]].forEach(function (r) {
    if (p[r[0]] === undefined) return;
    check(typeof p[r[0]] === 'number' && p[r[0]] === Math.floor(p[r[0]]) && p[r[0]] >= r[1] && p[r[0]] <= r[2], 'Plafond invalide');
    s[r[0]] = p[r[0]];
  });
  ['cap_eur', 'price_gemini_in', 'price_gemini_out', 'price_gemini_search', 'price_claude_in', 'price_claude_out', 'price_claude_search'].forEach(function (k) {
    if (p[k] === undefined) return;
    check(typeof p[k] === 'number' && isFinite(p[k]) && p[k] >= 0 && p[k] <= 1000, 'Montant invalide');
    s[k] = p[k];
  });
  var clean = {};
  Object.keys(AI_DEFAULTS).forEach(function (k) { clean[k] = s[k]; });
  ctx.secrets.set('AI_SETTINGS', JSON.stringify(clean));
  ['gemini', 'claude'].forEach(function (prov) {
    var key = p[prov + '_key'];
    if (key === null) { ctx.secrets.del(AI_KEY_NAMES[prov]); audit(ctx, 'ai.key_removed', prov, ''); }
    else if (key !== undefined && key !== '') {
      check(typeof key === 'string' && /^[\x21-\x7e]{10,300}$/.test(key), 'Clé invalide');
      ctx.secrets.set(AI_KEY_NAMES[prov], key);
      audit(ctx, 'ai.key_set', prov, '');
    }
  });
  audit(ctx, 'ai.settings', '', '');
  return getAiSettings(ctx);
}

// ---------- Plafonds ----------

function aiCounters(ctx) {
  var day = localDay(ctx.now());
  var c = null;
  try { c = JSON.parse(ctx.secrets.get('AI_COUNTERS') || 'null'); } catch (e) { c = null; }
  if (!c || c.day !== day) c = { day: day, total: 0, eur: 0, pools: {}, users: {}, alerted: false };
  return c;
}

/** Réserve un appel avant de l'envoyer ; refuse si un plafond du jour est atteint. */
// Coût réservé avant chaque appel (pire cas raisonnable), puis ajusté au coût réel :
// plusieurs appels simultanés ne peuvent plus dépasser le budget du jour.
var AI_RESERVE_EUR = 0.05;

function aiQuotaError(ctx, c, why) {
  if (!c.alerted) {
    c.alerted = true;
    // Un échec d'envoi (quota d'e-mails) ne doit pas masquer le message de quota.
    try { notifyNow(ctx, normalizeEmail(ctx.config.ownerEmail), { type: 'owner', title: 'Quota IA du jour atteint',
      text: 'Le ' + why + ' est atteint pour aujourd\'hui (' + c.total + ' appels, ' + c.eur.toFixed(2) + ' €).\n' +
        'Les conseils de base restent disponibles. Réglages : écran Admin de ' + ctx.config.appUrl }); } catch (mailErr) { /* ignoré */ }
  }
  ctx.secrets.set('AI_COUNTERS', JSON.stringify(c));
  return new AppError('QUOTA', 'Quota IA du jour atteint (' + why + ') : les conseils de base restent disponibles.');
}

function aiReserve(ctx, poolId) {
  var s = aiSettings(ctx);
  return ctx.withLock(function () {
    var c = aiCounters(ctx);
    var why = '';
    if (c.total >= s.cap_total) why = 'plafond global';
    else if (poolId && (c.pools[poolId] || 0) >= s.cap_pool) why = 'plafond de la piscine';
    else if ((c.users[ctx.actor] || 0) >= s.cap_user && !isOwner(ctx)) why = 'plafond par utilisateur';
    else if (s.cap_eur > 0 && c.eur + AI_RESERVE_EUR > s.cap_eur) why = 'budget du jour';
    if (why) throw aiQuotaError(ctx, c, why);
    c.total++;
    c.eur = Math.round((c.eur + AI_RESERVE_EUR) * 1e5) / 1e5;
    if (poolId) c.pools[poolId] = (c.pools[poolId] || 0) + 1;
    c.users[ctx.actor] = (c.users[ctx.actor] || 0) + 1;
    ctx.secrets.set('AI_COUNTERS', JSON.stringify(c));
    return true;
  });
}

function aiCost(s, provider, r) {
  return (r.tokensIn * s['price_' + provider + '_in'] + r.tokensOut * s['price_' + provider + '_out']) / 1e6 + (r.searches || 0) * s['price_' + provider + '_search'];
}

function aiRecord(ctx, poolId, kind, provider, model, r, status) {
  var s = aiSettings(ctx);
  var cost = r ? Math.round(aiCost(s, provider, r) * 1e5) / 1e5 : 0;
  ctx.withLock(function () {
    var c = aiCounters(ctx);
    // La réservation faite par aiReserve est remplacée par le coût réel.
    c.eur = Math.max(0, Math.round((c.eur - AI_RESERVE_EUR + cost) * 1e5) / 1e5);
    ctx.secrets.set('AI_COUNTERS', JSON.stringify(c));
    ctx.store.insert('ai_usage', newRow(ctx, { day: localDay(ctx.now()), pool_id: poolId || '', email: ctx.actor, provider: provider, model: model,
      kind: kind, tokens_in: r ? r.tokensIn : 0, tokens_out: r ? r.tokensOut : 0, searches: r ? (r.searches || 0) : 0, cost_eur: cost,
      status: status, prompt_version: PROMPT_VERSION }));
  });
  return cost;
}

/** Usage : aujourd'hui (compteurs) et par jour sur le mois en cours (journal ai_usage). */
function aiUsage(ctx) {
  requireOwner(ctx);
  var c = aiCounters(ctx);
  var month = c.day.slice(0, 7);
  var byDay = {};
  ctx.store.select('ai_usage', function (u) { return String(u.day).slice(0, 7) === month; }).forEach(function (u) {
    var d = byDay[u.day] || (byDay[u.day] = { day: u.day, calls: 0, eur: 0, errors: 0 });
    d.calls++; d.eur = Math.round((d.eur + Number(u.cost_eur || 0)) * 1e5) / 1e5;
    if (u.status !== 'ok') d.errors++;
  });
  return { today: { day: c.day, calls: c.total, eur: c.eur }, month: Object.keys(byDay).sort().map(function (k) { return byDay[k]; }) };
}

// ---------- Fournisseurs ----------

/**
 * Appel commun. req = {system, text, image?: {mime, base64}, schema?: objet JSON Schema, search?: bool, effort?: 'low'|'medium'}.
 * Renvoie {text, tokensIn, tokensOut, searches, sources: [{url, title}]}.
 */
function aiCall(ctx, poolId, kind, req) {
  var s = aiSettings(ctx);
  var provider = s.provider;
  var key = aiKey(ctx, provider);
  if (!key) throw new AppError('AI_ERROR', 'IA non configurée : le propriétaire doit enregistrer une clé dans l\'écran Admin.');
  var model = s[provider + '_model'];
  aiReserve(ctx, poolId);
  var r;
  try {
    r = provider === 'claude' ? callClaude(ctx, key, model, req) : callGemini(ctx, key, model, req);
  } catch (e) {
    // Jetons déjà consommés avant l'erreur (recherche web en plusieurs tours) : comptés quand même.
    aiRecord(ctx, poolId, kind, provider, model, e && e.partial ? e.partial : null, e && e.code === 'AI_ERROR' ? e.message.slice(0, 80) : 'error');
    if (e && e.name === 'AppError') throw e;
    throw new AppError('AI_ERROR', 'Le service IA ne répond pas. Réessayez plus tard.');
  }
  aiRecord(ctx, poolId, kind, provider, model, r, 'ok');
  r.provider = provider;
  r.model = model;
  return r;
}

function aiHttpError(status) {
  if (status === 401 || status === 403) return new AppError('AI_ERROR', 'Clé IA refusée par le fournisseur (vérifiez-la dans l\'écran Admin).');
  if (status === 429) return new AppError('AI_ERROR', 'Le fournisseur IA limite les appels pour le moment (quota gratuit ?). Réessayez plus tard.');
  if (status === 404) return new AppError('AI_ERROR', 'Modèle IA introuvable : vérifiez son nom dans l\'écran Admin.');
  return new AppError('AI_ERROR', 'Le service IA a renvoyé une erreur (' + status + ').');
}

function aiPost(ctx, url, headers, body) {
  var res = ctx.http.fetch(url, { method: 'post', contentType: 'application/json', headers: headers, payload: JSON.stringify(body) });
  if (res.status < 200 || res.status >= 300) throw aiHttpError(res.status);
  try { return JSON.parse(res.text); } catch (e) { throw new AppError('AI_ERROR', 'Réponse IA illisible.'); }
}

function callGemini(ctx, key, model, req) {
  var parts = [];
  if (req.image) parts.push({ inline_data: { mime_type: req.image.mime, data: req.image.base64 } });
  parts.push({ text: req.text });
  var body = { system_instruction: { parts: [{ text: req.system }] }, contents: [{ role: 'user', parts: parts }], generationConfig: {} };
  if (req.search) body.tools = [{ google_search: {} }];
  else if (req.schema) body.generationConfig.responseMimeType = 'application/json';
  var j = aiPost(ctx, 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent',
    { 'x-goog-api-key': key }, body);
  var cand = (j.candidates || [])[0];
  if (!cand || !cand.content) throw new AppError('AI_ERROR', 'L\'IA n\'a pas pu répondre' + (j.promptFeedback && j.promptFeedback.blockReason ? ' (contenu bloqué).' : '.'));
  var text = (cand.content.parts || []).filter(function (p) { return typeof p.text === 'string' && !p.thought; }).map(function (p) { return p.text; }).join('');
  var u = j.usageMetadata || {};
  var chunks = (cand.groundingMetadata && cand.groundingMetadata.groundingChunks) || [];
  var queries = (cand.groundingMetadata && cand.groundingMetadata.webSearchQueries) || [];
  return {
    text: text,
    tokensIn: Number(u.promptTokenCount || 0),
    tokensOut: Number(u.candidatesTokenCount || 0) + Number(u.thoughtsTokenCount || 0),
    searches: queries.length,
    sources: chunks.filter(function (c) { return c.web && c.web.uri; }).map(function (c) { return { url: c.web.uri, title: c.web.title || '' }; }),
  };
}

function callClaude(ctx, key, model, req) {
  var content = [];
  if (req.image) content.push({ type: 'image', source: { type: 'base64', media_type: req.image.mime, data: req.image.base64 } });
  content.push({ type: 'text', text: req.text });
  var messages = [{ role: 'user', content: content }];
  var body = { model: model, max_tokens: 16000, system: req.system, messages: messages, output_config: { effort: req.effort || 'low' }, fallbacks: 'default' };
  if (req.schema && !req.search) body.output_config.format = { type: 'json_schema', schema: req.schema };
  if (req.search) body.tools = [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3 }];
  var headers = { 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'server-side-fallback-2026-07-01' };
  var out = { text: '', tokensIn: 0, tokensOut: 0, searches: 0, sources: [] };
  // pause_turn : la recherche web peut demander de relancer la même conversation (3 fois au plus).
  for (var turn = 0; turn < 3; turn++) {
    var j;
    try { j = aiPost(ctx, 'https://api.anthropic.com/v1/messages', headers, body); } catch (err) {
      if (turn > 0 && err) err.partial = out;
      throw err;
    }
    var u = j.usage || {};
    out.tokensIn += Number(u.input_tokens || 0) + Number(u.cache_read_input_tokens || 0) + Number(u.cache_creation_input_tokens || 0);
    out.tokensOut += Number(u.output_tokens || 0);
    out.searches += Number((u.server_tool_use && u.server_tool_use.web_search_requests) || 0);
    if (j.stop_reason === 'refusal') throw new AppError('AI_ERROR', 'L\'IA a refusé de répondre à cette demande.');
    (j.content || []).forEach(function (b) {
      if (b.type === 'text') out.text += b.text;
      if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) {
        b.content.forEach(function (r) { if (r.url) out.sources.push({ url: r.url, title: r.title || '' }); });
      }
    });
    if (j.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: j.content });
  }
  return out;
}

/** Extrait le premier objet JSON d'un texte (l'IA ajoute parfois un bloc de code). */
function aiJson(text) {
  var t = String(text || '');
  var a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new AppError('AI_ERROR', 'Réponse IA inattendue : réessayez.');
  try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { throw new AppError('AI_ERROR', 'Réponse IA inattendue : réessayez.'); }
}

function cleanSources(list) {
  var seen = {};
  return (list || []).filter(function (s) {
    if (!/^https?:\/\//.test(String(s.url)) || seen[s.url]) return false;
    seen[s.url] = true;
    return true;
  }).slice(0, 5).map(function (s) { return { url: String(s.url).slice(0, 500), title: String(s.title || '').slice(0, 120) }; });
}

// ---------- Usages ----------

// Fonctions (et non variables) : PARAMS et PRODUCT_CATEGORIES sont définis dans des fichiers chargés après celui-ci.
function aiReadable() { return PARAMS.filter(function (p) { return p[5] !== 'calc'; }).map(function (p) { return p[0]; }); }

function aiImageSchema() {
  return {
  type: 'object', additionalProperties: false,
  required: ['source', 'taken_at', 'values', 'unreadable', 'note'],
  properties: {
    source: { type: 'string', enum: AI_IMAGE_SOURCES },
    taken_at: { type: ['string', 'null'] },
    values: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['param', 'value'],
      properties: { param: { type: 'string', enum: aiReadable() }, value: { type: 'number' }, bound: { type: 'string' } } } },
    unreadable: { type: 'array', items: { type: 'string' } },
    note: { type: 'string' },
  },
  };
}

/** Lit une photo de mesure déjà enregistrée ; renvoie des valeurs à valider dans le formulaire (rien n'est enregistré). */
function aiReadImage(ctx, poolId, attachmentId) {
  requirePoolRole(ctx, poolId, 'user');
  var a = findAttachment(ctx, poolId, attachmentId);
  var img = ctx.files.read(a.file_id);
  var r = aiCall(ctx, poolId, 'image', {
    system: PROMPT_IMAGE, image: { mime: a.mime, base64: img.base64 }, schema: aiImageSchema(), effort: 'low',
    text: 'Relève les valeurs de cette analyse. Réponds avec un JSON de la forme ' +
      '{"source": "spintouch|scuba3s|iopool|strip|other", "taken_at": "AAAA-MM-JJTHH:MM" ou null, "values": [{"param": "ph", "value": 7.4, "bound": ""}], "unreadable": [], "note": ""}. ' +
      'Paramètres possibles : ' + aiReadable().join(', ') + '.',
  });
  var j = aiJson(r.text);
  var values = {};
  var unreadable = (Array.isArray(j.unreadable) ? j.unreadable : []).map(function (x) { return String(x).slice(0, 40); }).slice(0, 20);
  (Array.isArray(j.values) ? j.values : []).forEach(function (v) {
    var p = v && PARAM_INDEX[v.param];
    if (!p || aiReadable().indexOf(v.param) < 0) return;
    // « <20 » ou « >120 » : renvoyé tel quel à la page, qui le met dans le champ.
    if (typeof v.value === 'number' && isFinite(v.value) && v.value >= p[3] && v.value <= p[4]) values[v.param] = (v.bound === '<' || v.bound === '>') ? v.bound + v.value : v.value;
    else unreadable.push(p[1]);
  });
  var takenAt = null;
  if (typeof j.taken_at === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(j.taken_at)) {
    var d = new Date(j.taken_at.slice(0, 16));
    if (!isNaN(d.getTime()) && d.getTime() <= ctx.now().getTime() + 60000) takenAt = j.taken_at.slice(0, 16);
  }
  return { values: values, source: AI_IMAGE_SOURCES.indexOf(j.source) >= 0 ? j.source : 'other', taken_at: takenAt,
    unreadable: unreadable, note: String(j.note || '').slice(0, 300), provider: r.provider, model: r.model };
}

/** Analyse approfondie : contexte résumé de la piscine sur 30 jours + météo et conseils automatiques fournis par la page. */
function aiExpert(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'user');
  var p = payload || {};
  var details = getPoolDetails(ctx, poolId);
  var journal = listJournal(ctx, poolId, {});
  var days = (Array.isArray(p.days) ? p.days : []).slice(0, 7).map(function (d) {
    var o = {};
    ['date', 'tmax', 'tmin', 'rain', 'code', 'uv'].forEach(function (k) {
      if (k === 'date' ? /^\d{4}-\d{2}-\d{2}$/.test(String(d && d[k])) : (typeof (d && d[k]) === 'number' && isFinite(d[k]))) o[k] = d[k];
    });
    return o;
  });
  var advice = (Array.isArray(p.advice) ? p.advice : []).slice(0, 20).map(function (a) { return String(a).slice(0, 200); });
  var pool = details.pool;
  var context = {
    aujourd_hui: localDay(ctx.now()),
    bassin: { volume_m3: pool.volume_m3, forme: pool.shape, saison: pool.season_state, heures_creuses: pool.offpeak },
    equipements: details.equipment, traitement_en_vigueur: details.regime || 'non renseigné',
    produits: details.products.filter(function (x) { return !x.deleted; }).map(function (x) {
      return { nom: x.name, marque: x.brand, categorie: x.category, forme: x.form, concentration: x.concentration, dose: x.ref_dose };
    }),
    plages_cibles: details.bands, dernieres_valeurs: details.latest,
    mesures_30j: journal.measurements.slice(-60).map(function (m) { return { le: m.taken_at, source: m.source, valeurs: m.values, hors_limite_appareil: m.qualifiers || {}, note: m.note }; }),
    traitements_30j: journal.treatments.slice(-60).map(function (t) { return { le: t.done_at, produit: t.product_name, quantite: t.quantity, unite: t.unit, motif: t.reason, j1: t.obs_d1, j2: t.obs_d2 }; }),
    entretien_30j: journal.maintenance.slice(-60).map(function (m) { return { le: m.done_at, type: m.type, note: m.note }; }),
    meteo_prevue: days, conseils_automatiques: advice,
  };
  var r = aiCall(ctx, poolId, 'expert', {
    system: PROMPT_EXPERT, effort: 'medium',
    text: 'Données de la piscine (JSON) :\n' + JSON.stringify(context) + '\n\nFais le diagnostic et le plan d\'action.' +
      (p.question ? '\nQuestion du propriétaire : ' + String(p.question).slice(0, 500) : ''),
  });
  var text = String(r.text || '').trim().slice(0, 6000);
  if (!text) throw new AppError('AI_ERROR', 'L\'IA n\'a rien répondu : réessayez.');
  return { text: text, provider: r.provider, model: r.model, at: nowIso(ctx) };
}

function aiLookupFields() {
  return {
  product: '{"name": "", "brand": "", "category": "' + PRODUCT_CATEGORIES.join('|') + '", "form": "' + PRODUCT_FORMS.join('|') +
    '", "active_ingredient": "", "concentration": "", "ref_dose": "dose de la notice, ex. 100 mL pour 10 m³", "notes": "précautions, incompatibilités"}',
  robot: '{"model": "", "cycle_min": nombre ou null, "notes": "fond / parois / ligne d\'eau, filtre…"}',
  heat_pump: '{"power_kw": puissance de chauffe en kW ou null, "notes": "modèle, COP, plage de fonctionnement"}',
  ph_regulation: '{"container_l": contenance du bidon en L ou null, "notes": "débit, produit compatible"}',
  treatment: '{"container_l": contenance en L ou null, "notes": "dosage, compatibilités"}',
  cover: '{"model": "", "color": "couleur", "thickness_um": épaisseur en microns ou null, "heat_gain_c": gain de température annoncé en °C ou null, "evaporation_pct": réduction de l\'évaporation en % ou null, "notes": "effet sur les algues (photosynthèse), usage été / hiver"}',
  };
}

/** Fiche automatique : recherche internet, champs proposés avec leurs sources (rien n'est enregistré). */
function aiLookup(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'admin');
  var p = payload || {};
  check(AI_LOOKUP_KINDS.indexOf(p.kind) >= 0, 'Type de fiche inconnu');
  var q = String(p.query || '').trim();
  check(q.length >= 2 && q.length <= 100 && !/[\u0000-\u001f\u007f]/.test(q), 'Référence : 2 à 100 caractères');
  var r = aiCall(ctx, poolId, 'lookup', {
    system: PROMPT_LOOKUP, search: true, effort: 'low',
    text: 'Référence : « ' + q + ' » (' + (p.kind === 'product' ? 'produit de traitement de piscine' : 'équipement de piscine : ' + p.kind) + ').\n' +
      'Réponds avec ce JSON : ' + aiLookupFields()[p.kind] + ', plus la clé "found": true ou false.',
  });
  var j = aiJson(r.text);
  var str = function (v, n) { return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : ''; };
  var num = function (v, lo, hi) { return typeof v === 'number' && isFinite(v) && v >= lo && v <= hi ? v : null; };
  var f;
  if (p.kind === 'product') {
    f = { name: str(j.name, 80) || q.slice(0, 80), brand: str(j.brand, 60), category: PRODUCT_CATEGORIES.indexOf(j.category) >= 0 ? j.category : 'other',
      form: PRODUCT_FORMS.indexOf(j.form) >= 0 ? j.form : 'other', active_ingredient: str(j.active_ingredient, 80), concentration: str(j.concentration, 40),
      ref_dose: str(j.ref_dose, 200), notes: str(j.notes, 500) };
  } else {
    f = { notes: str(j.notes, 200) };
    if (p.kind === 'robot') { f.model = str(j.model, 60) || q.slice(0, 60); f.cycle_min = num(j.cycle_min, 1, 600); }
    if (p.kind === 'heat_pump') f.power_kw = num(j.power_kw, 0, 100);
    if (p.kind === 'ph_regulation' || p.kind === 'treatment') f.container_l = num(j.container_l, 0, 1000);
    if (p.kind === 'cover') {
      f.model = str(j.model, 60) || q.slice(0, 60); f.color = str(j.color, 30);
      f.thickness_um = num(j.thickness_um, 0, 5000); f.heat_gain_c = num(j.heat_gain_c, 0, 15); f.evaporation_pct = num(j.evaporation_pct, 0, 100);
    }
  }
  return { fields: f, found: j.found !== false, sources: cleanSources(r.sources), provider: r.provider, model: r.model };
}

/** Test de la configuration par le propriétaire (un petit appel, compté). */
function aiTest(ctx) {
  requireOwner(ctx);
  var r = aiCall(ctx, '', 'test', { system: 'Réponds en un mot.', text: 'Réponds OK.', effort: 'low' });
  return { ok: true, reply: String(r.text || '').trim().slice(0, 40), provider: r.provider, model: r.model, tokens_in: r.tokensIn, tokens_out: r.tokensOut };
}
