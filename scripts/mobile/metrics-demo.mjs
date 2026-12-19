// Synthetic, offline examples. These are not browser logs or telemetry.
export const HOUR = 3_600_000;

export function demoSamples() {
  const samples = [];
  function add(version, visitor, actions, { dayTwo = false, hours = 48,
    difficulty = 'AVERAGE', channel = 'demo-main' } = {}) {
    const group = { version, visitor, channel, difficulty, source: 'demo' };
    const events = [{ kind: 'enter', at: 0 }, { kind: 'read', at: 100 }];
    for (const [i, action] of actions.entries()) {
      const at = 200 + i * 100;
      if (action === 'DEFEAT' || action === 'VICTORY') {
        events.push({ kind: 'settle', at, run: visitor + '-1', outcome: action });
      } else if (action === 'restart') {
        events.push({ kind: 'start', at, run: visitor + '-2' });
      } else {
        // recruit denotes a confirmed PC entry. exit is an explicit action.
        events.push({ kind: action, at, run: visitor + '-1' });
      }
    }
    samples.push({ ...group, session: 'initial', started: 0, elapsed: hours * HOUR, events });
    if (dayTwo) samples.push({
      ...group, session: 'return', started: 25 * HOUR, elapsed: 200,
      events: [{ kind: 'enter', at: 0 }, { kind: 'read', at: 100 }],
    });
  }

  const battle = ['start', 'command', 'complete'];
  add('demo-base', 'a', [...battle, 'DEFEAT', 'recruit', 'restart'], { dayTwo: true });
  add('demo-base', 'b', [...battle, 'DEFEAT', 'exit']);
  add('demo-base', 'c', ['start', 'command']);
  add('demo-base', 'd', []);

  add('demo-next', 'e', [...battle, 'VICTORY', 'restart'], { dayTwo: true });
  add('demo-next', 'f', [...battle, 'DEFEAT', 'recruit', 'restart'], { dayTwo: true });
  add('demo-next', 'g', [...battle, 'DEFEAT', 'exit']);
  add('demo-next', 'h', ['start', 'command']);

  // Missing denominators, truncated observation, and incomparable channels.
  add('demo-base', 'i', [], { difficulty: 'EASY' });
  add('demo-next', 'j', [...battle, 'DEFEAT'], { difficulty: 'EASY', hours: 12 });
  add('demo-base', 'k', battle, { difficulty: 'BRUTAL' });
  add('demo-next', 'l', battle, { difficulty: 'BRUTAL', channel: 'demo-alt' });
  return samples;
}
