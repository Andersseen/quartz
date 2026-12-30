import { defaultComboboxFilter } from './combobox.types';

const find = (query: string, labels: string[]) =>
  labels.filter((label) => defaultComboboxFilter(label, query, label));

describe('defaultComboboxFilter', () => {
  const cities = ['Málaga', 'Malmö', 'A Coruña', 'Madrid'];

  it('ignores accents in the label and in the query', () => {
    expect(find('mala', cities)).toEqual(['Málaga']);
    expect(find('MÁL', cities)).toEqual(['Málaga', 'Malmö']);
    expect(find('coruna', cities)).toEqual(['A Coruña']);
  });

  it('matches composed and decomposed text alike', () => {
    expect(find('málaga'.normalize('NFD'), cities)).toEqual(['Málaga']);
    expect(find('málaga', ['Málaga'.normalize('NFD')])).toHaveLength(1);
  });

  it('keeps syllables whole in other scripts', () => {
    expect(find('가', ['가방', '각도'])).toEqual(['가방']);
  });

  it('shows everything for an empty query', () => {
    expect(find('  ', cities)).toEqual(cities);
  });
});
