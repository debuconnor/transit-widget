import cases from './fixtures/alight-trips.json';
import {
  AlightEvent,
  alertText,
  dueEvents,
  initialState,
  speechText,
  update,
} from '../src/alight/tracker';
import { TripPlan } from '../src/types';

type Case = {
  name: string;
  plan: TripPlan;
  fixes: [number, number, number][];
  expected: { events: ({ fix: number } & AlightEvent)[]; passed: number[] };
};

describe.each(cases as unknown as Case[])('$name', c => {
  it('fires the expected alerts at the expected fixes', () => {
    const state = initialState();
    const events: ({ fix: number } & AlightEvent)[] = [];
    const passed: number[] = [];
    dueEvents(c.plan, state).forEach(e => events.push({ fix: -1, ...e }));
    c.fixes.forEach(([lat, lng, acc], i) => {
      update(c.plan, state, lat, lng, acc).forEach(e =>
        events.push({ fix: i, ...e }),
      );
      passed.push(state.passed);
    });
    expect(events).toEqual(c.expected.events);
    expect(passed).toEqual(c.expected.passed);
  });
});

it('never moves backwards or skips more than the lookahead', () => {
  for (const c of cases as unknown as Case[]) {
    for (let i = 1; i < c.expected.passed.length; i++) {
      const step = c.expected.passed[i] - c.expected.passed[i - 1];
      expect(step).toBeGreaterThanOrEqual(0);
      expect(step).toBeLessThanOrEqual(3);
    }
  }
});

it('words the alert by stops left', () => {
  const plan = (cases as unknown as Case[])[0].plan;
  expect(alertText(plan, 2)).toBe('2정거장 남았어요. 정류장7에서 내리세요.');
  expect(alertText(plan, 1)).toBe('다음 정류장 정류장7에서 내리세요.');
  expect(speechText(plan, 2)).toBe(
    '정류장7 정류장까지 두 정거장 남았습니다. 내릴 준비하세요.',
  );
});
