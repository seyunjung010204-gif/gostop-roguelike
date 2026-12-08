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
import { saveRun, loadRun, saveInfo, clearSave } from './core/save';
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
import { DIFFS, type DiffId } from './core/difficulty';
import { PARTS, PART_INFO, canSacrifice, sacrificable, newBody, type Part, type Body } from './core/body';
import { EFFECTS, FOE_EFFECTS, TOOLS, MAX_TOOLS } from './core/items';
import { LINES, OMENS, HUNT_OMENS } from './core/lines';
import { ENDINGS, decideEnding, markEnding, seenEndings, type EndingId } from './core/endings';
import { drawEnding, EW, EH } from './gfx/endingArt';
import type { Yokai } from './core/yokai';

const canvas = document.getElementById('gl') as HTMLCanvasElement;
const stage = new Stage(canvas);
const table = new TableView(stage);
stage.armsFollow = table.group;
let run: Run;
let lastDiff: DiffId = (localStorage.getItem('gostop-diff') as DiffId) || 'normal';

// 개발용: ?fast=1 이면 애니메이션 빠르게, ?seed=숫자
const params = new URLSearchParams(location.search);
if (params.has('fast')) table.speed = 4;

// ─────────────────────────────── 제목
async function title() {
  clear();
  stage.setYokai(null);
  table.group.visible = false;
  document.getElementById('blind')?.remove();
  const muteBtn = button(sfx.muted ? '소리 켜기' : '소리 끄기', () => { muteBtn.textContent = sfx.toggleMute() ? '소리 켜기' : '소리 끄기'; }, 'ghost');
  const seen = seenEndings().length;
  layer(h('div', { class: 'title' },
    h('div', { class: 'rating' }, '19'),
    h('h1', null, '고! 스톱!'),
    h('h2', null, '요괴장터'),
    h('p', null, '요괴와 화투를 쳐서 요괴 세계를 탈출하라. 판돈이 떨어지면, 네 몸이 판돈이다.'),
    h('div', { class: 'menu' },
      ...(saveInfo() ? [button(`이어하기 (${ACTS[Math.min(2, saveInfo()!.act)]} ${saveInfo()!.stage + 1}번째 상대)`, () => continueRun(), 'red')] : []),
      button('새로 시작', () => {
        if (saveInfo() && !confirm('새로 시작하면 이어하던 판이 지워집니다. 계속할까요?')) return;
        chooseDiff();
      }, saveInfo() ? undefined : 'red'),
      button(`엔딩 도감 (${seen}/${Object.keys(ENDINGS).length})`, () => gallery()),
      button('규칙 보기', () => help()),
      button('만든 이들', () => credits()),
      muteBtn,
    ),
  ));
  if (!localStorage.getItem('gostop-adult')) ageGate();
}

function ageGate() {
  const w = layer(h('div', { class: 'age panel' },
    h('div', { class: 'age-mark' }, '19'),
    h('h3', null, '청소년 이용불가'),
    h('p', null, '이 게임에는 신체 훼손, 유혈, 잔혹한 죽음에 대한 묘사가 들어 있습니다.', h('br'), '만 19세 이상만 이용할 수 있습니다.'),
    h('div', { class: 'row' },
      button('19세 이상입니다', () => { localStorage.setItem('gostop-adult', '1'); w.remove(); }, 'red'),
      button('나가기', () => { location.href = 'https://www.google.com'; }, 'ghost')),
  ));
  w.classList.add('age-wrap');
}

function continueRun() {
  const l = loadRun();
  if (!l) { toast('저장된 판을 불러오지 못했다', 2200); clearSave(); title(); return; }
  sfx.click(); sfx.unlock(); sfx.ambient(true);
  run = l.run;
  lastDiff = run.diff.id;
  clear();
  updateBlind();
  if (l.where === 'market') marketplace(); else battle();
}

function chooseDiff() {
  const w = layer(h('div', { class: 'diff panel' },
    h('h3', null, '어느 판에 앉겠느냐'),
    ...DIFFS.map((d) => h('div', { class: `diff-item d-${d.id}${d.id === lastDiff ? ' last' : ''}`, onclick: () => {
      sfx.click(); w.remove(); sfx.unlock(); sfx.ambient(true);
      lastDiff = d.id; localStorage.setItem('gostop-diff', d.id);
      newRun();
    } }, h('b', null, d.name), h('span', null, d.desc))),
    h('div', { class: 'row' }, button('돌아가기', () => w.remove(), 'ghost')),
  ));
}

function gallery() {
  const seen = new Set(seenEndings());
  const list = Object.values(ENDINGS).sort((a, b) => a.no - b.no);
  const w = layer(h('div', { class: 'gallery panel' },
    h('h3', null, `엔딩 도감 ${seen.size} / ${list.length}`),
    h('div', { class: 'g-list' }, ...list.map((e) => seen.has(e.id)
      ? h('div', { class: `g-item ${e.good}`, onclick: () => { sfx.click(); w.remove(); endingScene(e.id, demoBody(e.id), null); } }, h('small', null, `${e.no}`), h('b', null, e.title))
      : h('div', { class: 'g-item locked' }, h('small', null, `${e.no}`), h('b', null, '???')))),
    h('p', { class: 'muted', style: 'font-size:13px' }, '몸을 바치고, 되찾고, 요괴를 베고, 문 앞에서 돌아서 보라. 결말은 열세 갈래다.'),
    h('div', { class: 'row' }, button('닫기', () => w.remove())),
  ));
}

