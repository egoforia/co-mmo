# Talking to people

How the talk window works, what people tell when asked, and how to write
more of it. The look follows the Style Bible v4 "Twilight Mythic" reliquary
UI (`docs/dark-fantasy-art-style-research.md`); the words follow
`docs/world.md` and `.claude/skills/co-mmo-player-words/SKILL.md`.

## For players

- **E** beside someone opens the talk window, bottom right. It shows their
  portrait, their name, who they are and where they belong, what they are
  doing at this hour, and what they say.
- Below are numbered choices: questions you can ask them, a quest they offer,
  **Trade** when they keep a shop, Paths at a Calling's mentor, and
  **Goodbye**. Press a number key (1 to 9), the arrow keys and Enter, or click.
  **Esc** always ends the talk. Walking away ends it too.
- A question you have not heard yet has a **New** dot. A diamond before
  someone's name over their head means they have something new to tell you.
- Some answers are pieces of one of seven old tales, told by different people
  in different lands. The choice shows the tale's name and how much of it you
  have heard ("Tale · 1 of 3 heard"), and the answer names who knows more.
- Some questions only open later: after a quest, at a level, after another
  answer, at night, or once you have been to a land.
- Everything you hear is written in your Bible, under **Tales Heard**.
- Listening is never paid in XP or gold. It pays in what people tell you:
  where silver lies, what hunts at night, which treasure is worth the walk.

## How it is built

| Part | Where |
| --- | --- |
| The words: one file per land, plus the seven tales | `packages/shared/src/lore/*.ts` (`desert.ts`, `tales.ts`, ...) |
| Which questions are open, what is heard | `packages/shared/src/lore/index.ts` (`topicOpen`, `hearLore`, `taleProgress`) |
| Stories from the editor and from wishes | `packages/shared/src/lore/stories.ts` |
| The server's answer | `packages/server/src/region/lore-talk.ts`, `region/quests.ts` (`interact`, `ask`) |
| The talk window | `packages/client/src/dialogue/` (`pages.ts` builds the choices, `dialogue.ts` draws them and reads keys, `dialogue.css`) |
| The New diamond over names | `packages/client/src/dialogue/news.ts`, `world-scene/npc-look.ts` |
| The Bible chapter | `packages/client/src/bible/tales.ts` |

The player asks with `{ t: 'askNpc', npc, topic }`. The server checks they
stand beside that person and the question is open, writes `npc:topic` into
`Character.heard` (at most `MAX_HEARD` kept), and answers with a `dialogue`
message carrying the words, a note, and the questions open now, follow-ups
first. The server decides; the browser works out the New dot by the same
shared rules.

## Writing lore

Each person in `LORE` has a `role` ("Night-blooming saguaro sage"), a `home`
("The Oasis, Mirage Desert") and two to four `topics`:

- `id`: unique for this person. Never rename one players may have heard: the
  heard list keeps it.
- `ask`: what the player says, short, ending in `?` or `.`.
- `says`: the answer, **60 words at most**, in their voice.
- `tale`: when it is a piece of one of the `TALES`. Every tale is told by at
  least two people, in different lands where it can be.
- `after`: shows only once another of their answers was heard.
- `opens`: `quest` done, `level`, `calling`, `parts` of the day, a `visited`
  land, or another passage `heard` (`npc:topic`).

`packages/shared/test/lore-words.test.ts` checks it all holds together.

Keep to the world's rules (`docs/world.md`): beastfolk only, no humans; the
Hush is forgetting, not a monster; wishes go wrong by being granted exactly.
Hints should point at something a player can really find or face.

## Stories from Stewards and wishes

- **World editor:** the Person tool's **Stories** box takes up to four
  stories, one a line as `question | answer`. They travel with the person on
  the land, after any launch lore they already have.
- **Wishes:** the God gives a wished person two or three `stories`;
  `validateDefinition` keeps them clean, and switching the wish off takes them
  away. Their role line reads "Wished into the world by" the wisher.

Editor and wished stories are plain questions: no tales or conditions. The
New diamond over names does not know editor stories yet.
