// The lists on the pages Keyboard and Controller. What the keys do is in main.js and input.js; test/keys.test.js checks that both say the same.
export const KEYS = [
  ['Driving', [['Drive forward', 'W', '↑'], ['Drive back', 'S', '↓'], ['Strafe left', 'A'], ['Strafe right', 'D'], ['Turn left', 'J', '←'], ['Turn right', 'L', '→'], ['Slow mode on or off', 'B'], ['Tank gear, high or low', 'Z']]],
  ['Scoring', [['Pick up from the floor', 'Shift', 'R Shift', 'F', 'hold'], ['Score cargo or place a panel', 'K', 'Space'], ['Auto align, left hatch', 'Q', 'hold'], ['Auto align, right hatch', 'E', 'hold']]],
  ['Arm', [['Rocket low', 'U', '1'], ['Rocket middle', 'I', '2'], ['Rocket high', 'O', '3'], ['Cargo ship', 'P', '4'], ['Hatch panel from the station', 'T'], ['Cargo from the station', 'G'], ['Stow arm', 'X']]],
  ['Game', [['Flip camera', 'V'], ['Full screen', 'Y'], ['Menu', 'Esc'], ['Restart match', 'R']]],
];
export const PADS = [
  ['Driving', [['Drive', 'Left stick'], ['Turn', 'Right stick'], ['Slow mode on or off', 'Press left stick'], ['Tank gear, high or low', 'D-pad down']]],
  ['Scoring', [['Pick up from the floor', 'LT', 'hold'], ['Score cargo or place a panel', 'RT'], ['Auto align, left hatch', 'LB', 'hold'], ['Auto align, right hatch', 'RB', 'hold']]],
  ['Arm', [['Rocket low', 'A'], ['Rocket middle', 'B'], ['Rocket high', 'Y'], ['Cargo ship', 'X'], ['Hatch panel from the station', 'D-pad right'], ['Cargo from the station', 'D-pad right, twice'], ['Stow arm', 'D-pad left']]],
  ['Game', [['Flip camera', 'D-pad up'], ['Menu', 'Back'], ['Restart match', 'Start']]],
];
export const sheet = list => list.map(([title, rows]) => `<h2>${title}</h2><div class="card rows">${rows.map(([name, ...caps]) => `<div class="row"><span>${name}</span><span class="caps">${caps.map(c => c === 'hold' ? '<i>hold</i>' : `<kbd>${c}</kbd>`).join('')}</span></div>`).join('')}</div>`).join('');
