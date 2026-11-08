import { FormEvent, useState } from 'react';
import { Send } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Toolbar,
  ToolbarDescription,
  ToolbarHeading,
  ToolbarPageTitle,
} from '@/partials/common/toolbar';
import { usePermission } from '@/hooks/use-permission';
import { formatStamp } from '@/lib/family-utils';
import { useBotPreviewMutation } from '@/queries/family.mutations';
import { useFamilyStateQuery } from '@/queries/family.queries';
import { BotMessage } from '@/schemas/family.schemas';

const BOT_ONLINE_MS = 3 * 60 * 1000;

/** Same buttons as the Telegram bot, rendered in the dashboard. Actions here change real data. */
function BotSimulator() {
  const preview = useBotPreviewMutation();
  const [message, setMessage] = useState<BotMessage | null>(null);
  const [text, setText] = useState('');

  const send = (input: string) => preview.mutate(input, { onSuccess: setMessage });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    send(text);
    setText('');
  };

  return (
    <Card className="shadow-xs">
      <CardHeader>
        <CardTitle>Khung thử bot</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">Thao tác tại đây lưu vào dữ liệu thật, giống như bấm trên Telegram.</p>
        <div className="max-w-md rounded-lg border border-border bg-muted/40 p-4">
          <pre className="whitespace-pre-wrap font-sans text-sm">
            {message?.text ?? 'Chào bạn 👋\nChọn Bắt đầu để mở bảng điều khiển.'}
          </pre>
        </div>
        <div className="max-w-md space-y-2">
          {(message?.buttons ?? [[{ text: 'Bắt đầu', callback_data: 'home' }]]).map((row, i) => (
            <div key={i} className="flex gap-2">
              {row.map((b) => (
                <Button
                  key={b.callback_data ?? b.url ?? b.text}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  disabled={preview.isPending}
                  onClick={() => (b.url ? window.open(b.url, '_blank', 'noopener') : b.callback_data && send(b.callback_data))}
                >
                  {b.text}
                </Button>
              ))}
            </div>
          ))}
        </div>
        <form onSubmit={submit} className="flex max-w-md gap-2">
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nhập trả lời cho bot..." />
          <Button type="submit" disabled={preview.isPending || !text.trim()}>
            <Send className="size-4" />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export function FamilyBotPage() {
  const { canFamilySecret } = usePermission();
  const { data: state } = useFamilyStateQuery();
  const online = !!state?.bot.lastSeen && Date.now() - Date.parse(state.bot.lastSeen) < BOT_ONLINE_MS;

  return (
    <div className="flex flex-col gap-5">
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Bot Telegram" />
          <ToolbarDescription>Nhắc việc lúc 09:00 và 20:00 (giờ Việt Nam), chỉ gửi cho quản trị viên.</ToolbarDescription>
        </ToolbarHeading>
      </Toolbar>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Card className="shadow-xs">
          <CardHeader>
            <CardTitle>Trạng thái</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <Badge variant={online ? 'success' : 'secondary'} appearance="light">
              {online ? 'Đang hoạt động' : 'Chưa kết nối'}
            </Badge>
            <div>Bot: {state?.bot.username ? '@' + state.bot.username : '—'}</div>
            <div>Lần cuối: {formatStamp(state?.bot.lastSeen)}</div>
            <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
              <li>09:00: gói còn tối đa 7 ngày hoặc quá hạn, tiền đến hẹn/quá hẹn/chưa có hẹn.</li>
              <li>20:00: gói hết hạn hôm nay/quá hạn và tiền cần thu.</li>
              <li>Chủ family: nhắc ngày đến hạn gia hạn, lặp lại mỗi ngày khi quá hạn.</li>
              <li>Chạy bot: <code>COMPOSE_PROFILES=bot</code> trong family-hub-api.</li>
            </ul>
          </CardContent>
        </Card>
        <div className="xl:col-span-2">
          {canFamilySecret ? (
            <BotSimulator />
          ) : (
            <Card className="shadow-xs">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Khung thử bot chỉ dành cho owner.
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
