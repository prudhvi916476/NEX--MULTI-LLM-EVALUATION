import React, { useState } from 'react';

export default function App() {
  const [prompt, setPrompt] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('You are a helpful AI assistant.');
  const [temperature, setTemperature] = useState(0.7);
  const [isStreaming, setIsStreaming] = useState(false);

  // Tracks data streams independently for each active arena column
  const [arenaData, setArenaData] = useState({
    'gemini/gemini-2.5-flash': { text: '', ttft: 0, tps: 0, error: null },
    'openai/gpt-4o-mini': { text: '', ttft: 0, tps: 0, error: null }
  });

  // Trigger parallel streams across selected models
  const handleStreamSubmit = async (e) => {
    e.preventDefault();
    if (!prompt.trim() || isStreaming) return;

    setIsStreaming(true);

    // Reset performance indicators and text surfaces before streaming
    const activeModels = Object.keys(arenaData);
    const resetState = {};
    activeModels.forEach(model => {
      resetState[model] = { text: '', ttft: 0, tps: 0, error: null };
    });
    setArenaData(resetState);

    // Launch streams simultaneously in parallel
    await Promise.all(activeModels.map(model => streamFromModel(model)));
    setIsStreaming(false);
  };

  const streamFromModel = async (modelName) => {
    try {
      const response = await fetch('http://localhost:8000/api/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt,
          models: [modelName],
          temperature: parseFloat(temperature),
          system_prompt: systemPrompt
        })
      });

      if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');

        // Save incomplete last line back to buffer processing loop
        buffer = lines.pop() || '';

        for (const line of lines) {
          const cleanedLine = line.trim();
          if (!cleanedLine || !cleanedLine.startsWith('data: ')) continue;

          const rawData = cleanedLine.replace('data: ', '');
          if (rawData === '[DONE]') break;

          try {
            const parsed = JSON.parse(rawData);

            if (parsed.error) {
              setArenaData(prev => ({
                ...prev,
                [modelName]: { ...prev[modelName], error: parsed.error }
              }));
              break;
            }

            // Append chunked tokens and store incoming speed configurations
            setArenaData(prev => ({
              ...prev,
              [modelName]: {
                ...prev[modelName],
                text: prev[modelName].text + (parsed.token || ''),
                ttft: parsed.metrics?.ttft_ms || prev[modelName].ttft,
                tps: parsed.metrics?.tokens_per_sec || prev[modelName].tps
              }
            }));
          } catch (err) {
            console.error("Failed to parse stream chunk JSON:", err);
          }
        }
      }
    } catch (error) {
      setArenaData(prev => ({
        ...prev,
        [modelName]: { ...prev[modelName], error: error.message }
      }));
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-canvas-bg)] text-white p-6 font-sans antialiased selection:bg-indigo-500/30">
      <header className="mb-8 px-2">
        <h1 className="text-3xl font-extrabold tracking-tight drop-shadow-md">COMPARE LLMS</h1>
        <p className="text-gray-400 text-sm mt-1 font-medium">Evaluate cross-provider LLM response loops in parallel pipelines.</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
        {/* Floating Controls Sidebar Configuration Panel */}
        <aside className="glass-panel p-6 flex flex-col gap-6 lg:col-span-1">
          <div className="flex items-center gap-2 border-b border-white/5 pb-2">
            <div className="w-2 h-2 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.8)]"></div>
            <h2 className="text-xs font-bold tracking-widest text-gray-400 uppercase">Configuration</h2>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-300 mb-2">System Prompt</label>
            <textarea
              /* Skeuomorphic concave text area */
              className="w-full bg-[#0a0c10] shadow-[inset_0_2px_6px_rgba(0,0,0,0.8)] border border-white/5 rounded-lg p-3 text-sm text-gray-200 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 transition-all resize-none"
              rows={4}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-medium text-gray-300 mb-2">
              <label>Temperature</label>
              <span className="text-indigo-400">{temperature}</span>
            </div>
            <input
              type="range" min="0" max="2" step="0.1"
              className="w-full accent-indigo-500 cursor-pointer"
              value={temperature}
              onChange={(e) => setTemperature(e.target.value)}
            />
          </div>
        </aside>

        {/* Workspace Central Stream Dashboard Grid */}
        <main className="lg:col-span-3 flex flex-col gap-8">
          <form onSubmit={handleStreamSubmit} className="glass-panel p-3 flex gap-3 items-center">
            <input
              type="text"
              placeholder="Enter a prompt to broadcast across the model framework..."
              /* Skeuomorphic concave input */
              className="flex-1 bg-[#0a0c10] shadow-[inset_0_2px_6px_rgba(0,0,0,0.8)] border border-white/5 rounded-lg text-sm text-gray-100 focus:outline-none px-4 py-3 transition-all placeholder:text-gray-600"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={isStreaming}
            />
            <button
              type="submit"
              className={`btn-primary text-sm font-bold tracking-wide px-6 py-3 ${isStreaming ? 'opacity-80 cursor-not-allowed' : ''}`}
              disabled={isStreaming}
            >
              {isStreaming ? (
                <span className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                  Streaming
                </span>
              ) : 'Broadcast'}
            </button>
          </form>

          {/* Comparison Split Columns */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {Object.entries(arenaData).map(([modelName, data]) => (
              <div key={modelName} className="glass-panel p-6 flex flex-col min-h-[450px]">
                <div className="border-b border-white/5 pb-4 mb-5 flex justify-between items-center">
                  <h3 className="font-mono text-sm text-indigo-400 font-bold tracking-wide flex items-center gap-2">
                    {/* Activity indicator light */}
                    <div className={`w-1.5 h-1.5 rounded-full ${isStreaming && !data.text.endsWith('[DONE]') ? 'bg-green-400 shadow-[0_0_8px_rgba(74,222,128,0.8)] animate-pulse' : 'bg-gray-600'}`}></div>
                    {modelName}
                  </h3>
                </div>

                {/* Skeuomorphic Display Screen (Concave well) */}
                <div className="flex-1 bg-[#090b0e] shadow-[inset_0_3px_10px_rgba(0,0,0,0.9)] border border-white/5 rounded-xl p-5 overflow-hidden flex flex-col relative">
                  <div className="flex-1 text-sm leading-relaxed whitespace-pre-wrap overflow-y-auto pr-2 text-gray-200">
                    {data.error && <p className="text-red-400 font-medium">Error: {data.error}</p>}
                    {data.text || (!isStreaming && <span className="text-gray-600 italic">Awaiting output payload...</span>)}
                  </div>
                </div>

                {/* Real-time Diagnostics Matrix Footers */}
                <div className="pt-5 mt-2 grid grid-cols-2 gap-4 text-xs text-gray-400">
                  <div className="bg-black/30 rounded-lg p-2 shadow-[inset_0_1px_3px_rgba(0,0,0,0.5)] border border-white/5 flex flex-col gap-1">
                    <span className="uppercase tracking-wider text-[10px] text-gray-500">Time to First Token</span>
                    <span className="text-indigo-300 font-mono text-sm">{data.ttft} <span className="text-gray-500 text-xs">ms</span></span>
                  </div>
                  <div className="bg-black/30 rounded-lg p-2 shadow-[inset_0_1px_3px_rgba(0,0,0,0.5)] border border-white/5 flex flex-col gap-1">
                    <span className="uppercase tracking-wider text-[10px] text-gray-500">Generation Speed</span>
                    <span className="text-indigo-300 font-mono text-sm">{data.tps} <span className="text-gray-500 text-xs">tok/s</span></span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}