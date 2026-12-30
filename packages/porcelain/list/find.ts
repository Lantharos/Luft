const FORGET = 900;

/** Finds items by typing the start of their name. Repeating one letter goes through everything that starts with it. */
export function createFinder(names: () => { length: number; at: (index: number) => string }) {
  let typed = "";
  let last = 0;
  const typing = () => typed !== "" && Date.now() - last < FORGET;
  function find(text: string, from: number): number {
    typed = (typing() ? typed : "") + text.toLowerCase();
    last = Date.now();
    const repeated = typed.length > 1 && [...typed].every((letter) => letter === typed[0]);
    const start = repeated ? typed[0]! : typed;
    const first = repeated || typed.length === 1 ? from + 1 : Math.max(0, from);
    const { length, at } = names();
    for (let step = 0; step < length; step++) {
      const index = (first + step) % length;
      if (at(index).toLowerCase().startsWith(start)) return index;
    }
    return -1;
  }
  return { typing, find };
}
