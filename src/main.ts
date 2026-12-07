import '@fontsource/nanum-myeongjo/400.css';
import '@fontsource/nanum-myeongjo/700.css';
import '@fontsource/nanum-brush-script/400.css';
import '@fontsource/song-myung/400.css';
import '@fontsource/dokdo/400.css';
import '@fontsource/east-sea-dokdo/400.css';
import galmuri from 'galmuri/dist/Galmuri11.woff2?url';
import galmuriBold from 'galmuri/dist/Galmuri11-Bold.woff2?url';
import './ui/style.css';
import { applySkin } from './ui/skin';
import { Stage } from './gfx/stage';
import { TableView } from './gfx/tableView';
import { cardImage, talismanImage, clearCardCache } from './gfx/textures';
import { Run, CONSUMABLES, type HandOutcome, type ConsumableId } from './core/run';
import { card, KIND_NAME } from './core/cards';
import { ACTS, ABILITY_TEXT } from './core/yokai';
import { talisman, TALISMANS, ENHANCE_INFO } from './core/talismans';
import { insiderHint } from './core/market';
import { aiPlay, aiChooseFlip, aiGoStop } from './core/ai';
import type { MatchEvent } from './core/match';
import { sfx } from './audio';
import { h, ui, button, clear, layer, toast, pop, choose, chooseImage, tip, clearTip, sleep } from './ui/dom';
import type { ClawMachine } from './gfx/claw';
import { Fireworks } from './gfx/fireworks';

const canvas = document.getElementById('gl') as HTMLCanvasElement;
const stage = new Stage(canvas);
const table = new TableView(stage);
let run: Run;

// 개발용: ?fast=1 이면 애니메이션 빠르게, ?seed=숫자
const params = new URLSearchParams(location.search);
if (params.has('fast')) table.speed = 4;

// ─────────────────────────────── 제목
async function title() {
  clear();
  stage.setYokai(null);
  table.group.visible = false;
  const muteBtn = button(sfx.muted ? '소리 켜기' : '소리 끄기', () => { muteBtn.textContent = sfx.toggleMute() ? '소리 켜기' : '소리 끄기'; }, 'ghost');
  layer(h('div', { class: 'title' },
    h('h1', null, '고! 스톱!'),
    h('h2', null, '요괴장터'),
    h('p', null, '요괴와 화투를 쳐서 요괴 세계를 탈출하라'),
    h('div', { class: 'menu' },
      button('새로 시작', () => { sfx.unlock(); sfx.ambient(true); newRun(); }, 'red'),
      button('규칙 보기', () => help()),
      muteBtn,
    ),
  ));
}

function help() {
  const w = layer(h('div', { class: 'help panel' },
    h('h3', null, '놀이 방법'),
    h('p', null, '요괴와 맞고(2인 고스톱)를 쳐서 이기면 그 점수만큼 요괴에게 피해를 준다. 요괴의 혼을 모두 깎으면 다음 요괴로. 지면 등불(목숨)이 꺼진다. 등불이 모두 꺼지면 끝.'),
    h('h4', null, '판 진행'),
    h('p', null, '손패를 하나 내면 같은 월 바닥 패를 먹는다. 그다음 뒷패를 한 장 뒤집어 또 맞춘다. 7점이 넘으면 고 또는 스톱. 고를 하면 점수가 더 커지지만, 요괴가 먼저 나면 고박으로 등불을 하나 더 잃는다.'),
    h('h4', null, '족보'),
    h('table', null,
      ...[['삼광 / 사광 / 오광', '3 / 4 / 15점 (비광 낀 삼광은 2점)'], ['고도리 (2·4·8월 새)', '5점'], ['홍단 · 청단 · 초단', '각 3점'], ['열끗 5장', '1점, 1장마다 +1'], ['띠 5장', '1점, 1장마다 +1'], ['피 10장', '1점, 1장마다 +1 (쌍피는 2장)'], ['고', '1고 +1, 2고 +2, 3고부터 ×2씩'], ['피박 · 광박 · 멍박 · 흔들기', '각 ×2']].map(([a, b]) => h('tr', null, h('td', null, a), h('td', null, b)))),
    h('h4', null, '특수'),
    h('p', null, '쪽 · 따닥 · 뻑먹기 · 쓸: 상대 피를 한 장 빼앗는다. 뻑: 셋이 바닥에 남는다. 나가리: 아무도 못 나면 다음 판 배수 ×2.'),
    h('h4', null, '장터'),
    h('p', null, '요괴를 이기면 엽전을 받고 장터에 들른다. 부적 가게에서 부적(최대 5장)과 강화 재료를 사고, 도깨비 뽑기로 운을 시험하고, 엽전 시장에서 요괴 상회 주식을 사고팔 수 있다. 주가는 판이 끝날 때마다 움직인다.'),
    h('h4', null, '마지막'),
    h('p', null, '이무기를 쓰러뜨리면, 모은 부적과 패가 불꽃이 된다. 불씨를 붙여 연쇄로 터뜨리고 요괴 세계의 문을 열어라.'),
    h('div', { class: 'row', style: 'margin-top:12px' }, button('닫기', () => w.remove())),
  ));
}

