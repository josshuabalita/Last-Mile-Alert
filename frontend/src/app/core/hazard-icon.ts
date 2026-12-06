/** Line drawings on a 24 by 24 grid, matched against the alert type. */
const ICONS: [RegExp, string][] = [
  [/earthquake|landslide|avalanche/, 'M2 12h4l2-6 4 13 3-10 2 3h5'],
  [/fire/, 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 1 1 2 2 2 3 1-2 1-5 1-8z'],
  [/flood|surge|tsunami|wate/, 'M2 9q2.5-3 5 0t5 0 5 0 5 0M2 16q2.5-3 5 0t5 0 5 0 5 0'],
  [/snow|blizzard|freez|winter|^ice|spclice|frost/, 'M12 3v18M4 7.5l16 9M20 7.5l-16 9'],
  [
    /rain|thunder/,
    'M7 14a4 4 0 0 1 0-8 6 6 0 0 1 11 2 3 3 0 0 1 0 6zM8 17l-1 3M13 17l-1 3M18 17l-1 3',
  ],
  [/tornado|hurricane/, 'M3 4h18M5 8h13M8 12h9M10 16h5M11 20h2'],
  [/wind/, 'M3 8h10a2.5 2.5 0 1 0-2.5-2.5M3 12h15a2.5 2.5 0 1 1-2.5 2.5M3 16h7'],
  [/heat|cold|chill/, 'M10 5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0zM12 9v8'],
  [/fog|air|smoke/, 'M3 7h14M7 12h14M3 17h14'],
  [/amber|silver|person|missing/, 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21a8 8 0 0 1 16 0'],
  [/weather|storm/, 'M7 18a4.5 4.5 0 0 1 0-9 6 6 0 0 1 11 2 3.5 3.5 0 0 1 0 7z'],
];

const WARNING = 'M12 4 2 20h20zM12 10v4M12 17v.5';

export function hazardIcon(type: string): string {
  return ICONS.find(([pattern]) => pattern.test(type))?.[1] ?? WARNING;
}
