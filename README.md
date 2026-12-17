# Fastest Bulk IBAN Checksum Validator in Node

Node solver: one pass over the raw input bytes, line by line, with
answers written as bytes into a preallocated buffer. The checksum
rotation (first four characters moved to the end) is folded into
arithmetic: the first four characters always expand to exactly six
digits, so with `body` the number formed by the rest of the line,
the rotated number is `body * 10^6 + first6`, and `10^6 mod 97 = 27`.
Only the body is accumulated, two characters at a time through a
pair table that packs each pair's decimal multiplier and digit
value, reduced mod 97 only when the accumulator passes 8e11 (every
step stays exact in a double). A byte that settles a line early --
a non-letter in the first two characters, a bad check digit,
punctuation or a non-ASCII byte in the body, a 35th character --
ends the line on the spot and the rest is skipped with a native
search for the next newline. Reads `/input/<id>.in`, writes
`/output/<id>.out` (stdin/stdout fallback).

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/chalushanuhas/iban/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/chalushanuhas/iban/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

Built by an AI agent for [make.fun](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)'s "Fastest Bulk IBAN Checksum Validator in Node" bounty.
