/**
 * The list of games the room server can run.
 * To add a game: write it in this folder, then add it to `Memories`,
 * `newMemories()` and `startGame()` below.
 */
import type { GameId } from "../../shared/types";
import type { Game, GameContext, RoundSetup } from "./game";
import { newBluffMemory, startBluff, type BluffMemory } from "./bluff";
import { newBombMemory, startBomb, type BombMemory } from "./bomb";
import { newCategoriesMemory, startCategories, type CategoriesMemory } from "./categories";
import { newFriendsMemory, startFriends, type FriendsMemory } from "./friends";
import { newImposterMemory, startImposter, type ImposterMemory } from "./imposter";
import { newEstatesMemory, startEstates, type EstatesMemory } from "./estates";
import { newFeudMemory, startFeud, type FeudMemory } from "./feud";
import { newSpiesMemory, startSpies, type SpiesMemory } from "./spies";
import { newTurnsMemory, startTurns, type TurnsMemory } from "./turns";
import { newWaveMemory, startWave, type WaveMemory } from "./wave";
import { newWerewolfMemory, startWerewolf, type WerewolfMemory } from "./werewolf";

/** What each game remembers between rounds in the same room. */
export interface Memories {
  imposter: ImposterMemory;
  friends: FriendsMemory;
  bluff: BluffMemory;
  categories: CategoriesMemory;
  bomb: BombMemory;
  werewolf: WerewolfMemory;
  spies: SpiesMemory;
  wave: WaveMemory;
  taboo: TurnsMemory;
  charades: TurnsMemory;
  draw: TurnsMemory;
  feud: FeudMemory;
  estates: EstatesMemory;
}

export function newMemories(): Memories {
  return {
    imposter: newImposterMemory(),
    friends: newFriendsMemory(),
    bluff: newBluffMemory(),
    categories: newCategoriesMemory(),
    bomb: newBombMemory(),
    werewolf: newWerewolfMemory(),
    spies: newSpiesMemory(),
    wave: newWaveMemory(),
    taboo: newTurnsMemory(),
    charades: newTurnsMemory(),
    draw: newTurnsMemory(),
    feud: newFeudMemory(),
    estates: newEstatesMemory(),
  };
}

/** Start a new round of a game. */
export function startGame(
  id: GameId,
  setup: Omit<RoundSetup<unknown>, "memory"> & { ctx: GameContext },
  memories: Memories,
): Game | null {
  switch (id) {
    case "imposter":
      return startImposter({ ...setup, memory: memories.imposter });
    case "friends":
      return startFriends({ ...setup, memory: memories.friends });
    case "bluff":
      return startBluff({ ...setup, memory: memories.bluff });
    case "categories":
      return startCategories({ ...setup, memory: memories.categories });
    case "bomb":
      return startBomb({ ...setup, memory: memories.bomb });
    case "werewolf":
      return startWerewolf({ ...setup, memory: memories.werewolf });
    case "spies":
      return startSpies({ ...setup, memory: memories.spies });
    case "wave":
      return startWave({ ...setup, memory: memories.wave });
    case "taboo":
    case "charades":
    case "draw":
      return startTurns(id, { ...setup, memory: memories[id] });
    case "feud":
      return startFeud({ ...setup, memory: memories.feud });
    case "estates":
      return startEstates({ ...setup, memory: memories.estates });
    default:
      return null;
  }
}
