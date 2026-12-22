import { beforeEach, describe, expect, it } from 'vitest';
import { Game, GRACE_MS, HOST, INTRO_MS, LOST_MS, MAX_PLAYERS, REVEAL_MS, type Deps } from '../../src/game/state';
import { viewFor } from '../../src/game/view';

const SECRET = 987654;
let used: string[];
let game: Game;
const deps = (): Deps => ({
  random: () => 0.5,
  question: (id) => ({ id, text: `Låtsasfråga ${id}`, unit: 'st', answer: SECRET }),
  draw: (_p, n, ex) => ['x1', 'x2', 'x3', 'x4', 'x5'].filter((i) => !ex.includes(i)).slice(0, n),
  onUsed: (id) => used.push(id),
});

beforeEach(() => {
  used = [];
  game = Game.create('BCDF', 'Leda', true, 0, deps());
  game.addPlayer('a', 'Anna');
  game.addPlayer('b', 'Bo');
});
const s = () => game.state;
const all = (v = 5, now = 10) => { for (const p of [...s().players]) game.lock(p.id, s().serial, v, now); };

describe('lobby', () => {
  it('kräver minst två spelare', () => {
    expect(Game.create('X', 'Solo', true, 0, deps()).start(0)).toBe(false);
  });
  it('skiljer på dubbletter av namn', () => {
    expect(game.addPlayer('c', ' anna ').name).toBe('anna 2');
    expect(game.addPlayer('d', 'Anna').name).toBe('Anna 3');
  });
  it('hittar en tappad spelare med samma namn', () => {
    expect(game.findLost('anna')).toBeUndefined();
    game.setConnected('a', false, 5);
    expect(game.findLost(' ANNA')?.id).toBe('a');
  });
  it('begränsar antalet spelare', () => {
    for (let i = 3; i < MAX_PLAYERS; i++) game.addPlayer(`z${i}`, 'Z');
    expect(game.canJoin()).toBe('full');
  });
});

describe('fråga', () => {
  beforeEach(() => { game.start(0); });
  it('går vidare direkt när alla svarat', () => {
    game.lock(HOST, 1, 1, 10); game.lock('a', 1, 2, 10);
    expect(s().phase).toBe('question');
    game.lock('b', 1, 3, 10);
    expect(s().phase).toBe('reveal');
  });
  it('tar det man hunnit skriva när tiden är ute', () => {
    game.lock(HOST, 1, 1, 10);
    game.draft('a', 1, 77);
    const end = 30000 + INTRO_MS + GRACE_MS;
    game.tick(end - 1);
    expect(s().phase).toBe('question');
    game.tick(end);
    expect(s().phase).toBe('reveal');
    expect(s().guesses).toEqual({ host: 1, a: 77, b: null });
  });
  it('låst gissning går inte att ändra', () => {
    game.lock('a', 1, 2, 10); game.lock('a', 1, 9, 11); game.draft('a', 1, 8);
    expect(s().guesses.a).toBe(2);
  });
  it('ignorerar gissningar till en utbytt fråga', () => {
    game.lock('a', 1, 2, 10);
    game.swapQuestion(20);
    expect(s().questionIds).toEqual(['x1', 'x2']);
    expect(used).toEqual(['x1', 'x2']);
    expect(game.lock('a', 1, 3, 21)).toBe(false);
    expect(s().guesses).toEqual({});
  });
  it('väntar en stund på den som tappat anslutningen, men inte för evigt', () => {
    game.setConnected('b', false, 100);
    game.lock(HOST, 1, 1, 100); game.lock('a', 1, 2, 100);
    game.tick(100 + LOST_MS - 1);
    expect(s().phase).toBe('question');
    game.tick(100 + LOST_MS);
    expect(s().phase).toBe('reveal');
  });
  it('ger tid efter omladdning', () => {
    game.resume(60000);
    game.tick(60000 + 5000);
    expect(s().phase).toBe('question');
  });
  it('går vidare om den sista man väntar på tas bort', () => {
    game.lock(HOST, 1, 1, 10); game.lock('a', 1, 2, 10);
    game.removePlayer('b', 11);
    expect(s().phase).toBe('reveal');
  });
});

describe('utan tidsgräns', () => {
  it('väntar tills alla har svarat', () => {
    s().settings.seconds = null;
    game.start(0);
    expect(s().deadline).toBeNull();
    game.tick(1e9);
    expect(s().phase).toBe('question');
    all();
    expect(s().phase).toBe('reveal');
  });
});

