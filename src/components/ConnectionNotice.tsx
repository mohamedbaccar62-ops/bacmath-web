import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { fr } from '@/lib/fr';
import { supabase } from '@/lib/supabase';

export default function ConnectionNotice({ active }: { active: boolean }) {
  const [offline, setOffline] = useState(!navigator.onLine);
  const [disconnected, setDisconnected] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  // Observe only the in-memory channel state. Never send a request or resubscribe.
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      setDisconnected(supabase.getChannels().some(({ topic, state }) =>
        topic.startsWith('realtime:job-') && (state === 'errored' || state === 'closed')
      ));
    }, 2000);
    return () => {
      window.clearInterval(timer);
      setDisconnected(false);
    };
  }, [active]);

  return (
    <div role="status">
      {(offline || (active && disconnected)) && (
        <p className="flex items-center justify-center gap-2 bg-highlight px-4 py-2 text-sm">
          <WifiOff aria-hidden="true" className="size-4 shrink-0" />
          {offline ? fr.common.offline : fr.common.delayed}
        </p>
      )}
    </div>
  );
}