async function newRun() {
  const seed = params.has('seed') ? Number(params.get('seed')) : undefined;
  run = new Run(seed);
  clear();
  const s = layer(h('div', { class: 'story panel' },
    h('p', { style: 'animation-delay:.1s' }, '섣달그믐 밤, 동네 어귀 투전판에서 마지막 판을 치던 당신.'),
    h('p', { style: 'animation-delay:1.2s' }, '뒤집은 패에 낯선 그림이 있었다. 눈을 떠 보니 이곳은 요괴들의 장터.'),
    h('p', { style: 'animation-delay:2.4s' }, '“돌아가고 싶으냐? 그럼 우리와 화투를 쳐라. 이기면 길이 열리고, 지면… 네 등불을 가져가마.”'),
    h('p', { style: 'animation-delay:3.6s' }, button('패를 잡는다', () => { s.remove(); battle(); }, 'red')),
  ));
}

// ─────────────────────────────── 전투
let hud: { root: HTMLElement; update: () => void } | null = null;

function buildHud() {
  const y = run.fight!.yokai;
  const hpFill = h('i');
  const hpText = h('b');
  const lanterns = h('div', { class: 'lanterns' });
  const coins = h('b', { class: 'coin' });
  const mult = h('b');
  const talisRow = h('div', { class: 'talis-row' });
  const myScore = h('div'), foeScore = h('div');
  const prompt = h('div', { class: 'prompt' });
  const ticker = h('div', { class: 'ticker panel' });
  const foe = h('div', { class: 'foe panel' },
    h('div', { class: 'sub' }, `${ACTS[run.act]} · ${['졸개', '큰 요괴', '우두머리'][y.tier]}`),
    h('div', { class: 'name' }, y.name),
    h('div', { class: 'sub' }, y.title),
    h('div', { class: 'hp' }, hpFill, hpText),
    h('div', { class: 'abil' }, ...y.abilities.filter((a) => a !== 'none').map((a) => h('span', null, ABILITY_TEXT[a]))),
  );
  tip(foe, y.name, y.lore);
  const me = h('div', { class: 'me panel' },
    h('div', { class: 'stat' }, h('small', null, '등불'), lanterns),
    h('div', { class: 'stat' }, h('small', null, '엽전'), coins),
    h('div', { class: 'stat' }, h('small', null, '나가리 배수'), mult),
  );
  const sound = button('♪', () => { sound.textContent = sfx.toggleMute() ? '♪̸' : '♪'; }, 'small ghost');
  const tools = h('div', { class: 'tool' }, sound, button('?', () => help(), 'small ghost'));
  const root = h('div', null,
    h('div', { class: 'hud-top' }, foe, me),
    h('div', { class: 'scores' }, foeScore, myScore),
    talisRow, prompt, ticker, tools);
  ui().append(root);
  const update = () => {
    const f = run.fight;
    if (f) {
      hpFill.style.width = `${(f.hp / f.maxHp) * 100}%`;
      hpText.textContent = `혼 ${f.hp} / ${f.maxHp}`;
    }
    lanterns.replaceChildren(...Array.from({ length: run.maxLanterns }, (_, i) => h('div', { class: `lantern${i < run.lanterns ? '' : ' off'}` })));
    coins.textContent = String(run.coins);
    mult.textContent = `×${run.nagariMult}`;
    talisRow.replaceChildren(...run.talismans.map((t, i) => {
      const d = talisman(t.id);
      const el = h('div', { class: `talis${run.isSealed(i) ? ' sealed' : ''}`, style: `background-image:url(${talismanImage(d.glyph, d.color, d.name)})`, 'data-id': t.id });
      tip(el, d.name + (run.isSealed(i) ? ' (봉인됨)' : ''), d.desc + (t.counter ? ` (현재 +${t.counter})` : ''));
      return el;
    }));
    const m = run.match;
    if (m) {
      const s0 = m.score(0), s1 = m.score(1);
      const need0 = y.abilities.includes('tough') ? 8 : 7;
      myScore.replaceChildren(h('span', null, `나 (${need0}점에 승리)`), h('b', null, `${s0.total}점`), h('div', { class: 'lines' }, s0.lines.map((l) => l.label).join(' · ') || `광${s0.gwang} 열${s0.yeol} 띠${s0.tti} 피${s0.pi}`), m.goCount[0] ? h('div', { class: 'lines' }, `${m.goCount[0]}고`) : '');
      foeScore.replaceChildren(h('span', null, y.name), h('b', null, `${s1.total}점`), h('div', { class: 'lines' }, s1.lines.map((l) => l.label).join(' · ') || `광${s1.gwang} 열${s1.yeol} 띠${s1.tti} 피${s1.pi}`), m.goCount[1] ? h('div', { class: 'lines' }, `${m.goCount[1]}고`) : '');
    }
    ticker.replaceChildren(...run.market.map((c) => {
      const prev = c.history[c.history.length - 2] ?? c.price;
      const cls = c.price > prev ? 'up' : c.price < prev ? 'down' : '';
      return h('span', null, c.name.split(' ')[0], h('b', { class: cls }, `${c.price.toFixed(1)}${cls === 'up' ? '▲' : cls === 'down' ? '▼' : ''}`), run.shares[c.id] ? h('small', { class: 'muted' }, ` (${run.shares[c.id]}주)`) : '');
    }));
  };
  update();
  hud = { root, update };
  (hud as any).prompt = prompt;
  return hud;
}
const setPrompt = (t: string) => { const p = (hud as any)?.prompt as HTMLElement | undefined; if (p) p.textContent = t; };

