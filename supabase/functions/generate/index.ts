import { parseOptions } from '../_shared/options.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'unauthorized' }, 401);

    const body = await req.json();
    const prompt = String(body.prompt ?? '').trim();
    if (prompt.length < 5 || prompt.length > 1500) return json({ error: 'bad_prompt' }, 400);

    const options = parseOptions(body.options);
    if (body.options != null && !options) return json({ error: 'bad_prompt' }, 400);

    const admin = createClient(url, service);

    const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
    const role = profile?.role ?? 'student';
    if (options && role !== 'prof' && options.type !== 'Exercice') {
      return json({ error: 'bad_prompt' }, 400);
    }

    let convId: string | null = body.conversation_id ?? null;
    if (convId) {
      const { data } = await admin.from('conversations').select('id')
        .eq('id', convId).eq('user_id', user.id).maybeSingle();
      if (!data) return json({ error: 'bad_conversation' }, 400);
    } else {
      const { data, error } = await admin.from('conversations')
        .insert({ user_id: user.id, title: prompt.slice(0, 60) }).select('id').single();
      if (error) return json({ error: 'server' }, 500);
      convId = data.id;
    }

    const { data: jobId, error: rpcErr } = await admin.rpc('start_job', {
      p_user: user.id, p_conv: convId, p_prompt: prompt,
    });
    if (rpcErr) {
      const m = rpcErr.message || '';
      if (m.includes('no_credits')) return json({ error: 'no_credits' }, 402);
      if (m.includes('active_job')) return json({ error: 'active_job' }, 409);
      if (m.includes('busy')) return json({ error: 'busy' }, 503);
      return json({ error: 'server' }, 500);
    }

    let ok = false;
    try {
      const r = await fetch(Deno.env.get('N8N_WEBHOOK_URL')!, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Secret': Deno.env.get('N8N_WEBHOOK_SECRET')! },
        body: JSON.stringify({
          job_id: jobId, user_id: user.id, role, options,
          prompt, conversation_id: convId,
        }),
        signal: AbortSignal.timeout(10000),
      });
      ok = r.ok;
    } catch (_) { ok = false; }

    if (!ok) {
      await admin.from('jobs').update({
        status: 'error', error: 'n8n_unreachable', finished_at: new Date().toISOString(),
      }).eq('id', jobId); // trigger refunds the credit
      return json({ error: 'n8n_unreachable' }, 502);
    }
    return json({ job_id: jobId, conversation_id: convId });
  } catch (_) {
    return json({ error: 'server' }, 500);
  }
});
