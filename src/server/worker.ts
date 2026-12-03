// Worker 입구: /ws 는 패독으로, /health 는 ok. 10분마다 cron 으로 패독을 깨운다.
export { Paddock } from './paddock';

const paddock = (env: Env) => env.PADDOCK.get(env.PADDOCK.idFromName('paddock'));

export default {
  async fetch(req, env): Promise<Response> {
    const path = new URL(req.url).pathname;
    if (path === '/health') return new Response('ok');
    if (path === '/ws') return paddock(env).fetch(req);
    return new Response('not found', { status: 404 });
  },
  async scheduled(_event, env): Promise<void> {
    await paddock(env).fetch('https://paddock/kick');
  },
} satisfies ExportedHandler<Env>;
