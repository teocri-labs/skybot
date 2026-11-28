# Skybot

The words we use for the bot's world and its chores at a Skyblock base.

## Places

**Generator**:
The block where lava and water keep making new cobblestone for the bot to mine.
_Avoid_: Cobble machine, farm

**Stand spot**:
Where the bot stands while it mines the **Generator**.

**Storage chest**:
The chest or barrel the bot **Stores** into. It can be the same container as the **Tools chest**.
_Avoid_: Output chest

**Tools chest**:
The chest or barrel the bot takes a **Spare pickaxe** from and puts a **Worn pickaxe** back into.

**Layout**:
Where the **Generator**, **Stand spot** and chests are at one base.
_Avoid_: Map, config

## Items

**Tool**:
Any item that wears out with use, like a pickaxe. The bot keeps its tools and never **Stores** them.

**Worn pickaxe**:
A pickaxe with 10 uses or fewer left. The bot stops using it, so it never breaks in the bot's hand.

**Spare pickaxe**:
A pickaxe in the **Tools chest** with more than 10 uses left.

## Chores

**Store**:
Putting everything except **Tools** into the **Storage chest**.
_Avoid_: Deposit, dump, unload

**Pickaxe swap**:
Putting **Worn pickaxes** back into the **Tools chest** and taking out the best **Spare pickaxe**.

**Halt**:
The bot stopping a chore on its own because something needs you, and saying why in chat.
_Avoid_: Crash, abort
