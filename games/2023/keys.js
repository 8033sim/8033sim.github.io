// The lists on the pages Keyboard and Controller, in the same order as in FRS. What the keys do is in src/main.js and src/input.js; games/2023/test/keys.test.js checks that both say the same.
const STOW = 'Press the same height again to put the arm down.', DOWN = 'The robot drives on the charge station and balances by itself. Let go to stop.';
export const KEYS = [
  ['Driving', [['Drive forward', 'W', '↑'], ['Drive back', 'S', '↓'], ['Strafe left', 'A'], ['Strafe right', 'D'], ['Turn left', 'J', '←'], ['Turn right', 'L', '→'], ['Slow mode on or off', 'B'], ['Tank gear, or forks down / up', 'G']]],
  ['Scoring', [['Intake', 'Shift', 'R Shift', 'F', 'hold'], ['Score', 'K', 'Space']]],
  ['Grid', [['Low', 'U', '1'], ['Middle', 'I', '2'], ['High', 'O', '3'], ['Stow arm', 'P', '4'], ['Align to the left', 'Q', 'hold'], ['Align to the right', 'E', 'hold'], ['Cones / cubes', 'Z'], ['Intake mode: floor, shelf or chute', 'X']], STOW],
  ['Charge station', [['Balance', 'C', 'hold']], DOWN],
  ['Camera', [['Flip the view: field or the grids', 'V']]],
  ['Game', [['Pause', 'Esc'], ['Restart match', 'R'], ['Show stats', '.'], ['Full screen', 'Y']]],
];
export const PADS = [
  ['Driving', [['Drive', 'Left stick'], ['Turn', 'Right stick'], ['Slow mode on or off', 'Press left stick'], ['Tank gear, or forks down / up', 'D-pad up']]],
  ['Scoring', [['Intake', 'LT', 'hold'], ['Score', 'RT']]],
  ['Grid', [['Low', 'A'], ['Middle', 'B'], ['High', 'Y'], ['Stow arm', 'X', 'D-pad left'], ['Align to the left', 'LB', 'hold'], ['Align to the right', 'RB', 'hold'], ['Cones / cubes', 'D-pad down'], ['Intake mode: floor, shelf or chute', 'D-pad right']], STOW],
  ['Charge station', [['Balance', 'D-pad left', 'hold']], DOWN],
  ['Camera', [['Flip the view: field or the grids', 'Press right stick']]],
  ['Game', [['Pause', 'Back'], ['Restart match', 'Start']]],
  ['Menus', [['Move', 'Left stick', 'D-pad'], ['Select', 'A'], ['Back', 'B'], ['Next tab', 'LB', 'RB'], ['Scroll', 'Right stick']]],
];
