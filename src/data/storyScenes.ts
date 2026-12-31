import { NAMES } from '../config/names';
import type { DialogueLine } from '../game/world/types';

export const OPENING_SCENE: DialogueLine[] = [
  {
    speaker: 'Prologue',
    text: `They say six great bells keep the tide and memory steady. Nobody talks about the Seventh—because it forgot how to ring.`,
  },
  {
    speaker: NAMES.heroes.rowan.full,
    portrait: './assets/sprites/rowan/portraits/neutral.png',
    text: `Rain again. And my apprentice's bell keeps humming whenever I walk east… toward where ${NAMES.places.vanishedVillage} used to be.`,
  },
  {
    speaker: NAMES.heroes.rowan.full,
    portrait: './assets/sprites/rowan/portraits/neutral.png',
    text: `Ask anyone in ${NAMES.places.town} about the willow mill and they look at you like you've swallowed swamp-mist. Am I losing my mind?`,
  },
  {
    speaker: NAMES.heroes.tamsin.full,
    portrait: './assets/sprites/tamsin/portraits/neutral.png',
    text: `If you're losing your mind, save me a seat. I rode out of ${NAMES.places.vanishedVillage} three weeks ago—and now the road stops in empty reeds.`,
  },
  {
    speaker: NAMES.heroes.tamsin.full,
    portrait: './assets/sprites/tamsin/portraits/neutral.png',
    text: `Grab your boots, bell-boy. Let's check ${NAMES.places.interiorInn}, talk to the town, and climb ${NAMES.places.dungeon} before it erases us too.`,
  },
];

export const QUIET_MOMENT_SCENE: DialogueLine[] = [
  {
    speaker: NAMES.heroes.rowan.full,
    portrait: './assets/sprites/rowan/portraits/neutral.png',
    text: `Wait—listen. Up here, even the rain stops tapping the glass.`,
  },
  {
    speaker: NAMES.heroes.tamsin.full,
    portrait: './assets/sprites/tamsin/portraits/neutral.png',
    text: `…My mother kept a blue ribbon tied to the willow-mill gate. Funny what stays sharp when the world tries to rub everything else out.`,
  },
  {
    speaker: NAMES.heroes.rowan.full,
    portrait: './assets/sprites/rowan/portraits/neutral.png',
    text: `My master said every bell remembers the voice of whoever cast it. As long as we remember them, ${NAMES.concepts.silence} can't keep them.`,
  },
  {
    speaker: NAMES.heroes.tamsin.full,
    portrait: './assets/sprites/tamsin/portraits/neutral.png',
    text: `Heh. Fair enough. Try not to die before we get our ribbon back, apprentice.`,
  },
];

export const CLOSING_SCENE: DialogueLine[] = [
  {
    speaker: NAMES.places.dungeon,
    text: `A single clear note rolls down the wet valley. The iron crack closes. Above the canal, the rain thins—then breaks into warm copper dawn.`,
  },
  {
    speaker: NAMES.heroes.rowan.full,
    portrait: './assets/sprites/rowan/portraits/neutral.png',
    text: `Listen! Down in ${NAMES.places.town}… people are calling out to the barges. They remember ${NAMES.places.vanishedVillage}!`,
  },
  {
    speaker: NAMES.heroes.tamsin.full,
    portrait: './assets/sprites/tamsin/portraits/neutral.png',
    text: `Don't celebrate yet. Hear that faint answer from beyond the coast?`,
  },
  {
    speaker: NAMES.heroes.rowan.full,
    portrait: './assets/sprites/rowan/portraits/neutral.png',
    text: `That wasn't an echo… Six other bells just rang back. Something out past the sea is waking up.`,
  },
];