describe('snabbast vid lika', () => {
  it('räknar mobilens egen tid, inte när svaret kom fram', () => {
    game.start(0);
    game.lock('b', 1, 7, 5000);
    game.lock('a', 1, 7, 6000, 4000);
    game.lock(HOST, 1, 7, 9000);
    expect(s().winner).toEqual({ id: 'a', tie: 'speed' });
  });
  it('orimliga tider kapas', () => {
    game.start(0);
    game.lock('a', 1, 7, 6000, 99999);
    game.lock('b', 1, 7, 7000, NaN);
    expect(s().times).toEqual({ a: 6000, b: 7000 });
  });
});

describe('utslagning', () => {
  const win = (id: string, now = 10) => {
    for (const p of game.active) game.lock(p.id, s().serial, p.id === id ? SECRET : 1, now);
    game.next(now);
  };
  it('vinnaren väljer klapp, är ute och kan inte gissa igen', () => {
    game.start(0);
    win('a');
    expect(s().phase).toBe('pick');
    expect(s().deadline).toBeNull();
    expect(s().order).toEqual([{ id: 'a' }]);
    game.next(20);
    expect(s().phase).toBe('question');
    expect(game.lock('a', s().serial, 5, 21)).toBe(false);
    game.lock(HOST, s().serial, 5, 21); game.lock('b', s().serial, 6, 21);
    expect(s().phase).toBe('reveal');
    expect(Object.keys(s().guesses).sort()).toEqual(['b', HOST]);
  });
  it('kör tills alla har fått en klapp, den sista utan fråga', () => {
    game.start(0);
    win('b'); game.next(20);
    win(HOST); game.next(30);
    expect(s().phase).toBe('pick');
    expect(s().order.map((o) => o.id)).toEqual(['b', HOST, 'a']);
    expect(used).toHaveLength(2);
    game.next(40);
    expect(s().phase).toBe('done');
  });
  it('visar en omgång per spelare', () => {
    const at = () => { const v = viewFor(game, HOST, 0); return `${v.phase} ${v.round}/${v.total}`; };
    game.start(0);
    expect(at()).toBe('question 1/3');
    win('a'); expect(at()).toBe('pick 1/3');
    game.next(1); expect(at()).toBe('question 2/3');
    win('b'); game.next(2); expect(at()).toBe('pick 3/3');
    game.next(3); expect(at()).toBe('done 3/3');
  });
  it('går vidare till klappen av sig självt efter avslöjandet', () => {
    game.start(0); all();
    game.tick(10 + REVEAL_MS);
    expect(s().phase).toBe('pick');
    game.tick(1e9);
    expect(s().phase).toBe('pick');
  });
  it('ger en ny fråga om ingen svarat', () => {
    game.start(0);
    game.closeQuestion(10);
    expect(s().winner).toBeNull();
    game.next(20);
    expect(s().phase).toBe('question');
    expect(s().order).toEqual([]);
    expect(s().questionIds).toEqual(['x1', 'x2']);
  });
  it('återanvänder hellre en fråga än fastnar när de tar slut', () => {
    game.start(0);
    for (let i = 0; i < 8; i++) { game.closeQuestion(1); game.next(2); expect(s().phase).toBe('question'); }
  });
  it('den som kommer sent är med i kampen om resten', () => {
    game.start(0); win('a');
    game.addPlayer('sen', 'Sen');
    game.next(20);
    expect(game.active.map((p) => p.id)).toEqual([HOST, 'b', 'sen']);
  });
  it('nytt spel börjar om med alla', () => {
    game.start(0); win('a'); game.reset(50);
    expect(game.active).toHaveLength(3);
    expect(game.start(60)).toBe(true);
  });
});

describe('inga spoilers', () => {
  it('ingen vy, inte heller spelledarens, innehåller svar eller andras gissningar före avslöjandet', () => {
    game.start(0);
    game.lock('a', 1, 424242, 10);
    game.draft('b', 1, 535353);
    for (const id of [HOST, 'a', 'b']) {
      const json = JSON.stringify(viewFor(game, id, 20));
      expect(json).not.toContain(String(SECRET));
      if (id !== 'a') expect(json).not.toContain('424242');
      if (id !== 'b') expect(json).not.toContain('535353');
      expect(viewFor(game, id, 20).reveal).toBeUndefined();
    }
  });
  it('det sparade speltillståndet innehåller varken frågetext eller svar', () => {
    game.start(0); all();
    expect(JSON.stringify(s())).not.toContain(String(SECRET));
    expect(JSON.stringify(s())).not.toContain('Låtsasfråga');
  });
});
