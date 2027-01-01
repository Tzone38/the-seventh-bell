/** Inline SVG icons, drawn for this project. They inherit the surrounding text colour. */
const PATHS = {
  coin: '<circle cx="8" cy="8" r="6.2"/><path d="M8 4.6c-1.5 0-2.3 1.2-2.3 2.7v1.5L5 10h6l-.7-1.2V7.3C10.300 5.800 9.500 4.600 8 4.600z" fill="currentColor" stroke="none"/><circle cx="8" cy="11.300" r=".9" fill="currentColor" stroke="none"/>',
  shield: '<path d="M8 1.8 13 3.600v4c0 3.200-2.100 5.500-5 6.600-2.900-1.100-5-3.400-5-6.600v-4z"/>',
  sword: '<path d="M13.500 2.500 6.500 9.500M13.500 2.500l-3 .4-5.300 5.300 2.600 2.600 5.300-5.300zM3.600 8.400l4 4M5.200 10.800l-2.700 2.700"/>',
  spark: '<path d="M8 1.500 9.600 6.400 14.500 8 9.600 9.600 8 14.500 6.400 9.600 1.500 8l4.900-1.600z"/>',
  bag: '<path d="M4.500 6h7l1.300 7.500H3.200zM5.800 6V4.300a2.200 2.200 0 0 1 4.400 0V6"/>',
  timing: '<circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="2.600"/>',
  sound: '<path d="M2.500 6v4h2.700L8.500 13V3L5.200 6zM11 5.500a3.500 3.500 0 0 1 0 5M12.800 3.700a6 6 0 0 1 0 8.600"/>',
  mute: '<path d="M2.500 6v4h2.700L8.500 13V3L5.200 6zM11 6l3.500 4M14.500 6 11 10"/>',
  flee: '<path d="M6.500 3h-4v10h4M6 8h8M11 5l3 3-3 3"/>',
  menu: '<path d="M2.500 4.500h11M2.500 8h11M2.500 11.500h11"/>',
  bell: '<path d="M8 2.200c-2.500 0-3.800 1.900-3.800 4.300v2.600L2.800 11.400h10.400l-1.400-2.300V6.500c0-2.400-1.300-4.300-3.800-4.300zM6.700 13.400a1.400 1.400 0 0 0 2.600 0"/>',
  swap: '<path d="M2.500 5.500h10M10 3l2.500 2.500L10 8M13.500 10.500h-10M6 8l-2.500 2.500L6 13"/>',
} as const;

export type IconName = keyof typeof PATHS;

export function icon(name: IconName): string {
  return `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">${PATHS[name]}</svg>`;
}
