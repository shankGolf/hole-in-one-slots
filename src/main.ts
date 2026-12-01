import "@fontsource/cinzel/700.css";
import "@fontsource/cinzel/900.css";
import "@fontsource/oswald/500.css";
import "@fontsource/oswald/700.css";
import "./styles.css";
import { Game } from "./ui/game";

const game = new Game();
void document.fonts.ready.then(() => game.resize());
