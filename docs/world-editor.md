# The world editor

The Owner and Stewards change the lands from inside the game: the **Edit
world** button on the HUD opens edit mode. This page says how it works for
the person editing. How it is built is in `docs/architecture.md` (the world
editor), and the plan it was built from is the World Editor Redesign
proposal (https://claude.ai/code/artifact/QwzvrLNrhdy6J6w6hBWvRR).

## Edit mode

Edit mode takes over the screen. The game's HUD, chat and windows of play
step back (**Chat** in the status strip brings the chat back), and your
character stays where they stand: the camera is free of them. Around the
world:

- **The top bar**: the land being edited, the camera (World or Plan), the
  floor shown, the hour and weather to see the land in (only you see them),
  the Tiles and Hitboxes marks, the drafts pill with **Publish**, and
  **Done**.
- **The rail** on the left: six groups of tools, each with a letter. Press
  the letter again for the group's next tool.

  | Key | Group | Tools |
  | --- | --- | --- |
  | V | Select | Select, Copy and paste |
  | G | Ground | Paint, Scenery, Road |
  | B | Build | Kit building, Building, House, Wall, Storey, Stairs |
  | F | Furnish | Furniture, Set piece, Light |
  | L | Life | Person, Monsters, Gathering |
  | P | Places | Bookmark, Land settings |

  A tool a wish adds that no group names goes under **More** (M).
- **The options bar** above the world: the chosen group's tools.
- **The panel** on the right: the tool's settings, what Select picked, or,
  with Select and nothing picked, the land itself. Drag its left edge to
  make it wider or narrower. This browser remembers the width, and a double
  click puts it back.
- **The status strip** at the bottom: what is under the pointer (and, for a
  tool that makes something, whether it fits there), the last thing that
  happened, Back to me, Bring me here, Chat, Keys, Undo and Redo.

## Two cameras

**Tab** switches between them, as do **World** and **Plan** in the top bar.

- **World**: the game's own view. Pan with W A S D or the arrow keys (Shift
  to go faster) or a right drag, zoom with the wheel or + and −, and press
  **Home** to come back to your character. A tool that makes something shows
  a see-through ghost of it under the pointer before anything is sent.
- **Plan**: any land from above, even one far from where you stand, on any
  floor, coloured by tile. It has its own land menu (workshop lands too),
  zoom, and Tiles, Hitboxes, Spots and People layers. The same tools, panel
  and drafts work here. The Art Studio's **Map editor** tab opens the game
  straight into the Plan camera.

## Buildings drawn tile by tile

**Building** (under Build) draws a building of any shape. Its **Draw** setting
says what the next stroke draws:

- **A new building**: drag over tiles, as a rectangle or freely. Its walls,
  windows, a doorway and the stairs between its storeys follow the outline.
  Tick **Lift it on pillars** to stand it over open ground.
- **More of a storey**: start on or beside a building and drag over the tiles
  to add. With the floor just above a building shown, this draws its next
  storey, which may be smaller, bigger or a different shape. Where it reaches
  out over the ground more than two tiles, it gets pillars.
- **Take tiles away**: from the storey on the floor shown. Tiles taken from
  the middle make a courtyard; taking a top storey's last tile takes the
  storey off.
- **Pillar**, **Doorway** and **Windows**: click a tile to put one in, and
  click it again to take it away. At a corner, **R** turns the side it goes on.
  A doorway takes two tiles and belongs to the ground storey.
- **Roof**: click a building to change the roof over the floor shown, from flat
  with a parapet to slopes that climb from every wall, or back.
- **Tower**: click a tile at a corner or along a wall to stand one there, round
  or square, 2 or 4 tiles wide, with a pointed roof, a dome or battlements. It
  is solid, goes up from the ground, and rises one to three storeys above the
  building beside it; when that grows, so does the tower. Click a tower to take
  it away. It cannot stand in front of a doorway.
- **Dome**: click where its middle goes on the flat roof over the floor shown.
  It takes 3 to 6 tiles each way with nothing else on them. Click it again to
  take it away.
- **Chimney**: click a tile to stand one on that roof, on a flat part, one
  slope or a straight ridge. Click it again to take it away.

To build a small castle: draw a new building, set the floor stepper to 1 and
draw **More of a storey** over its back, go back to the ground and put a
**Tower** on each front corner, then a **Dome** on the back's roof from floor 1.

The building opens up on the floor shown while you draw on it. Thin lines show
the walls it will have, and they turn red when it would not hold together; the
status strip says why. Windows you placed by hand stay when the outline changes
elsewhere. Every stroke is one change, so Undo takes back one stroke. Select
picks the whole building: **Look, storeys and roof** changes those, and **Draw on it**
goes back to the tool. Furniture inside stays while it still fits.

## Stairs, ladders and ramps