// 도감에서 다시 볼 때 쓰는 몸
function demoBody(id: EndingId): Body {
  const b = newBody();
  if (id === 'scarred') { b.leftArm = 'lost'; b.rightEye = 'lost'; }
  if (id === 'husk') { b.leftArm = 'lost'; b.rightArm = 'lost'; b.leftLeg = 'lost'; b.leftEye = 'lost'; }
  if (id === 'halfyokai') { b.rightArm = 'yokai'; b.leftEye = 'yokai'; }
  if (id === 'boss') { b.leftArm = 'yokai'; b.rightArm = 'yokai'; b.leftEye = 'yokai'; b.rightLeg = 'yokai'; }
  if (id === 'hunter') b.leftEye = 'lost';
  if (id === 'gate' || id === 'card') b.rightLeg = 'lost';
  return b;
}

// 3D 모델 저작자 표기 (CC BY)
async function credits() {
  type Cr = { name: string; author: string; license: string; url: string };
  let list: Cr[] = [];
  try { list = Object.values(await (await fetch(`${import.meta.env.BASE_URL}models/credits.json`)).json()) as Cr[]; } catch { /* 없으면 빈 목록 */ }
  const w = layer(h('div', { class: 'help panel credits' },
    h('h3', null, '만든 이들'),
    h('p', null, '이 게임의 3D 모델은 아래 작가들이 크리에이티브 커먼즈 저작자표시(CC BY) 라이선스로 공개한 작품을 손질해 썼다. 고맙다.'),
    h('table', null, ...list.map((c) => h('tr', null,
      h('td', null, h('a', { href: c.url, target: '_blank', rel: 'noopener' }, c.name)),
      h('td', null, c.author),
      h('td', null, h('a', { href: 'https://creativecommons.org/licenses/by/4.0/', target: '_blank', rel: 'noopener' }, c.license)))) ),
    h('p', { class: 'muted', style: 'font-size:13px' }, '원본에서 크기·모양·재질을 바꾸고 일부를 잘라냈다. 절단 장면 영상도 이 모델들로 렌더했다.'),
    h('div', { class: 'row', style: 'margin-top:12px' }, button('닫기', () => w.remove())),
  ));
}

function help() {
  const w = layer(h('div', { class: 'help panel' },
    h('h3', null, '놀이 방법'),
    h('p', null, '요괴와 맞고(2인 고스톱)를 쳐서 이기면 그 점수만큼 요괴의 혼을 깎는다. 지면 요괴 점수만큼 네 체력이 깎인다. 요괴는 갈수록 강해진다.'),
    h('h4', null, '판돈'),
    h('p', null, '요괴와 싸우려면 판돈(엽전)을 내야 한다. 엽전이 모자라면 주식을 팔아 채운다. 주식과 뽑기로 돈을 다 잃으면, 그 요괴가 판돈 대신 너를 처형한다. 몸 한 조각을 걸면 판을 계속할 수 있다.'),
    h('h4', null, '제물'),
    h('p', null, '두 눈 중 하나, 두 팔, 두 다리를 제단이나 싸움 중에 바칠 수 있다. 체력 상한이 15씩 깎이는 대신 특수 능력이 생기고, 그 몸에 맞는 불편이 따른다. 왼눈을 바치면 화면 왼쪽이, 오른눈을 바치면 오른쪽이 보이지 않는다. 체력이 다하면 몸으로 목숨을 살 수도 있다.'),
    h('table', null, ...PARTS.map((p) => h('tr', null, h('td', null, PART_INFO[p].name), h('td', null, `${PART_INFO[p].ability}: ${PART_INFO[p].abilityDesc} / 불편: ${PART_INFO[p].debuffDesc}`)))),
    h('h4', null, '되찾기'),
    h('p', null, '요괴 살점(요괴가 가끔 떨어뜨린다)은 능력을 남긴 채 몸을 메워 주지만, 쓸수록 요괴가 되어 간다. 신선 단약은 사람의 몸으로 되돌린다.'),
    h('h4', null, '도구'),
    h('p', null, '약초·막걸리·거울·소금·엿·팥 같은 도구로 버프를 걸거나 요괴에게 디버프를 건다. 아주 드물게 요괴를 직접 치는 물건이 나온다. 칠 때마다 무작위 버프나 디버프가 붙는다. 많이 치면… 다른 결말이 기다린다.'),
    h('h4', null, '판 진행'),
    h('p', null, '손패를 하나 내면 같은 월 바닥 패를 먹는다. 그다음 뒷패를 한 장 뒤집어 또 맞춘다. 점수가 나면 고 또는 스톱. 고를 하고 요괴가 먼저 나면 고박으로 피해가 커진다.'),
    h('h4', null, '족보'),
    h('table', null,
      ...[['삼광 / 사광 / 오광', '3 / 4 / 15점 (비광 낀 삼광은 2점)'], ['고도리 (2·4·8월 새)', '5점'], ['홍단 · 청단 · 초단', '각 3점'], ['열끗 5장', '1점, 1장마다 +1'], ['띠 5장', '1점, 1장마다 +1'], ['피 10장', '1점, 1장마다 +1 (쌍피는 2장)'], ['고', '1고 +1, 2고 +2, 3고부터 ×2씩'], ['피박 · 광박 · 멍박 · 흔들기', '각 ×2']].map(([a, b]) => h('tr', null, h('td', null, a), h('td', null, b)))),
    h('h4', null, '난이도'),
    h('p', null, '쉬움 · 보통 · 어려움 · 고수 · 타짜. 고수부터는 요괴가 네 손패를 엿보고 밑장을 빼며, 피해와 디버프가 훨씬 길고 아프다.'),
    h('div', { class: 'row', style: 'margin-top:12px' }, button('닫기', () => w.remove())),
  ));
}

