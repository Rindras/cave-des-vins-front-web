import { fromServer, toServer } from './wire-format';

describe('wire format', () => {
  it('unwraps answers, and reads identifiers and local date-times', () => {
    const body = {
      success: true,
      timestamp: '2026-03-01T01:00:00',
      data: {
        id: 7,
        userId: 3,
        quantity: 4,
        openedBy: 2,
        at: '2026-03-01T01:30:00.123456',
        day: '2026-03-01',
      },
    };
    expect(fromServer(body, '+03:00')).toEqual({
      id: '7',
      userId: '3',
      quantity: 4,
      openedBy: '2',
      at: '2026-02-28T22:30:00.123Z',
      day: '2026-03-01',
    });
  });

  it('reads nested lists and an answer without data', () => {
    expect(fromServer([{ id: 1, items: [{ productId: 2 }] }], '+00:00')).toEqual([
      { id: '1', items: [{ productId: '2' }] },
    ]);
    expect(fromServer({ success: true, timestamp: 'x' }, '+00:00')).toBeNull();
  });

  it('writes instants in the time of the server', () => {
    expect(toServer({ saleDate: '2026-02-28T22:30:00.000Z', day: '2026-03-01' }, '+03:00')).toEqual({
      saleDate: '2026-03-01T01:30:00.000',
      day: '2026-03-01',
    });
    expect(() => toServer('2026-02-28T22:30:00.000Z', 'Z')).toThrow(RangeError);
  });
});
