import { make } from './rules.js';
export const { start, tick } = make({ waves: [4, 4, 4], save: 'best2', spots: [[-9, 0.1, -23.4], [9, 0.1, -23.4], [-8, 0.1, -26.4], [8, 0.1, -26.4]],
  look: [{ figure: 'oni', color: '#6a2430', speed: 2.8, size: 1.08 }, { figure: 'ronin', color: '#2f4a4a', speed: 3.4, size: 1 }] });
