import { DecimalToNumberTransformer } from './decimal-to-number.transformer';

describe('DecimalToNumberTransformer', () => {
  it('converts PostgreSQL numeric strings to JS numbers including zero', () => {
    expect(DecimalToNumberTransformer.from('0.5000')).toBe(0.5);
    expect(DecimalToNumberTransformer.from('0.0000')).toBe(0);
    expect(DecimalToNumberTransformer.from('1.0000')).toBe(1);
    expect(DecimalToNumberTransformer.from('12.35')).toBe(12.35);
    expect(DecimalToNumberTransformer.from(0.725)).toBe(0.725);
  });

  it('preserves null and converts undefined to null on both directions', () => {
    expect(DecimalToNumberTransformer.from(null)).toBeNull();
    expect(DecimalToNumberTransformer.from(undefined)).toBeNull();
    expect(DecimalToNumberTransformer.to(null)).toBeNull();
    expect(DecimalToNumberTransformer.to(undefined)).toBeNull();
  });

  it('preserves numeric values including zero on write direction', () => {
    expect(DecimalToNumberTransformer.to(0)).toBe(0);
    expect(DecimalToNumberTransformer.to(0.8525)).toBe(0.8525);
  });
});
