import { beforeEach, describe, expect, it } from 'vitest';
import { finaleLength, Game, GRACE_MS, HOST, INTRO_MS, LOST_MS, MAX_PLAYERS, REVEAL_MS, type Deps } from '../../src/game/state';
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
  game.addPlayer('a', 'Anna', false);
  game.addPlayer('b', 'Bo', false);
});
const s = () => game.state;
const all = (v = 5, now = 10) => { for (const p of [...s().players]) game.lock(p.id, s().serial, v, now); };

describe('lobby', () => {
  it('kräver minst två spelare', () => {
    expect(Game.create('X', 'Solo', true, 0, deps()).start(0)).toBe(false);
  });
  it('skiljer på dubbletter av namn', () => {
    expect(game.addPlayer('c', ' anna ', false).name).toBe('anna 2');
    expect(game.addPlayer('d', 'Anna', false).name).toBe('Anna 3');
  });
  it('hittar en tappad spelare med samma namn', () => {
    expect(game.findLost('anna')).toBeUndefined();
    game.setConnected('a', false, 5);
    expect(game.findLost(' ANNA')?.id).toBe('a');
  });
  it('begränsar antalet spelare', () => {
    for (let i = 3; i < MAX_PLAYERS; i++) game.addPlayer(`z${i}`, 'Z', false);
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
    expect(s().guesses[0]).toEqual({ host: 1, a: 77, b: null });
  });
  it('låst gissning går inte att ändra', () => {
    game.lock('a', 1, 2, 10); game.lock('a', 1, 9, 11); game.draft('a', 1, 8);
    expect(s().guesses[0].a).toBe(2);
  });
  it('ignorerar gissningar till en utbytt fråga', () => {
    game.lock('a', 1, 2, 10);
    game.swapQuestion(20);
    expect(s().questionIds).toEqual(['x4', 'x2', 'x3']);
    expect(used).toEqual(['x1', 'x4']);
    expect(game.lock('a', 1, 3, 21)).toBe(false);
    expect(s().guesses[0]).toEqual({});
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

describe('spelare utan mobil', () => {
  it('stänger av tidsgränsen', () => {
    game.addPlayer('l', 'Lokal', true);
    game.start(0);
    expect(s().deadline).toBeNull();
    game.tick(1e9);
    expect(s().phase).toBe('question');
  });
});

describe('hela spelet', () => {
  it('når en entydig lista automatiskt', () => {
    game.start(0);
    let now = 0;
    for (let i = 0; i < 3; i++) {
      all(5, now);
      expect(s().phase).toBe('reveal');
      now += REVEAL_MS;
      game.tick(now);
    }
    expect(s().phase).toBe('finale');
    game.tick(now + finaleLength(3));
    expect(s().phase).toBe('list');
    expect(new Set(s().order.map((o) => o.id)).size).toBe(3);
    game.togglePicked('a');
    expect(s().picked).toEqual(['a']);
    game.togglePicked('a');
    expect(s().picked).toEqual([]);
  });
  it('håller finalen under 20 sekunder', () => {
    for (let n = 2; n <= MAX_PLAYERS; n++) expect(finaleLength(n)).toBeLessThanOrEqual(20000);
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