function fireTalisman(id: string) {
  const el = document.querySelector(`.talis[data-id="${id}"]`);
  if (el) { el.classList.remove('fire'); void (el as HTMLElement).offsetWidth; el.classList.add('fire'); }
}

async function battle() {
  clear();
  table.group.visible = true;
  run.startFight();
  const y = run.fight!.yokai;
  stage.setYokai(y);
  sfx.laugh();
  buildHud();
  await pop(y.name, y.title, true, 1800);
  if (y.abilities.includes('seal') && run.talismans.length) toast(`${y.name}이(가) ${talisman(run.talismans[run.talismans.length - 1].id).name}을(를) 잠재웠다`, 2400);

  while (run.fight!.hp > 0 && !run.dead) {
    const m = run.startHand();
    table.revealYokaiHand = false;
    table.setMatch(m, run.enh, run.hiddenField, run.hiddenHand);
    table.refreshFaces();
    hud!.update();
    for (const l of run.log.splice(0)) toast(l, 2200);
    setPrompt('패를 나누는 중…');
    await table.dealAnimation();
    run.processEvents();
    hud!.update();

    while (m.phase !== 'over') {
      if (m.phase === 'play' && m.turn === 0) await playerTurn();
      else if (m.phase === 'chooseFlip' && m.pending!.p === 0) {
        const opts = m.pending!.options;
        const pick = await chooseImage('어느 패를 먹을까?', `뒤집은 ${card(m.pending!.flipped).name}과(와) 맞는 패가 둘`, opts.map((id) => ({ src: cardImage(id, run.enh[id] ?? null), value: id, label: card(id).name })));
        m.chooseFlip(pick!);
      } else if (m.phase === 'goStop' && m.turn === 0) await goStopDialog();
      else {
        setPrompt(`${y.name}의 차례…`);
        await sleep(450 / table.speed);
        if (m.phase === 'play') aiPlay(m, 1, y.style);
        else if (m.phase === 'chooseFlip') aiChooseFlip(m);
        else if (m.phase === 'goStop') aiGoStop(m, 1, y.style);
      }
      const evs = run.processEvents();
      await table.playEvents(evs, onSpecial);
      hud!.update();
    }
    const out = run.finishHand();
    await showOutcome(out);
    hud!.update();
  }
  table.clickable.clear();
  table.highlighted.clear();
  if (run.dead) return gameOver();
  await stage.yokaiDie();
  sfx.win();
  await pop('퇴치!', `${y.name}이(가) 사라졌다`, false, 1600);
  const r = run.winFight();
  sfx.coin(6);
  await choose('보상', '', [{ label: run.finished ? '요괴 궁궐의 문으로' : '장터로', value: 1, cls: 'gold' }], h('div', { style: 'margin-bottom:14px;line-height:1.9' }, ...r.lines.map((l) => h('div', null, l))));
  hud?.root.remove();
  if (run.finished) return finale();
  marketplace();
}

async function onSpecial(e: MatchEvent) {
  if (e.t === 'special') {
    sfx.special();
    const mine = e.p === 0;
    if (mine) for (const t of run.activeTalismans()) if (talisman(t.id).onSpecial) fireTalisman(t.id);
    await pop(`${e.kind}!`, mine ? '' : run.fight!.yokai.name, !mine, 900);
  } else if (e.t === 'go') {
    sfx.gong();
    stage.shakeCam(0.12);
    if (e.p === 1) stage.yokaiLaugh();
    await pop(`${e.n}고!`, e.p === 0 ? '' : `${run.fight!.yokai.name}이(가) 고를 불렀다`, e.p === 1, 1300);
  }
}

