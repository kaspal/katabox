# The voice of the guided lessons

For whoever writes or edits a lesson. The rules of the format are in `docs/lesson-format.md`; this page is about how it should feel. Models: `quick-sort`, `binary-search`, `queue-ring-buffer`, `separate-chaining`.

## The reader

Someone at a desk or on a phone on a bus, who can read a little code and has never met this topic. They see one picture and about thirty words at a time. They are not being tested and they are not a colleague.

## What makes a lesson good

1. **The picture speaks first.** The text names what is on screen now: "27 is too small", "slot 0", "node 3". If the text still made sense with the picture hidden, it is theory, not a lesson.
2. **It teaches what makes this topic different.** Not "this algorithm is efficient", but why a half can be thrown away, why the full ring looks empty, why 3 is skipped.
3. **It moves in small surprises.** Something is about to go wrong, or two things look the same, and the next step settles it.
4. **The question can be answered by looking and thinking.** Each wrong option is a mistake a real beginner makes. The answer explains why, not only what.
5. **The trap happens on screen**, with its own input when needed: a missing value, equal values, a sorted tree, an empty stack.
6. **The cost comes from what was just seen**, then its formula: "5 values needed 10 slides, O(n²)".

## How it sounds

- Short sentences with a subject and a verb. Present tense. Mostly under 15 words, never over 20.
- Concrete words: slides, drops, waits, joins, hangs, leaves. Not: performs, utilises, efficiently, simply, note that.
- A new term comes after the thing it names: "a small list, called a chain".
- Say each thing once. A tip adds something new or is left out. Not every step needs one.
- No jokes that need explaining, no exclamation marks, no praise, no dashes. Use a full stop or a colon.
- Vary the openings. Two lessons should not share a rhythm, and never a sentence.
- Titles say something: "One answer removes half", not "How it works".

## In Spanish

- Write it from the picture, not from the English line. The order of ideas may change.
- Use "tú". Follow `docs/learn-glossary.md`: arreglo, clave, bucle, coste, puntero, montículo, cubeta, arista, camino.
- Neutral for Spain and Latin America: "tomar" or "sacar", never "coger"; "la máquina" rather than "ordenador".
- Code words stay in English and in lower case: `push`, `lo`, `head`.
- It runs about 15% longer. Cut an idea before you squeeze a sentence.

## What rereading the first 12 changed

- **An empty stage at the start.** The first step now always puts something on screen.
- **Truncated Spanish titles.** A title that does not fit gets a new idea, not a cut.
- **Vague morals** ("luck decides"). They became statements about the picture ("nothing makes the keys spread evenly").
- **Counting words with two meanings** ("every second call"). Now the calls are named: fib(3), fib(4).
- **Words nobody had explained** (`mod`, stable, memo). Each is now explained where it first appears.
- **Endings that only repeated the formula.** The last step says when to use the topic, or when not to.

## Working order

Theory in both languages → play the full run in the app with two or three small inputs of your own → choose one that shows both the idea and the trap → write → `pnpm test lessons` → read it in the app in both languages, 2D and Iso, and compare each text with its picture → read it aloud once.
