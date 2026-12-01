/* Núcleo do jogo: as cinco peças que todos os sistemas usam.
   Holofote (3 pautas com temperatura) · Livro de Dívidas (públicas e de bastidor, cobradas na pior hora) ·
   Rivais (agem todo mês) · Rejeição (separada da intenção de voto) · Linhas Vermelhas (rompem alianças).
   A imprensa é jogável: antes de uma matéria contra você sair, a redação pede o "outro lado". */
PG.nucleo = (function () {
  var U = PG.util;
  function K() { return PG.carreira; }
  function pais(G) { return G.paises[G.jogador.pais]; }
  function decisao(G, d) { d.id = U.uid('dc'); d.t = G.t; G.decisoes = G.decisoes || []; G.decisoes.unshift(d); return d; }
  function pendente(G, tipo, ref) { return (G.decisoes || []).some(function (d) { return d.tipo === tipo && !d.feita && (ref == null || d.ref === ref); }); }
  function noticia(G, txt, val, tipo) { PG.mundo.noticia(G, G.jogador.pais, txt, tipo || 'jogador', { valencia: val }); }
  function sigla2(c, id) { var pa = U.byId(c.partidos, id); return pa ? pa.sigla : '?'; }
  function npc(G, id) { var c = pais(G); return U.byId(c.politicos || [], id); }

  // ===================== rejeição =====================
  function inicia(G) {
    var p = G.jogador; if (!p) return;
    if (p.rej == null) p.rej = Math.round(12 + (p.fama || 0) / 6);
    p.dividas = p.dividas || []; p.rivais = p.rivais || []; p.ameacas = p.ameacas || [];
    G.holofote = G.holofote || [];
    jornalistas(G, pais(G));
  }
  function rej(G, d, motivo) {
    var p = G.jogador; inicia(G);
    p.rej = U.clamp(p.rej + d, 0, 95);
    if (d >= 3 && motivo) K().registro(G, p, 'Rejeição sobe (' + U.sinal(Math.round(d), 0) + '): ' + motivo + '.');
  }
  // penalidade eleitoral: até 30% de rejeição é normal; acima disso vira teto
  // quem nomeia (chefe de governo, colegiados internacionais) evita nome queimado
  function fichaLimpa(G, p) {
    var quente = (G.holofote || []).some(function (x) { return x.alvo === 'jogador' && x.temp >= 3; });
    return U.clamp(1 - Math.max(0, (p.rej || 0) - 30) / 45, 0.06, 1) * (quente ? 0.45 : 1) * ((p.rep || 50) < 40 ? 0.6 : 1) * ((p.risco || 0) > 0.4 ? 0.6 : 1);
  }
  function penalRej(p, exec) { var r = p.rej || 0; return Math.max(0, r - 30) * (exec ? 0.55 : 0.28) + Math.max(0, r - 50) * (exec ? 0.5 : 0.2); }

  // ===================== jornalistas (fictícios) =====================
  var TIPOS_J = [
    { id: 'colunista', nome: 'colunista de bastidor', veic: ['tabloide', 'redes'] },
    { id: 'ancora', nome: 'âncora de telejornal', veic: ['tv'] },
    { id: 'economico', nome: 'repórter econômico(a)', veic: ['economico'] },
    { id: 'investigativo', nome: 'repórter investigativo(a)', veic: ['referencia'] }
  ];
  function jornalistas(G, c) {
    if (c.jornalistas) return c.jornalistas;
    var J = PG.imprensa.jornaisPais(c.id), nac = J.nacional || [], tv = (PG.corrida && PG.corrida.TV && PG.corrida.TV[c.id]) || [];
    function veiculo(t) {
      if (t === 'ancora') return tv.length ? tv[tv.length - 1] : 'TV aberta';
      var x = t === 'economico' ? nac.filter(function (j) { return j.tipo === 'economico'; })[0] : t === 'colunista' ? nac.filter(function (j) { return j.tipo === 'popular' || j.tipo === 'digital'; })[0] : nac.filter(function (j) { return j.tipo !== 'popular' && j.tipo !== 'economico'; })[0];
      return (x || nac[0] || { nome: 'jornal nacional' }).nome;
    }
    c.jornalistas = TIPOS_J.map(function (t) { return { id: U.uid('jn'), nome: U.nome(c.def.lang), tipo: t.id, papel: t.nome, veiculo: veiculo(t.id), conf: 0 }; });
    return c.jornalistas;
  }
  function jornalistaDe(G, veic) { var L = jornalistas(G, pais(G)); return L.filter(function (j) { var t = U.byId(TIPOS_J, j.tipo); return t && t.veic.indexOf(veic) >= 0; })[0] || L[0]; }
  function confia(G, jId, d) { var j = U.byId(jornalistas(G, pais(G)), jId); if (j) j.conf = U.clamp(j.conf + d, -3, 3); return j; }
  function avisado(G) { return jornalistas(G, pais(G)).some(function (j) { return j.conf >= 2; }) || (PG.equipe && PG.equipe.nivel(G, 'juridico') >= 3); }

  // ===================== holofote =====================
  var VEIC_NOME = { tabloide: 'tabloide', redes: 'redes sociais', economico: 'jornal econômico', referencia: 'jornal de referência', tv: 'telejornal' };
  var TEMP_NOME = ['', 'suspeita', 'vazamento', 'editorial', 'crise'];
  function pauta(G, o) {
    inicia(G);
    var H = G.holofote, p = G.jogador;
    var tx = String(o.txt).slice(0, 160).replace(/\s+$/, ''); if (!/[.!?]$/.test(tx)) tx += '.';
    var x = { id: U.uid('pt'), txt: tx, alvo: o.alvo || 'jogador', npc: o.npc || null, veiculo: o.veiculo || 'referencia', temp: o.temp || 1, grav: U.clamp(o.grav || 2, 1, 3), prova: !!o.prova, t: G.t, ult: G.t, origem: o.origem || '' };
    x.jorn = jornalistaDe(G, x.veiculo).id;
    if (H.length >= 3) {
      var menor = H.slice().sort(function (a, b) { return a.temp * a.grav - b.temp * b.grav; })[0];
      if (menor.temp * menor.grav >= x.temp * x.grav) { if (x.alvo === 'jogador') K().registro(G, p, 'Uma pauta contra você ("' + x.txt.slice(0, 60) + '…") foi abafada por assuntos maiores.'); return null; }
      G.holofote = H = H.filter(function (y) { return y !== menor; });
      if (menor.alvo === 'jogador') K().registro(G, p, 'A pauta "' + menor.txt.slice(0, 60) + '…" saiu do holofote, empurrada por um assunto maior.');
    }
    H.push(x);
    if (x.alvo === 'jogador') {
      var j = U.byId(jornalistas(G, pais(G)), x.jorn);
      decisao(G, { tipo: 'outrolado', ref: x.id, titulo: 'O outro lado', texto: (j ? j.nome + ', ' + j.papel + ' (' + j.veiculo + '), ' : 'A redação ') + 'liga antes do fechamento: vai publicar que ' + x.txt.charAt(0).toLowerCase() + x.txt.slice(1) + (x.prova ? ' Diz ter documentos.' : '') + ' Quer o seu posicionamento.', opcoes: opcoesOutroLado(G, x) });
    }
    return x;
  }
  function opcoesOutroLado(G, x) {
    var p = G.jogador, bode = bodes(G).length > 0, mun = municoes(G).length > 0;
    return [
      { k: 'assumir', txt: 'Assumir e pedir desculpas', d: 'Apanha forte agora; a história morre no mês que vem.' },
      { k: 'negar', txt: 'Negar e atacar o jornal', d: 'Sua base aplaude. Se houver prova, sai a parte 2 com o dobro de estrago.' },
      { k: 'bode', txt: 'Entregar um bode expiatório', d: bode ? 'Demite ' + bodes(G)[0].nome + ' para desviar a manchete. Ele(a) sai magoado(a).' : 'Você não tem assessor nem ministro para sacrificar.', ok: bode },
      { k: 'off', txt: 'Trocar de pauta em off', d: mun ? 'Entrega um furo verdadeiro sobre ' + municoes(G)[0].nome + '; sua matéria esfria.' : 'Você não tem nenhum furo verdadeiro para oferecer.', ok: mun }
    ];
  }
  function bodes(G) {
    var p = G.jogador, L = [], e = PG.equipe ? PG.equipe.lista(p) : {};
    Object.keys(e).forEach(function (f) { if (e[f]) L.push({ tipo: 'equipe', f: f, nome: e[f].nome }); });
    var c = pais(G);
    if (K().ehChefeGoverno(p, c)) (c.gov.ministros || []).slice(0, 2).forEach(function (m) { L.push({ tipo: 'ministro', area: m.area, nome: m.nome }); });
    return L;
  }
  // munição verdadeira: dossiês, rivais com pautas ou promessas quebradas, votos impopulares de rivais
  function municoes(G) {
    var p = G.jogador, c = pais(G), L = [];
    Object.keys(p.dossies || {}).forEach(function (id) { var n = U.byId(c.politicos || [], id); if (n) L.push({ id: id, nome: n.nome, tipo: 'dossie' }); });
    (p.rivais || []).forEach(function (id) { var n = U.byId(c.politicos || [], id); if (n && (n.munJog || 0) > 0) L.push({ id: id, nome: n.nome, tipo: 'contradicao' }); });
    return L;
  }
  function decidirOutroLado(G, d, k) {
    var p = G.jogador, x = (G.holofote || []).filter(function (y) { return y.id === d.ref; })[0];
    if (!x) return 'A pauta já saiu do noticiário.';
    x.resp = k;
    var j = U.byId(jornalistas(G, pais(G)), x.jorn), msg;
    if (k === 'assumir') {
      K().aplicaEf(G, p, { pop: -2 * x.grav, rep: 1 }, true); rej(G, x.grav * 1.5, 'você admitiu o erro');
      x.morre = G.t + 1; if (j && j.tipo === 'investigativo') confia(G, j.id, 1);
      p.cred = Math.min(100, (p.cred || 60) + 2);
      msg = 'Você assume. Apanha hoje, mas a pauta perde combustível e quem cobre o caso nota a honestidade.';
    } else if (k === 'negar') {
      K().aplicaEf(G, p, { fama: 2 }, true);
      if (x.prova) { x.parte2 = G.t + 1; x.grav = 3; if (j) confia(G, j.id, -2); msg = 'Você nega e ataca a redação. O jornal tem documentos: a parte 2 vem aí, mais forte.'; }
      else { x.morre = G.t + 2; if (j) confia(G, j.id, -1); rej(G, 1, 'ataque à imprensa'); msg = 'Você nega. Sem prova, a matéria sai fraca e morre logo; o jornalista não gostou.'; }
    } else if (k === 'bode') {
      var b = bodes(G)[0]; if (!b) return 'Não há ninguém para sacrificar.';
      if (b.tipo === 'equipe') { var ex = PG.equipe.lista(p)[b.f]; delete PG.equipe.lista(p)[b.f]; if (ex && ex.lealdade < 0.6) p.exAssessores = (p.exAssessores || []).concat([{ nome: ex.nome, t: G.t, magoa: 1 }]); }
      else { var c = pais(G); c.gov.ministros = (c.gov.ministros || []).filter(function (m) { return m.nome !== b.nome; }); c.aprovExtra = (c.aprovExtra || 0) - 0.5; }
      x.temp = Math.max(1, x.temp - 1); x.grav = Math.max(1, x.grav - 1); x.morre = G.t + 1;
      noticia(G, b.nome + ' deixa o cargo após reportagem; ' + p.nome + ' diz que "não sabia".', -0.3);
      msg = b.nome + ' cai no seu lugar. A manchete muda de alvo, mas agora existe alguém que sabe demais e tem mágoa.';
    } else {
      var m = municoes(G)[0]; if (!m) return 'Você não tem o que oferecer.';
      var n = npc(G, m.id);
      if (m.tipo === 'dossie') delete p.dossies[m.id]; else if (n) n.munJog = Math.max(0, (n.munJog || 0) - 1);
      x.temp = Math.max(1, x.temp - 1); x.morre = G.t + 1; if (j) confia(G, j.id, 1);
      if (n) pauta(G, { txt: n.nome + ' (' + PG.bast.sigla(pais(G), n.partido) + ') é alvo de reportagem: ' + (m.tipo === 'dossie' ? (p.dossies && p.dossies[m.id] ? p.dossies[m.id].podre : 'contradições no próprio histórico') : 'contradições entre discurso e votos'), alvo: 'npc', npc: n.id, veiculo: x.veiculo, grav: 2, prova: true });
      msg = 'O furo sobre ' + m.nome + ' vira a manchete; a sua matéria cai para a página de dentro. O jornalista fica te devendo.';
    }
    return msg;
  }
  function efeitoPauta(G, x) {
    var p = G.jogador, c = pais(G);
    var camp = p.candidatura && p.candidatura.t - G.t <= 3;
    var b = x.temp * x.grav * 0.5 * (x.veiculo === 'tv' ? (camp ? 1.8 : 1.2) : 1) * (x.parte2 ? 2 : 1);
    if (x.alvo === 'jogador') {
      var com = PG.equipe ? PG.equipe.nivel(G, 'comunicacao') : 0; b *= 1 - com * 0.06;
      if (x.veiculo === 'tabloide' || x.veiculo === 'redes') { K().aplicaEf(G, p, { pop: -Math.round(b) }, true); rej(G, b * 0.5); }
      else if (x.veiculo === 'tv') { K().aplicaEf(G, p, { pop: -Math.round(b * 0.8) }, true); rej(G, b * 0.4); }
      else if (x.veiculo === 'economico') { p.fundos = Math.max(0, p.fundos - Math.round(b * 12)); p.capital = Math.max(0, (p.capital || 0) - b); if (K().ehChefeGoverno(p, c)) PG.sis.choque(G, c, -0.12 * b, x.txt.slice(0, 50)); }
      else { p.cred = Math.max(0, (p.cred || 60) - b * 0.8); p.risco = Math.min(1, (p.risco || 0) + 0.008 * b); rej(G, b * 0.4); }
    } else if (x.alvo === 'npc') {
      var n = npc(G, x.npc); if (n) n.influencia = Math.max(1, n.influencia * (1 - 0.04 * x.temp));
    } else c.aprovExtra = (c.aprovExtra || 0) - 0.25 * b;
  }
  function holofoteMes(G) {
    var p = G.jogador, c = pais(G), H = G.holofote || [];
    H.forEach(function (x) {
      // sem resposta ao "outro lado": a matéria sai pior
      if (x.alvo === 'jogador' && !x.resp && G.t > x.t) { x.resp = 'silencio'; x.temp = Math.min(4, x.temp + 1); }
      if (x.parte2 && G.t >= x.parte2 && !x.parte2feita) { x.parte2feita = true; x.temp = Math.min(4, x.temp + 1); noticia(G, 'Parte 2: ' + (U.byId(jornalistas(G, c), x.jorn) || { veiculo: 'o jornal' }).veiculo + ' publica os documentos. ' + x.txt, -1.4); }
      var sobe = !x.morre && U.chance(0.25 + 0.12 * x.grav + (x.prova ? 0.15 : 0) - (PG.equipe ? PG.equipe.nivel(G, 'comunicacao') * 0.03 : 0));
      if (sobe && x.temp < 4) { x.temp++; x.ult = G.t; if (x.temp === 3 && x.alvo === 'jogador') noticia(G, 'Editorial: "' + p.nome + ' deve explicações ao país." O caso domina a semana.', -1.2); if (x.temp === 4 && x.alvo === 'jogador') crise(G, x); }
      else if (!sobe && G.t - x.ult >= 2 && !x.prova) { x.temp--; x.ult = G.t; }
      efeitoPauta(G, x);
    });
    G.holofote = H.filter(function (x) { return x.temp > 0 && !(x.morre && G.t >= x.morre && !x.parte2 || (x.parte2feita && G.t > x.parte2 + 1)) && G.t - x.t < 8; });
  }
  function crise(G, x) {
    var p = G.jogador, c = pais(G);
    p.partidoRel = Math.max(0, p.partidoRel - 10);
    if (K().ehChefeGoverno(p, c)) c.aprovExtra = (c.aprovExtra || 0) - 4;
    if (x.veiculo === 'referencia' && !p.investigacao && PG.bast.abrirInvestigacao) try { PG.bast.abrirInvestigacao(G, p, 'imprensa', 0.4); } catch (e) {}
    noticia(G, 'Crise: aliados de ' + p.nome + ' discutem em público se é hora de se afastar. ' + x.txt.slice(0, 80), -1.6);
    x.morre = G.t + 2;
  }

  // ===================== livro de dívidas =====================
  var PEDIDOS = [
    { id: 'voto', txt: 'vote com ele(a) num projeto que você combate', custo: function (G, p) { p.coer = Math.max(0, p.coer - 6); rej(G, 1.5); K().aplicaEf(G, p, { pop: -2 }, true); } },
    { id: 'cargo', txt: 'nomeie um afilhado dele(a) para um cargo de confiança', custo: function (G, p) { p.cred = Math.max(0, (p.cred || 60) - 4); p.risco = Math.min(1, (p.risco || 0) + 0.02); } },
    { id: 'verba', txt: 'libere verba para a base dele(a)', custo: function (G, p) { p.capital = Math.max(0, (p.capital || 0) - 12); p.fundos = Math.max(0, p.fundos - 40); } },
    { id: 'silencio', txt: 'retire uma crítica pública que você fez', custo: function (G, p) { p.cred = Math.max(0, (p.cred || 60) - 3); K().aplicaEf(G, p, { prest: -2 }, true); } }
  ];
  // promessa de coligação ou de voto útil: o cargo prometido na campanha
  var PEDIDO_POSSE = { id: 'posse', txt: 'cumpra o combinado na campanha e entregue o ministério prometido', custo: function (G, p, d) {
    var c = pais(G); p.cred = Math.min(100, (p.cred || 60) + 1);
    if (K().ehChefeGoverno(p, c)) { if (d && d.partido && c.gov.coal.indexOf(d.partido) < 0) c.gov.coal.push(d.partido); c.aprovExtra = (c.aprovExtra || 0) - 0.5; (c.gov.ministros || []).slice(0, 1).forEach(function (m) { m.partido = d && d.partido || m.partido; }); }
    else p.capital = Math.max(0, (p.capital || 0) - 8);
  } };
  function divida(G, credorId, motivo, tipo) {
    inicia(G);
    var p = G.jogador, n = npc(G, credorId);
    var d = { id: U.uid('dv'), credor: credorId, nome: n ? n.nome : 'aliados', motivo: motivo, tipo: tipo || 'bastidor', t: G.t, cobra: G.t + U.rint(4, 10), vaza: tipo === 'publica' ? null : G.t + U.rint(6, 14) };
    if (d.tipo === 'publica') { K().aplicaEf(G, p, { pop: -1 }, true); rej(G, 1); }
    p.dividas.push(d);
    if (p.dividas.length > 12) p.dividas.shift();
    return d;
  }
  function vulneravel(G) {
    var p = G.jogador, c = pais(G);
    if (p.candidatura && p.candidatura.t - G.t <= 2 && p.candidatura.t >= G.t) return 'a ' + (p.candidatura.t - G.t) + ' mês(es) da eleição';
    var b = (c.projetos || []).filter(function (x) { return x.estado === 'tramitando' && x.proxVotacao - G.t <= 1 && (x.autor.tipo === 'jogador' || (K().ehChefeGoverno(p, c) && x.autor.tipo === 'governo')); })[0];
    if (b) return 'na véspera da votação de "' + PG.leg.nomeProjeto(b) + '"';
    return null;
  }
  function dividasMes(G) {
    var p = G.jogador, c = pais(G);
    p.dividas.forEach(function (d) {
      if (d.quitada) return;
      // dívida de bastidor pode vazar
      if (d.vaza && G.t >= d.vaza && !d.vazou && U.chance(0.05)) {
        d.vazou = true;
        pauta(G, { txt: 'acordo secreto de ' + p.nome + ' com ' + d.nome + ' (' + d.motivo + ') vem a público', veiculo: U.pick(['referencia', 'tabloide', 'tv']), grav: 3, prova: true, origem: 'dívida' });
      }
    });
    if (pendente(G, 'cobranca')) return;
    var v = vulneravel(G), velha = p.dividas.filter(function (d) { return !d.quitada && G.t >= d.cobra; });
    var d = velha.filter(function (x) { return x.posse; })[0] || velha.filter(function () { return v; })[0] || velha.filter(function (x) { return G.t - x.t > 20; })[0];
    if (!d) return;
    var pd = d.posse ? PEDIDO_POSSE : U.pick(PEDIDOS);
    decisao(G, { tipo: 'cobranca', ref: d.id, pedido: pd.id, titulo: d.nome + ' cobra a dívida', texto: (v ? 'Logo agora, ' + v + ', ' : '') + d.nome + ' lembra do acordo (' + d.motivo + ') e quer que você ' + pd.txt + '.', opcoes: [
      { k: 'pagar', txt: 'Pagar', d: 'Quita a dívida. O preço sai do seu bolso político.' },
      { k: 'adiar', txt: 'Pedir mais prazo', d: d.adiada ? 'Você já adiou uma vez: ele(a) não aceita de novo.' : 'Ganha dois meses; a relação esfria.', ok: !d.adiada },
      { k: 'recusar', txt: 'Recusar', d: 'Ele(a) vira inimigo(a) ativo(a)' + (d.tipo === 'bastidor' ? ' e vaza o acordo.' : '.') }] });
  }
  function decidirCobranca(G, dc, k) {
    var p = G.jogador, d = U.byId(p.dividas, dc.ref), n = d && npc(G, d.credor), pd = U.byId(PEDIDOS, dc.pedido);
    if (!d) return 'A dívida já não existe.';
    if (d.posse) pd = PEDIDO_POSSE;
    if (k === 'pagar') { pd.custo(G, p, d); d.quitada = G.t; if (n) n.rel = Math.min(100, n.rel + 10); p.dividas = p.dividas.filter(function (x) { return x !== d; }); return 'Dívida paga. ' + d.nome + ' fica satisfeito(a), por ora.'; }
    if (k === 'adiar' && !d.adiada) { d.adiada = true; d.cobra = G.t + 2; if (n) n.rel -= 10; return d.nome + ' aceita esperar, de cara feia.'; }
    p.dividas = p.dividas.filter(function (x) { return x !== d; });
    if (d.posse) { p.cred = Math.max(0, (p.cred || 60) - 8); var cc = pais(G); if (d.partido) { cc.gov.coal = cc.gov.coal.filter(function (id) { return id !== d.partido || id === p.partido; }); PG.mundo.noticia(G, cc.id, 'Traído(s), aliados de campanha do ' + sigla2(cc, d.partido) + ' rompem com ' + p.nome + ': "Prometeu um ministério e não cumpriu."', 'jogador', { valencia: -1 }); } }
    if (n) { n.rel = -60; n.rancor = Math.min(100, (n.rancor || 0) + 60); virarRival(G, n.id, 'dívida recusada'); }
    if (d.tipo === 'bastidor') pauta(G, { txt: d.nome + ' revela o acordo que fez com ' + p.nome + ' (' + d.motivo + ')', veiculo: 'tv', grav: 3, prova: true, origem: 'dívida' });
    return d.nome + ' sai batendo a porta. Agora trabalha contra você' + (d.tipo === 'bastidor' ? ', e começou contando o acordo.' : '.');
  }

  // ===================== rivais =====================
  function escolheRivais(G) {
    var p = G.jogador, c = pais(G); if (!c.politicos) return;
    p.rivais = (p.rivais || []).filter(function (id) { var n = npc(G, id); return n && n.influencia >= 2; });
    if (p.rivais.length >= 2 && !(G.t % 24 === 0 && U.chance(0.5))) return;
    var ja = p.rivais.slice();
    var cand = c.politicos.filter(function (n) { return ja.indexOf(n.id) < 0 && !n.afilhado; }).map(function (n) {
      PG.atores.tracos(G, c, n);
      var mesmo = n.partido === p.partido, d = PG.eleicoes.dist(n.pos, p.pos);
      var s = n.influencia * (0.4 + n.ambicao) + (mesmo ? 8 * n.ambicao : 0) + (d > 60 ? n.tom * 6 : 0) - Math.max(0, n.rel) / 8;
      return { n: n, s: s + U.rand() * 4 };
    }).sort(function (a, b) { return b.s - a.s; });
    while (p.rivais.length < 2 && cand.length) p.rivais.push(cand.shift().n.id);
  }
  function virarRival(G, id, motivo) {
    var p = G.jogador; inicia(G); if (p.rivais.indexOf(id) >= 0) return;
    if (p.rivais.length >= 3) { var r = npc(G, p.rivais[0]); var n0 = npc(G, id); if (r && n0) r.influencia += Math.round(n0.influencia / 3); return; }
    p.rivais.push(id); var n = npc(G, id);
    if (n) K().registro(G, p, n.nome + ' agora é seu/sua rival declarado(a)' + (motivo ? ' (' + motivo + ')' : '') + '.');
  }
  var JOGADAS = {
    nota: function (G, p, n) {
      var c = pais(G), prova = false, txt;
      var div = p.dividas.filter(function (d) { return d.tipo === 'bastidor' && !d.vazou; })[0];
      var quebrada = (p.promessasPub || []).filter(function (x) { return x.estado === 'quebrada' && !x.usada; })[0];
      if (quebrada && U.chance(0.6)) { quebrada.usada = true; prova = true; txt = 'aliados de ' + n.nome + ' resgatam a promessa quebrada de ' + p.nome + ' e cobram coerência'; }
      else if (div && U.chance(0.5)) { div.vazou = true; prova = true; txt = 'aliados de ' + n.nome + ' apontam acordo de bastidor de ' + p.nome + ' com ' + div.nome; }
      else txt = 'nota plantada por aliados de ' + n.nome + ' insinua que ' + p.nome + ' ' + U.pick(['negocia cargos em troca de apoio', 'mudou de posição por conveniência', 'não entrega o que promete', 'despreza a própria base']);
      pauta(G, { txt: txt.charAt(0).toUpperCase() + txt.slice(1), veiculo: U.pick(['tabloide', 'redes', 'referencia']), grav: prova ? 3 : 2, prova: prova, origem: 'rival' });
      return 'plantou uma nota contra você';
    },
    doador: function (G, p, n) { var v = U.rint(30, 90); p.fundos = Math.max(0, p.fundos - v); p.fundosCampanha = Math.max(0, (p.fundosCampanha || 0) - v); noticia(G, 'Empresário que bancava ' + p.nome + ' passa a apoiar ' + n.nome + '.', -0.5); return 'levou um doador seu (−' + v + ' mil)'; },
    aliado: function (G, p, n) {
      var c = pais(G), a = c.politicos.filter(function (x) { return x.rel > 25 && x.id !== n.id && !x.coagido && !x.afilhado; }).sort(function (x, y) { return y.influencia - x.influencia; })[0];
      if (!a) return null; a.rel -= 30; PG.bast.lembrar(G, a, 'Foi atraído(a) por ' + n.nome, -30);
      noticia(G, a.nome + ' se aproxima de ' + n.nome + ' e esfria com ' + p.nome + '.', -0.4, 'npc'); return 'puxou ' + a.nome + ' para o lado dele(a)';
    },
    base: function (G, p, n) {
      var g = Object.keys(p.grupos).sort(function (a, b) { return p.grupos[b] - p.grupos[a]; })[0]; if (!g) return null;
      p.grupos[g] -= 6; var gn = U.byId(PG.GRUPOS, g); noticia(G, n.nome + ' faz campanha entre ' + (gn ? gn.nome.toLowerCase() : 'sua base') + ' e disputa o eleitorado de ' + p.nome + '.', -0.4); return 'disputou sua base (' + (gn ? gn.nome : g) + ')';
    }
  };
  function rivaisMes(G) {
    var p = G.jogador, c = pais(G);
    escolheRivais(G);
    // ameaças agendadas no mês passado acontecem agora
    (p.ameacas || []).filter(function (a) { return a.t <= G.t; }).forEach(function (a) {
      var n = npc(G, a.rival); if (!n) return;
      if (a.cancelada || (p.flancoAte > G.t && U.chance(0.7))) { if (!a.cancelada) K().registro(G, p, 'Seu flanco estava protegido: ' + n.nome + ' tentou e não conseguiu.'); return; }
      var r = JOGADAS[a.tipo](G, p, n); if (r) { K().registro(G, p, 'Rival: ' + n.nome + ' ' + r + '.'); n.ultimaJogada = { t: G.t, txt: r }; }
    });
    p.ameacas = (p.ameacas || []).filter(function (a) { return a.t > G.t; });
    // cada rival planeja a próxima jogada
    p.rivais.forEach(function (id) {
      var n = npc(G, id); if (!n) return;
      var chance = U.clamp(0.05 + n.influencia / 200 + (n.ambicao || 0.5) * 0.05, 0.04, 0.2) * U.clamp((p.fama || 0) / 50, 0.3, 1.3);
      if (!U.chance(chance)) return;
      var tipos = ['nota', 'doador', 'aliado', 'base'], tipo = U.pick(tipos);
      var a = { rival: id, tipo: tipo, t: G.t + 1 };
      p.ameacas.push(a);
      if (avisado(G) && !pendente(G, 'ameaca') && (tipo === 'nota' || tipo === 'aliado') && (p.avisoEm == null || G.t - p.avisoEm >= 3)) {
        p.avisoEm = G.t;
        var DESC = { nota: 'plantar uma nota contra você na imprensa', doador: 'tirar um doador seu', aliado: 'puxar um aliado seu', base: 'disputar a sua base' };
        decisao(G, { tipo: 'ameaca', ref: id, titulo: 'Aviso: ' + n.nome + ' prepara uma jogada', texto: 'Uma fonte avisa que ' + n.nome + ' (' + PG.bast.sigla(c, n.partido) + ') vai ' + DESC[tipo] + ' no mês que vem.', opcoes: [
          { k: 'antecipar', txt: 'Antecipar e expor a manobra', d: 'Custa 6 de capital político. Se der certo, a jogada morre e o rival fica exposto.' },
          { k: 'blindar', txt: 'Blindar o flanco', d: 'Custa 4 de capital. Protege você por dois meses.' },
          { k: 'deixar', txt: 'Deixar vir', d: 'Guarda o capital para outra coisa.' }] });
      }
    });
  }
  function decidirAmeaca(G, d, k) {
    var p = G.jogador, n = npc(G, d.ref), a = (p.ameacas || []).filter(function (x) { return x.rival === d.ref; })[0];
    if (k === 'antecipar') { if ((p.capital || 0) < 6) return 'Sem capital político para isso.'; p.capital -= 6; if (U.chance(0.65)) { if (a) a.cancelada = true; if (n) { n.influencia = Math.max(1, n.influencia - 1); pauta(G, { txt: n.nome + ' é flagrado(a) articulando contra ' + p.nome, alvo: 'npc', npc: n.id, veiculo: 'referencia', grav: 1 }); } return 'A manobra vem a público antes de acontecer. ' + (n ? n.nome : 'O rival') + ' recua.'; } return 'Você denuncia a manobra, mas ninguém compra a história. Ela vai acontecer.'; }
    if (k === 'blindar') { if ((p.capital || 0) < 4) return 'Sem capital político para isso.'; p.capital -= 4; p.flancoAte = G.t + 2; return 'Telefonemas, almoços e um recado aos aliados: o flanco está coberto por dois meses.'; }
    return 'Você deixa vir.';
  }
  function atacarRival(G, id, modo) {
    var p = G.jogador, n = npc(G, id); if (!n) return { erro: 'Rival não encontrado.' };
    if (modo === 'expor') {
      var mun = (n.munJog || 0) > 0 || (p.dossies && p.dossies[id]);
      if (mun || U.chance(0.35)) { if (n.munJog) n.munJog--; n.influencia = Math.max(1, n.influencia * 0.92); pauta(G, { txt: n.nome + ' é confrontado(a) com contradições entre discurso e votos', alvo: 'npc', npc: id, veiculo: U.pick(['referencia', 'tv', 'redes']), grav: mun ? 2 : 1, prova: !!mun }); K().aplicaEf(G, p, { fama: 2 }, true); rej(G, 1); return { msg: 'A crítica pega: ' + n.nome + ' entra no holofote.' }; }
      rej(G, 2, 'ataque sem munição'); return { msg: 'Sem munição, o ataque parece pessoal. Quem perde é você.' };
    }
    // roubar aliado do rival
    var c = pais(G), al = c.politicos.filter(function (x) { return x.rel < 25 && x.rel > -20 && x.partido === n.partido && x.id !== id && !x.real; })[0];
    if (!al || (p.capital || 0) < 8) return { erro: al ? 'Precisa de 8 de capital político.' : 'Não há ninguém do grupo dele(a) disposto a conversar.' };
    p.capital -= 8; al.rel += 30; n.influencia = Math.max(1, n.influencia - 1); divida(G, al.id, 'trocou de lado para apoiar você', 'bastidor');
    return { msg: al.nome + ' deixa o grupo de ' + n.nome + ' e passa a apoiar você. Isso vira dívida.' };
  }

  // ===================== duelo de pretendentes =====================
  function peso(n) { return 7 * Math.log(1 + (n.influencia || 0)); } // líder de bancada com 60 votos pesa ~29; deputado comum ~8
  function pretendente(G, p) {
    var c = pais(G);
    var L = (c.politicos || []).filter(function (n) { return n.partido === p.partido && !n.afilhado && !n.coagido && n.rel < 50; }).map(function (n) { PG.atores.tracos(G, c, n); return n; });
    L.sort(function (a, b) { return (peso(b) * (0.5 + b.ambicao) + ((p.rivais || []).indexOf(b.id) >= 0 ? 6 : 0)) - (peso(a) * (0.5 + a.ambicao) + ((p.rivais || []).indexOf(a.id) >= 0 ? 6 : 0)); });
    return L[0] || null;
  }
  function forcaInterna(G, p) {
    var atraso = (p.dividas || []).filter(function (d) { return !d.quitada && G.t >= d.cobra; }).length;
    var quente = (G.holofote || []).some(function (x) { return x.alvo === 'jogador' && x.temp >= 3; });
    return p.prest * 0.32 + p.partidoRel * 0.38 + p.fama * 0.12 + (p.capital || 0) * 0.15 + (p.lider ? 12 : 0) - Math.max(0, (p.rej || 0) - 30) * 0.5 - atraso * 3 - (quente ? 10 : 0);
  }
  function duelo(G, p, d) {
    var c = pais(G), n = pretendente(G, p);
    if (!n) return { ok: true, txt: 'Sem adversário interno, o partido confirma você como candidato(a) a ' + d.titulo + '.' };
    var nivel = { exec_reg: 0, leg_sup: -4, chefe_gov: 6, chefe_ambos: 8 }[d.tipo] || 4;
    var eu = forcaInterna(G, p) + U.gauss() * 7, ele = 39 + nivel + peso(n) * 1.1 + n.ambicao * 13 + U.gauss() * 9;
    var ok = eu >= ele;
    if (!ok) { virarRival(G, n.id, 'venceu você na convenção'); n.influencia += 1; }
    else { n.rel -= 10; n.rancor = Math.min(100, (n.rancor || 0) + 15); if ((p.rivais || []).indexOf(n.id) < 0 && n.ambicao > 0.6) virarRival(G, n.id, 'perdeu a vaga para você'); }
    noticia(G, ok ? p.nome + ' vence ' + n.nome + ' na convenção e será o nome do ' + PG.bast.sigla(c, p.partido) + ' para ' + d.titulo + '.' : n.nome + ' derrota ' + p.nome + ' na convenção e será o nome do ' + PG.bast.sigla(c, p.partido) + ' para ' + d.titulo + '.', ok ? 0.5 : -0.6);
    return { ok: ok, txt: ok ? 'Convenção: você venceu ' + n.nome + ' e é o(a) candidato(a) a ' + d.titulo + '.' : 'Convenção: o partido preferiu ' + n.nome + ' para ' + d.titulo + '. Pesaram ' + motivoDerrota(G, p) + '.', rival: n.nome };
  }
  function motivoDerrota(G, p) {
    var m = [];
    if (p.partidoRel < 55) m.push('a sua relação fria com a direção');
    if ((p.rej || 0) > 40) m.push('a sua rejeição');
    if ((p.dividas || []).some(function (d) { return !d.quitada && G.t >= d.cobra; })) m.push('dívidas em atraso com aliados');
    if (p.prest < 50) m.push('o seu pouco prestígio');
    return m.length ? m.join(', ') : 'a máquina do partido, que estava com o rival';
  }

  // ===================== linhas vermelhas =====================
  var LINHAS = { agro: ['carbono', 'desmatamento'], trab: ['reforma_trabalhista'], serv: ['reforma_adm', 'teto'], apos: ['previdencia'], merc: ['controle_precos', 'nacionalizacao'], empr: ['jornada'], relig: ['aborto', 'drogas'], verdes: ['petroleo'], seg: ['drogas'], pobres: ['austeridade'], media: ['iva'], jovens: ['escola_civica'] };
  function linhasDe(polId, revogar) {
    if (revogar) return [];
    return Object.keys(LINHAS).filter(function (g) { return LINHAS[g].indexOf(polId) >= 0; });
  }
  function faccoesOdeiam(c, polId) { return (c.faccoes || []).filter(function (f) { return (f.odeia || []).indexOf(polId) >= 0; }); }
  function cruzou(G, polId, revogar, como) {
    var p = G.jogador, c = pais(G); inicia(G);
    var gs = linhasDe(polId, revogar), pol = PG.eco.POL[polId], rompeu = [];
    gs.forEach(function (g) {
      if ((p.grupos[g] || 0) > 3) { p.grupos[g] = -30; rompeu.push(U.byId(PG.GRUPOS, g).nome); }
      else p.grupos[g] = (p.grupos[g] || 0) - 10;
    });
    if (!revogar) faccoesOdeiam(c, polId).forEach(function (f) {
      var amigos = (c.politicos || []).filter(function (n) { return n.faccao === f.id && n.rel > 15; });
      if (amigos.length) { rompeu.push(f.nome); amigos.forEach(function (n) { n.rel = -40; }); var lider = amigos.sort(function (a, b) { return b.influencia - a.influencia; })[0]; virarRival(G, lider.id, 'você cruzou a linha vermelha da ' + f.nome); }
    });
    if (rompeu.length) {
      rej(G, 3 * rompeu.length, 'linha vermelha cruzada');
      noticia(G, rompeu.join(', ') + ' rompe' + (rompeu.length > 1 ? 'm' : '') + ' com ' + p.nome + ' depois que ' + p.nome.split(' ')[0] + ' ' + como + ' "' + (pol ? pol.nome : polId) + '". "Era a nossa linha vermelha."', -1.2);
      (p.rivais || []).forEach(function (id) { var r = npc(G, id); if (r) r.influencia += 1; });
    }
    return rompeu;
  }
  function avisoLinha(G, polId, revogar) {
    var c = pais(G), L = linhasDe(polId, revogar).map(function (g) { return U.byId(PG.GRUPOS, g).nome; });
    if (!revogar) faccoesOdeiam(c, polId).forEach(function (f) { L.push(f.nome); });
    return L;
  }

  // ===================== mês =====================
  function mes(G) {
    var p = G.jogador; if (!p || p.aposentado) return; inicia(G);
    holofoteMes(G); dividasMes(G); rivaisMes(G);
    // rejeição é pegajosa: cai devagar até um piso que cresce com a notoriedade
    var piso = 8 + (p.fama || 0) / 9;
    if (p.rej > piso) p.rej = Math.max(piso, p.rej - 0.6 - (p.rej - piso) * 0.02);
    // ex-assessor magoado fala com a imprensa
    (p.exAssessores || []).forEach(function (e) { if (e.magoa && G.t - e.t > 3 && U.chance(0.04)) { e.magoa = 0; pauta(G, { txt: 'ex-assessor(a) ' + e.nome + ' conta bastidores do gabinete de ' + p.nome, veiculo: 'tv', grav: 2, prova: U.chance(0.5), origem: 'ex-assessor' }); } });
  }
  function decidir(G, d, k) {
    if (d.tipo === 'outrolado') return decidirOutroLado(G, d, k);
    if (d.tipo === 'cobranca') return decidirCobranca(G, d, k);
    if (d.tipo === 'ameaca') return decidirAmeaca(G, d, k);
    return null;
  }
  return { inicia: inicia, rej: rej, penalRej: penalRej, fichaLimpa: fichaLimpa, duelo: duelo, pretendente: pretendente, forcaInterna: forcaInterna, pauta: pauta, divida: divida, virarRival: virarRival, atacarRival: atacarRival, cruzou: cruzou, avisoLinha: avisoLinha,
    jornalistas: jornalistas, confia: confia, municoes: municoes, mes: mes, decidir: decidir, VEIC_NOME: VEIC_NOME, TEMP_NOME: TEMP_NOME, LINHAS: LINHAS, escolheRivais: escolheRivais };
})();
