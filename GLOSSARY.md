# Skybot

The words we use for the bot's world and its chores at a Skyblock base.

## Places

**Generator**:
The block where lava and water keep making new cobblestone for the bot to mine.
_Avoid_: Cobble machine, farm

**Stand spot**:
Where the bot stands while it does a chore: mining the **Generator**, or tending the **Tree spot**.

**Tree spot**:
The block where the bot's oak sapling grows into a tree, and where it replants after chopping.
_Avoid_: Tree farm, sapling spot

**Storage chest**:
The chest or barrel the bot **Stores** into. It can be the same container as the **Tools chest**.
_Avoid_: Output chest

**Tools chest**:
The chest or barrel the bot takes a **Spare pickaxe** from and puts a **Worn pickaxe** back into.

**Crafting table**:
A crafting table in the bot's reach, where it makes a new stone pickaxe when there's no **Spare pickaxe**.
_Avoid_: Workbench

**Layout**:
Where the **Generator**, **Tree spot**, **Stand spots** and chests are at one base.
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

**Pickaxe craft**:
Making a stone pickaxe at the **Crafting table** from 3 cobblestone and 2 sticks, taken from the inventory or the **Storage chest**. Missing sticks are made from planks, and missing planks from a log, always the minimum, using leftovers first. The bot tries it after a **Pickaxe swap** finds no **Spare pickaxe**.

**Pickaxe supply**:
Getting the bot a usable pickaxe: the best one it holds, else a **Pickaxe swap**, else a **Pickaxe craft**. It **Stores** on every chest visit, and does it all in one visit when the **Storage chest** is also the **Tools chest**.

**Halt**:
The bot stopping a chore on its own because something needs you, and saying why in chat.
_Avoid_: Crash, abort
