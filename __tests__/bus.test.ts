import { directionOf, parseArrivalMessage } from '../src/api/bus';

describe('parseArrivalMessage', () => {
  it.each([
    ['3분12초후[2번째 전]', 3],
    ['12분후[5번째 전]', 12],
    ['45초후[1번째 전]', 0],
    ['곧 도착', 0],
    ['운행종료', null],
    ['출발대기', null],
    ['', null],
  ])('%s -> %s', (msg, expected) => {
    expect(parseArrivalMessage(msg)).toBe(expected);
  });
});

describe('directionOf', () => {
  const a = (nextStop: string) => ({ nextStop } as never);
  it('picks the next stop most routes go to', () => {
    expect(
      directionOf([
        a('신논현역6번출구'),
        a('신논현역1번출구'),
        a('신논현역6번출구'),
      ]),
    ).toBe('신논현역6번출구');
  });
  it('is null without arrivals', () => {
    expect(directionOf([])).toBeNull();
  });
});
