/** Claude's closing words, without any markup. */
export const plain = (s: string) => s.replace(/```[\s\S]*?```/g, '').replace(/^#+\s*/gm, '').replace(/(\*\*|__|`)/g, '').replace(/^\s*[-*]\s+/gm, '').replace(/\s*\n+\s*/g, ' ').trim().slice(0, 700)
