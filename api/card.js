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

const h = (style, children) => ({
  type: 'div',
  props: { style: { display: 'flex', ...style }, children },
});
const t = (text, size, color, weight = 400) =>
  h(
    { fontSize: size, color, fontWeight: weight, textAlign: 'center', justifyContent: 'center' },
    String(text)
  );

const COLORS = { up: '#3ba55d', down: '#ed4245', flat: '#b5bac1', info: '#fee75c' };

const cell = (style, kids) =>
  h(
    {
      background: '#2b2d31',
      borderRadius: 18,
      padding: 16,
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      ...style,
    },
    kids
  );

const list = (items, color) =>
  items.length ? items.map((x) => t(x, 30, color, 700)) : [t('—', 30, '#6d6f78', 700)];

function column(q, i, hasBan) {
  const g = (k) => q.get(k + i) || '';
  const split = (s) => s.split('|').filter(Boolean);
  const cells = [
    cell({ height: 100, flexDirection: 'row' }, [
      t(g('n').slice(0, 18), 38, '#ffffff', 700),
      h({ marginLeft: 12, fontSize: 30, color: '#b5bac1' }, `(${g('e')})`),
    ]),
    cell({ height: 290, gap: 4 }, [
      t('Buffs:', 30, '#57f287', 700),
      ...list(split(g('b')), '#57f287'),
      h({ height: 14 }),
      t('Debuffs:', 30, '#ed4245', 700),
      ...list(split(g('d')), '#ed4245'),
    ]),
  ];
  if (hasBan) {
    cells.push(cell({ height: 120 }, [t('Banned:', 28, '#b5bac1'), t(g('k'), 34, '#ffffff', 700)]));
  }
  cells.push(
    cell({ height: 150, gap: 4 }, [
      t(q.get('lb') || '', 28, '#b5bac1'),
      t(g('l'), 34, COLORS[g('c')] || '#ffffff', 700),
      t(g('s'), 28, '#b5bac1'),
    ])
  );
  return h({ flexDirection: 'column', flex: 1, gap: 12 }, cells);
}

export async function GET(req) {
  try {
    const q = new URL(req.url).searchParams;
    const hasBan = !!(q.get('k1') || q.get('k2'));
    const height = 24 + 100 + 12 + 290 + 12 + 150 + (hasBan ? 132 : 0);
    const [regular, bold] = await Promise.all([getFont(400), getFont(700)]);
    const image = new ImageResponse(
      h(
        {
          width: 1000,
          height,
          background: '#1e1f22',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'Inter',
        },
        [h({ width: 976, height: height - 24, gap: 12 }, [column(q, 1, hasBan), column(q, 2, hasBan)])]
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