function playerTurn(): Promise<void> {
  const m = run.match!;
  setPrompt('낼 패를 고르세요');
  return new Promise((resolve) => {
    table.clickable = new Set(m.hands[0]);
    table.onHover = (id) => {
      table.highlighted.clear();
      if (id === null) return;
      sfx.hover();
      for (const f of m.sameMonth(id)) if (!run.hiddenField.includes(f)) table.highlighted.add(f);
    };
    table.onClick = async (id) => {
      table.clickable.clear();
      table.highlighted.clear();
      table.onClick = null;
      let choice: number | undefined;
      const two = m.needsChoice(id);
      if (two) {
        const p = await chooseImage('어느 패를 먹을까?', `${card(id).name}과(와) 같은 월이 둘`, two.map((x) => ({ src: cardImage(x, run.enh[x] ?? null), value: x, label: card(x).name })));
        choice = p!;
      }
      let shake = false;
      if (m.canShake(0, id)) shake = await choose('흔들기?', '같은 월 3장을 쥐고 있다. 흔들면 이겼을 때 배수 ×2 (요괴가 알게 된다)', [{ label: '흔든다', value: true, cls: 'red' }, { label: '그냥 낸다', value: false }]);
      m.play(0, id, choice, shake);
      resolve();
    };
  });
}

async function goStopDialog() {
  const m = run.match!;
  const s = m.score(0);
  const foe = m.score(1).total;
  sfx.drum();
  const preview = h('div', { style: 'margin:6px 0 16px' },
    h('div', { style: 'font-size:22px' }, `지금 ${s.total}점`, m.goCount[0] ? ` · ${m.goCount[0]}고` : ''),
    h('div', { class: 'muted' }, s.lines.map((l) => `${l.label} ${l.points}`).join(' · ')),
    h('div', { class: 'muted', style: 'margin-top:6px' }, `요괴 점수 ${foe}점 · 남은 손패 ${m.hands[0].length}장`),
    m.goCount[0] === 0 ? h('div', { style: 'margin-top:6px;color:#ffb0a0;font-size:14px' }, '고를 했는데 요괴가 먼저 나면 고박: 등불을 하나 더 잃는다') : '',
  );
  const go = await choose('고? 스톱?', '', [{ label: '고!', value: true, cls: 'red' }, { label: '스톱', value: false, cls: 'gold' }], preview);
  document.querySelector('.dialog')?.closest('.center')?.classList.add('gostop');
  if (go) m.go(0);
  else { sfx.drum(); m.stop(0); }
}

async function showOutcome(out: HandOutcome) {
  table.revealYokaiHand = true;
  await table.layoutAll(300);
  if (out.type === 'nagari') {
    await pop('나가리', '다음 판 배수 ×2', false, 1500);
    return;
  }
  if (out.type === 'lose') {
    sfx.lose();
    stage.yokaiLaugh();
    stage.flash('#200000', 0.6);
    sfx.laugh();
    await pop('패배', `${out.reasons.join(' · ')} — 등불 ${out.lost}개가 꺼졌다`, true, 2200);
    return;
  }
  // 승리: 점수 계산을 한 줄씩 보여 준다
  const steps = h('div');
  const chipsEl = h('span', { class: 'chips' }, '0');
  const multEl = h('span', { class: 'mult' }, '1');
  const dmgEl = h('div', { class: 'dmg' });
  const box = h('div', { class: 'tally panel' }, h('h3', null, '이겼다!'), steps, h('div', { class: 'total' }, chipsEl, '×', multEl), dmgEl);
  const wrap = h('div', { class: 'center fade-in', style: 'background:rgba(0,0,0,.35)' }, box);
  ui().append(wrap);
  let chips = 0, mult = 1;
  for (const [i, s] of out.steps.entries()) {
    if (s.chips) chips += s.chips;
    if (s.mult) mult += s.mult;
    if (s.xmult) mult *= s.xmult;
    const v = [s.chips ? `+${s.chips}` : '', s.mult ? `배수 +${s.mult}` : '', s.xmult ? `배수 ×${+s.xmult.toFixed(2)}` : ''].filter(Boolean).join(' ');
    steps.append(h('div', { class: `step ${s.src}` }, h('span', { class: 'l' }, s.label), h('span', { class: 'v' }, v)));
    chipsEl.textContent = String(chips);
    multEl.textContent = String(+mult.toFixed(2));
    if (s.src === 'talisman') { const t = TALISMANS.find((x) => s.label.startsWith(x.name)); if (t) fireTalisman(t.id); }
    sfx.tick(i);
    await sleep(260 / table.speed);
  }
  await sleep(300 / table.speed);
  dmgEl.textContent = `${out.damage} 피해!`;
  sfx.hit(out.damage > 40);
  stage.yokaiHit(Math.min(3, 0.6 + out.damage / 30));
  hud!.update();
  await sleep(1300 / table.speed);
  wrap.remove();
}

