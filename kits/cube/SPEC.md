# Kit spec: cube

## 1. Why this kit exists

"Help me solve this" about a real Rubik's Cube needs three things no other kit has: seeing the
learner's own cube, exact cube logic, and a layout built round one repeated act: make a turn, look,
make the next. The AI only picks a goal; the kit plans every turn itself, so the turns are never wrong.

## 2. Topics it unlocks

"Help me solve my Rubik's Cube." "Just tell me the turns." "Teach me the Sune / a T-perm / how to put
an edge in." "Make a checkerboard / a cube in a cube on mine." "What does R U R' U' do?" "Why don't
the middles move?" "What does this algorithm I found do?"

## 3. The memorable moment

They hold the cube up. An outline snaps onto it with the colour it reads on every square, the six sides
fill in, and the cube on screen is theirs. Then it says what to get done, and they do it themselves.

## 4. Component: `cube.guide`

- **Goals:** learn (beginner method, a piece at a time with why; `method: pairs` does the first two
  layers with F2L), solve (at most 22 turns), pattern,
  technique (brings their cube to the spot where the technique finishes it), moves (the AI's own
  parts, checked), play.
- **Start:** mine (camera, tapped in, or a practice cube), scrambled, solved, or scrambling moves.
- **Learner can:** press Next or space (→ too), Back (←), drag a layer, drag round it to look (it
  swings back, so "right side" stays true), scan again, and choose turns per press and speed, which
  the window keeps (`localStorage`, `exa:cube`). Their cube is kept there too for three hours, so the
  next step or lesson needn't scan again.
- **Which way round is never in doubt:** FRONT is written on the ground before the side that faces them, in every cube picture with
  turns to follow. Turning the whole cube names the colour they'll face after. When the picture turns to show a hidden piece it turns
  back by itself (`peek`), or they'd turn theirs to match and the next turn would undo it.
- **Every stage is shown, then theirs to read.** See how comes first and nothing else shows before it: the goal, then one of each
  way a piece can look, going in (`introFor`, `SHOWN` in `model/looks.ts`). Then each piece asks for what a cuber really has to spot, as small
  cubes to pick from, never as steps to read: where the white is, which way it faces, what the yellow makes. A pair asks two:
  how the two pieces look, then which turns put them in, and only one of the patterns offered works (`looks.test.ts` tries them all on 80 mixed cubes).
  The Match and corner-placing stages have nothing to spot, so they go straight to turns.
- **A pick is answered by the cube.** A wrong look says what's different; wrong turns are played, seen not to work, and undone. "Help me see it"
  lights the squares to look at and says what to look for, then "Tell me which". A piece that can't be seen from the front is shown by turning
  the picture, which turns back. Then the real turns come one at a time, each with what it does (`model/explain.ts`).
- **Progress** is the stage's name with a pip for each of its pieces, and how many are in. Pieces a mix left in place count already.
- The plan is the way it's taught, not the shortest: about 162 turns on average over 250 mixed cubes. "Solve" is the short one.
- When their cube isn't known (`own`) See how uses an example instead (`lessonFor`), labelled "An example, not
  your cube", with a way to show it on theirs. Which stages they've been shown (`led`) is kept with the lesson, not the
  window, so a new lesson starts at See how again; "Skip" skips it. `basics: false` leaves See how out; "Watch how again" brings it back.
- **What they know already:** `know: ["White cross"]` has them do that their own way before the scan, and a practice cube comes
  with it done, so the first thing taught is the next stage. A cube shown without it gets one card: scan it again, or be walked through.
- **A long way to a technique's start:** over 8 turns, they're offered the cube on screen that needs only the technique, with the setup as the other choice.
- **Doing one their own way:** "I did this one" takes their word for it: no scan after each
  piece. From then on (`own`) their cube isn't known, so the picture shows how each task should end up, turned the way
  to hold it, with "Done, what's next?". "I'm stuck, scan it" looks at the cube again and goes back to picking. Someone who wants only the turns
  sets "Show the turns" (`help`, kept per person), which leaves the picks out.
- **With a real cube in their hands, that's the one being turned.** The one on screen is locked but for the turn that's
  waiting: "I've done it", space, or making that turn on screen all mean the same, and none but one is needed. Any other
  turn springs back. While something's being pointed out, or they're working on their own, dragging only looks round it.
  A practice cube, with no other to turn, turns freely.
- **A turn off the plan:** on a practice cube, learn and solve plan again from there; set turns (technique, pattern,
  moves) spring back.
- **Publishes:** ready, scanned, stage, turns, left, solved, done.

## 4b. Component: `cube.drill` (first version)

One thing practised over and over, chosen by the agent: a topic (F2L, white cross, yellow cross, a named technique or its
own turns), which sorts of case, how many goes, how much help. `ask`: do it, name it, or spot a corner's partner by tapping.

- **Cases** (`model/drill.ts`) are worked out, never written by hand: all 41 F2L cases, sorted by what they look like, each with
  its shortest way in as whole steps. `drill.test.ts` turns every one to check it.
- **Quick on a real cube:** a case's setup is its own solution backwards, so finishing one leaves the cube ready for the
  next: 3 to 11 turns, about 8 on average, and no scan. Only what matters has a colour then, since the top is however the last go left it.
- **Help fades:** first together, second with a hint, then alone. One they had to be shown comes back two goes later. The one done together isn't scored.
- **Results** are kept in the state and told to the agent one line a go: which case, how, how long.
- On a real cube it takes their word that it's done.

## 4c. Component: `cube.look` (first version)

The agent's own pictures: pieces named by colour are lit, the rest go quiet or grey, the view turns, and a few turns play.

