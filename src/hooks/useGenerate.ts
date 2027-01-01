import { useStore } from '@/store/useStore';
import toast from 'react-hot-toast';
import { Connection, Screen } from '@/types';

export function useGenerate() {
  const { setGenerating, setGenerationProgress, applyGeneration, techStack, targetPlatform, selectedModel, addChatMessage, theme } = useStore();

  const generate = async (prompt: string) => {
    if (!prompt.trim()) return;
    setGenerating(true);
    setGenerationProgress('Analyzing your app idea...');

    const userMsgId = Date.now().toString();
    addChatMessage({ id: userMsgId, role: 'user', content: prompt, timestamp: new Date().toISOString() });

    try {
      setGenerationProgress('Designing screen layouts...');
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, techStack, targetPlatform, selectedModel, theme }),
      });

      if (!res.ok) throw new Error(`API error: ${res.status}`);
      setGenerationProgress('Rendering UI components...');

      const data = await res.json();
      if (data.error) throw new Error(data.error);

      const screens: Screen[] = (data.screens || []).map((s: Screen) => ({ ...s, connectsTo: s.connectsTo || [] }));
      const connections: Connection[] = (data.connections || []).map((c: Connection, i: number) => ({ ...c, id: c.id || `conn-${i}` }));

      applyGeneration(screens, connections, data.projectName, data.description);

      const screenTreeText = Array.isArray(data.hierarchyPaths) && data.hierarchyPaths.length > 0
        ? data.hierarchyPaths.map((p: string) => `- ${p}`).join('\n')
        : screens.map((s, i) => `${i + 1}. **${s.name}** (${s.tech}) — ${s.description}`).join('\n');

      const assistantMsg = `I've generated **${screens.length} screens** for **${data.projectName}**:\n\n${screenTreeText}\n\nYou can click any screen to inspect it, drag to rearrange, or press ▶ to preview the prototype flow.`;
      addChatMessage({ id: Date.now().toString(), role: 'assistant', content: assistantMsg, timestamp: new Date().toISOString(), screens });

      toast.success(`Generated ${screens.length} screens for "${data.projectName}"`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Generation failed';
      toast.error(msg);
      addChatMessage({ id: Date.now().toString(), role: 'assistant', content: `Sorry, I encountered an error: ${msg}. Please try again.`, timestamp: new Date().toISOString() });
    } finally {
      setGenerating(false);
      setGenerationProgress('');
    }
  };

  return { generate };
}