// ─────────────────────────────── 장터
function statusBar() {
  return h('div', { class: 'statusbar' },
    h('span', null, '등불 ', h('b', null, `${run.lanterns}/${run.maxLanterns}`)),
    h('span', { class: 'coin' }, String(run.coins)),
    h('span', null, `부적 ${run.talismans.length}/${run.maxTalismans}`),
    h('span', null, '주식 가치 ', h('b', { class: 'coin' }, String(run.portfolioValue()))),
  );
}

function marketplace() {
  clear();
  table.group.visible = false;
  stage.setYokai(null);
  const y = run.yokai;
  layer(h('div', { class: 'market-hub panel' },
    h('h2', null, ACTS[run.act]),
    h('p', { class: 'sub' }, '요괴들의 밤 장터. 다음 판을 준비하자.'),
    statusBar(),
    h('div', { class: 'booths' },
      booth('符', '부적 가게', '부적과 강화 재료를 산다', () => shopScreen()),
      booth('爪', '도깨비 뽑기', `한 판에 엽전 ${run.clawCost}닢. 운이 좋으면 부적이!`, () => clawScreen()),
      booth('市', '엽전 시장', '요괴 상회 주식을 사고판다', () => marketScreen()),
    ),
    h('div', { class: 'next' },
      h('div', null, h('div', { class: 'muted', style: 'font-size:13px' }, `다음 상대 · ${['졸개', '큰 요괴', '우두머리'][y.tier]}`), h('div', { class: 'who' }, y.name), h('div', { class: 'muted', style: 'font-size:13px' }, [y.title, ...y.abilities.filter((a) => a !== 'none').map((a) => ABILITY_TEXT[a])].join(' · '))),
      button('싸우러 간다', () => battle(), 'red'),
    ),
  ));
}

function booth(ic: string, name: string, desc: string, go: () => void) {
  return h('div', { class: 'booth', onclick: () => { sfx.click(); go(); } }, h('div', { class: 'ic' }, ic), h('h4', null, name), h('p', null, desc));
}

function talismanGood(id: string, price: number | null, action: HTMLElement | null) {
  const d = talisman(id);
  return h('div', { class: 'good' },
    h('img', { src: talismanImage(d.glyph, d.color, d.name) }),
    h('div', { class: `rar ${d.rarity}` }, { common: '흔함', uncommon: '귀함', rare: '희귀' }[d.rarity]),
    h('h5', null, d.name),
    h('p', null, d.desc),
    price !== null ? h('div', { class: 'coin' }, String(price)) : null,
    action);
}

function shopScreen() {
  clear();
  const s = run.shop!;
  const goods = h('div', { class: 'goods' });
  s.talismans.forEach((id, i) => {
    if (!id) { goods.append(h('div', { class: 'good sold' }, h('h5', null, '팔림'))); return; }
    const price = run.talismanPrice(id);
    const full = run.talismans.length >= run.maxTalismans;
    const b = button(full ? '자리 없음' : '산다', () => { if (run.buyTalisman(i)) { sfx.coin(3); shopScreen(); } }, 'small gold');
    if (run.coins < price || full) b.setAttribute('disabled', '');
    goods.append(talismanGood(id, price, b));
  });
  s.consumables.forEach((id, i) => {
    if (!id) { goods.append(h('div', { class: 'good sold' }, h('h5', null, '팔림'))); return; }
    const c = CONSUMABLES[id];
    const price = run.consumablePrice(id);
    const b = button('산다', async () => {
      const got = run.buyConsumable(i);
      if (!got) return;
      sfx.coin(2);
      await useConsumable(got);
      shopScreen();
    }, 'small gold');
    if (run.coins < price || (id === 'candle' && run.lanterns >= run.maxLanterns)) b.setAttribute('disabled', '');
    goods.append(h('div', { class: 'good' }, h('img', { src: talismanImage(c.glyph, c.color, c.name) }), h('div', { class: 'rar common' }, '소모품'), h('h5', null, c.name), h('p', null, c.desc), h('div', { class: 'coin' }, String(price)), b));
  });
  const mine = h('div', { class: 'myt' }, ...run.talismans.map((t, i) => talismanGood(t.id, null, button(`팔기 (${run.sellPrice(t.id)})`, () => { run.sellTalisman(i); sfx.coin(1); shopScreen(); }, 'small'))));
  const reroll = button(`물건 바꾸기 (${s.rerollCost})`, () => { if (run.reroll()) shopScreen(); }, 'small');
  if (run.coins < s.rerollCost) reroll.setAttribute('disabled', '');
  const enhList = Object.entries(run.enh).filter(([, e]) => e).map(([id, e]) => `${card(+id).name}(${ENHANCE_INFO[e!].name})`);
  layer(h('div', { class: 'shop panel' },
    h('h2', null, '부적 가게'),
    h('p', { class: 'muted', style: 'margin:0' }, '“좋은 부적은 요괴도 탐을 내지. 값은 엽전으로만 받네.”'),
    statusBar(),
    goods,
    h('div', { class: 'row', style: 'justify-content:flex-start' }, reroll),
    h('h4', null, `내 부적 (${run.talismans.length}/${run.maxTalismans})`),
    mine.childElementCount ? mine : h('p', { class: 'muted' }, '아직 없다'),
    enhList.length ? h('p', { class: 'muted', style: 'font-size:13px' }, '강화된 패: ' + enhList.join(', ')) : null,
    h('div', { class: 'row', style: 'margin-top:12px' }, button('장터로 돌아가기', () => marketplace())),
  ));
}

