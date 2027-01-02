# Turning scenery into a building

How to take a piece of scenery that is one painted picture (a tower, a mill, a
ruin) and make it a building players step inside and climb, storey by storey,
while it still looks like the picture it was.

The worked example is the Sanctum's old bell tower (PRs #484, #486 and #487,
2026-12-30). Every step names the tower's file, to copy from. The rules for
buildings themselves are in [buildings-and-walls.md](buildings-and-walls.md).

## The short version

1. Agree on the goal with the Owner: which floors, what is on each, and
   whether it must still look like its old picture.
2. Choose how to build it (the table below).
3. Get the **shape** right before any paint.
4. Lay it on the map: walls, floors, furniture, stairs.
5. Set each floor at the height the outside shows it.
6. Look at the outside and every floor **side by side, from one camera**.
7. Update tests, shots and docs, then send one pull request.

The tower took three pull requests because steps 3, 5 and 6 came late. Done in
this order, it is one or two.

## 1. What to ask first

- How many floors, what each is called, and what stands on it.
- Is it to look like its old picture, or is a new look welcome? This decides
  nearly all of the work. For the tower the answer was "like the original",
  and the first version had to be redone because nobody had asked.
- What must be seen from outside (the tower's bell, through its open top).

## 2. Choose how to build it

| The picture shows | Build it as | Work |
| --- | --- | --- |
| A rectangular house with a gable or flat roof, maybe towers, battlements or a dome | A plain kit house: a style with `kit` and `kitShape` | Small. In a look of its own, the Owner pays to paint it |
| A box at heart, but ruined, open at the top, or with arches, buttresses or whole stone walls | A kit house with a **form of its own**, traced on the picture | Large, but free: its paint comes from the old picture |
| A rock, a cliff or a mountain | Open storeys with cliffs: `raiseMountain`, see "A mountain" in [buildings-and-walls.md](buildings-and-walls.md) | Medium |

Painting a look only **recolours** the kit's shape. It can never add a broken
wall, an arch or a bell. If the plain kit house does not already have the
picture's outline, no painting will fix it: choose a form of its own.

The kit builds rectangles in whole bays. A bay is two tiles, so the floor
inside the walls is an even number of tiles each way. A round building has no
route here yet.

## 3. Lay it on the map

The tower's layout is `packages/shared/src/world/bell-tower.ts`.

1. **Size.** Scenery is usually too small to enter (the tower's picture stood
   on 2 by 2 tiles). Give it at least a 4 by 4 floor, which with its wall ring
   covers 6 by 6 tiles, and check what stands near it.
2. **Style.** Add one in `packages/shared/src/land-buildings.ts`: its name,
   `kit` (the look), `kitShape`, `references` naming the old picture, and the
   words for its floor, wall, door and furniture.
3. **Look.** Add one in `packages/shared/src/building-kit/looks.ts`, with its
   texture sheet in `assets/kit-sheets/<look>/`. The tower started from a copy
   of the temple's sheet, which cost nothing.
4. **Pictures the style needs** in `packages/client/public/art/`, each with an
   entry in `manifest.json`: `<style>-exterior`, `-floor`, `-wall` and
   `-door`. The tower reuses the old picture as its exterior and the temple's
   three tiles.
5. **The layout function**, in this order:
   - `building(...)`, then set its `kit` to the spec and push it onto
     `map.buildings`;
   - `addStorey(...)` for each floor above the ground;
   - furniture, with `setOn(..., Tile.Blocked)` under it;
   - `addStairs(...)` **last**, so their landings fall clear of the furniture.
     Name both ends, since players read those names on the stairs. Put each
     flight in a different corner.
6. **Put it on the land.** In `packages/shared/src/places.ts`, swap the old
   `landmark` for a place of the new kind: clear the ground, lay the building,
   and run a road to its door. Keep the doorway where the bottom of the old
   picture stood.
7. **Names.** Give new landmarks an `id` of their own. Generated ids shift
   when a landmark goes, and a saved world edit could then point at the wrong
   thing.

For a floor to be drawn in the house's own cutaway, with tall far walls like
the ground floor, it must be **one room over the whole building, in the
building's style, with no inner walls** (`fillsHouse` in
`packages/client/src/world-scene/floor-height.ts`). Any other floor is drawn as
plain tiles at the land's usual height.

## 4. Give it the picture's shape and paint

Skip this step for a plain kit house.

1. **Trace the picture.** Write down the outlines in the picture's own pixels:
   each near wall, doorway, arches, far walls' tops, string courses,
   buttresses. See `building-kit/bell-tower-trace.ts`. The picture is the
   painting in `assets/anchors/raw/`.
