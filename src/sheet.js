// A list of keys as rows on a page.
export const sheet = list => list.map(([title, rows, note]) => `<h2>${title}</h2><div class="card rows">${rows.map(([name, ...caps]) => `<div class="row"><span>${name}</span><span class="caps">${caps.map(c => c === 'hold' ? '<i>hold</i>' : `<kbd>${c}</kbd>`).join('')}</span></div>`).join('')}</div>${note ? `<p class="note">${note}</p>` : ''}`).join('');