async function newRun() {
  const seed = params.has('seed') ? Number(params.get('seed')) : undefined;
  run = new Run(seed, lastDiff);
  clear();
  updateBlind();
  const s = layer(h('div', { class: 'story panel' },
    h('p', { style: 'animation-delay:.1s' }, '섣달그믐 밤, 동네 어귀 투전판에서 마지막 판을 치던 당신.'),
    h('p', { style: 'animation-delay:1.2s' }, '뒤집은 패에 낯선 그림이 있었다. 눈을 떠 보니 이곳은 요괴들의 장터.'),
    h('p', { style: 'animation-delay:2.4s' }, '“돌아가고 싶으냐? 그럼 우리와 화투를 쳐라. 판돈은 엽전으로 받는다. 엽전이 떨어지면… 네 몸으로 받지.”'),
    h('p', { style: 'animation-delay:3.4s', class: 'muted' }, `난이도 · ${run.diff.name}`),
    h('p', { style: 'animation-delay:3.8s' }, button('패를 잡는다', () => { s.remove(); battle(); }, 'red')),
  ));
}

// ─────────────────────────────── 전투
let hud: { root: HTMLElement; update: () => void } | null = null;

function buildHud() {
  const y = run.fight!.yokai;
  const hpFill = h('i');
  const hpText = h('b');
  const phpFill = h('i'), phpText = h('b');
  const bodyRow = h('div', { class: 'body-row' });
  const fxRow = h('div', { class: 'fx-row' });
  const beltBox = h('div', { class: 'belt-box' });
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
    h('div', { class: 'foe-fx' }),
  );
  const foeFx = foe.querySelector('.foe-fx') as HTMLElement;
  tip(foe, y.name, y.lore);
  const me = h('div', { class: 'me panel' },
    h('div', { class: 'stat wide' }, h('small', null, '체력'), h('div', { class: 'hp me-hp' }, phpFill, phpText), bodyRow),
    h('div', { class: 'stat' }, h('small', null, '엽전'), coins),
    h('div', { class: 'stat' }, h('small', null, '나가리 배수'), mult),
  );
  const sound = button('♪', () => { sound.textContent = sfx.toggleMute() ? '♪̸' : '♪'; }, 'small ghost');
  const tools = h('div', { class: 'tool' }, sound, button('?', () => help(), 'small ghost'));
  const root = h('div', null,
    h('div', { class: 'hud-top' }, foe, h('div', { class: 'me-col' }, me, fxRow)),
    beltBox,
    h('div', { class: 'scores' }, foeScore, myScore),
    talisRow, prompt, ticker, tools);
  ui().append(root);
  const update = () => {
    const f = run.fight;
    if (f) {
      hpFill.style.width = `${(f.hp / f.maxHp) * 100}%`;
      hpText.textContent = `혼 ${f.hp} / ${f.maxHp}`;
    }
    phpFill.style.width = `${(run.hp / 100) * 100}%`;
    phpText.textContent = `${run.hp} / ${run.maxHp}`;
    (phpFill.parentElement as HTMLElement).style.setProperty('--cut', `${100 - run.maxHp}%`);
    bodyRow.replaceChildren(...bodyIcons());
    fxRow.replaceChildren(...run.effects.map((e) => { const d = EFFECTS[e.id]; const el = h('span', { class: `fx ${d.good ? 'good' : 'bad'}` }, d.glyph, h('small', null, String(e.turns))); tip(el, `${d.name} (${e.turns}판)`, d.desc); return el; }));
    foeFx.replaceChildren(...(f?.foeFx ?? []).map((e) => h('span', { class: 'fx bad' }, `${FOE_EFFECTS[e.id].name} ${e.turns}`)));
    beltBox.replaceChildren(belt(() => update()));
    updateBlind();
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
      const need0 = run.diff.meWin + (run.abilities.includes('tough') ? 1 : 0);
      myScore.replaceChildren(h('span', null, `나 (${need0}점에 승리)`), h('b', null, `${s0.total}점`), h('div', { class: 'lines' }, s0.lines.map((l) => l.label).join(' · ') || `광${s0.gwang} 열${s0.yeol} 띠${s0.tti} 피${s0.pi}`), m.goCount[0] ? h('div', { class: 'lines' }, `${m.goCount[0]}고`) : '');
      foeScore.replaceChildren(h('span', null, `${y.name} (${run.diff.foeWin}점에 승리)`), h('b', null, `${s1.total}점`), h('div', { class: 'lines' }, s1.lines.map((l) => l.label).join(' · ') || `광${s1.gwang} 열${s1.yeol} 띠${s1.tti} 피${s1.pi}`), m.goCount[1] ? h('div', { class: 'lines' }, `${m.goCount[1]}고`) : '');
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
  saveRun(run, 'battle');
  clear();
  table.group.visible = true;
  const y = run.yokai;
  stage.setYokai(y);
  // 판돈: 엽전이 모자라면 주식을 판다. 그래도 없으면 몸을 걸거나 처형당한다.
  if (run.coins < run.ante) {
    const sold = run.raiseAnte();
    if (sold.length) toast(`판돈을 마련하려고 주식을 팔았다: ${sold.join(', ')}`, 2600);
  }
  let waived = false;
  if (run.coins < run.ante) {
    await sleep(1200);
    const L = LINES[y.id].exec;
    await say(y.name, L.broke[0]);
    const p = sacrificable(run.body).length
      ? await sacrificeDialog(`판돈 ${run.ante}닢이 없다`, `“엽전이 없으면 몸으로 걸어라. 싫으면… 장터 법대로 하지.”`, '걸 것이 없다')
      : null;
    if (!p) return execution(y, 'broke');
    await doSacrifice(p);
    await say(y.name, '좋아. 그 몸값만큼 한 판 쳐 주지.', 2000);
    waived = true;
  }
  run.startFight(waived);
  sfx.laugh();
  buildHud();
  await pop(y.name, y.title, true, 1800);
  await say(y.name, introLine(y));
  if (run.abilities.includes('seal') && run.talismans.length) toast(`${y.name}이(가) ${talisman(run.talismans[run.talismans.length - 1].id).name}을(를) 잠재웠다`, 2400);

  while (run.fight!.hp > 0 && !run.dead) {
    const m = run.startHand();
    table.revealYokaiHand = false;
    table.revealSet = new Set(run.revealFoe);
    table.peekTop = run.ability('rightEye');
    table.setMatch(m, run.enh, run.hiddenField, run.hiddenHand);
    table.refreshFaces();
    hud!.update();
    for (const l of run.log.splice(0)) toast(l, 2400);
    setPrompt('패를 나누는 중…');
    await table.dealAnimation();
    run.processEvents();
    table.revealSet = new Set(run.revealFoe.filter((id) => m.hands[1].includes(id)));
    await table.layoutAll(200);
    hud!.update();

    while (m.phase !== 'over' && run.fight!.hp > 0) {
      if (m.phase === 'play' && m.turn === 0) await playerTurn();
      else if (m.phase === 'chooseFlip' && m.pending!.p === 0) {
        const opts = m.pending!.options;
        const pick = await chooseImage('어느 패를 먹을까?', `뒤집은 ${card(m.pending!.flipped).name}과(와) 맞는 패가 둘`, opts.map((id) => ({ src: cardImage(id, run.enh[id] ?? null), value: id, label: card(id).name })));
        m.chooseFlip(pick!);
      } else if (m.phase === 'goStop' && m.turn === 0) await goStopDialog();
      else {
        setPrompt(`${y.name}의 차례…`);
        await sleep(450 / table.speed);
        const st = run.foeStyle();
        if (m.phase === 'play') aiPlay(m, 1, st);
        else if (m.phase === 'chooseFlip') aiChooseFlip(m);
        else if (m.phase === 'goStop') aiGoStop(m, 1, st);
      }
      if (run.fight!.hp <= 0) break;
      const evs = run.processEvents();
      await table.playEvents(evs, onSpecial);
      hud!.update();
    }
    if (m.phase !== 'over') { run.match = null; break; } // 도구로 쓰러뜨림
    const out = run.finishHand();
    await showOutcome(out);
    for (const l of run.fxLog.splice(0)) toast(l, 1600);
    hud!.update();
    if (run.dead && !(await deathOffer(y))) break;
  }
  table.clickable.clear();
  table.highlighted.clear();
  if (run.dead) return execution(y, 'dead');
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

function introLine(y: Yokai) {
  const c = Math.min(3, run.corruption);
  if (c > 0 && run.rng.next() < 0.75) return run.rng.pick(OMENS[c]);
  if (run.itemDamage >= run.diff.hunt * 0.35 && run.rng.next() < 0.6) return run.rng.pick(HUNT_OMENS);
  return run.rng.pick(LINES[y.id].intro);
}

// 요괴의 말 (아래 자막)
function say(name: string, text: string, ms = 2800) {
  return new Promise<void>((res) => {
    let done = false;
    const el = h('div', { class: 'say' }, h('b', null, name), h('span', null, text));
    const end = () => { if (done) return; done = true; el.remove(); res(); };
    el.addEventListener('click', end);
    ui().append(el);
    setTimeout(end, ms / Math.max(1, table.speed / 2));
  });
}

// 체력이 다하면: 몸으로 목숨을 산다
async function deathOffer(y: Yokai): Promise<boolean> {
  if (!sacrificable(run.body).length) return false;
  stage.yokaiLaugh();
  const p = await sacrificeDialog('피가 다 빠져나간다', `${y.name}: “아직 숨이 붙어 있구나. 몸 한 조각이면 한 판 더 쳐 주마.”`, '받아들인다 (죽는다)');
  if (!p) return false;
  await doSacrifice(p);
  run.hp = Math.ceil(run.maxHp * 0.5);
  hud?.update();
  return true;
}

// 몸 고르기
function sacrificeDialog(titleText: string, desc: string, cancel: string | null): Promise<Part | null> {
  return new Promise((resolve) => {
    const list = h('div', { class: 'parts' });
    for (const p of PARTS) {
      const info = PART_INFO[p];
      const st = run.body[p];
      const ok = canSacrifice(run.body, p);
      const el = h('div', { class: `part-opt${ok ? '' : ' off'} ${st}` },
        h('b', null, info.name),
        h('div', { class: 'ab' }, `얻는다 · ${info.ability}: ${info.abilityDesc}`),
        h('div', { class: 'db' }, `잃는다 · 체력 상한 -15, ${info.debuffDesc}`),
        !ok ? h('div', { class: 'why' }, st === 'lost' ? '이미 바쳤다' : st === 'yokai' ? '요괴의 살이라 받지 않는다' : '두 눈을 다 바칠 수는 없다') : null);
      if (ok) el.addEventListener('click', () => { sfx.click(); wrap.remove(); resolve(p); });
      list.append(el);
    }
    const box = h('div', { class: 'dialog panel sac' }, h('h3', null, titleText), h('p', null, desc), list);
    if (cancel) box.append(h('div', { class: 'row' }, button(cancel, () => { wrap.remove(); resolve(null); }, 'ghost')));
    const wrap = h('div', { class: 'center fade-in', style: 'background: rgba(20,0,0,.6)' }, box);
    ui().append(wrap);
  });
}

async function doSacrifice(p: Part) {
  // 자르기 전 몸으로 장면을 찍고, 끝난 뒤 몸 상태를 바꾼다
  const before = { ...run.body };
  const hidden = [...ui().children].filter((e) => (e as HTMLElement).style.visibility !== 'hidden') as HTMLElement[];
  for (const e of hidden) e.style.visibility = 'hidden';
  const tv = table.group.visible;
  table.group.visible = true;
  await stage.sacrifice(p, before);
  table.group.visible = tv;
  for (const e of hidden) e.style.visibility = '';
  const msg = run.sacrifice(p);
  stage.setBody(run.body);
  await pop(`${PART_INFO[p].name}을(를) 바쳤다`, PART_INFO[p].ability, true, 2200);
  for (const l of msg.split('\n').slice(1)) toast(l, 3200);
  updateBlind();
  hud?.update();
}

// 처형: 요괴마다 다른 동작과 대사
async function execution(y: Yokai, reason: 'broke' | 'dead') {
  clearSave();
  table.clickable.clear();
  table.onClick = null;
  hud?.root.remove();
  hud = null;
  clear();
  const L = LINES[y.id].exec;
  const lines = reason === 'broke' ? L.broke.slice(1) : L.dead;
  stage.yokaiLaugh();
  sfx.laugh();
  for (const l of lines) await say(y.name, l, 2600);
  const ov = h('div', { class: `exec exec-${L.kind}` });
  const cap = h('div', { class: 'exec-cap' }, L.act);
  ui().append(ov, cap);
  requestAnimationFrame(() => ov.classList.add('on'));
  sfx.drum();
  await stage.execute(L.kind);
  sfx.hit(true);
  sfx.lose();
  ui().append(h('div', { class: 'splat big' }));
  await sleep(1800);
  run.executed = reason === 'broke';
  stage.setYokai(null);
  table.group.visible = false;
  endingFlow({ won: false, executed: reason === 'broke' });
}

// 몸 상태 아이콘
function bodyIcons() {
  const glyph: Record<Part, string> = { leftEye: '왼눈', rightEye: '오른눈', leftArm: '왼팔', rightArm: '오른팔', leftLeg: '왼다리', rightLeg: '오른다리' };
  return PARTS.map((p) => {
    const st = run.body[p];
    const el = h('span', { class: `bp ${st}` }, glyph[p]);
    const info = PART_INFO[p];
    tip(el, `${info.name} · ${st === 'ok' ? '멀쩡함' : st === 'lost' ? '잃음' : '요괴의 살'}`, st === 'ok' ? '제단에 바칠 수 있다' : `${info.ability}: ${info.abilityDesc}${st === 'lost' ? ` / 불편: ${info.debuffDesc}` : ''}`);
    return el;
  });
}

// 한쪽 눈을 잃으면 화면 그쪽이 어둠에 잠긴다
function updateBlind() {
  stage.setBody(run.body);
  let el = document.getElementById('blind');
  if (!el) { el = h('div', { id: 'blind' }); document.body.append(el); }
  if (!run) { el.className = ''; return; }
  const b = run.body;
  el.className = [b.leftEye === 'lost' ? 'l' : '', b.rightEye === 'lost' ? 'r' : '', b.leftEye === 'yokai' ? 'ly' : '', b.rightEye === 'yokai' ? 'ry' : ''].join(' ').trim();
}

// 도구 띠 (전투·장터 공용)
let myTurn = false;
let interruptTurn: (() => void) | null = null;
function belt(onChange: () => void) {
  const row = h('div', { class: 'belt' });
  run.tools.forEach((id, i) => {
    const t = TOOLS[id];
    const el = h('div', { class: `tl k-${t.kind}`, style: `background-image:url(${talismanImage(t.glyph, t.color, t.name)})` });
    tip(el, t.name, t.desc + (t.battleOnly ? ' (싸울 때, 내 차례에만)' : ''));
    el.addEventListener('click', async () => { clearTip(); await useToolUI(i); onChange(); });
    row.append(el);
  });
  for (let i = run.tools.length; i < MAX_TOOLS; i++) row.append(h('div', { class: 'tl empty' }));
  if (run.fight) {
    const sac = button('제물', async () => {
      if (!myTurn) { toast('내 차례에만 바칠 수 있다'); return; }
      const p = await sacrificeDialog('제물', '몸 한 조각을 바쳐 힘을 얻는다. 체력 상한이 15 깎인다.', '그만둔다');
      if (p) { await doSacrifice(p); refreshTableAfterChange(); onChange(); }
    }, 'small red');
    row.append(sac);
    if (run.ability('rightArm')) {
      const sw = button(run.swapUsed ? '도깨비 손 (씀)' : '도깨비 손', () => {
        if (!myTurn || run.swapUsed) return;
        swapMode = !swapMode;
        setPrompt(swapMode ? '뒷패와 바꿀 손패를 고르세요' : '낼 패를 고르세요');
      }, 'small');
      if (run.swapUsed) sw.setAttribute('disabled', '');
      row.append(sw);
    }
  }
  return row;
}

async function refreshTableAfterChange() {
  if (!run.match) return;
  table.revealSet = new Set(run.revealFoe.filter((id) => run.match!.hands[1].includes(id)));
  table.peekTop = run.ability('rightEye');
  table.hiddenHand = run.hiddenHand;
  table.refreshFaces();
  await table.layoutAll(250);
}

async function useToolUI(idx: number) {
  const id = run.tools[idx];
  const t = TOOLS[id];
  if (run.fight && !myTurn) { toast('내 차례에만 쓸 수 있다'); return; }
  if (t.battleOnly && !run.fight) { toast('싸울 때만 쓸 수 있다'); return; }
  let part: Part | undefined;
  if (t.kind === 'restore') {
    const lost = PARTS.filter((p) => run.body[p] === 'lost');
    if (!lost.length) { toast('되찾을 몸이 없다'); return; }
    const pick = await choose<Part | null>(t.name, t.desc, [...lost.map((p) => ({ label: PART_INFO[p].name, value: p as Part | null, cls: id === 'flesh' ? 'red' : 'gold' })), { label: '그만두기', value: null }]);
    if (!pick) return;
    part = pick;
  }
  const r = run.useTool(idx, part);
  if (!r.ok) { toast(r.lines[0]); return; }
  if (t.kind === 'attack') {
    sfx.hit(true);
    stage.yokaiHit(2.2);
    stage.flash(t.color, 0.6);
    await pop(`${r.damage}`, t.name, false, 1300);
    const good = r.effect && EFFECTS[r.effect].good;
    sfx[good ? 'win' : 'lose']();
    await choose(good ? '기운이 돈다' : '무언가 들러붙었다', '', [{ label: '알았다', value: 1 }], h('div', { style: 'line-height:1.9' }, ...r.lines.map((l) => h('div', null, l))));
  } else {
    if (t.kind === 'restore') { stage.flash(id === 'flesh' ? '#40000c' : '#fff0c0', 0.8); sfx[id === 'flesh' ? 'laugh' : 'win'](); }
    else sfx.special();
    for (const l of r.lines) toast(l, 2800);
    if (id === 'flesh' && run.corruption >= 2) toast(run.corruption >= 3 ? '…어딘가에서 요괴들이 무릎 꿇는 소리가 들린다' : '살점이 맥박 친다. 네 것이 아닌 맥박이', 3400);
  }
  updateBlind();
  await refreshTableAfterChange();
  hud?.update();
  if (run.fight && run.fight.hp <= 0) interruptTurn?.();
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

let swapMode = false;
function playerTurn(): Promise<void> {
  const m = run.match!;
  setPrompt('낼 패를 고르세요');
  myTurn = true;
  swapMode = false;
  hud?.update();
  return new Promise((resolve) => {
    const finish = () => { myTurn = false; interruptTurn = null; table.clickable.clear(); table.highlighted.clear(); table.onClick = null; resolve(); };
    interruptTurn = finish;
    table.clickable = new Set(m.hands[0]);
    table.onHover = (id) => {
      table.highlighted.clear();
      if (id === null) return;
      sfx.hover();
      for (const f of m.sameMonth(id)) if (!run.hiddenField.includes(f)) table.highlighted.add(f);
    };
    table.onClick = async (id) => {
      if (swapMode) {
        swapMode = false;
        const got = run.ghostSwap(id);
        if (got !== null) { sfx.steal(); toast(`도깨비 손: ${card(id).name}을(를) 뒷패에 숨기고 ${card(got).name}을(를) 쥐었다`, 2400); }
        await refreshTableAfterChange();
        table.clickable = new Set(m.hands[0]);
        setPrompt('낼 패를 고르세요');
        hud?.update();
        return;
      }
      table.clickable.clear();
      table.highlighted.clear();
      table.onClick = null;
      myTurn = false;
      // 손 떨림: 엉뚱한 패를 낸다
      const shaky = run.has('tremor') ? 0.25 : run.debuff('rightArm') ? 0.12 : 0;
      if (shaky && m.hands[0].length > 1 && run.rng.next() < shaky) {
        const others = m.hands[0].filter((x) => x !== id);
        id = run.rng.pick(others);
        stage.shakeCam(0.15);
        toast(`손이 떨려 ${card(id).name}을(를) 떨어뜨렸다!`, 2200);
        await sleep(500);
      }
      let choice: number | undefined;
      const two = m.needsChoice(id);
      if (two) {
        const p = await chooseImage('어느 패를 먹을까?', `${card(id).name}과(와) 같은 월이 둘`, two.map((x) => ({ src: cardImage(x, run.enh[x] ?? null), value: x, label: card(x).name })));
        choice = p!;
      }
      let shake = false;
      if (m.canShake(0, id) && !run.debuff('leftArm')) shake = await choose('흔들기?', '같은 월 3장을 쥐고 있다. 흔들면 이겼을 때 배수 ×2 (요괴가 알게 된다)', [{ label: '흔든다', value: true, cls: 'red' }, { label: '그냥 낸다', value: false }]);
      m.play(0, id, choice, shake);
      finish();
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
    if (out.dodged) { await pop('패배', '저승 걸음 — 절뚝이며 피했다', true, 2000); return; }
    stage.shakeCam(0.3);
    const sp = h('div', { class: 'splat' });
    ui().append(sp);
    setTimeout(() => sp.remove(), 1800);
    await pop('패배', `${out.reasons.join(' · ')} — 체력 -${out.lost}`, true, 2200);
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
    h('span', null, '체력 ', h('b', null, `${run.hp}/${run.maxHp}`)),
    h('span', { class: 'coin' }, String(run.coins)),
    h('span', null, `부적 ${run.talismans.length}/${run.maxTalismans}`),
    h('span', null, '주식 가치 ', h('b', { class: 'coin' }, String(run.portfolioValue()))),
  );
}

function marketplace() {
  saveRun(run, 'market');
  clear();
  table.group.visible = false;
  stage.setYokai(null);
  updateBlind();
  const y = run.yokai;
  const lim = run.boothLimit;
  const left = h('p', { class: 'sub', style: 'color:#d88' }, lim < 3 ? `다리가 성치 않다. 들를 수 있는 곳 ${Math.max(0, lim - run.visited.size)}/${lim}` : '');
  const go = (key: string, fn: () => void) => () => {
    if (!run.visited.has(key) && run.visited.size >= lim) { toast('다리가 말을 듣지 않는다. 더는 돌아다닐 수 없다', 2200); return; }
    run.visited.add(key);
    fn();
  };
  const beltBox = h('div', { class: 'hub-belt' });
  const refreshBelt = () => { beltBox.replaceChildren(h('small', { class: 'muted' }, `도구 ${run.tools.length}/${MAX_TOOLS} · 눌러서 쓰기`), belt(() => { refreshBelt(); }), statusLine()); };
  const statusLine = () => h('div', { class: 'muted', style: 'font-size:13px' }, `체력 ${run.hp}/${run.maxHp}${run.effects.length ? ' · ' + run.effects.map((e) => `${EFFECTS[e.id].name} ${e.turns}`).join(', ') : ''}`);
  refreshBelt();
  layer(h('div', { class: 'market-hub panel' },
    h('h2', null, ACTS[run.act]),
    h('p', { class: 'sub' }, '요괴들의 밤 장터. 다음 판을 준비하자.'),
    statusBar(),
    left,
    h('div', { class: 'booths four' },
      booth('부', '부적 가게', '부적·도구·강화 재료를 산다', go('shop', () => shopScreen())),
      booth('뽑', '도깨비 뽑기', run.freeClaw ? '도깨비 발: 이번엔 한 판 공짜!' : `한 판에 엽전 ${run.clawCost}닢. 운이 좋으면 부적이!`, go('claw', () => clawScreen())),
      booth('시', '엽전 시장', '요괴 상회 주식을 사고판다', go('market', () => marketScreen())),
      booth('제', '제단', '몸을 바치고 힘을 얻는다', () => altarScreen(), 'altar'),
    ),
    beltBox,
    h('div', { class: 'next' },
      h('div', null, h('div', { class: 'muted', style: 'font-size:13px' }, `다음 상대 · ${['졸개', '큰 요괴', '우두머리'][y.tier]} · 판돈 ${run.ante}닢`), h('div', { class: 'who' }, y.name), h('div', { class: 'muted', style: 'font-size:13px' }, [y.title, ...y.abilities.filter((a) => a !== 'none').map((a) => ABILITY_TEXT[a])].join(' · '))),
      button('싸우러 간다', () => battle(), 'red'),
      button('저장하고 제목으로', () => { saveRun(run, 'market'); toast('저장했다', 1400); title(); }, 'ghost'),
    ),
  ));
}

function altarScreen() {
  clear();
  const list = h('div', { class: 'parts' });
  for (const p of PARTS) {
    const info = PART_INFO[p];
    const st = run.body[p];
    const ok = canSacrifice(run.body, p);
    const el = h('div', { class: `part-opt ${st}${ok ? '' : ' off'}` },
      h('b', null, `${info.name} · ${st === 'ok' ? '멀쩡함' : st === 'lost' ? '바쳤음' : '요괴의 살'}`),
      h('div', { class: 'ab' }, `${info.ability}: ${info.abilityDesc}`),
      h('div', { class: 'db' }, `불편: ${info.debuffDesc}`),
      ok ? button('바친다', async () => { await doSacrifice(p); altarScreen(); }, 'small red') : null);
    list.append(el);
  }
  layer(h('div', { class: 'altar panel' },
    h('h2', null, '피 묻은 제단'),
    h('p', { class: 'muted', style: 'margin:0' }, '“몸 한 조각에 힘 하나. 공평하지 않으냐?” 제단 위 촛불이 저 혼자 웃는다.'),
    statusBar(),
    h('div', { class: 'altar-body' }, h('div', { class: 'body-row big' }, ...bodyIcons())),
    list,
    h('p', { class: 'muted', style: 'font-size:13px' }, `바친 횟수 ${run.sacrificed} · 요괴 살점을 받은 횟수 ${run.corruption}${run.corruption ? ' · …냄새가 조금씩 바뀌고 있다' : ''}`),
    h('div', { class: 'row' }, button('장터로 돌아가기', () => marketplace())),
  ));
}

function booth(ic: string, name: string, desc: string, go: () => void, cls = '') {
  return h('div', { class: `booth ${cls}`, onclick: () => { sfx.click(); go(); } }, h('div', { class: 'ic' }, ic), h('h4', null, name), h('p', null, desc));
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
    if (run.coins < price || (id === 'candle' && run.hp >= run.maxHp)) b.setAttribute('disabled', '');
    goods.append(h('div', { class: 'good' }, h('img', { src: talismanImage(c.glyph, c.color, c.name) }), h('div', { class: 'rar common' }, '소모품'), h('h5', null, c.name), h('p', null, c.desc), h('div', { class: 'coin' }, String(price)), b));
  });
  s.tools.forEach((id, i) => {
    if (!id) { goods.append(h('div', { class: 'good sold' }, h('h5', null, '팔림'))); return; }
    const t = TOOLS[id];
    const price = run.toolPrice(id);
    const full = run.tools.length >= MAX_TOOLS;
    const b = button(full ? '자리 없음' : '산다', () => { if (run.buyTool(i)) { sfx.coin(2); shopScreen(); } }, 'small gold');
    if (run.coins < price || full) b.setAttribute('disabled', '');
    goods.append(h('div', { class: `good${t.kind === 'attack' ? ' rare-attack' : ''}` }, h('img', { src: talismanImage(t.glyph, t.color, t.name) }), h('div', { class: `rar ${t.kind === 'attack' || t.id === 'elixir' ? 'rare' : 'uncommon'}` }, t.kind === 'attack' ? '요괴를 치는 물건' : '도구'), h('h5', null, t.name), h('p', null, t.desc), h('div', { class: 'coin' }, String(price)), b));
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
  if (id === 'candle') { run.applyConsumable(id); toast(`촛불에 상처를 지졌다 (체력 ${run.hp}/${run.maxHp})`); return; }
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
        h('span', null, `체력 ${run.hp}/${run.maxHp}`)),
      h('div', { class: 'stocks' }, ...cards),
      h('div', { class: 'row', style: 'justify-content:flex-start' }, button('접속 종료', () => marketplace(), 'small')),
    ),
    h('div', { class: 'crt-fx' }, h('div', { class: 'roll' }), h('div', { class: 'blood-glass' })),
    h('div', { class: 'label' }, '저 승 전 기  ·  모델 요괴-1983'),
    h('div', { class: 'led' }),
  ));
}