async function useConsumable(id: ConsumableId) {
  if (id === 'candle') { run.applyConsumable(id); toast('등불 하나가 다시 켜졌다'); return; }
  const kind = id === 'inju' ? '금박' : id === 'okgaru' ? '옥' : '엽전';
  const choices = run.consumableChoices();
  const pick = await chooseImage(`${kind} 패 만들기`, '하나를 고르세요. 그 패를 먹을 때 효과가 난다.', choices.map((c) => ({ src: cardImage(c), value: c, label: `${card(c).name} (${KIND_NAME[card(c).kind]})` })));
  if (pick !== null) {
    run.applyConsumable(id, pick);
    clearCardCache();
    toast(`${card(pick).name}이(가) ${kind} 패가 되었다`);
  }
}

function drawChart(cv: HTMLCanvasElement, hist: number[]) {
  const dpr = devicePixelRatio || 1;
  const w = (cv.width = (cv.clientWidth || 280) * dpr), hh = (cv.height = 110 * dpr);
  const g = cv.getContext('2d')!;
  g.clearRect(0, 0, w, hh);
  const min = Math.min(...hist) * 0.9, max = Math.max(...hist) * 1.1;
  const X = (i: number) => (i / Math.max(1, hist.length - 1)) * (w - 20 * dpr) + 10 * dpr;
  const Y = (v: number) => hh - 8 * dpr - ((v - min) / (max - min || 1)) * (hh - 16 * dpr);
  // 격자: 점선
  g.fillStyle = 'rgba(80,200,110,0.25)';
  for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < w; gx += 6 * dpr) g.fillRect(gx, (hh / 4) * gy, dpr, dpr);
  // 막대: 오르면 밝게, 내리면 어둡게 (단색 인광 화면)
  for (let i = 1; i < hist.length; i++) {
    const up = hist[i] >= hist[i - 1];
    g.fillStyle = up ? 'rgba(160,255,170,0.85)' : 'rgba(50,140,70,0.8)';
    const x = X(i), y0 = Y(hist[i - 1]), y1 = Y(hist[i]);
    g.fillRect(Math.round(x - 3 * dpr), Math.round(Math.min(y0, y1)), 6 * dpr, Math.max(2 * dpr, Math.abs(y1 - y0)));
  }
  // 계단식 선 + 번짐
  g.strokeStyle = '#9dffad';
  g.shadowColor = '#3f8';
  g.shadowBlur = 8 * dpr;
  g.lineWidth = 2 * dpr;
  g.beginPath();
  let lastY = 0;
  hist.forEach((v, i) => { const x = X(i), y = Math.round(Y(v) / (2 * dpr)) * 2 * dpr; if (i) { g.lineTo(x, lastY); g.lineTo(x, y); } else g.moveTo(x, y); lastY = y; });
  g.stroke();
}

