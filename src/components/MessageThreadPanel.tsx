import { useEffect, useRef, useState } from 'react';
import { Lock, Send } from 'lucide-react';
import { BLUEPRINT_LIMITS, type MessageSenderRole, type ThreadMessage } from '../types/fabrication';
import { validateMessageBody } from '../utils/fabricationLogic';

interface MessageThreadPanelProps {
  title: string;
  subtitle?: string;
  messages: ThreadMessage[];
  loading: boolean;
  viewerRole: MessageSenderRole;
  canSend: boolean;
  disabledReason?: string;
  placeholder?: string;
  onSendMessage: (body: string) => Promise<void>;
}

export function MessageThreadPanel({
  title,
  subtitle,
  messages,
  loading,
  viewerRole,
  canSend,
  disabledReason,
  placeholder = 'Write a message...',
  onSendMessage,
}: MessageThreadPanelProps) {
  const [draft, setDraft] = useState<string>('');
  const [sending, setSending] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSend || sending) return;
    const validationError = validateMessageBody(draft);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    setSending(true);
    try {
      await onSendMessage(draft.trim());
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message right now.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="pt-4 border-t border-[#EFEFED] space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold tracking-wide text-[#18181B] flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#C2410C]" aria-hidden="true" />
            <span>{title}</span>
          </h3>
          {subtitle && <p className="text-[11px] text-[#52525B] mt-0.5">{subtitle}</p>}
        </div>
        <span className="text-[11px] font-mono tabular-nums text-[#71717A] shrink-0">
          {messages.length} {messages.length === 1 ? 'msg' : 'msgs'}
        </span>
      </div>

      <div className="bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg p-3 max-h-64 overflow-y-auto space-y-2.5">
        {loading ? (
          <p className="text-xs text-[#52525B] py-4 text-center">Loading messages...</p>
        ) : messages.length === 0 ? (
          <p className="text-xs text-[#71717A] py-4 text-center">
            No messages yet. Start a private conversation below.
          </p>
        ) : (
          messages.map((msg) => {
            const isSelf = msg.senderRole === viewerRole;
            const roleLabel = msg.senderRole === 'studio' ? 'Layer & Laser Studio' : msg.senderName;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-lg px-3 py-2 text-xs leading-relaxed ${
                    msg.senderRole === 'studio'
                      ? 'bg-[#18181B] text-white'
                      : 'bg-white border border-[#E2E2DF] text-[#18181B]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 mb-1">
                    <span
                      className={`text-[10px] font-semibold ${
                        msg.senderRole === 'studio' ? 'text-[#FDBA74]' : 'text-[#C2410C]'
                      }`}
                    >
                      {roleLabel}
                    </span>
                    <span
                      className={`text-[10px] font-mono tabular-nums ${
                        msg.senderRole === 'studio' ? 'text-[#A1A1AA]' : 'text-[#71717A]'
                      }`}
                    >
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {canSend ? (
        <form onSubmit={handleSubmit} className="space-y-2">
          <div className="flex items-end gap-2">
            <label htmlFor={`thread-input-${title}`} className="sr-only">
              {title}
            </label>
            <textarea
              id={`thread-input-${title}`}
              rows={2}
              maxLength={BLUEPRINT_LIMITS.maxMessageBody}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (error) setError('');
              }}
              placeholder={placeholder}
              className="flex-1 px-3 py-2 text-xs bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white resize-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{sending ? 'Sending...' : 'Send'}</span>
            </button>
          </div>
          {error && <p className="text-xs text-[#DC2626]">{error}</p>}
        </form>
      ) : (
        disabledReason && (
          <p className="text-xs text-[#52525B] bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg px-3 py-2">
            {disabledReason}
          </p>
        )
      )}
    </div>
  );
}