// ─────────────────────────────── 도깨비 뽑기
let claw: ClawMachine | null = null;
async function clawScreen() {
  clear();
  claw ??= new (await import('./gfx/claw')).ClawMachine(stage);
  claw.enter(run.prizes, 1 + run.flags.grip + (run.ability('rightLeg') ? 0.3 : 0));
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
    playBtn.toggleAttribute('disabled', (run.coins < run.clawCost && !run.freeClaw) || claw!.busy);
    playBtn.textContent = run.freeClaw ? '공짜 한 판' : `엽전 넣기 (${run.clawCost})`;
    drop.toggleAttribute('disabled', !claw!.armed);
  };
  function startTry() {
    if (claw!.busy) return;
    if (run.freeClaw) { run.freeClaw = false; toast('도깨비 발: 공짜 한 판', 1400); }
    else if (run.coins < run.clawCost) return;
    else run.coins -= run.clawCost;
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
  endingFlow({ won: true, grade, fwScore: result.score, maxChain: result.maxChain });
}

interface EndOpts { won: boolean; executed?: boolean; grade?: string; fwScore?: number; maxChain?: number }
async function endingFlow(o: EndOpts) {
  clearSave();
  clear();
  hud?.root.remove();
  hud = null;
  sfx.ambient(false);
  let stay = false;
  // 문 앞의 선택: 사람으로 남아 길잡이가 될 수도 있다
  if (o.won && o.grade !== 'C' && run.corruption < 3 && run.itemDamage < run.diff.hunt) {
    stay = await choose('문 앞에서', '', [{ label: '문을 나선다', value: false, cls: 'gold' }, { label: '돌아선다', value: true }],
      h('p', { style: 'line-height:1.9' }, '문 너머로 새벽빛이 보인다.', h('br'), '등 뒤 장터 어귀에서 누군가 운다. 길 잃은 사람의 목소리다.', h('br'), '예전의 당신처럼.'));
  }
  const id = decideEnding({ won: o.won, executed: o.executed, grade: o.grade, stay, body: run.body, corruption: run.corruption, sacrificed: run.sacrificed, itemDamage: run.itemDamage, huntGoal: run.diff.hunt, wealth: run.wealth, diff: run.diff.id });
  markEnding(id);
  endingScene(id, { ...run.body }, o);
}

