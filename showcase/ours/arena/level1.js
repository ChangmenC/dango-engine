import { make } from './rules.js';
export const { start, tick } = make({ waves: [4, 4], save: 'best1', spots: [[-1.4, 0.1, -23], [1.4, 0.1, -23.4], [-2.6, 0.1, -26], [2.6, 0.1, -26.4]],
  look: [{ figure: 'ronin', color: '#39465e', speed: 2.9, size: 1 }, { figure: 'ronin', color: '#5e3a34', speed: 3.3, size: 0.97 }] });
