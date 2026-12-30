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
    const b64 = Buffer.from(await r.arrayBuffer()).toString('base64');
    return `data:${ct};base64,${b64}`;
  } catch {
    return null;
  }
}

async function avatarData(url, id) {
  let d = await dataUri((url || '').replace(/\.(webp|gif)/, '.png'));
  if (!d && /^\d+$/.test(id || '')) {
    const n = Number((BigInt(id) >> 22n) % 6n);
    d = await dataUri(`https://cdn.discordapp.com/embed/avatars/${n}.png`);
  }
  return d;
}

const h = (style, children) => ({
  type: 'div',
  props: { style: { display: 'flex', ...style }, children },
});
const T = (text, size, color, weight = 400, extra = {}) =>
  h({ fontSize: size, color, fontWeight: weight, ...extra }, String(text));

const row = (label, value, size = 30) =>
  h(
    {
      flex: 1,
      justifyContent: 'space-between',
      alignItems: 'center',
      background: 'rgba(255,255,255,0.20)',
      borderRadius: 10,
      padding: '0px 20px',
    },
    [T(label, 28, '#e6efff'), T(value, size, '#ffffff', 700)]
  );

const circle = () =>
  h({ width: 26, height: 26, borderRadius: 13, border: '5px solid #ffffff' });

export async function GET(req) {
  try {
    const q = new URL(req.url).searchParams;
    const g = (k) => q.get(k) || '';
    const names = q.getAll('rn');
    const icons = q.getAll('ri');
    const lit = parseInt(g('lit') || '0', 10);

    const [regular, bold, avatar, ...iconData] = await Promise.all([
      getFont(400),
      getFont(700),
      avatarData(g('av'), g('id')),
      ...icons.map((u) => dataUri(u)),
    ]);

    const badges = names.map((name, i) => {
      const visual = iconData[i]
        ? { type: 'img', props: { src: iconData[i], width: 80, height: 80, style: { objectFit: 'contain' } } }
        : h({ height: 80, alignItems: 'center', justifyContent: 'center' }, T(icons[i] || ' ', 62, '#ffffff'));
      return h(
        { flexDirection: 'column', alignItems: 'center', flex: 1, opacity: i < lit ? 1 : 0.22 },
        [visual, T(name, 20, '#ffffff', 700, { marginTop: 6 })]
      );
    });

    const avatarBox = h(
      {
        width: 280,
        alignSelf: 'stretch',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(255,255,255,0.20)',
        border: '4px solid rgba(255,255,255,0.35)',
        borderRadius: 16,
      },
      avatar
        ? { type: 'img', props: { src: avatar, width: 240, height: 240, style: { borderRadius: 14 } } }
        : T('?', 120, '#ffffff', 700)
    );

    const rows = [
      row('User', g('n').slice(0, 18) || ' '),
      row('ID', g('id') || ' ', 26),
      row('Elo', `💰 ${g('e')}`),
      row('Rank', g('rk') || ' '),
      row('Streak', `${g('w')}W - ${g('l')}L`),
      row('Last match', g('lm') || ' ', 26),
    ];

    const image = new ImageResponse(
      h(
        {
          width: 1000,
          height: 720,
          background: 'linear-gradient(135deg, #2c5aa0, #6ea4e6)',
          border: '8px solid #1b3a6b',
          borderRadius: 30,
          padding: 20,
          flexDirection: 'column',
          gap: 14,
          fontFamily: 'Inter',
        },
        [
          h(
            {
              alignItems: 'center',
              justifyContent: 'center',
              gap: 18,
              background: 'rgba(255,255,255,0.20)',
              borderRadius: 12,
              padding: 10,
            },
            [circle(), T('RANK CARD', 36, '#ffffff', 700, { letterSpacing: 3 }), circle()]
          ),
          h({ flex: 1, gap: 14 }, [h({ flexDirection: 'column', flex: 1, gap: 10 }, rows), avatarBox]),
          h(
            {
              background: 'rgba(255,255,255,0.20)',
              borderRadius: 16,
              padding: '14px 10px',
              alignItems: 'center',
              gap: 6,
            },
            badges
          ),
        ]
      ),
      {
        width: 1000,
        height: 720,
        fonts: [
          { name: 'Inter', data: regular, weight: 400, style: 'normal' },
          { name: 'Inter', data: bold, weight: 700, style: 'normal' },
        ],
      }
    );

    // Finish drawing here so any drawing error is caught below.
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
