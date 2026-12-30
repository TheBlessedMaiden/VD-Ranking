import { ImageResponse } from '@vercel/og';

const fonts = {};
const sources = (w) => [
  `https://cdn.jsdelivr.net/fontsource/fonts/inter@5.0.8/latin-${w}-normal.woff`,
  `https://unpkg.com/@fontsource/inter@5.0.8/files/inter-latin-${w}-normal.woff`,
];
async function getFont(weight) {
  if (fonts[weight]) return fonts[weight];
  for (const url of sources(weight)) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      if (new TextDecoder().decode(buf.slice(0, 4)) === 'wOFF') {
        fonts[weight] = buf;
        return buf;
      }
    } catch {}
  }
  throw new Error('Could not download the font (weight ' + weight + ')');
}

async function dataUri(url) {
  if (!/^https?:\/\//.test(url || '')) return null;
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    const ct = (r.headers.get('content-type') || '').split(';')[0];
    if (!/^image\/(png|jpe?g|gif)$/.test(ct)) return null;
    return `data:${ct};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
  } catch {
    return null;
  }
}

const PANEL = 'rgba(0,0,0,0.38)';
const COLORS = { up: '#57f287', down: '#ff5a67', flat: '#ffffff', info: '#fee75c' };

const h = (style, children) => ({
  type: 'div',
  props: { style: { display: 'flex', ...style }, children },
});
const T = (text, size, color = '#ffffff', weight = 400, extra = {}) =>
  h({ fontSize: size, color, fontWeight: weight, justifyContent: 'center', textAlign: 'center', ...extra }, String(text));
const img = (src, size, style = {}) => ({
  type: 'img',
  props: { src, width: size, height: size, style: { objectFit: 'contain', ...style } },
});
const panel = (style, children) =>
  h({ background: PANEL, borderRadius: 12, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', ...style }, children);
const circle = () => h({ width: 26, height: 26, borderRadius: 13, border: '5px solid #ff5a67' });

const row = (label, value, color = '#ffffff') =>
  h({ background: PANEL, borderRadius: 10, padding: '0px 18px', height: 62, justifyContent: 'space-between', alignItems: 'center' }, [
    T(label, 24, '#f2b8bd'),
    T(value, 24, color, 700),
  ]);

function column(q, i, hasBan, avatar, icon) {
  const g = (k) => q.get(k + i) || '';
  const mods = (k) => g(k).split('|').filter(Boolean).join(', ') || '—';
  const color = COLORS[g('c')] || '#ffffff';

  return h({ flexDirection: 'column', width: 466, gap: 10 }, [
    panel({ height: 250, gap: 6 }, [
      ...(avatar ? [img(avatar, 140, { borderRadius: 14 })] : []),
      T(g('n').slice(0, 18), 34, '#ffffff', 700),
      T(g('e'), 26, '#f2b8bd'),
    ]),
    row('Buffs', mods('b'), g('b') ? '#57f287' : '#ffffff'),
    row('Debuffs', mods('d'), g('d') ? '#ff5a67' : '#ffffff'),
    ...(hasBan ? [row('Banned', g('k') || '—')] : []),
    panel({ height: 210, gap: 6 }, [
      T(q.get('lb') || '', 22, '#f2b8bd'),
      T(g('l'), 32, color, 700),
      ...(icon ? [img(icon, 80)] : []),
      T(g('s').replace('➡️', '»'), 24, '#ffffff', 700),
    ]),
  ]);
}

// modifier and ban screens
function waiting(q, stage) {
  const g = (k) => q.get(k) || '';
  const player = (i) => {
    const ready = g('o' + i) === '1';
    return panel({ width: 466, height: 220, gap: 10 }, [
      T(g('n' + i).slice(0, 18), 34, '#ffffff', 700),
      T(g('e' + i), 26, '#f2b8bd'),
      T(ready ? (stage === 'bans' ? 'BAN LOCKED' : 'LOCKED IN') : 'Choosing...', 32, ready ? '#57f287' : '#fee75c', 700),
    ]);
  };
  const info =
    stage === 'mods'
      ? panel({ height: 250, gap: 10 }, [
          T('Picks stay hidden until both players are ready', 26),
          T(`Debuffs: more Elo if you win (x${g('hm')})`, 28, '#ff5a67', 700),
          T('x0.5 HP  •  x2 damage taken', 24, '#f2b8bd'),
          T(`Buffs: less Elo if you win (x${g('bm')})`, 28, '#57f287', 700),
          T('x1.5 HP  •  x1.5 damage', 24, '#f2b8bd'),
        ])
      : panel({ height: 130, gap: 10 }, [
          T('Each player bans one character', 32, '#ffffff', 700),
          T('Bans stay hidden until both players have chosen', 24, '#f2b8bd'),
        ]);
  return [info, h({ gap: 12 }, [player(1), player(2)])];
}

export async function GET(req) {
  try {
    // keep "+" as a plus sign instead of turning it into a space
    const q = new URL(req.url.replace(/\+/g, '%2B')).searchParams;
    const hasBan = !!(q.get('k1') || q.get('k2'));
    const stage = q.get('st');
    const height = stage === 'mods' ? 614 : stage === 'bans' ? 494 : hasBan ? 818 : 746;
    const avatar = (i) => dataUri((q.get('av' + i) || '').replace(/\.(webp|gif)/, '.png'));

    const [regular, bold, av1, av2, ic1, ic2] = await Promise.all([
      getFont(400),
      getFont(700),
      avatar(1),
      avatar(2),
      dataUri(q.get('ri1')),
      dataUri(q.get('ri2')),
    ]);

    const title =
      stage === 'mods' ? 'MODIFIERS' : stage === 'bans' ? 'BAN PHASE' : (q.get('lb') || '').includes('stake') ? 'RANKED MATCH' : 'MATCH RESULT';
    const body = stage
      ? waiting(q, stage)
      : [h({ gap: 12 }, [column(q, 1, hasBan, av1, ic1), column(q, 2, hasBan, av2, ic2)])];

    const image = new ImageResponse(
      h(
        {
          width: 1000,
          height,
          boxSizing: 'border-box',
          background: 'linear-gradient(135deg, #b3131f 0%, #5a0b14 45%, #0d0d10 100%)',
          border: '8px solid #e63946',
          borderRadius: 44,
          flexDirection: 'column',
          padding: 20,
          gap: 12,
          fontFamily: 'Inter',
        },
        [
          panel({ height: 64, flexDirection: 'row', gap: 18 }, [circle(), T(title, 36, '#ffffff', 700, { letterSpacing: 3 }), circle()]),
          ...body,
        ]
      ),
      {
        width: 1000,
        height,
        fonts: [
          { name: 'Inter', data: regular, weight: 400, style: 'normal' },
          { name: 'Inter', data: bold, weight: 700, style: 'normal' },
        ],
      }
    );

    const buf = await image.arrayBuffer();
    return new Response(buf, {
      headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=60' },
    });
  } catch (e) {
    return new Response('Card error: ' + (e && e.stack ? e.stack : String(e)), {
      status: 500,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }
}
