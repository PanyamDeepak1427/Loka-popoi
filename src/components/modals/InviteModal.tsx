'use client';
import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { X, UserPlus, Mail, Send, Trash2, Check, Crown, Eye, MessageSquare } from 'lucide-react';
import toast from 'react-hot-toast';
import { TeamMember } from '@/types';

const ROLE_CONFIG = {
  viewer: { label: 'Viewer', icon: <Eye size={12} />, desc: 'Can view prototype', color: 'text-blue-400' },
  commenter: { label: 'Commenter', icon: <MessageSquare size={12} />, desc: 'View + comment', color: 'text-purple-400' },
  editor: { label: 'Editor', icon: <Crown size={12} />, desc: 'Full access', color: 'text-violet-400' },
} as const;

export default function InviteModal() {
  const {
    projectName,
    screens,
    setActiveModal,
    teamMembers: invitees,
    addTeamMember,
    removeTeamMember,
    updateTeamMemberRole,
    activeProjectId,
  } = useStore();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'viewer' | 'commenter' | 'editor'>('commenter');
  const [sending, setSending] = useState(false);

  const isValidEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

  const handleInvite = async () => {
    if (!isValidEmail(email)) { toast.error('Enter a valid email address'); return; }
    if (invitees.some(i => i.email === email)) { toast.error('This person is already invited'); return; }
    setSending(true);
    // Simulate sending
    await new Promise(r => setTimeout(r, 800));
    const newInvitee: TeamMember = {
      id: Math.random().toString(36).slice(2),
      email,
      role,
      status: 'pending',
      invitedAt: new Date().toISOString(),
      projectId: activeProjectId || undefined,
    };
    addTeamMember(newInvitee);
    toast.success(`Invite sent to ${email}!`);
    setEmail('');
    setSending(false);
  };

  const removeInvitee = (id: string) => {
    removeTeamMember(id);
    toast.success('Removed from project');
  };

  const changeRole = (id: string, newRole: 'viewer' | 'commenter' | 'editor') => {
    updateTeamMemberRole(id, newRole);
  };

  const close = () => setActiveModal('none');

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={close}>
      <div className="absolute top-0 right-0 h-full w-full max-w-lg bg-[#141414] border-l border-[#2a2a2a] shadow-2xl flex flex-col slide-in-right" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[#222]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-purple-500/15 border border-purple-500/30 flex items-center justify-center">
              <UserPlus size={15} className="text-purple-400" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">Invite Team Members</div>
              <div className="text-[11px] text-[#555] mt-0.5 truncate max-w-[260px]">{projectName} · {screens.length} screens</div>
            </div>
          </div>
          <button onClick={close} className="w-8 h-8 flex items-center justify-center rounded-lg text-[#555] hover:text-white hover:bg-[#2a2a2a] transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Invite input */}
          <div>
            <div className="text-[11px] font-semibold text-[#555] uppercase tracking-wider mb-2">Invite by Email</div>
            <div className="flex gap-2">
              <div className="flex-1 flex items-center gap-2 bg-[#0d0d0d] border border-[#222] focus-within:border-purple-500/50 rounded-xl px-3 py-2 transition-colors">
                <Mail size={13} className="text-[#444] flex-shrink-0" />
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleInvite()}
                  placeholder="colleague@company.com"
                  className="flex-1 bg-transparent text-sm text-white placeholder-[#444] outline-none"
                />
              </div>

              {/* Role selector */}
              <select
                value={role}
                onChange={e => setRole(e.target.value as typeof role)}
                className="bg-[#111] border border-[#222] rounded-xl px-2 py-2 text-xs text-[#888] outline-none cursor-pointer hover:border-[#333] transition-colors"
              >
                <option value="viewer">Viewer</option>
                <option value="commenter">Commenter</option>
                <option value="editor">Editor</option>
              </select>

              <button
                onClick={handleInvite}
                disabled={sending || !email.trim()}
                className="flex items-center gap-1.5 px-3 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-medium rounded-xl transition-colors flex-shrink-0"
              >
                {sending ? (
                  <div className="w-3.5 h-3.5 border border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Send size={13} />
                )}
                {sending ? '' : 'Invite'}
              </button>
            </div>
          </div>

          {/* Role legend */}
          <div className="grid grid-cols-3 gap-2">
            {(Object.entries(ROLE_CONFIG) as [keyof typeof ROLE_CONFIG, typeof ROLE_CONFIG[keyof typeof ROLE_CONFIG]][]).map(([key, cfg]) => (
              <div key={key} className="flex items-start gap-1.5 p-2 bg-[#0d0d0d] rounded-lg border border-[#1a1a1a]">
                <span className={cfg.color}>{cfg.icon}</span>
                <div>
                  <div className={`text-[10px] font-medium ${cfg.color}`}>{cfg.label}</div>
                  <div className="text-[9px] text-[#444] mt-0.5 leading-tight">{cfg.desc}</div>
                </div>
              </div>
            ))}
          </div>

          {/* People with access */}
          {invitees.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-[#555] uppercase tracking-wider mb-2">
                People with access ({invitees.length})
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {invitees.map(inv => {
                  const roleCfg = ROLE_CONFIG[inv.role];
                  return (
                    <div key={inv.id} className="flex items-center gap-3 p-2.5 bg-[#111] border border-[#1a1a1a] rounded-xl hover:border-[#222] transition-colors group">
                      {/* Avatar */}
                      <div className="w-7 h-7 rounded-full bg-gradient-to-br from-purple-500/40 to-blue-500/40 border border-purple-500/20 flex items-center justify-center flex-shrink-0">
                        <span className="text-[10px] font-bold text-white">{inv.email[0].toUpperCase()}</span>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-[#ccc] truncate">{inv.email}</span>
                          {inv.status === 'accepted' && (
                            <span className="flex items-center gap-0.5 text-[9px] text-green-500 flex-shrink-0">
                              <Check size={9} /> Active
                            </span>
                          )}
                          {inv.status === 'pending' && (
                            <span className="text-[9px] text-[#555] flex-shrink-0">Pending</span>
                          )}
                        </div>
                      </div>

                      {/* Role changer */}
                      <select
                        value={inv.role}
                        onChange={e => changeRole(inv.id, e.target.value as typeof role)}
                        className={`bg-transparent border-0 text-[10px] font-medium outline-none cursor-pointer ${roleCfg.color}`}
                      >
                        <option value="viewer">Viewer</option>
                        <option value="commenter">Commenter</option>
                        <option value="editor">Editor</option>
                      </select>

                      <button onClick={() => removeInvitee(inv.id)}
                        className="opacity-0 group-hover:opacity-100 w-6 h-6 flex items-center justify-center rounded text-[#555] hover:text-red-400 transition-all">
                        <Trash2 size={11} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Footer note */}
          <div className="text-[11px] text-[#444] text-center pt-1 border-t border-[#1a1a1a]">
            Invitees will receive an email with a link to the shared project
          </div>
        </div>
      </div>
    </div>
  );
}
