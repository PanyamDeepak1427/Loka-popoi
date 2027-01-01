'use client';

import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { X, MessageSquare, Mail, Send } from 'lucide-react';
import toast from 'react-hot-toast';

export default function FeedbackModal() {
  const { setActiveModal, userName, userEmail } = useStore();
  const [feedbackEmail, setFeedbackEmail] = useState(userEmail || 'alex@example.com');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [sending, setSending] = useState(false);

  const close = () => setActiveModal('none');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = feedbackEmail.trim();
    const trimmedMsg = feedbackMessage.trim();

    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      toast.error('Please enter your valid email address');
      return;
    }
    if (!trimmedMsg) {
      toast.error('Please write your feedback or suggestion');
      return;
    }

    setSending(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userName: userName || 'POPOI User',
          userEmail: trimmedEmail,
          message: trimmedMsg,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to submit feedback');
      }

      if (data.mode === 'mailto_fallback' && data.recipient) {
        const mailtoUrl = `mailto:${data.recipient}?subject=${encodeURIComponent(
          data.subject || `[POPOI Feedback] From ${trimmedEmail}`
        )}&body=${encodeURIComponent(
          data.body || `From: ${trimmedEmail}\n\n${trimmedMsg}`
        )}`;
        window.open(mailtoUrl, '_blank', 'noopener,noreferrer');
      }

      setFeedbackMessage('');
      toast.success('Thank you! Your feedback has been submitted.');
      close();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit feedback');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={close}
    >
      <div
        className="w-full max-w-lg bg-[#0d0d0d] border border-[#262626] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1f1f1f]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#181818] border border-[#2a2a2a] flex items-center justify-center">
              <MessageSquare size={15} className="text-white" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Send Feedback</h2>
              <p className="text-[11px] text-[#777]">Share your feedback or suggestions with the POPOI team</p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#666] hover:text-white hover:bg-[#1f1f1f] transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-[11px] font-medium text-[#aaa] mb-1.5">Your Mail Address</label>
            <div className="relative">
              <input
                type="email"
                value={feedbackEmail}
                onChange={(e) => setFeedbackEmail(e.target.value)}
                placeholder="your.email@example.com"
                required
                className="w-full bg-[#141414] border border-[#2a2a2a] rounded-xl px-3.5 py-2.5 pl-9 text-xs text-white placeholder-[#555] outline-none focus:border-white/40 transition-all"
              />
              <Mail size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#666]" />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-[11px] font-medium text-[#aaa]">Feedback / Suggestion</label>
              <span className="text-[10px] text-[#555]">{feedbackMessage.length} / 1000</span>
            </div>
            <textarea
              rows={5}
              maxLength={1000}
              value={feedbackMessage}
              onChange={(e) => setFeedbackMessage(e.target.value)}
              placeholder="Write any feedback, ideas, or suggestions here..."
              required
              className="w-full bg-[#141414] border border-[#2a2a2a] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#555] outline-none focus:border-white/40 transition-all resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={close}
              className="px-4 py-2 rounded-xl bg-[#161616] hover:bg-[#222] border border-[#2a2a2a] text-xs font-medium text-[#ccc] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="px-4 py-2 rounded-xl bg-white text-black hover:bg-[#e5e5e5] disabled:opacity-50 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Send size={13} />
              {sending ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