## 5. Scanning

- **One side at a time, any side first, any way up,** or two or three at once. What it draws on the camera
  picture is one cube with its sides joined, never loose squares, with a dot in the colour it reads on every
  square it can see (`scan/outline.svelte.ts`, `Scanner.svelte`). It goes when it isn't sure where the cube is,
  rides out one blurred look, and a dot keeps its colour until another is clearly likelier. Unsure should look
  calm, never flicker. Side chips fill in as sides are read.
- **Which way to turn:** a curved arrow round their own cube, carrying a circle in the colour of the side it
  wants, and the same thing in words. The direction is worked out from how the cube is held right now, so the
  arrow and the words can't disagree. The words name the side to show ("Show the camera the left side"), not a direction to
  turn: "turn it left" was read both ways. The arrow passes in front of the cube. It goes for one side until that side has been seen (`scan/steer.ts`), carries on the
  way it was going while anything needed lies ahead, even right round the back, and leaves a side with covered squares until the others are done.
  Someone who goes the other way twice running is followed; once is taken for a slip.
- **The camera picture stays one size** for the whole scan: room for every line and button below it is kept from the start.
- **Following the cube:** `scan/track.ts` places the whole cube in the picture (`scan/pose.ts`), not each side
  alone, so a side keeps its name while it moves. Things in the room that stay put while the cube moves are
  learnt and ignored: a poster behind someone once passed for a white side.
- **How:** `scan/tiles.ts` finds flat patches of one colour and `scan/grid.ts` fits 3 by 3 grids to them.
  Many stickerless cubes have no lines between squares, so neighbours of one colour look like one long patch:
  `tiles.ts` shares it out into two or three, `scan/shapes.ts` into any joined shape of three to eight (a finished white cross is five), and `scan/frame.ts` checks a grid against the picture (even
  squares, a change of colour at the outside edge) so it can't settle one square over.
  `scan/memory.ts` keeps what every look at a side showed, straighter views counting for more, and how the
  sides were seen to meet. One side remembered twice is joined back into one.
  `judge` in `scan/light.ts` names all the sides together: it tries every naming in the light that suits it
  best, so yellow in a warm room isn't taken for white.
  `scan/light.ts` and `scan/lab.ts` allow for the light, using the middles, which are known colours.
  `scan/pieces.ts` and `scan/solve.ts` find the likeliest real cube: every piece once, twists and swaps that
  can exist, sides turned any way. Then each square is judged again by its own side's light and against the
  others of its colour, until nothing changes. So covered or misread squares are usually worked out from the rest.
- **When it doesn't fit:** `scan/reader.ts` only says it's sure when no square is far from what was seen, no
  other real cube is about as likely, and two reads agree. An odd square or two is let by once a side has been shown
  again and the answer is the same. Otherwise it asks for the side that fits worst
  again, up to three times.
- **Last resort:** one question at a time, "What colour is this square?", with the likeliest colours to pick
  from. The cube on screen turns that side to face them, rings the square and dims the rest, and the words
  say where it is ("the top middle square of the red side"). Each answer is worked back through the whole cube (`scan/evidence.ts`), which settles others too.
  "A square is wrong", once the cube's on screen, works the same way. Putting every colour in by hand is
  for when there's no camera, or when a scan has gone on past 25 seconds.
- **Way back:** every screen has one. Over the camera: Back and Start again. On a question: Back (to the last
  answer), Scan again. On "Hold it like this": Scan again and A square is wrong.
- **Coaching:** `scan/coach.ts` says what would help: closer, more light, fingers moved off a square.
- **Private:** pictures are read in the window and dropped. Nothing is sent. "Save recording" keeps the last
  part of a scan as a file on their own computer, only when they press it.
- **Measured** with `test/scan.bench.mts`: a drawn webcam (noise, glare, fingers, tint, a moving cube) and a
  pretend learner who does what the words say. Seeds 501 to 512, 601 to 612 and 701 to 712: 33 of 36 read right, 0 wrong,
  2 asked about a square, 1 not finished in 21 seconds. Solved cubes, seeds 1 to 6: all right.
  Cubes with no lines between squares, seeds 1 to 12: all read right. With a finished white cross
  (`test/cross.bench.mts`, seeds 1 to 12): 9 read right, 0 wrong, 3 not finished; the version before read 2. Lightly
  mixed ones (8 turns, seeds 1 to 4) are harder: 1 read, 3 not finished, 0 wrong, since a colour bent round the
  middle hides where the squares are.
  With fingers always over the same squares it asks.
  `test/sway.bench.mts` has someone who stops part way, drifts back and holds it at a slant. Over 30 scans the direction changed before
  the side asked for had been seen 23 times before the rules above. Now, over 28 scans, once. All 28 were read right.
  `test/real-scan.json` holds the numbers (no pictures) from one real recording, made with an older version, of
  a stickerless cube in poor light: it reads that cube right. `test/dim-scan.json` is the same from a second
  recording, of a cube with no lines, which the version before this never finished: it reads that right too.
  A third recording, of the same cube with a poster behind it, is where the version before this went wrong:
  it named one side three ways and asked for the wrong turn. Played back now, no side is misnamed in either of
  the last two recordings, and dots change colour 5 times instead of 187, and 16 instead of 69. Green and white
  are never shown in the third, so it can't be finished. A fourth, of a cube with a finished white cross and no lines,
  took 41 seconds and sent its owner back and forth 4 times; played back now it's read right at 20 seconds, with no turning back. Not yet measured on a range of real cubes,
  cameras and rooms.
- **Not handled:** cubes with other colour schemes, picture cubes, other sizes.
