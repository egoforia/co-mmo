# Ground and water: every try, what went wrong, and the next round

A log of the ground, water, lava, patch and moving-water work from
2026-12-01 to 2026-12-04. It records what each try changed, how it came out,
why we think it failed, and what we learned. It ends with a step back and a
plan meant to replace guessing with experiments. The rules themselves are in
`docs/ground-and-water.md`. This file is the history behind them.

Pull requests: #348, #359, #362–#364 (merged), #365 moving water and #366
Frostpeak water and Ember lava (open, so main and the Owner's own game do
not show them yet).

## 1. Every try

"Spread" is big light-and-dark contrast and "grain" is fine noise, both
measured at game size. Calm grounds sit near 6 and 2, and the limits are 14
and 7.

### Sanctum meadow (7 tries, approved on try 7)

The order is rebuilt from commit messages and docs. The failed pictures
were not kept, which is itself a lesson (below).

| Try | What changed | Result | Why it failed |
| --- | --- | --- | --- |
| 0 (shipped v4) | Old tile framing: "small details spread evenly, no clumps or patches" | A carpet of tiny leaves with near-black gaps. Spread 20, grain 11 | Our own words asked for fine noise. In the game it read as dark fizz that swallowed creatures and the tile marker |
| test repaint (#348) | New ground rules: "3–6 big faceted patches" | Calm (spread 9, grain 1.5), but one darker patch per tile lined up into columns when repeated | A single big patch repeats on every tile. This later became the "blotch" check |
| next 3 | Same faceted rules | Cobbles in a grid, three times | "Faceted" plus the shared carved style line made the model paint stones, and same-sized pieces formed a lattice |
| next | Own soft style line for ground ("soft colour areas that blend"), painted over 4×4 tiles, woods moss as reference | Spread 6.4, grain 0.7. Passed the numbers | Read as fog, soft cloudy blur. The numbers passed but the look did not |
| 7 | "One dark field, six to eight ragged wind-flattened swathes barely a shade apart", close colour codes, no small objects, solemn mood | Spread 11.9, grain 1.0. **Approved** | — |

### Galleon deck (3 paints)

1. Painted by the ground rules: spread 21.5 → 9.1. Calm, but the colour
   was wrong.
2. Repainted colder and sea-green, on the Owner's word.
3. Repainted darker, with its darkness said in words. Approved. **Lesson
   found:** the model follows a colour code's hue but not its darkness. Every
   ground now states its darkness in words and is checked after painting.

### Seven grounds in #359 (1 try each, prompts approved before painting)

Woods path, Murkmire ground, Sunken Drafts floor, woods moss, sea cave floor
and planks, and Sky Ruins ground. All seven landed on the first paint.
One fix came after: the Sunken Drafts floor was cut from the middle quarter
of its painting, which sliced its big cracks and repeated badly. Ground-rules
floors now keep the whole picture.

**Why this batch worked:** the rules from the meadow were already settled,
each prompt was read and approved before money was spent, and each picture
was judged in a fixed shot in the game.

### Frostpeak water (3 tries)

| Try | What changed | Result | Why it failed |
| --- | --- | --- | --- |
| 0 (shipped) | Shared carved-facet style line | Bright mint ice shards, spread 25 | Facet and bevel words paint water as shards and plates |
| 1 | Facet words removed, calmer water words | Calmer, but 18 lighter than its colour code | The biome's "light tint" words overrode the colour code. Same lesson as the galleon, not yet applied to water |
| 2–3 | Darkness stated in words, as grounds do, then darker words again | Spread 2.8, 28 darker than its ground. Passes every check (#366) | — |

### Ember Wastes lava (3 tries)

The shipped lava was a busy web of black plates as dark as its own ground
(spread 25, grain 13, only 2 apart from the basalt). The tries removed the
facet words, then softened the crust from black to dull rust-red. Try 3 got
spread 13.1, grain 2.0 and 56 lighter than its ground. No built-in land shows
lava, so **it was never judged in the game**, only from its picture and its
numbers.

### Ground patches (4 approaches, all dropped)

The idea was to scatter small painted worn places over a ground to break up
its repeat.

| Try | Method | Result |
| --- | --- | --- |
| 1 | Loose patches painted on a magenta sheet, cut out | Smooth blobs with rims. They read as stickers, at a different scale from the ground |
| 2 | Same, with "no rims" words, painted with the ground as reference | Still stickers |
| 3 | Edit the land's own ground picture to add three worn places, keep only the pixels that changed (Gemini) | Desert and shore came out closest. Heath and moss became blurry smudges |
| 4 | Same edit on gpt-image-2 (on the laptop, 4 edits) | Same smudges. It also shifted the whole shore picture, so the "changed pixels" were everywhere |

Owner, 2026-12-03: none matched the game's art, so take them off. The code
stays unused (`BiomeLook.patches`).

### Moving water (2 tries)

1. The water picture slides under a fainter copy of itself, drifting another
   way. The Owner said it read as a scrolling picture, not water.
2. The picture sways in place: rows and columns are bent a couple of pixels by
   two slow waves. This is in the preview on port 5174 and **waits for the
   Owner's verdict**.

### Spend

About $0.25 for the seven grounds, about $0.80 for 22 water, lava and patch
images, plus the meadow and galleon tries. That is a few dollars in all.
Money was not the problem. The Owner's time judging tries was.

## 2. What went wrong, in short

1. **Our own words caused the worst failures.** Old framing asked for noise,
   and the shared "carved facets, bevel seams" style line turned turf into
   cobbles and water into shards. Each was found only after a failed paint.
2. **The model ignores darkness codes.** Found on the galleon. It was applied
   to grounds, but not to water until Frostpeak failed for the same reason.
3. **Numbers passed while the look failed.** The fog meadow and every patch
   try had good numbers. The checks measure calm, not "looks like our game".
4. **We changed several things at once.** A try often changed the words,
   references, span, crop and sometimes the model together. When it failed or
   worked, we could not say which change did it.
5. **One paint per prompt.** The model gives a different picture each time.
   With one sample we cannot tell if the words helped or we got lucky.
6. **No target picture agreed up front.** "Matches the game's art" was
   decided by the Owner after each paint, so every try was a guess at a
   target only the Owner could see.
7. **Method before look.** Patches went through four methods before we
   checked whether any patch, painted any way, could look right in this style.
8. **Failed tries were not kept side by side.** Only the final pictures are
   in the repo. Earlier versions sit in the Art Studio's database at best, so
   we cannot lay all tries out next to each other and compare.
9. **Unmerged work looked missing.** The Frostpeak water lives in open pull
   requests, so the Owner's own game still shows the old one.

## 3. What worked

- Reading and approving prompts before painting (#359: seven out of seven on
  the first try).
- Judging in the game with a character standing on the ground, at game zoom
  (fixed shots, then the Studio's repeat preview).
- Turning every failure into a free check or a word warning: darkness drift,
  blotch, seam, edge, facet words, too many kinds of things.
- Words that describe **one natural structure in the place** ("wind-flattened
  swathes", "tide ripples", "cracked slate") beat words about shapes and
  style.

## 4. Step back

Most of what felt like guessing came from treating each paint as an answer.
Each paint is one sample from a random model. The working loop should be an
experiment: fix the target, change one thing, paint a few samples, compare
them side by side in the game, and write down the verdict. The free checks
should stay a gate that throws out bad pictures. They are not the judge of
good ones.

Second, the part that is still unclear is not the words. It is **what the
Owner wants a land's ground and water to look like together in the game**.
The words improve quickly once that target is a picture rather than an
adjective.

## 5. Plan for the next round

### Before any painting (free)

1. **Agree on a target board.** The Owner picks 2–4 in-game shots that
   already look right (for example the Sanctum heath, woods path, Frostpeak
   slate and the new Frostpeak water), and writes one line on what each gets
   right. Every new ground or water is judged against that board, in the
   game, at game zoom.
2. **Keep a try log.** One row per paint, in this file or a sibling: date,
   picture, model, full prompt, references, settings (span, crop), the free
   check numbers, an in-game shot, and the Owner's verdict with a reason.
   Keep every painted version, failed ones too, so tries can be laid side by
   side.
3. **Merge or preview first.** Merge #365 and #366, or keep one preview
   running, so the Owner judges what the game really shows.

### How to paint (cheap)

4. **One change per try.** If words, a reference and the model all need to
   change, make three tries.
5. **Three samples per prompt.** Three paints of the same prompt, side by
   side, show whether the words or luck did it. At $0.04 each it costs about
   $0.12 and saves rounds of judging.
6. **Look before method.** For a new idea, start with a single hand-made
   mock (one painted picture laid in a shot) to see if it can look right at
   all before building the method around it.
7. **Model check once.** For one failing ground, paint the same prompt on
   the cheap and the strong model. That tells us whether the remaining
   failures are the words or the model.

### What to do, in order

| # | Work | Why now |
| --- | --- | --- |
| 1 | Owner verdict on swaying water (preview 5174) | It is built and waiting |
| 2 | Target board and try log (above) | Makes every next step measurable |
| 3 | Shore steps that still fail: Sanctum (6 apart), Verdant Meadows (6), Whispering Woods (4), Murkmire (11) | Water that does not read as water is a play problem, not only a look problem. Fix by repainting water darker, using the Frostpeak recipe |
| 4 | Verdant Meadows ground (spread 17) | The last busy launch-land ground |
| 5 | Sunlit Shore and Mirage Desert (nearly blank, spread 1 and 3) | Fails the "not blank" rule |
| 6 | Lava judged in a land that shows it | Only checked on paper so far |
| 7 | Breaking up the repeat with `span` (one picture over several tiles) instead of patches | Patches failed four times. Span worked on the meadow |
| 8 | Shoreline pieces, then glints and fire strips | Bigger work. Start with one mock shot first (step 6) |

### Questions for the Owner

- Which in-game shots go on the target board?
- Should the try log live in the repo (this file) or in the Art Studio
  (next to each picture's versions)?
- Is about $0.12 per prompt (three samples) fine as the default?
