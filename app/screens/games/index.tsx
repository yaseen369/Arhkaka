/** Picks the screen for whichever game is running. */
import type { GameProps } from "../../gameUi";
import { BluffScreen } from "./Bluff";
import { BombScreen } from "./Bomb";
import { EstatesScreen } from "./Estates";
import { CategoriesScreen } from "./Categories";
import { FeudScreen } from "./Feud";
import { FriendsScreen } from "./Friends";
import { ImposterScreen } from "./Imposter";
import { SpiesScreen } from "./Spies";
import { TurnsScreen } from "./Turns";
import { WaveScreen } from "./Wave";
import { WerewolfScreen } from "./Werewolf";

export function GameScreen(props: GameProps) {
  switch (props.state.game?.id) {
    case "imposter":
      return <ImposterScreen {...props} />;
    case "friends":
      return <FriendsScreen {...props} />;
    case "bluff":
      return <BluffScreen {...props} />;
    case "categories":
      return <CategoriesScreen {...props} />;
    case "bomb":
      return <BombScreen {...props} />;
    case "werewolf":
      return <WerewolfScreen {...props} />;
    case "spies":
      return <SpiesScreen {...props} />;
    case "wave":
      return <WaveScreen {...props} />;
    case "taboo":
    case "charades":
    case "draw":
      return <TurnsScreen {...props} />;
    case "feud":
      return <FeudScreen {...props} />;
    case "estates":
      return <EstatesScreen {...props} />;
    default:
      return null;
  }
}
