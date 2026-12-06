/** Every icon available to content. Icon.tsx must define all of these (enforced by its types). */
export const ICON_NAMES = [
  'check', 'arrow', 'chevron', 'menu', 'close', 'plus', 'globe', 'cloud', 'code', 'headset', 'layout',
  'mail', 'database', 'file', 'backup', 'shield', 'sliders', 'briefcase', 'bolt', 'drive', 'lock',
  'search', 'rocket', 'layers', 'sparkle', 'server', 'pin', 'migrate', 'branch', 'box', 'trend', 'mic',
] as const;

export type IconName = (typeof ICON_NAMES)[number];