2. **Find the picture's camera**: where the near corner meets the ground, and
   how many pixels go to a bay across and up (the constants at the top of
   `building-kit/bell-tower.ts`). Scenery is often painted taller than its
   floor allows; squeeze the height until the door is still a door. The tower
   uses four fifths.
3. **Build the form.** Add its name to `form` in `building-kit/spec.ts`, and
   have `building-kit/building.ts` hand over to it. It builds two things:
   - the whole outside;
   - a cutaway for each storey, with its near walls cut low.

   Name parts and relations (`b.rel`) so the shape checks can hold it
   together. List openings you see through on purpose in `b.open`, or the
   picture checks call them holes.
4. **Take the paint from the picture.** Give faces the `picture` mapping: each
   point takes the colour painted at that place. A small tool prepares
   `picture.png` and layers for what was hidden behind something else
   (`packages/server/src/tools/bell-tower-pictures.ts`). Every colour must be
   the painting's own; code never draws.
5. **Hang big things apart.** Something people walk around, like the bell, is
   in the outside view but is left out of the cutaway. There it is furniture,
   cut from the same paint (`packages/server/src/tools/bell-tower-bell.ts`).
6. **Bake**: `npm run bake-pieces -- --look <look>`. It lists any house whose
   checks failed and why. Run `npm run bake-tiles` too when the look is new.

## 5. Match the floors to the outside

The land's floors rise 160 pixels each, and the kit's storeys 313. Neither is
likely to be where the picture shows a floor.

- Find each floor on the picture. A string course, a ledge or a row of windows
  usually marks it.
- Write those heights, in bays, in
  `packages/shared/src/building-kit/storey-tops.ts`. The tower's are 2.1 and
  3.95, which put its floors 412 and 774 pixels up.
- Build the cutaways from `floorTop`, never from a height typed in twice.
- In the client, place anything that stands on a floor with
  `liftAt(map, x, y, floor)`, never `floorLift`.

Something seen from both outside and inside, like the bell, must be at the same
height in both.

## 6. Check it by eye

Add shots of the outside and of every floor
(`packages/server/shots/bell-tower.ts`, listed in `shots/list.ts`), and take
them with `npm run shots -- --only <name>`.

Then compare them from **one camera**. For a throwaway run, give every shot
the same `open` step, and put the pictures next to each other:

```ts
const camera = game.scene.getScene('world').cameras.main;
camera.stopFollow();
camera.setZoom(0.45);
camera.centerOn(x, y); // the same point for every shot
```

Look for:

- each floor lying on its mark on the outside wall;
- walls of full height on every floor, not cut off halfway;
- the painted outside going on down under an upper floor, with no gap;
- arches and broken walls open to the sky, and nothing else see-through;
- the stairs' heads and landings clear, and shadows under the furniture.

Show the Owner this picture before asking for approval. It answers most
questions about the building at once.

## 7. Tests and docs to update

- A test of its own, like `packages/shared/test/bell-tower.test.ts`: the old
  landmark is gone, the door meets the road, `kitShapeProblems` and
  `floorChecks` find nothing, the stairs join the floors.
- `packages/shared/test/world-edits-replay.test.ts`: the land's fingerprint
  changes. Update it once the map is final, and say why in its comment.
- `packages/server/test/kit-houses.test.ts`: one more kit house in the land.
- Tests and shots that used the old landmark as their example: search for its
  asset name.
- A paragraph in [buildings-and-walls.md](buildings-and-walls.md).
- `npm run check`, then `npm run build -w @co-mmo/client` and
  `node scripts/bundle-budget.mjs`.

## Mistakes already made

| What went wrong | Why | Instead |
| --- | --- | --- |
| A paid painting came back with no bell and looked nothing like the tower | Paint only recolours the kit's shape | Get the shape right first, for free |
| The new shape would not have shown on the Owner's machine | Their own painted copy of a look wins over the shipped one, even when it lacks the new shape | After a look was painted locally, give a changed shape a new look id |
| The upper floors looked like flat tiled rooms | They were drawn from tiles, not from the house | Make each floor pass `fillsHouse` |
| Floor 1 was half as high as it should be | Floors used the land's 160 pixels | `liftAt` |
| The belfry was 137 pixels lower inside than outside | Floors stood at the kit's height, not the picture's | Set `storey-tops.ts` from the picture |
| The stairs' landing was blocked | The stairs were laid before the bell | Furniture first, stairs last |
| The game's download grew by the whole 3D kit | `const { K } = buildingKit` in client code | Write names in full: `buildingKit.K.H` |

## Known limits

- A ramp placed in the world editor inside a house with tall storeys keeps its
  ordinary height, so it looks too short. Use stairs.
- A building with a form of its own cannot have its doorway moved in the
  editor: the door is part of its shape.
- An open terrace on top of such a house is still drawn as plain tiles, with
  open space round it (the High Cathedral's roof).
