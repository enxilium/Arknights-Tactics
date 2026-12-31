// Where things are on the screen.

/** The middle of an element of the match, from the match's top left corner. */
export function middleOf(element: Element): { x: number; y: number } {
  const [frame, box] = [element.closest(".game")!, element].map((one) => one.getBoundingClientRect());
  return { x: box.left - frame.left + box.width / 2, y: box.top - frame.top + box.height / 2 };
}
