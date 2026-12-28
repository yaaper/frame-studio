---
name: style-terminal
description: The Terminal look. A warm dark text screen with a prompt, a hesitating cursor, answers, bars and pictures made of characters. Load for any project whose style is terminal.
---
# Terminal

**What it is.** A conversation with a machine, and nothing else on the screen. What is typed, how fast, and where it stops tells us who is sitting there. The picture made of signs is the answer that words could not give.

**The screen.** Warm black, `#251c17` in the middle and `#17110e` outside, darker in the corners. A copy of the screen, blurred by 20 px and laid over it with `screen`, is the glow. No scan lines, no flicker, no noise, no frame around it.

**Colour.** Cream `#f3e6cf` for the person, warm light `#ffcf7d` for the machine and the cursor, dim brown `#a08a76` for what the system says by itself. In pictures one or two calm colours more, sea green or brick. Never green on black.

**Lettering.** `screenType()` from `reference/example.html` draws every sign as one line of even width, all equally wide, and bends them with the glass. `size` is the width of one sign: 47 for the conversation (18 signs across), 42 for a long answer, 31 for the system. Never smaller for words. Small letters, short sentences, a full stop. Keep the text in elements with a `data-el` and read it from there, so that it can be changed.

**Typing.** Give every sign its own second. 0.08 to 0.14 s inside a word, 0.4 to 0.6 s where somebody thinks, once a word taken back. The machine is even: 0.03 to 0.1 s for each sign, after a pause that is a little too long. The cursor blinks while it waits and stands while somebody types.

**Pictures.** A grid of 54 by 36 signs, 20 by 33 px each. Work out for every cell what stands there: `#` for dark walls, `:` for light ones, `/ \ | ^` for edges, `~ - .` for water. Dense signs are bright, thin ones dim. The picture is there from the first frame, dark, and one thing in it changes. Moving parts change their signs, not their place.

**What is typed** has to be possible and harmless: a question, a search, the name of a file. No real addresses, no passwords, no commands that could damage a computer if somebody copied them. For a product use only commands and output that exist.

**Camera.** None, or a slow zoom to 1.04.

**Joins.** Cuts. The screen may be cleared line by line.

**Mistakes.** Rain of letters. Walls of code nobody can read. Text that appears all at once. Red warnings with a skull. A bar that fills evenly: let it stop at two thirds.
