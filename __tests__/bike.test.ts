import { parseBikeList } from '../src/api/bike';

describe('parseBikeList', () => {
  it('maps rows to stations with numeric counts', () => {
    expect(
      parseBikeList({
        rentBikeStatus: {
          RESULT: { CODE: 'INFO-000', MESSAGE: '정상 처리되었습니다.' },
          row: [
            {
              stationId: 'ST-4',
              stationName: '102. 망원역 1번출구 앞',
              parkingBikeTotCnt: '7',
            },
          ],
        },
      }),
    ).toEqual([
      { stationId: 'ST-4', name: '102. 망원역 1번출구 앞', bikes: 7 },
    ]);
  });

  it('throws the API message on errors', () => {
    expect(() =>
      parseBikeList({
        RESULT: { CODE: 'INFO-100', MESSAGE: '인증키가 유효하지 않습니다.' },
      }),
    ).toThrow('인증키가 유효하지 않습니다.');
  });

  it('reads a flat top-level error', () => {
    expect(() =>
      parseBikeList({
        CODE: 'INFO-200',
        MESSAGE: '해당하는 데이터가 없습니다.',
      }),
    ).toThrow('해당하는 데이터가 없습니다.');
  });
});
