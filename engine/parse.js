// Parse an interview transcript written as "Q: ..." / "A: ..." lines.
// Lines that start with neither continue the previous turn. Lines before the
// first Q/A (title, date) are kept as the header.

const TURN = /^\s*(Q|A|Interviewer|Interviewee)\s*:\s*(.*)$/i;

/**
 * @param {string} id
 * @param {string} text
 * @returns {{id:string,title:string,header:string[],turns:{idx:number,role:'Q'|'A',text:string,line:number}[]}}
 */
export function parseInterview(id, text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const header = [];
  const turns = [];
  lines.forEach((raw, i) => {
    const line = i + 1;
    const m = raw.match(TURN);
    if (m) {
      const who = m[1].toLowerCase();
      const role = who === 'q' || who === 'interviewer' ? 'Q' : 'A';
      turns.push({ idx: turns.length, role, text: m[2].trim(), line });
    } else if (raw.trim() === '') {
      // blank line: nothing
    } else if (turns.length === 0) {
      header.push(raw.replace(/^#+\s*/, '').trim());
    } else {
      turns[turns.length - 1].text += ' ' + raw.trim();
    }
  });
  const title = header[0] || id;
  return { id, title, header, turns };
}

/** The interviewer question right before answer turn `idx`, if any. */
export function questionBefore(interview, idx) {
  for (let i = idx - 1; i >= 0; i--) {
    if (interview.turns[i].role === 'Q') return interview.turns[i];
  }
  return null;
}

/** Split an answer into sentences, keeping punctuation. */
export function sentences(text) {
  return String(text)
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'])/)
    .map((s) => s.trim())
    .filter(Boolean);
}