function marketScreen() {
  clear();
  const f = run.flags;
  const codes = ['DK-01', 'GM-09', 'JS-44'];
  const cards = run.market.map((c, idx) => {
    const cv = h('canvas');
    const held = run.shares[c.id] ?? 0;
    const prev = c.history[c.history.length - 2] ?? c.price;
    const ch = ((c.price - prev) / prev) * 100;
    const buy1 = button('1주 매수', () => { if (run.buyShare(c.id, 1)) { sfx.coin(1); marketScreen(); } }, 'small');
    const buy5 = button('5주', () => { if (run.buyShare(c.id, 5)) { sfx.coin(3); marketScreen(); } }, 'small');
    const sell1 = button('1주 매도', () => { if (run.sellShare(c.id, 1)) { sfx.coin(1); marketScreen(); } }, 'small');
    const sellAll = button('전량', () => { if (run.sellShare(c.id, held)) { sfx.coin(4); marketScreen(); } }, 'small');
    if (run.coins < Math.ceil(c.price)) buy1.setAttribute('disabled', '');
    if (run.coins < Math.ceil(c.price * 5)) buy5.setAttribute('disabled', '');
    if (!held) { sell1.setAttribute('disabled', ''); sellAll.setAttribute('disabled', ''); }
    const el = h('div', { class: 'stock', 'data-code': codes[idx] ?? c.id },
      h('h5', null, c.name),
      h('div', { class: 'desc' }, c.desc),
      cv,
      h('div', { class: 'price' }, h('b', null, c.price.toFixed(1)), h('span', { class: ch > 0 ? 'up' : ch < 0 ? 'down' : 'muted' }, `${ch > 0 ? '▲' : ch < 0 ? '▼' : '-'}${Math.abs(ch).toFixed(1)}%`), h('span', null, `보유 ${String(held).padStart(2, '0')}주`)),
      h('div', { class: 'rumor' }, c.rumor ? `> 소문: ${c.rumor}` : '> 수신 없음...'),
      f.insider ? h('div', { class: 'hint' }, `> 내부자: 다음엔 ${insiderHint(c, held, f.pump)}`) : null,
      h('div', { class: 'row', style: 'margin-top:8px;justify-content:flex-start;gap:6px' }, buy1, buy5, sell1, sellAll),
    );
    requestAnimationFrame(() => drawChart(cv, c.history));
    return el;
  });
  const now = new Date();
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  layer(h('div', { class: 'crt-wrap' },
    h('div', { class: 'crt' },
      h('div', { class: 'head' }, h('span', null, '저승상회 시세단말 v1.3'), h('span', null, `회선 불안정 · 저승 시각 ${clock}`)),
      h('h2', null, '엽전 시장'),
      h('p', { class: 'muted', style: 'margin:0 0 10px;font-size:12px' }, '> 시세는 판이 끝날 때마다 바뀐다. 소문은 열에 일곱만 맞는다. 수수료 없음.'),
      h('div', { class: 'statusbar' },
        h('span', null, `엽전 ${run.coins}`),
        h('span', null, `주식 평가액 ${run.portfolioValue()}`),
        h('span', null, `등불 ${run.lanterns}/${run.maxLanterns}`)),
      h('div', { class: 'stocks' }, ...cards),
      h('div', { class: 'row', style: 'justify-content:flex-start' }, button('접속 종료', () => marketplace(), 'small')),
    ),
    h('div', { class: 'crt-fx' }, h('div', { class: 'roll' }), h('div', { class: 'blood-glass' })),
    h('div', { class: 'label' }, '冥 府 電 機  ·  MODEL YG-1983'),
    h('div', { class: 'led' }),
  ));
}

// ─────────────────────────────── 도깨비 뽑기
let claw: ClawMachine | null = null;
async function clawScreen() {
  clear();
  claw ??= new (await import('./gfx/claw')).ClawMachine(stage);
  claw.enter(run.prizes, 1 + run.flags.grip);
  const coins = h('span', { class: 'coin' }, String(run.coins));
  const tries = h('span');
  const top = h('div', { class: 'claw-top panel' }, h('h2', null, '도깨비 뽑기'), h('div', null, '엽전 ', coins, ` · 한 판 ${run.clawCost}닢 · 방향키로 움직이고 스페이스로 내린다`), tries);
  const playBtn = button(`엽전 넣기 (${run.clawCost})`, () => startTry(), 'gold');
  const dir = (dx: number, dz: number) => {
    const b = h('button', { class: 'btn' }, dx < 0 ? '←' : dx > 0 ? '→' : dz < 0 ? '↑' : '↓');
    const on = () => claw!.hold(dx, dz, true), off = () => claw!.hold(dx, dz, false);
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off);
    return b;
  };
  const pad = h('div', { class: 'claw-pad' }, h('span'), dir(0, -1), h('span'), dir(-1, 0), dir(0, 1), dir(1, 0));
  const drop = button('집게 내리기', () => claw!.drop(), 'red');
  const leave = button('그만하기', () => { claw!.exit(); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); marketplace(); }, 'ghost');
  ui().append(top, h('div', { class: 'claw-ui' }, playBtn, pad, drop, leave));
  const refresh = () => {
    coins.textContent = String(run.coins);
    playBtn.toggleAttribute('disabled', run.coins < run.clawCost || claw!.busy);
    drop.toggleAttribute('disabled', !claw!.armed);
  };
  function startTry() {
    if (run.coins < run.clawCost || claw!.busy) return;
    run.coins -= run.clawCost;
    sfx.coin(1);
    claw!.arm();
    refresh();
  }
  claw.onResult = (prizeIdx) => {
    if (prizeIdx === null) { toast('아깝다…', 1200); }
    else {
      const p = run.prizes[prizeIdx];
      (p as any).taken = true;
      const msg = run.takePrize(p);
      sfx.win();
      toast(`뽑았다! ${msg}`, 2200);
      if (p.kind === 'consumable') useConsumable(p.id);
    }
    refresh();
  };
  claw.onChange = refresh;
  const keyMap: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const kd = (e: KeyboardEvent) => {
    if (keyMap[e.key]) { claw!.hold(...keyMap[e.key], true); e.preventDefault(); }
    if (e.key === ' ') { if (claw!.armed) claw!.drop(); else startTry(); e.preventDefault(); }
  };
  const ku = (e: KeyboardEvent) => { if (keyMap[e.key]) claw!.hold(...keyMap[e.key], false); };
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  refresh();
}