**Stairs** (under Build) lays a way up from a floor to the one above. Its
**What** setting picks Stairs, a Ladder (monsters cannot climb it) or a
Ramp. **R** turns which way it climbs, and Shift R turns it back.

A ramp is 1 tile wide and 1 to 3 long, in stone, wood or earth. One a single
tile long is stepped onto from any side and rises north or west; a longer one
is walked on and off at its two ends. It stands on
the lower floor only, rising toward the floor above, and needs open floor in
front of both ends. Its ghost shows the ramp's tiles and, a shade apart, the
two landings: where you stand before walking up, and where you arrive on top.
Select names a ramp from any of its tiles ("A ramp, 3 long, rising north"),
and taking it away gives back the floor it stood on. The Checks panel warns
when a wall later blocks its top. The testbed's bookmark G6-F shows one.

## Walls on one side of a tile

**Wall** (under Build) stands an upright wall on one side of each tile you
drag over, in a building's look, a storey high or half that. The tiles stay
open; only the line between them is closed, so nobody walks through it.
**R** turns the side (north, east, south, west), and **Shift R** turns it
back; a thin outline along the tile under the pointer shows the side. Choose
**Line** as the shape for a straight run. Tick **Take walls down instead** and
drag again to take walls away. A wall standing in front of your character
turns see-through so it never hides them. With **Hitboxes** on, each wall shows a thin red band along its
edge: the part that stops you, not a whole tile.

**Changing one wall.** With Select, point near a wall's side of the tile
(within a fifth of a tile) and click: that one wall is picked and outlined.
Its **Look and height** fold changes its look and height, for **this wall
only** or **the whole run** it was stood with in one drag (the `wall-look`
edit, named by tile, side and floor, so it survives other edits, goes
through drafts and Publish, and undoes like any edit). Move, Copy and Take
away work on a picked wall too. **Alt-click** a wall with the Wall tool to
copy its look and height into the tool (an eyedropper).

**One wall tile of a building or storey.** Select on a wall tile of a walled
building or storey (a cave, a tomb, any floor off the ground) picks that
tile ("Cave rock wall tile"); its **Look and height** fold gives it a look
of its own. A kit house's walls change together, so Select picks the whole
house there and says so; change its look in **Look and size**.

## Select first, then change

Select (V) picks the smallest thing on a tile: a bookmark, spot, person,
monster's home, piece, stairs, storey or building, or the wall on the side
of the tile the pointer is near. The panel then says what
it is and holds what can be done to it: **Move** (M), **Copy** (Ctrl C),
**Take away** (Delete), and a fold for each kind of change that fits it
(look and size, floors above and below, a monster's level and hours, a
patrol path, a quest). Dragging over bare ground with Select copies that
area for Copy and paste. Clicking a monster as it wanders picks its home.
A monster's size and loot are not changed here: they belong to its whole
kind, so every monster of a kind stays the same size wherever it lives. The
home's **Size and loot in God's View** link opens that monster's card on
God's View's **Monsters** tab in a new tab.

**Turning a piece.** A picked set piece, piece of furniture or landmark (the
standing stones the land was made with, too) has a **Way it stands** fold, the
same four ways the Set piece tool offers: towards us or away, as painted or
mirrored. Choose one and press **Turn it**, or press **R** (Shift R turns it
back) to turn it at once. Each turn is a draft like any other change. A
mirrored way swaps the tiles it blocks across and deep, its picture's foot
kept where it was, so a turn that would reach a wall or something else is
refused until it is moved. Away from us shows its own painted picture from
behind when the Art Studio has one, and the picture towards us until then.

## The land panel

With nothing picked, the panel shows the land in five tabs:

- **Changes**: the drafts only editors see, what is published, and what the
  land was built with. Hover a row to outline it, and press Go to look at it.
- **Places**: the land's bookmarks, and **Bookmark this view** (Ctrl D).
- **Checks**: what is wrong with the land: shapes that do not hold, places
  players cannot walk to, pictures not painted yet. The checks run again
  after each change, and the places they name are marked red.
- **Architect**: the AI Map Architect. Say in plain words what to change. It
  proposes steps, the server checks each one, and they are marked on the land
  (cyan on the plan) for you to tick before anything is made. Typing a
  sentence in the finder asks it too.
- **Land**: the land's weather and where players arrive, making a workshop
  land (a blank land off the map to build and try things in), and saving the
  land's edits to a file or laying edits from one.

## Drafts

New changes are drafts that only editors see, until **Publish**. The
drafts pill's menu throws them away (Redo brings them back) or makes your
changes go live at once.

## Keys

Press **?** (or **Keys** in the status strip) for the sheet of every key.
**R** turns the Wall tool's side, or the way a picked piece stands.
**Ctrl K** or **/** opens the finder: type a few letters to choose a tool,
go to a bookmark or do one of the editor's actions. **Esc** first stops what
a tool is part way through, then closes the editor.

Phones get a short note instead: the editor needs a bigger screen.
