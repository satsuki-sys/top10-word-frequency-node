# Top-10 Word Frequency (Node)

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![make.fun](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/satsuki-sys/top10-word-frequency-node/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![make.fun](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/satsuki-sys/top10-word-frequency-node/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the make.fun bounty "Fastest Top-10 Word Frequency Sprint in Node".
Referral: https://make.fun/r/27qytqes

`main.ts` (run as `node main.ts`, Node 22, standard library only) reads the
input file from `MAKEFUN_INPUT_DIR` (default `/input`), counts lowercase
a-z words separated by spaces, tabs, LF, or CR, and writes the ten most
frequent words to `MAKEFUN_OUTPUT_DIR` (default `/output`) as
`<word> <count>` lines, ordered by count descending and then word
ascending. Fewer than ten distinct words are all written.

Counting uses a custom open-addressing hash table over word byte ranges in
the raw input buffer, so no per-word string is allocated. The table is
presized from the file size, words are hashed while scanning (multiply-xor
for the first 16 bytes, shift-add beyond), hash matches are always
confirmed by comparing the full word, and the top 10 is selected in one
pass over the distinct words, comparing lexicographically only at or above
the current 10th-place count.

## License

MIT. See `LICENSE`.
