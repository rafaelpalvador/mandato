/* Campanha como guerra tática, usando as peças do núcleo (rejeição, dívidas, holofote, rivais).
   Coligação cobra dívidas antecipadas · mapa jogável (consolidar, disputar, invadir) · debate com munição ·
   fato novo na reta final · voto útil negociado · briga interna na lista proporcional. */
PG.camp = (function () {
  var U = PG.util;
  function K() { return PG.carreira; }
  function N() { return PG.nucleo; }
  function pais(G) { return G.paises[G.jogador.pais]; }
  function decisao(G, d) { d.id = U.uid('dc'); d.t = G.t; G.decisoes = G.decisoes || []; G.decisoes.unshift(d); return d; }
  function pendente(G, tipo) { return (G.decisoes || []).some(function (d) { return d.tipo === tipo && !d.feita; }); }
  function corrida(G) {
    var p = G.jogador; if (!p.candidatura) return null;
    return (G.corridas || []).filter(function (r) { return r.jog && !r.encerrada && r.cargo === p.candidatura.cargo; })[0] || (G.corridas || []).filter(function (r) { return r.modo === 'pres' && !r.encerrada && r.cands && r.cands.some(function (x) { return x.jogador; }); })[0] || null;
  }
  function eu(r) { return r && (r.turno === 2 && r.final ? r.final : r.cands || []).filter(function (x) { return x.jogador; })[0]; }
  function adversarios(r) { return (r.turno === 2 && r.final ? r.final : r.cands || []).filter(function (x) { return !x.jogador; }); }
  function sigla(c, id) { var pa = U.byId(c.partidos, id); return pa ? pa.sigla : '?'; }
  function principal(G, c, r) {
    var adv = adversarios(r); if (!adv.length) return null;
    try { var v = PG.corrida.verdade(G, c, r), cs = r.turno === 2 && r.final ? r.final : r.cands; var best = null, bv = -1; cs.forEach(function (x, i) { if (!x.jogador && v[i] > bv) { bv = v[i]; best = x; } }); if (best) return best; } catch (e) {}
    return adv.slice().sort(function (a, b) { return (b.forte || 0) - (a.forte || 0); })[0];
  }
  function bonus(p, v) { if (!p.candidatura) return; p.candidatura.bonus = U.clamp((p.candidatura.bonus || 0) + v, -25, 25); }

  // ===================== coligação: estrutura em troca de dívida antecipada =====================
  var PASTAS = ['Saúde', 'Infraestrutura', 'Agricultura', 'Educação', 'Cidades', 'Minas e Energia', 'Trabalho', 'Comunicações'];
  function coligacao(G, c, r) {
    var p = G.jogador; r.colig = r.colig || { feitas: [], ofertadas: 0 };
    if (r.colig.ofertadas >= 3 || pendente(G, 'coligacao')) return;
    var ja = r.colig.feitas.concat(r.colig.recusadas || []);
    var cand = c.partidos.filter(function (x) { return x.id !== p.partido && x.cad > 2 && ja.indexOf(x.id) < 0 && !adversarios(r).some(function (a) { return a.partido === x.id; }); })
      .sort(function (a, b) { return PG.eleicoes.dist(a.pos, p.pos) - PG.eleicoes.dist(b.pos, p.pos) - (b.cad - a.cad) * 0.3; });
    var pa = cand[0]; if (!pa) { r.colig.ofertadas = 3; return; }
    r.colig.ofertadas++;
    var tv = Math.max(1, Math.round(pa.cad / c.def.camara.total * 60)), pasta = U.pick(PASTAS);
    var lider = (c.politicos || []).filter(function (n) { return n.partido === pa.id; }).sort(function (a, b) { return b.influencia - a.influencia; })[0];
    decisao(G, { tipo: 'coligacao', ref: r.chave, partido: pa.id, pasta: pasta, tv: tv, lider: lider ? lider.id : null, titulo: 'O ' + pa.sigla + ' quer entrar na sua coligação',
      texto: (lider ? lider.nome : 'A direção do ' + pa.sigla) + ' oferece ' + tv + ' ' + (c.id === 'br' ? 'segundos de TV' : 'pontos de estrutura') + ', palanques regionais e parte do fundo eleitoral. Em troca: o Ministério ' + (pasta === 'Saúde' || pasta === 'Educação' || pasta === 'Agricultura' ? 'da ' : 'de ') + pasta + ' se você vencer.',
      opcoes: [{ k: 'publico', txt: 'Aceitar e anunciar', d: 'A estrutura entra; o acordo vira dívida pública para o dia da posse.' }, { k: 'bastidor', txt: 'Aceitar com acordo de bastidor', d: 'Sem desgaste agora; se vazar na campanha, vira munição contra você.' }, { k: 'recusar', txt: 'Recusar', d: 'Você chega mais leve ao governo, com menos estrutura na campanha.' }] });
  }
  function decidirColigacao(G, d, k) {
    var p = G.jogador, c = pais(G), r = (G.corridas || []).filter(function (x) { return x.chave === d.ref; })[0], pa = U.byId(c.partidos, d.partido);
    if (!r || r.encerrada || !pa) return 'A campanha já mudou de rumo.';
    if (k === 'recusar') { r.colig.recusadas = (r.colig.recusadas || []).concat([pa.id]); return 'Você dispensa o ' + pa.sigla + '. Menos tempo de TV, menos dívida.'; }
    r.colig.feitas.push(pa.id);
    var me = eu(r); if (me) me.mom = (me.mom || 0) + U.clamp(0.01 + d.tv / 1400, 0.012, 0.05);
    p.fundosCampanha = (p.fundosCampanha || 0) + 30 + pa.cad * 2;
    bonus(p, 0.5 + Math.min(2.5, pa.cad / 40));
    var dv = N().divida(G, d.lider, 'Ministério ' + (d.pasta === 'Saúde' || d.pasta === 'Educação' || d.pasta === 'Agricultura' ? 'da ' : 'de ') + d.pasta + ' ao ' + pa.sigla + ' (coligação)', k === 'publico' ? 'publica' : 'bastidor');
    dv.posse = true; dv.cobra = (p.candidatura ? p.candidatura.t : G.t) + 1; dv.pasta = d.pasta; dv.partido = pa.id; if (dv.vaza) dv.vaza = G.t + U.rint(1, 4);
    if (!d.lider) dv.nome = 'o ' + pa.sigla;
    PG.mundo.noticia(G, c.id, 'O ' + pa.sigla + ' fecha coligação com ' + p.nome + (k === 'publico' ? ' e já fala em cargos num eventual governo.' : '.'), 'jogador', { valencia: 0.3 });
    return 'O ' + pa.sigla + ' entra na coligação. A estrutura ajuda já; a conta chega no dia da posse.';
  }

  // ===================== mapa jogável =====================
  function inclJog(G, reg) { return reg.incl * PG.mapa.direita(G.jogador.pos); }
  function tipoRegiao(G, reg) { var v = inclJog(G, reg); return v > 0.06 ? 'reduto' : v < -0.06 ? 'base do adversário' : 'pêndulo'; }
  function regiaoTatica(G, reg, tatica) {
    var p = G.jogador, c = pais(G), r = corrida(G), R = PG.mapa.regioes(c), x = R && R.filter(function (y) { return y.id === reg; })[0];
    if (!x) return { erro: 'Região inválida.' };
    if ((p.fundos || 0) < 30) return { erro: 'Precisa de 30 mil para a estrutura de campanha.' };
    p.fundos -= 30; p.campRegiao = p.campRegiao || {}; r && (r.consolidado = r.consolidado || {});
    var tipo = tipoRegiao(G, x), v = p.campRegiao[reg] || 0, msg;
    if (tatica === 'consolidar') { p.campRegiao[reg] = Math.min(60, v + (tipo === 'reduto' ? 10 : 5)); if (r) r.consolidado[reg] = G.t; msg = 'Você consolida ' + x.nome + ': a base vai votar' + (tipo === 'reduto' ? ' e fica blindada contra a invasão do adversário.' : ', mas ali não é seu reduto.'); }
    else if (tatica === 'disputar') { p.campRegiao[reg] = Math.min(60, v + (tipo === 'pêndulo' ? 16 : 7)); msg = 'Corpo a corpo em ' + x.nome + (tipo === 'pêndulo' ? ': é ali que a eleição se decide.' : ': o terreno não é tão disputado quanto parecia.'); }
    else { var adv = r && principal(G, c, r); if (adv) adv.mom = (adv.mom || 0) - (tipo === 'base do adversário' ? 0.025 : 0.01); p.campRegiao[reg] = Math.min(60, v + 3); N().rej(G, 0.5); msg = 'Você invade ' + x.nome + (adv ? ' e obriga ' + adv.nome + ' a gastar tempo e dinheiro defendendo a própria casa.' : '.'); }
    K().aplicaEf(G, p, { fama: 1 }, true);
    return { msg: msg };
  }
  function adversarioNoMapa(G, c, r) {
    var p = G.jogador, R = PG.mapa.regioes(c); if (!R || r.modo !== 'pres') return;
    var adv = principal(G, c, r); if (!adv || !U.chance(0.5)) return;
    var meus = R.filter(function (x) { return tipoRegiao(G, x) === 'reduto'; }).sort(function (a, b) { return b.peso - a.peso; });
    var alvo = meus[0]; if (!alvo) return;
    r.consolidado = r.consolidado || {};
    if (r.consolidado[alvo.id] != null && G.t - r.consolidado[alvo.id] <= 2) { PG.corrida.diario && PG.corrida.diario(G, r, adv.nome + ' tenta invadir ' + alvo.nome + ', mas a sua base está mobilizada.'); return; }
    p.campRegiao = p.campRegiao || {}; p.campRegiao[alvo.id] = Math.max(-30, (p.campRegiao[alvo.id] || 0) - 10);
    PG.mundo.noticia(G, c.id, adv.nome + ' faz campanha pesada em ' + alvo.nome + ', reduto de ' + p.nome + '.', 'eleicao');
  }

  // ===================== debate com munição =====================
  function telhado(G) {
    var p = G.jogador;
    return (p.promessasPub || []).filter(function (x) { return x.estado === 'quebrada'; }).length + (G.holofote || []).filter(function (x) { return x.alvo === 'jogador' && x.temp >= 2; }).length + (p.dividas || []).filter(function (d) { return d.vazou; }).length;
  }
  function municaoContra(G, c, x) {
    var p = G.jogador, L = [];
    if (x.npc && p.dossies && p.dossies[x.npc]) L.push({ t: 'dossie', txt: 'o dossiê: ' + p.dossies[x.npc].podre, f: 0.3 });
    if (x.npc) { var n = U.byId(c.politicos || [], x.npc); if (n && n.munJog) L.push({ t: 'contradicao', txt: 'as contradições recentes de ' + n.nome.split(' ')[0], f: 0.22 }); }
    var pa = U.byId(c.partidos, x.partido);
    var lei = Object.keys(c.leis || {}).map(function (id) { return PG.eco.POL[id]; }).filter(function (pol) { return pol && pa && PG.leg.alinhamento(pol.pos, pa.pos, false) > 0.3 && PG.eco.apoioPublico(pol, false) < 45; })[0];
    if (lei) L.push({ t: 'voto', txt: 'o voto do ' + pa.sigla + ' a favor de "' + lei.nome + '", que o povo rejeita', f: 0.15 });
    return L;
  }
  function debate(G, c, r, emissora) {
    var me = eu(r); if (!me) return false;
    var lider = principal(G, c, r), adv = adversarios(r);
    var viz = adv.slice().sort(function (a, b) { return PG.eleicoes.dist(a.pos, G.jogador.pos) - PG.eleicoes.dist(b.pos, G.jogador.pos); })[0];
    var mL = lider ? municaoContra(G, c, lider) : [], mV = viz ? municaoContra(G, c, viz) : [], tl = telhado(G);
    var ops = [];
    if (lider) ops.push({ k: 'lider', txt: 'Atacar ' + lider.nome + ' (' + lider.sigla + '), quem lidera', d: mL.length ? 'Munição: ' + mL[0].txt + '.' : 'Sem munição: o ataque vira opinião contra opinião.' });
    if (viz && viz !== lider) ops.push({ k: 'vizinho', txt: 'Bater em ' + viz.nome + ' (' + viz.sigla + '), que disputa o seu eleitorado', d: mV.length ? 'Munição: ' + mV[0].txt + '.' : 'Sem munição, mas tira votos de quem pesca no mesmo lago.' });
    ops.push({ k: 'estadista', txt: 'Ficar acima da briga', d: 'Parece presidenciável e baixa a rejeição. Se você tem telhado de vidro, pode virar alvo.' });
    if (tl) ops.forEach(function (o) { if (o.k !== 'estadista') o.d += ' Cuidado: você tem telhado de vidro.'; });
    decisao(G, { tipo: 'debate', ref: r.chave, alvoL: lider && lider.k, alvoV: viz && viz.k, titulo: 'Debate na ' + emissora, texto: 'Você entra no estúdio. Escolha a postura da noite; o melhor corte vira o assunto do mês.', opcoes: ops });
    return true;
  }
  function decidirDebate(G, d, k) {
    var p = G.jogador, c = pais(G), r = (G.corridas || []).filter(function (x) { return x.chave === d.ref; })[0]; if (!r || r.encerrada) return 'A eleição já passou.';
    var me = eu(r), cs = r.turno === 2 && r.final ? r.final : r.cands, tl = telhado(G);
    if (k === 'estadista') {
      var alvoDeAtaque = tl && U.chance(0.4 + tl * 0.15);
      if (alvoDeAtaque) { me.mom -= 0.03; N().pauta(G, { txt: 'Adversários exploram no debate as contradições de ' + p.nome + ' e o corte viraliza', veiculo: 'tv', grav: 2, prova: true, origem: 'debate' }); return 'Você tenta pairar acima da briga, mas os adversários lembram do seu telhado de vidro. O corte que viraliza é contra você.'; }
      me.mom += 0.03; N().rej(G, -2); K().aplicaEf(G, p, { prest: 2 }, true); return 'Sereno(a) e propositivo(a). Não vira meme, mas você parece pronto(a) para o cargo e a rejeição cede.';
    }
    var alvo = cs.filter(function (x) { return x.k === (k === 'lider' ? d.alvoL : d.alvoV); })[0]; if (!alvo) return 'O adversário não compareceu.';
    var mun = municaoContra(G, c, alvo)[0];
    var ch = U.clamp(0.4 + (mun ? mun.f : 0) - tl * 0.12 + (p.fama - 50) / 400, 0.1, 0.85);
    if (U.chance(ch)) {
      if (mun && mun.t === 'dossie') delete p.dossies[alvo.npc];
      if (mun && mun.t === 'contradicao') { var n = U.byId(c.politicos, alvo.npc); if (n) n.munJog--; }
      alvo.mom -= k === 'vizinho' ? 0.07 : 0.06; me.mom += k === 'vizinho' ? 0.05 : 0.04; N().rej(G, 2);
      N().pauta(G, { txt: 'Corte do debate: ' + p.nome + ' encurrala ' + alvo.nome + (mun ? ' com ' + mun.txt : ''), alvo: alvo.npc ? 'npc' : 'governo', npc: alvo.npc || null, veiculo: 'tv', grav: 2 });
      return 'O golpe acerta: ' + alvo.nome + ' gagueja e o corte domina as redes. Sua rejeição sobe um pouco: quem ataca também paga.';
    }
    me.mom -= 0.04; N().rej(G, 3);
    N().pauta(G, { txt: alvo.nome + ' rebate ' + p.nome + ' no debate' + (tl ? ' lembrando o telhado de vidro dele(a)' : '') + ' e o corte viraliza', veiculo: 'tv', grav: tl ? 3 : 2, prova: !!tl, origem: 'debate' });
    return 'O ataque erra o alvo. ' + alvo.nome + ' devolve ao vivo e o corte que viraliza é o seu.';
  }

  // ===================== fato novo e voto útil =====================
  function fatoNovo(G, c, r) {
    var p = G.jogador; if (r.fatoNovo) return; r.fatoNovo = true;
    var munic = (p.dividas || []).filter(function (d) { return d.tipo === 'bastidor' && !d.vazou; })[0], quebrada = (p.promessasPub || []).filter(function (x) { return x.estado === 'quebrada'; })[0];
    var chance = 0.3 + (munic ? 0.3 : 0) + (quebrada ? 0.2 : 0) + ((p.rivais || []).length ? 0.1 : 0);
    if (!U.chance(chance)) return;
    var adv = principal(G, c, r), txt;
    if (munic) { munic.vazou = true; txt = 'às vésperas da eleição, vem a público o acordo de bastidor de ' + p.nome + ' com ' + munic.nome; }
    else if (quebrada) txt = 'às vésperas da eleição, campanha de ' + (adv ? adv.nome : 'adversários') + ' martela a promessa quebrada de ' + p.nome;
    else txt = 'às vésperas da eleição, surge denúncia sem provas contra a campanha de ' + p.nome;
    var me = eu(r); if (me) me.mom -= 0.03;
    N().pauta(G, { txt: txt.charAt(0).toUpperCase() + txt.slice(1), veiculo: 'tv', grav: 3, prova: !!(munic || quebrada), origem: 'fato novo' });
  }
  function votoUtil(G, c, r) {
    if (r.votoUtil || r.turno === 2) return; r.votoUtil = true;
    var cs = r.cands || []; if (cs.length < 3) return;
    var v; try { v = PG.corrida.verdade(G, c, r); } catch (e) { return; }
    var ord = cs.map(function (x, i) { return { x: x, v: v[i] }; }).sort(function (a, b) { return b.v - a.v; });
    var meuPos = ord.findIndex(function (o) { return o.x.jogador; }); if (meuPos > 1) return;
    var terc = ord.filter(function (o, i) { return i >= 2 && !o.x.jogador; })[0]; if (!terc || terc.v < 4) return;
    var pasta = U.pick(PASTAS);
    decisao(G, { tipo: 'votoutil', ref: r.chave, cand: terc.x.k, pasta: pasta, pct: terc.v, titulo: terc.x.nome + ' topa desistir', texto: terc.x.nome + ' (' + terc.x.sigla + '), com cerca de ' + Math.round(terc.v) + '%, aceita retirar a candidatura e pedir voto em você. O preço: o Ministério ' + (pasta === 'Saúde' || pasta === 'Educação' || pasta === 'Agricultura' ? 'da ' : 'de ') + pasta + ' para o ' + terc.x.sigla + '.',
      opcoes: [{ k: 'aceitar', txt: 'Fechar o acordo', d: 'Parte dos eleitores dele(a) migra para você. A dívida vence no dia da posse.' }, { k: 'recusar', txt: 'Recusar', d: 'Você não deve nada a ninguém, e ele(a) continua dividindo votos.' }] });
  }
  function decidirVotoUtil(G, d, k) {
    var p = G.jogador, c = pais(G), r = (G.corridas || []).filter(function (x) { return x.chave === d.ref; })[0]; if (!r || r.encerrada) return 'A eleição já passou.';
    if (k !== 'aceitar') return 'Você recusa. A disputa segue com todos na urna.';
    var t = (r.cands || []).filter(function (x) { return x.k === d.cand; })[0], me = eu(r); if (!t || !me) return 'O acordo não foi possível.';
    t.mom -= 0.5; me.mom += U.clamp(d.pct / 100 * 0.9, 0.02, 0.15);
    var pa = U.byId(c.partidos, t.partido), lider = pa && (c.politicos || []).filter(function (n) { return n.partido === pa.id; }).sort(function (a, b) { return b.influencia - a.influencia; })[0];
    var dv = N().divida(G, lider ? lider.id : null, 'Ministério ao ' + t.sigla + ' (voto útil)', 'publica'); dv.posse = true; dv.cobra = (p.candidatura ? p.candidatura.t : G.t) + 1; dv.pasta = d.pasta; dv.partido = t.partido; if (!lider) dv.nome = 'o ' + t.sigla;
    PG.mundo.noticia(G, c.id, t.nome + ' (' + t.sigla + ') desiste e declara apoio a ' + p.nome + '.', 'jogador', { valencia: 0.6, peso: 1 });
    return t.nome + ' sai da disputa e pede voto em você.';
  }

  // ===================== proporcional: o rival é o colega de partido =====================
  function colega(G, c, r) {
    if (r.colegaFeito || r.modo !== 'lista') return; r.colegaFeito = true;
    var col = (r.lista.colegas || []).slice().sort(function (a, b) { return b.z - a.z; })[0]; if (!col) return;
    var p = G.jogador;
    decisao(G, { tipo: 'colega', ref: r.chave, nome: col.nome, titulo: col.nome + ' disputa o seu reduto', texto: col.nome + ', da sua própria lista no ' + sigla(c, p.partido) + ', está fazendo campanha em ' + (r.local || 'sua base') + ' e pediu à direção a maior fatia do fundo eleitoral. Na lista, quem fica acima da linha de corte é quem tem mais votos.',
      opcoes: [{ k: 'dividir', txt: 'Fazer um acordo de divisão do território', d: 'Sem briga: cada um fica com uma parte. Você perde alguns votos, mas a lista do partido cresce.' }, { k: 'brigar', txt: 'Brigar pelo reduto', d: 'Se ganhar, os votos são seus. Se perder, sai menor e com a direção irritada.' }, { k: 'fundo', txt: 'Pedir o fundo à direção', d: 'Custa 10 de capital e esfria a relação com a cúpula, mas o dinheiro vem.' }] });
  }
  function decidirColega(G, d, k) {
    var p = G.jogador;
    if (k === 'dividir') { bonus(p, -2); p.partidoRel = Math.min(100, p.partidoRel + 4); return 'Acordo selado com ' + d.nome + '. Vocês dividem o território; o partido agradece.'; }
    if (k === 'fundo') { if ((p.capital || 0) < 10) return 'Sem capital político para isso.'; p.capital -= 10; p.fundosCampanha = (p.fundosCampanha || 0) + 80; p.partidoRel = Math.max(0, p.partidoRel - 3); return 'A direção libera o dinheiro para você, e ' + d.nome + ' não vai esquecer.'; }
    if (U.chance(0.5 + (p.fama - 40) / 200)) { bonus(p, 5); return 'Você vence a briga: ' + d.nome + ' recua para outra região.'; }
    bonus(p, -4); p.partidoRel = Math.max(0, p.partidoRel - 5); return d.nome + ' leva a melhor no seu reduto, e a direção culpa você pela briga.';
  }

  // ===================== mês e resultado =====================
  function mes(G) {
    var p = G.jogador; if (!p || p.aposentado || !p.candidatura) return;
    var c = pais(G), r = corrida(G); if (!r) return;
    var falta = p.candidatura.t - G.t;
    if ((r.modo === 'maj' || r.modo === 'pres') && falta <= 6 && falta >= 2) coligacao(G, c, r);
    if (r.modo === 'pres' && falta <= 3 && falta >= 1) adversarioNoMapa(G, c, r);
    if ((r.modo === 'maj' || r.modo === 'pres') && falta === 1) fatoNovo(G, c, r);
    if ((r.modo === 'maj' || r.modo === 'pres') && falta === 2) votoUtil(G, c, r);
    if (r.modo === 'lista' && falta <= 3 && falta >= 1) colega(G, c, r);
  }
  // perdeu: as promessas de coligação morrem; ganhou: vencem na posse
  function resultado(G, ganhou) {
    var p = G.jogador; if (!p.dividas) return;
    if (!ganhou) p.dividas = p.dividas.filter(function (d) { return !d.posse; });
    if (p.candidatura) p.candidatura.bonus = 0;
  }
  function decidir(G, d, k) {
    if (d.tipo === 'coligacao') return decidirColigacao(G, d, k);
    if (d.tipo === 'debate') return decidirDebate(G, d, k);
    if (d.tipo === 'votoutil') return decidirVotoUtil(G, d, k);
    if (d.tipo === 'colega') return decidirColega(G, d, k);
    return null;
  }
  return { mes: mes, decidir: decidir, debate: debate, regiaoTatica: regiaoTatica, tipoRegiao: tipoRegiao, resultado: resultado, corrida: corrida, PASTAS: PASTAS };
})();
