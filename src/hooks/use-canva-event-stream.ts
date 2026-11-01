import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { queryKeys } from '@/queries/keys';

export function useCanvaEventStream() {
  const queryClient = useQueryClient();
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    // Only connect when user is authenticated (session cookie present)
    const isAuth = !window.location.pathname.startsWith('/auth');
    if (!isAuth) return;

    let retryTimeout: any;

    function connect() {
      const es = new EventSource('/api/stream', { withCredentials: true });
      eventSourceRef.current = es;

      es.addEventListener('canva_event', (event) => {
        try {
          const envelope = JSON.parse(event.data);
          const type = envelope.type;
          const orderCode = envelope.order_code;
          const email = envelope.email;

          // Invalidate relevant queries
          queryClient.invalidateQueries({ queryKey: queryKeys.events.all });

          if (type?.startsWith('invite.')) {
            queryClient.invalidateQueries({ queryKey: queryKeys.invites.all });
            if (orderCode) {
              queryClient.invalidateQueries({ queryKey: queryKeys.invites.detail(orderCode) });
            }
            queryClient.invalidateQueries({ queryKey: queryKeys.teams.all });
            queryClient.invalidateQueries({ queryKey: queryKeys.stock.all });

            if (type === 'invite.joined') {
              toast.success(`Khách ${email || 'N/A'} đã vào team thành công! (Đơn: ${orderCode})`);
            } else if (type === 'invite.failed') {
              const reason = envelope.detail?.reason || 'Lỗi gửi lời mời';
              toast.error(`Đơn ${orderCode} thất bại: ${reason}`);
            }
          } else if (type === 'inventory.changed') {
            queryClient.invalidateQueries({ queryKey: queryKeys.stock.all });
            queryClient.invalidateQueries({ queryKey: queryKeys.health.all });
          } else if (type === 'membership.closed') {
            queryClient.invalidateQueries({ queryKey: queryKeys.teams.all });
            queryClient.invalidateQueries({ queryKey: queryKeys.members.all });
            queryClient.invalidateQueries({ queryKey: queryKeys.stock.all });
          } else if (type === 'admin.alert') {
            toast.warning(`Cảnh báo hệ thống: ${envelope.detail?.message || 'Có sự cố'}`);
          }
        } catch (e) {
          console.error('Error handling SSE canva_event:', e);
        }
      });

      es.onerror = () => {
        es.close();
        // Reconnect after 5s
        retryTimeout = setTimeout(connect, 5000);
      };
    }

    connect();

    return () => {
      clearTimeout(retryTimeout);
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [queryClient]);
}

