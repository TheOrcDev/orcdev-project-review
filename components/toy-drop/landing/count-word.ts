const WORDS = [
  "Zero",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
];

/** Small numbers as a word that can start a sentence, bigger ones as digits. */
export function countWord(count: number): string {
  return WORDS[count] ?? String(count);
}
