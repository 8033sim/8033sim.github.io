// The lists on the pages Keyboard and Controller, in the same order as in FRS. What the keys do is in main.js and input.js; test/keys.test.js checks that both say the same.
const STOW = 'Press the same height again to put the arm down.', DOWN = 'The robot lines up by itself. Let go to stop. Steer after that to go back down.';
export const KEYS = [
  ['Driving', [['Drive forward', 'W', '↑'], ['Drive back', 'S', '↓'], ['Strafe left', 'A'], ['Strafe right', 'D'], ['Turn left', 'J', '←'], ['Turn right', 'L', '→'], ['Slow mode on or off', 'B'], ['Tank gear, high or low', 'G']]],
  ['Scoring', [['Intake', 'Shift', 'R Shift', 'F', 'hold'], ['Score', 'K', 'Space']]],
  ['Rocket and ship', [['Rocket low', 'U', '1'], ['Rocket middle', 'I', '2'], ['Rocket high', 'O', '3'], ['Cargo ship', 'P', '4'], ['Align to the left hatch', 'Q', 'hold'], ['Align to the right hatch', 'E', 'hold'], ['Cargo / hatch panels', 'Z'], ['Intake mode, floor or station', 'X']], STOW],
  ['Climb', [['Climb, near your HAB platform', 'C', 'hold']], DOWN],
  ['Camera', [['Flip camera', 'V']]],
  ['Game', [['Pause', 'Esc'], ['Restart match', 'R'], ['Show stats', '.'], ['Full screen', 'Y']]],
];
export const PADS = [
  ['Driving', [['Drive', 'Left stick'], ['Turn', 'Right stick'], ['Slow mode on or off', 'Press left stick'], ['Tank gear, high or low', 'D-pad up']]],
  ['Scoring', [['Intake', 'LT', 'hold'], ['Score', 'RT']]],
  ['Rocket and ship', [['Rocket low', 'A'], ['Rocket middle', 'B'], ['Rocket high', 'Y'], ['Cargo ship', 'X'], ['Align to the left hatch', 'LB', 'hold'], ['Align to the right hatch', 'RB', 'hold'], ['Cargo / hatch panels', 'D-pad down'], ['Intake mode, floor or station', 'D-pad right'], ['Stow arm', 'D-pad left']], STOW],
  ['Climb', [['Climb, near your HAB platform', 'D-pad left', 'hold']], DOWN],
  ['Camera', [['Flip camera', 'Press right stick']]],
  ['Game', [['Pause', 'Back'], ['Restart match', 'Start']]],
  ['Menus', [['Move', 'Left stick', 'D-pad'], ['Select', 'A'], ['Back', 'B'], ['Next tab, or teams / archetypes', 'LB', 'RB'], ['Scroll', 'Right stick']]],
];
export const sheet = list => list.map(([title, rows, note]) => `<h2>${title}</h2><div class="card rows">${rows.map(([name, ...caps]) => `<div class="row"><span>${name}</span><span class="caps">${caps.map(c => c === 'hold' ? '<i>hold</i>' : `<kbd>${c}</kbd>`).join('')}</span></div>`).join('')}</div>${note ? `<p class="note">${note}</p>` : ''}`).join('');