function endingScene(id: EndingId, body: Body, o: EndOpts | null) {
  clear();
  stage.setYokai(null);
  table.group.visible = false;
  document.getElementById('blind')?.classList.add('fade');
  const e = ENDINGS[id];
  // 블렌더로 렌더한 엔딩 그림. 못 불러오면 캔버스 그림으로
  const cv = h('img', { class: 'end-art', alt: '', src: `${import.meta.env.BASE_URL}endings/${id}.webp` }) as HTMLImageElement;
  cv.onerror = () => {
    const c = h('canvas', { width: String(EW), height: String(EH), class: 'end-art' }) as HTMLCanvasElement;
    drawEnding(c.getContext('2d')!, id, body);
    cv.replaceWith(c);
  };
  const text = h('div', { class: 'end-text' });
  const after = h('div', { class: 'end-after' });
  const wrap = h('div', { class: `ending ${e.good}` }, cv, h('div', { class: 'end-head' }, h('small', null, `엔딩 ${e.no} / ${Object.keys(ENDINGS).length}`), h('h2', null, e.title)), text, after);
  ui().append(wrap);
  e.good === 'good' ? sfx.win() : sfx.lose();
  e.lines.forEach((l, i) => text.append(h('p', { style: `animation-delay:${0.8 + i * 1.6}s` }, l)));
  setTimeout(() => {
    const st = run?.stats;
    const rows: [string, unknown][] = o && st ? [
      ['난이도', run.diff.name], ['쓰러뜨린 요괴', `${st.wins} / 9`], ['이긴 판 / 진 판', `${st.handsWon} / ${st.handsLost}`], ['한 번에 준 최대 피해', st.maxDamage],
      ['바친 몸', run.sacrificed], ['요괴 살점', run.corruption], ['도구로 준 피해', `${run.itemDamage} / ${run.diff.hunt}`], ['남은 엽전', run.coins],
      ...(o.won ? [['불꽃 점수', o.fwScore], ['최대 연쇄', o.maxChain]] as [string, unknown][] : []),
    ] : [];
    after.append(
      rows.length ? h('table', null, ...rows.map(([a, b]) => h('tr', null, h('td', null, a), h('td', null, String(b))))) : '',
      h('p', { class: 'muted' }, `본 엔딩 ${seenEndings().length} / ${Object.keys(ENDINGS).length}`),
      h('div', { class: 'row' }, button('다시 도전', () => chooseDiff(), 'red'), button('처음으로', () => title())),
    );
    after.classList.add('on');
  }, 900 + e.lines.length * 1600);
}


// ─────────────────────────────── 시작
applySkin();
document.fonts.add(new FontFace('Galmuri11', `url(${galmuri})`));
document.fonts.add(new FontFace('Galmuri11', `url(${galmuriBold})`, { weight: '700' }));
await Promise.all([
  document.fonts.load('400 40px "East Sea Dokdo"', '고스톱요괴장터'),
  document.fonts.load('400 30px "Dokdo"', '새로시작'),
  document.fonts.load('400 20px "Song Myung"', '요괴와 화투'),
  document.fonts.load('700 30px "Nanum Myeongjo"', '광홍단청'),
  document.fonts.load('400 13px "Galmuri11"', '엽전시장'),
]).catch(() => {});
document.getElementById('boot')!.style.opacity = '0';
setTimeout(() => document.getElementById('boot')?.remove(), 900);
clearTip();
title();

// 디버그·시험용 손잡이
(window as any).__game = { get run() { return run; }, refresh: () => { hud?.update(); updateBlind(); }, stage, table, battle, marketplace, finale, shopScreen, marketScreen, clawScreen, altarScreen, endingFlow, endingScene, execution, doSacrifice, newRun: (d?: DiffId) => { if (d) lastDiff = d; newRun(); } };
