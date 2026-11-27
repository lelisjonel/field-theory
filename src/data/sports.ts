export type SportId = 'basketball' | 'tennis' | 'soccer' | 'volleyball';

export const site = {
  name: 'Field Theory',
  tagline: 'Sports in motion',
  description:
    'A multi-sport club for basketball, tennis, soccer and volleyball. Courts, coaching and leagues for every level.',
  email: 'hello@example.com',
  address: ['Placeholder Avenue 26', 'Your City'],
};

// Footer credits: this site is a portfolio concept
export const author = {
  name: 'Jonel Lelis',
  url: 'https://jonel.dev',
  source: 'https://github.com/lelisjonel/field-theory',
  stack: 'Astro · GSAP · Three.js · Lenis',
};

export const sports: {
  id: SportId;
  index: string;
  name: string;
  kicker: string;
  line: string;
  accent: string;
  stats: { value: number; suffix: string; label: string }[];
}[] = [
  {
    id: 'basketball',
    index: '01',
    name: 'Basketball',
    kicker: 'Hardwood',
    line: 'Every possession is a decision made in under a second. Read it, make it, get back on defense.',
    accent: '#ff6a1f',
    stats: [
      { value: 28, suffix: 'm', label: 'Court length' },
      { value: 24, suffix: 's', label: 'Shot clock' },
      { value: 3.05, suffix: 'm', label: 'Rim height' },
    ],
  },
  {
    id: 'tennis',
    index: '02',
    name: 'Tennis',
    kicker: 'Clay & hard court',
    line: 'A rally is a conversation spoken at full speed. Footwork first, then the swing.',
    accent: '#d2ec3f',
    stats: [
      { value: 23.77, suffix: 'm', label: 'Court length' },
      { value: 0.914, suffix: 'm', label: 'Net at center' },
      { value: 6, suffix: '', label: 'Courts on site' },
    ],
  },
  {
    id: 'soccer',
    index: '03',
    name: 'Soccer',
    kicker: 'The pitch',
    line: 'Ninety minutes, one ball, and twenty-two ideas of what happens next.',
    accent: '#2ed47c',
    stats: [
      { value: 105, suffix: 'm', label: 'Pitch length' },
      { value: 90, suffix: "'", label: 'Full time' },
      { value: 11, suffix: '', label: 'Per side' },
    ],
  },
  {
    id: 'volleyball',
    index: '04',
    name: 'Volleyball',
    kicker: 'The net',
    line: 'Three touches to turn a desperate dig into a highlight. Nobody plays it alone.',
    accent: '#4a82ff',
    stats: [
      { value: 18, suffix: 'm', label: 'Court length' },
      { value: 2.43, suffix: 'm', label: 'Net height' },
      { value: 6, suffix: '', label: 'Per side' },
    ],
  },
];

export const sportById = Object.fromEntries(sports.map((s) => [s.id, s])) as Record<SportId, (typeof sports)[number]>;

export const moments: { sport: SportId; number: string; title: string; text: string; meta: string }[] = [
  { sport: 'basketball', number: '0.4', title: 'Buzzer beater', text: 'Released with 0.4 on the clock. Nothing but net.', meta: 'Q4 · 00:00.4' },
  { sport: 'tennis', number: '40–AD', title: 'Match point', text: 'Twenty-seven shots, one line call, one roar.', meta: 'Set 5 · 6–5' },
  { sport: 'soccer', number: "90+3'", title: 'Late winner', text: 'Stoppage time, a near-post flick, and the whole stand on its feet.', meta: 'Final' },
  { sport: 'volleyball', number: '25–23', title: 'Last rally', text: 'A dig off the floor turned into a cross-court kill.', meta: 'Set 5' },
  { sport: 'basketball', number: '3PT', title: 'Corner three', text: 'Swing, swing, catch, shoot. The bench is up before it drops.', meta: 'Q2 · 03:12' },
  { sport: 'soccer', number: '1v1', title: 'Penalty save', text: 'Wait, wait, dive. The keeper guessed right.', meta: 'Shootout' },
];

export const programs: { name: string; who: string; text: string; when: string; sport: SportId }[] = [
  { name: 'Academy', who: 'Ages 6–17', text: 'Foundations in all four sports, coached in small groups that rotate every term.', when: 'Weekdays · 4–6 PM', sport: 'basketball' },
  { name: 'League', who: 'Adults', text: 'Eight-week seasons with refs, standings, stats and a finals night.', when: 'Seasonal', sport: 'soccer' },
  { name: 'Performance', who: 'Competitive', text: 'Strength, speed and film sessions with coaches who have played at the top level.', when: 'By application', sport: 'tennis' },
  { name: 'Open Court', who: 'Everyone', text: 'Book a court, grab a ball, play. No membership needed.', when: 'Daily · 6 AM–11 PM', sport: 'volleyball' },
];
