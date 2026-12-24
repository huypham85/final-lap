// Every circuit in the calendar: its outline, how it is walled, where the pits are and what the signs say.
// Distances are metres after the start line.
import { SINGAPORE, VEGAS, YAS } from './outlines.js';
const PIT = { r0: -300, a: -225, b: 135, r1: 230, lim0: -212, lim1: 118, wall: 10.6, lane: 13.4, box: 19.2, face: 24, mid: -40, bay: 13.2, speed: 80 / 3.6 };
// The picker shows them in this order, Vietnam first.
export const CIRCUITS = [
  { id: 'hanoi', name: 'Hanoi Circuit', place: 'Hanoi, Vietnam', country: 'Vietnam', flag: 'vn', length: 5607, turns: 23, sign: 'HANOI CIRCUIT', board: 'HANOI CIRCUIT', fans: ['VIỆT NAM', 'HÀ NỘI', 'XIN CHÀO', 'MỸ ĐÌNH'], kerb: [[.30, .014, .012], [.40, .40, .39]], land: 'grass', pit: PIT,
    puddles: [[140, 60, -4, 3], [700, 60, 4, 3], [1080, 50, -4, 3], [1690, 70, 4, 3.2], [2260, 60, -3.8, 3], [2790, 70, 4, 3], [3280, 55, -4, 3], [3900, 50, 3.6, 3.2], [4390, 60, -3.6, 3], [4900, 55, 3.6, 3.2]],
    stands: [[-300, 270, -1], [10, 230, -1], [395, 130, 1], [1690, 90, -1], [3290, 170, -1], [3590, 170, -1], [5050, 60, -1]],
    turn: [300, 400, 580, 684, 740, 1650, 1700, 1760, 1812, 2784, 3490, 3530, 4053, 4113, 4169, 4271, 4340, 4405, 4580, 4740, 4907, 5081, 5245] },
  { id: 'singapore', name: 'Marina Bay', place: 'Singapore', country: 'Singapore', flag: 'sg', length: 4928, turns: 19, sign: 'MARINA BAY STREET CIRCUIT', board: 'MARINA BAY', fans: ['SINGAPORE', 'MAJULAH', 'HELLO LAH', 'MARINA BAY'], ...SINGAPORE, street: 1, gap: [9.2, 12.5], kerb: [[.30, .014, .012], [.40, .40, .39]], land: 'city',
    pit: { ...PIT, r0: -290, a: -215, b: 140, r1: 232, lim0: -202, lim1: 123, mid: -36 }, turn: [298, 336, 446, 584, 844, 1300, 1672, 1882, 2078, 2506, 2660, 2704, 2924, 3494, 3728, 4216, 4274, 4574, 4670], stands: [[-200, 180, -1], [10, 160, -1], [330, 60, -1]] },
  { id: 'vegas', name: 'Las Vegas Strip Circuit', place: 'Las Vegas, USA', country: 'United States', flag: 'us', length: 6201, turns: 17, sign: 'LAS VEGAS STRIP CIRCUIT', board: 'VEGAS STRIP', fans: ['LAS VEGAS', 'ALL IN', 'HOWDY', 'THE STRIP'], ...VEGAS, street: 1, gap: [9.6, 14], kerb: [[.30, .014, .012], [.40, .40, .39]], land: 'sand',
    pit: { ...PIT, r0: -330, a: -255, b: 64, r1: 128, lim0: -242, lim1: 54, mid: -92 }, turn: [134, 180, 360, 420, 1432, 1702, 1786, 1902, 1944, 2098, 2584, 2924, 3090, 5033, 5063, 5113, 5963], stands: [[-220, 200, -1], [0, 80, -1], [2140, 120, 1], [2960, 90, -1]] },
  { id: 'yas', name: 'Yas Marina Circuit', place: 'Abu Dhabi, UAE', country: 'United Arab Emirates', flag: 'ae', length: 5281, turns: 16, sign: 'YAS MARINA CIRCUIT', board: 'YAS MARINA', hotel: 4700, fans: ['ABU DHABI', 'YAS YAS YAS', 'MARHABA', 'TWILIGHT'], ...YAS, street: 1, gap: [12, 21], kerb: [[.012, .07, .30], [.40, .40, .39]], paint: [.018, .10, .19], land: 'sand', pit: PIT, turn: [258, 504, 570, 722, 1342, 2528, 2588, 2673, 3511, 4105, 4241, 4353, 4471, 4767, 4991, 5080],
    stands: [[-240, 210, -1], [10, 200, -1], [330, 90, -1]] },
];
export const circuit = id => CIRCUITS.find(c => c.id === id) || CIRCUITS[0];