// ─────────────────────────────── 마지막: 불꽃 탈출
async function finale() {
  clear();
  table.group.visible = false;
  stage.setYokai(null);
  const fw = new Fireworks(stage);
  const list = run.fireworks();
  const sparks = (list as unknown as { sparks: number }).sparks;
  const gateBar = h('i');
  const info = h('div');
  ui().append(h('div', { class: 'fw-top panel' }, h('h2', null, '요괴 궁궐 탈출'), info, h('div', { class: 'gate' }, gateBar)));
  await choose('마지막 불꽃', '', [{ label: '불씨를 든다', value: 1, cls: 'red' }], h('p', { style: 'line-height:1.8' }, `이무기가 쓰러지자, 네가 모은 부적과 패가 하늘로 떠올라 불꽃이 되었다.`, h('br'), `불씨 ${sparks}개로 불꽃을 터뜨려라. 터진 불꽃은 가까운 불꽃에 옮겨붙는다.`, h('br'), '연쇄가 길수록 궁궐 문이 크게 열린다.'));
  const result = await fw.play(list, sparks, (score, left, chain) => {
    info.textContent = `불씨 ${left} · 점수 ${score} · 연쇄 ${chain}`;
    gateBar.style.width = `${Math.min(100, (score / fw.goal) * 100)}%`;
  });
  fw.dispose();
  const grade = result.score >= fw.goal * 1.5 ? 'S' : result.score >= fw.goal ? 'A' : result.score >= fw.goal * 0.6 ? 'B' : 'C';
  endScreen(true, grade, result.score, result.maxChain);
}

function endScreen(won: boolean, grade?: string, fwScore?: number, maxChain?: number) {
  clear();
  sfx.ambient(false);
  const st = run.stats;
  layer(h('div', { class: 'end panel' },
    h('h2', { style: `color:${won ? 'var(--gold2)' : 'var(--red)'}` }, won ? '탈출!' : '등불이 꺼졌다'),
    won ? h('div', { class: 'grade' }, grade!) : h('p', { class: 'muted' }, `${ACTS[Math.min(run.act, 2)]}에서 ${run.yokai.name}에게 졌다.`),
    h('table', null,
      ...[['쓰러뜨린 요괴', `${st.wins} / 9`], ['이긴 판 / 진 판', `${st.handsWon} / ${st.handsLost}`], ['한 번에 준 최대 피해', st.maxDamage], ['완성한 족보', st.sets], ['부른 고', st.gos], ['특수(쪽·뻑·따닥·쓸)', st.specials], ['남은 엽전', run.coins], ...(won ? [['불꽃 점수', fwScore], ['최대 연쇄', maxChain]] : [])].map(([a, b]) => h('tr', null, h('td', null, String(a)), h('td', null, String(b))))),
    h('div', { class: 'row' }, button('다시 도전', () => { sfx.ambient(true); newRun(); }, 'red'), button('처음으로', () => title())),
  ));
}

function gameOver() {
  hud?.root.remove();
  sfx.lose();
  stage.flash('#000000', 0.9);
  endScreen(false);
}

// ─────────────────────────────── 시작
applySkin();
document.fonts.add(new FontFace('Galmuri11', `url(${galmuri})`));
document.fonts.add(new FontFace('Galmuri11', `url(${galmuriBold})`, { weight: '700' }));
await Promise.all([
  document.fonts.load('400 40px "East Sea Dokdo"', '고스톱요괴장터'),
  document.fonts.load('400 30px "Dokdo"', '새로시작'),
  document.fonts.load('400 20px "Song Myung"', '요괴와 화투'),
  document.fonts.load('700 30px "Nanum Myeongjo"', '光홍단청'),
  document.fonts.load('400 13px "Galmuri11"', '엽전시장'),
]).catch(() => {});
document.getElementById('boot')!.style.opacity = '0';
setTimeout(() => document.getElementById('boot')?.remove(), 900);
clearTip();
title();

// 디버그·시험용 손잡이
(window as any).__game = { get run() { return run; }, stage, table, battle, marketplace, finale, shopScreen, marketScreen, clawScreen, newRun: () => newRun() };
