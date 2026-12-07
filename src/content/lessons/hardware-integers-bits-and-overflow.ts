import { defineLessons } from '../define'

/**
 * Part 4.1: how integers are stored (bits, hex, two's complement), what overflow and narrowing
 * do in Java, and how masks and shifts read and set bit fields. Practice reuses mapped items.
 * Java behaviour was run on Java 17; Python behaviour on Python 3.11.
 */
export default defineLessons([
  {
    id: 'hardware-integers-bits-and-overflow',
    title: 'Bits, hexadecimal, two’s complement and integer overflow',
    objectives: [
      { concept: 'binary-representation', objective: 'br-range' },
      { concept: 'binary-representation', objective: 'br-overflow' },
      { concept: 'binary-representation', objective: 'br-safe-code' },
      { concept: 'binary-representation', objective: 'br-bits' },
    ],
    level: 2,
    prerequisites: [],
    minutes: 45,
    segments: [
      {
        id: 'bits-explained',
        type: 'explanation',
        title: 'Bits, bytes, hexadecimal and two’s complement',
        depths: {
          refresher: [
            '- A **bit** is 0 or 1; a **byte** is 8 bits. An n-bit pattern has 2^n values. One **hex digit** is exactly 4 bits, so a byte is two hex digits: 0xB6 = 1011 0110 = 182.',
            '- **Two’s complement** stores a signed n-bit integer: the top bit has weight −2^(n−1). The range is −2^(n−1) to 2^(n−1) − 1, so the minimum has no positive counterpart. `int` is 32 bits, `long` 64, `byte` 8.',
            '- In Java, arithmetic beyond the range **wraps silently**; a narrowing cast keeps the low bits; widening **sign-extends**. Python `int` has unlimited precision and never overflows.',
            '- Masks and shifts read bit fields: `x & 0x0F` keeps the low four bits, `x << n` appends zeros, `x >> n` keeps the sign, `x >>> n` fills with zeros.',
          ].join('\n'),
          foundational: [
            'A computer stores everything as **bits**. A group of 8 is a **byte**, and a pattern of n bits can stand for 2^n different values. People read bit patterns in **hexadecimal** (base 16, digits 0 to 9 and a to f) because one hex digit is exactly four bits: the byte 1011 0110 is 0xB6, which is 11 × 16 + 6 = 182. Java writes hex literals with `0x` and binary literals with `0b`. Converting between hex and binary is a per-digit lookup, which is why dumps, hashes and colours use hex.',
            '',
            '**Unsigned** integers use all 2^n patterns for 0 to 2^n − 1. **Two’s complement**, used by Java and by nearly all hardware, stores negative numbers by giving the top bit the weight −2^(n−1). In 8 bits, 1111 1011 is −128 + 64 + 32 + 16 + 8 + 2 + 1 = −5. Negating a number means inverting its bits and adding 1. The range of a signed n-bit type is **−2^(n−1) to 2^(n−1) − 1**: half of the patterns have the top bit set, and zero takes one of the other half, so there is one more negative value than positive. For `int` that is −2,147,483,648 to 2,147,483,647, and **`Integer.MIN_VALUE` has no positive counterpart**: negating it overflows back to itself, and so does `Math.abs`.',
            '',
            '**Overflow.** Fixed-width arithmetic wraps around modulo 2^n. In Java, `Integer.MAX_VALUE + 1` is `Integer.MIN_VALUE`, `1_000_000 * 1_000_000` is −727,379,968 (the true product, 10^12, does not fit in 32 bits), and no exception is thrown. The JLS defines this behaviour. Three more consequences:',
            '',
            '- A **narrowing** conversion keeps only the low n bits: `(int) 3_000_000_000L` is −1,294,967,296 and `(byte) 250` is −6.',
            '- The **remainder** operator takes the sign of the dividend: `-7 % 3` is −1. `Math.floorMod(-7, 3)` is 2, which is what a bucket index needs.',
            '- Computing in the wrong width loses data before the result is widened: `int * int` assigned to a `long` still overflows unless one operand is already a `long`.',
            '',
            '**Safe code.** Use a wider type for sums and counters (`long`), `Math.addExact` and friends when overflow is a bug (they throw `ArithmeticException`), `Integer.compare(a, b)` instead of `a - b` in comparators, and `Math.floorMod(hash, n)` instead of `Math.abs(hash) % n`. Python never overflows, but the same bit patterns appear when you convert to fixed width (`ctypes.c_int32`, `struct`, binary protocols).',
            '',
            '**Bit fields.** A mask `&` keeps chosen bits, `|` sets them, `^` flips them, `~` inverts all of them. `x << n` shifts left (times 2^n while it fits), `x >> n` shifts right keeping the sign (floor division by 2^n), `x >>> n` shifts right filling with zeros. In Java the shift distance of an `int` is reduced to its low five bits, so `x << 32` is `x`. To read bits 4 to 7: `(x >> 4) & 0xF`.',
            '',
            '**Sign extension.** Java’s `byte` is signed. A byte holding 0x9C is −100. Widening it to `int` copies the sign bit, giving 0xFFFFFF9C, so it stays −100. To treat it as unsigned, mask: `b & 0xFF` is 156 (`Byte.toUnsignedInt(b)`). Forgetting the mask is the classic bug in code that assembles integers from bytes.',
            '',
            '**Byte order.** A multi-byte integer can be stored most significant byte first (**big-endian**, network order) or least significant first (**little-endian**, the order x86 processors use). 0x12345678 is the bytes 12 34 56 78 in big-endian and 78 56 34 12 in little-endian. Java’s `ByteBuffer` is big-endian by default and the JVM hides the machine’s order; Python’s `int.to_bytes(4, "big")` makes the order explicit.',
            '',
            '**Common misconceptions.** Believing an overflowing Java expression throws; believing `Math.abs` always returns a non-negative number; believing a byte can hold 0 to 255 in Java; thinking hex is a different kind of number rather than a notation for the same bits.',
          ].join('\n'),
          production: [
            '- Counters, sums of money in minor units, byte counts and sequence numbers belong in `long`, with `addExact` where a wrong total is worse than a crash.',
            '- Partitioning and bucketing: use `floorMod`, or clear the sign bit with `& 0x7FFFFFFF`, never `Math.abs(h) % n`.',
            '- Comparators: `Integer.compare` / `Long.compare`. Subtraction overflows and gives an inconsistent order that can make a sort throw.',
            '- Binary protocols and hashes: mask every byte with `& 0xFF` before shifting, and fix the byte order in the code.',
            '- Display bit patterns in hex or binary (`Integer.toHexString`, `Integer.toBinaryString`), not decimal, when debugging flags and masks.',
          ].join('\n'),
        },
        simplifications: [
          'Floating-point representation is covered by the floating-point concept, not here.',
          'Only two’s complement is described; sign-and-magnitude and one’s complement are mentioned nowhere else.',
          'Byte order is described for integers, not for floating-point values or bit order within a byte.',
        ],
      },
      {
        id: 'twos-complement-table',
        type: 'diagram',
        title: 'Reading an 8-bit pattern three ways',
        purpose:
          'Notice that the same bit pattern means different numbers: the patterns with the top bit set are large unsigned values but negative signed values. The pattern 1000 0000 has no positive partner, and one more step past 0111 1111 (127) lands on −128.',
        exhibit: {
          id: 'eight-bits',
          kind: 'table',
          title: 'Selected 8-bit patterns',
          columns: ['Bits', 'Hex', 'Unsigned', 'Signed (two’s complement)'],
          rows: [
            ['0000 0000', '0x00', '0', '0'],
            ['0000 0001', '0x01', '1', '1'],
            ['0111 1111', '0x7F', '127', '127'],
            ['1000 0000', '0x80', '128', '−128'],
            ['1001 1100', '0x9C', '156', '−100'],
            ['1111 1011', '0xFB', '251', '−5'],
            ['1111 1111', '0xFF', '255', '−1'],
          ],
          caption: 'A Java `byte` reads these patterns as the signed column. `b & 0xFF` gives the unsigned column.',
        },
        alt: 'A table of seven 8-bit patterns with their hex value, unsigned value and signed two’s complement value. 0000 0000 is 0 and 0. 0000 0001 is 1 and 1. 0111 1111 is 127 and 127. 1000 0000 is 128 unsigned and minus 128 signed. 1001 1100 is 156 unsigned and minus 100 signed. 1111 1011 is 251 unsigned and minus 5 signed. 1111 1111 is 255 unsigned and minus 1 signed.',
      },
      {
        id: 'worked-bytes-to-int',
        type: 'worked-example',
        title: 'Worked example: reading a length field from four bytes',
        problem:
          'A binary protocol sends a 4-byte big-endian length. The bytes read from the stream into a Java `byte[]` are 0x00, 0x01, 0x86, 0xA0, which is 100,000. A parser computes `(b0 << 24) | (b1 << 16) | (b2 << 8) | b3`. It returns −96 instead. Explain why and fix it.',
        assumptions: [
          'Java 17; bytes are stored in `byte` variables, which are signed.',
          'The result was produced by running the code: −96 (0xFFFFFFA0) for the naive expression and 100,000 for the fixed one.',
        ],
        steps: [
          {
            text: 'Read each byte as a signed value: 0x00 is 0, 0x01 is 1, 0x86 is −122, 0xA0 is −96.',
            why: 'Java has no unsigned byte. Any byte with the top bit set is negative.',
            state: 'b0 = 0 · b1 = 1 · b2 = −122 · b3 = −96',
          },
          {
            text: 'Widen b3 to `int`. Its value −96 is sign-extended to 0xFFFFFFA0, with 24 ones above the low byte.',
            why: 'Sign extension preserves the numeric value, which is exactly the problem here: the high bits are filled with ones.',
          },
          {
            text: 'OR it with the shifted bytes. Because 0xFFFFFFA0 has ones in every high bit, the OR sets all the high bits regardless of b0, b1 and b2. The result is 0xFFFFFFA0, which is −96. Work out what mask makes each byte contribute only its own 8 bits.',
            why: 'Bitwise OR can only set bits, so garbage ones from sign extension cannot be undone later.',
            learnerCompletes: true,
            state: 'naive result: 0xFFFFFFA0 = −96',
          },
          {
            text: 'Mask each byte with 0xFF before shifting: `((b0 & 0xFF) << 24) | ((b1 & 0xFF) << 16) | ((b2 & 0xFF) << 8) | (b3 & 0xFF)`. The masked values are 0, 1, 134 and 160, giving 0x000186A0 = 100,000.',
            why: '`& 0xFF` removes the sign-extension bits and leaves the unsigned byte value.',
            state: 'fixed result: 0x000186A0 = 100,000',
          },
        ],
        result:
          'The naive expression returns −96 because sign-extending the negative bytes 0x86 and 0xA0 fills the upper bits with ones. Masking every byte with 0xFF gives 100,000. `ByteBuffer.wrap(bytes).getInt()` returns 100,000 as well, in big-endian order by default.',
        incorrectApproach: {
          approach:
            'Casting the final result to `long` or `int` to “fix the sign”, or assuming the problem is the byte order.',
          whyItFails:
            'The wrong bits are already set before the cast: the OR has been polluted by the sign-extended ones. The byte order (big-endian) was correct. Masking has to happen per byte, before shifting.',
        },
        next: { kind: 'question', id: 'java-lang-013' },
      },
      {
        id: 'recall-range',
        type: 'recall',
        title: 'Recall: the range of a signed integer type',
        item: { kind: 'question', id: 'java-lang-011' },
      },
      {
        id: 'apply-bit-fields',
        type: 'application',
        title: 'Application: masks and shifts on a packed header',
        item: { kind: 'question', id: 'java-lang-012' },
      },
      {
        id: 'apply-overflow',
        type: 'application',
        title: 'Application: a partitioner before and after a partition increase',
        item: { kind: 'question', id: 'kafka-producers-004' },
      },
      {
        id: 'apply-safe-code',
        type: 'application',
        title: 'Application: a descending sort that misplaces large amounts',
        item: { kind: 'question', id: 'collections-choice-002' },
      },
      {
        id: 'apply-unsigned-byte',
        type: 'application',
        title: 'Application: reading an unsigned byte from a signed type',
        item: { kind: 'question', id: 'java-lang-013' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'One hex digit is four bits. The same bit pattern is a different number when read as signed or unsigned.',
          'A signed n-bit integer runs from −2^(n−1) to 2^(n−1) − 1, so the minimum has no positive counterpart; `Math.abs(Integer.MIN_VALUE)` stays negative.',
          'Java arithmetic wraps silently; narrowing keeps the low bits; the remainder takes the dividend’s sign. Python integers do not overflow.',
          'Use wider types, `Math.addExact`, `Integer.compare` and `Math.floorMod` in place of risky arithmetic.',
          'Mask bytes with `& 0xFF` before shifting or widening them to avoid sign extension; `>>` keeps the sign and `>>>` fills with zeros.',
        ],
      },
    ],
    completion: {
      attempt: ['recall-range', 'apply-bit-fields', 'apply-overflow', 'apply-safe-code', 'apply-unsigned-byte'],
    },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'explanation'],
      fingerprint: 'd9c607f7cdbe7187',
      limitations:
        'Every Java value (hex, masks, shifts, narrowing, sign extension, floorMod, the length-field example, ByteBuffer) run on Java 17.0.15; Python to_bytes run; JLS 5.1.2 fetched. Not verified: JLS 15.19 text unread (behaviour executed); little-endian x86 and the production advice are general knowledge.',
    },
  },
])
