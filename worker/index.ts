import { InteractionType, InteractionResponseType, verifyKey } from 'discord-interactions';

const DISCORD_PUBLIC_KEY = 'ca16fb2183f2dcb9f3322b080954b1fb1f69096fdb8c6957fe90c90395764779';

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/battlefields' && request.method === 'GET') {
      try {
        const res = await fetch('https://api.riftcodex.com/cards?type=Battlefield&size=100', {
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) throw new Error(`Riftcodex returned ${res.status}`);

        const data = (await res.json()) as { items?: Array<Record<string, any>> };
        const seen = new Set<string>();

        const battlefields = (data.items ?? [])
          .map((card) => ({
            name: String(card.name ?? ''),
            set: String(card.set?.label ?? card.set?.name ?? card.set ?? 'Other'),
            imageUrl: String(
              card.media?.image_url ?? card.image_url ?? card.image?.url ?? ''
            ),
          }))
          .filter((bf) => {
            if (!bf.name || seen.has(bf.name)) return false;
            seen.add(bf.name);
            return true;
          })
          .sort((a, b) => a.name.localeCompare(b.name));

        return Response.json(battlefields, {
          headers: { 'Cache-Control': 'public, max-age=86400' },
        });
      } catch {
        return Response.json([], { status: 502 });
      }
    }

    if (url.pathname === '/api/discord' && request.method === 'POST') {
      const signature = request.headers.get('X-Signature-Ed25519') || '';
      const timestamp = request.headers.get('X-Signature-Timestamp') || '';
      const body = await request.text();

      const isValid = await verifyKey(body, signature, timestamp, DISCORD_PUBLIC_KEY);
      if (!isValid) {
        return new Response('Invalid request signature', { status: 401 });
      }

      const interaction = JSON.parse(body);

      // 1. Respond to Discord's verification PING
      if (interaction.type === InteractionType.PING) {
        return Response.json({ type: InteractionResponseType.PONG });
      }

      // 2. Handle the /table command
      if (
        interaction.type === InteractionType.APPLICATION_COMMAND &&
        interaction.data.name === 'table'
      ) {
        const roomId = crypto.randomUUID().slice(0, 6);
        const tableUrl = `${url.origin}/#${roomId}`;

        return Response.json({
          type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
          data: {
            content: `**Riftbound Table Ready** — Room \`#${roomId}\``,
            components: [
              {
                type: 1, // Action Row
                components: [
                  {
                    type: 2, // Button
                    style: 5, // Link Button
                    label: 'Join Webcam Table',
                    url: tableUrl,
                  },
                ],
              },
            ],
          },
        });
      }

      return new Response('Unhandled interaction', { status: 400 });
    }

    return new Response('Not found', { status: 404 });
  },
};