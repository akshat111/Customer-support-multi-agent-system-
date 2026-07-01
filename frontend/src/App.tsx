import React, { useState, useEffect, useRef } from 'react'
import { 
  Bot, 
  Send, 
  RefreshCw, 
  HelpCircle, 
  CreditCard, 
  Cpu, 
  TrendingUp, 
  Activity, 
  CheckCircle2, 
  Terminal,
  AlertTriangle,
  User,
  Award
} from 'lucide-react'

// Interface representing a single message in the chat thread
interface ChatMessage {
  id: string;
  sender: 'user' | 'agent';
  text: string;
  category?: string;
  timestamp: string;
  specialist_context?: any;
}

interface WorkflowStep {
  name: string;
  status: 'idle' | 'running' | 'completed' | 'error';
  agent: string;
  timestamp?: string;
}

function App() {
  const [query, setQuery] = useState('')
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([])
  const [activeLogs, setActiveLogs] = useState<string[]>([])
  const [isProcessing, setIsProcessing] = useState(false)
  const [backendStatus, setBackendStatus] = useState<'checking' | 'online' | 'offline'>('checking')
  const [llmInfo, setLlmInfo] = useState({ provider: 'Unknown', model: 'Unknown' })
  const chatEndRef = useRef<HTMLDivElement>(null)

  // Steps tracking for the visual workflow graph
  const [steps, setSteps] = useState<WorkflowStep[]>([
    { name: 'User Inquiry', status: 'idle', agent: 'User' },
    { name: 'Classify Intent', status: 'idle', agent: 'Router Agent' },
    { name: 'Specialist Resolution', status: 'idle', agent: 'Specialist Node' },
    { name: 'Consolidate Response', status: 'idle', agent: 'Response Synthesizer' }
  ])

  // Scroll to bottom of chat whenever message history updates
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatHistory])

  // Check backend health on mount
  useEffect(() => {
    fetch('http://localhost:8000/health')
      .then(res => {
        if (!res.ok) throw new Error('Not ok');
        return res.json();
      })
      .then(data => {
        setBackendStatus('online');
        setLlmInfo({ provider: data.provider, model: data.model });
      })
      .catch(() => {
        setBackendStatus('offline');
      });
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || isProcessing) return;

    const userMessageText = query;
    setQuery('');
    setIsProcessing(true);
    setActiveLogs([]);

    // Add user message to history
    const userMsg: ChatMessage = {
      id: Math.random().toString(),
      sender: 'user',
      text: userMessageText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setChatHistory(prev => [...prev, userMsg]);

    // Reset step states for visualization
    setSteps([
      { name: 'User Inquiry', status: 'completed', agent: 'User', timestamp: new Date().toLocaleTimeString() },
      { name: 'Classify Intent', status: 'running', agent: 'Router Agent' },
      { name: 'Specialist Resolution', status: 'idle', agent: 'Pending Router Decision' },
      { name: 'Consolidate Response', status: 'idle', agent: 'Response Synthesizer' }
    ]);

    try {
      // Small delay to let user see router node activation
      await new Promise(r => setTimeout(r, 600));

      const res = await fetch('http://localhost:8000/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          message: userMessageText,
          session_id: "session_user_demo"
        })
      });

      if (!res.ok) throw new Error('API server returned error');
      const data = await res.json();

      // Step 2 Completed (Router classified)
      setSteps(prev => [
        prev[0],
        { ...prev[1], status: 'completed', timestamp: new Date().toLocaleTimeString() },
        { name: 'Specialist Resolution', status: 'running', agent: 'Specialist Node (Processing)' },
        prev[3]
      ]);

      await new Promise(r => setTimeout(r, 800));

      // Step 3 Completed (Specialist executed)
      const specialistName = data.category === 'billing' ? 'Billing Specialist' : 
                             data.category === 'technical' ? 'Technical Specialist' : 
                             data.category === 'sales' ? 'Sales Specialist' : 'Default Agent';

      setSteps(prev => [
        prev[0],
        prev[1],
        { name: 'Specialist Resolution', status: 'completed', agent: specialistName, timestamp: new Date().toLocaleTimeString() },
        { name: 'Consolidate Response', status: 'running', agent: 'Response Synthesizer' }
      ]);

      await new Promise(r => setTimeout(r, 600));

      // Final Step Completed
      setSteps(prev => [
        prev[0],
        prev[1],
        prev[2],
        { ...prev[3], status: 'completed', timestamp: new Date().toLocaleTimeString() }
      ]);

      // Add agent response message to history
      const agentMsg: ChatMessage = {
        id: Math.random().toString(),
        sender: 'agent',
        text: data.response,
        category: data.category,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        specialist_context: data.specialist_context
      };

      setChatHistory(prev => [...prev, agentMsg]);
      setActiveLogs(data.workflow_logs);

    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: Math.random().toString(),
        sender: 'agent',
        text: "Failed to communicate with the multi-agent backend. Make sure your FastAPI server is running locally.",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setChatHistory(prev => [...prev, errorMsg]);
      setActiveLogs(["Error: Connection failed during graph execution"]);
      setSteps(prev => prev.map(s => s.status === 'running' ? { ...s, status: 'error' } : s));
    } finally {
      setIsProcessing(false);
    }
  }

  const handleQuickAction = (text: string) => {
    setQuery(text);
  }

  // Helper variables derived from the last message in chat history
  const lastAgentMsg = [...chatHistory].reverse().find(m => m.sender === 'agent');
  const isTechnicalEscalated = lastAgentMsg?.specialist_context?.technical?.requires_escalation === true;
  const isBillingEscalated = lastAgentMsg?.specialist_context?.billing?.requires_escalation === true;
  const salesLeadScore = lastAgentMsg?.specialist_context?.sales?.lead_score;
  const isSalesHotLead = salesLeadScore !== undefined && salesLeadScore >= 0.8;

  return (
    <div className="min-h-screen bg-[#0b0c10] text-[#c9d1d9] flex flex-col font-sans selection:bg-[#aa3bff] selection:text-white">
      {/* Header Bar */}
      <header className="border-b border-[#21262d] bg-[#161b22] px-6 py-4 flex justify-between items-center sticky top-0 z-50 backdrop-blur-md bg-opacity-80">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-gradient-to-tr from-[#aa3bff] to-[#6c28d9] rounded-xl shadow-lg shadow-purple-500/20">
            <Bot className="w-6 h-6 text-white animate-pulse" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
              Customer Support <span className="text-[#aa3bff] text-xs font-mono px-2 py-0.5 rounded-full bg-[#aa3bff]/10 border border-[#aa3bff]/20">Multi-Agent</span>
            </h1>
            <p className="text-xs text-[#8b949e]">LangGraph & FastAPI Orchestrated Workflow</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden md:flex items-center gap-2.5 bg-[#0d1117] border border-[#21262d] px-3.5 py-1.5 rounded-lg text-xs">
            <Cpu className="w-3.5 h-3.5 text-purple-400" />
            <span className="text-[#8b949e]">Engine:</span>
            <span className="font-semibold text-[#f0f6fc]">{llmInfo.provider} ({llmInfo.model})</span>
          </div>

          <div className="flex items-center gap-2 bg-[#0d1117] border border-[#21262d] px-3 py-1.5 rounded-lg text-xs">
            <Activity className="w-3.5 h-3.5 text-blue-400" />
            <span className="text-[#8b949e]">API Status:</span>
            {backendStatus === 'checking' && (
              <span className="flex items-center gap-1.5 text-yellow-500 font-medium">
                <RefreshCw className="w-3 h-3 animate-spin" /> Checking
              </span>
            )}
            {backendStatus === 'online' && (
              <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" /> Online
              </span>
            )}
            {backendStatus === 'offline' && (
              <span className="flex items-center gap-1.5 text-rose-400 font-medium">
                <AlertTriangle className="w-3.5 h-3.5" /> Offline
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Workspace Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 overflow-hidden">
        
        {/* Left Column: Chat Thread and Input Box (col-span-7) */}
        <section className="lg:col-span-7 flex flex-col gap-6 h-[calc(100vh-140px)] min-h-[500px]">
          
          {/* Active Notifications / Escalation Banners */}
          {isTechnicalEscalated && (
            <div className="bg-amber-950/20 border border-amber-500/40 rounded-xl p-3.5 text-xs text-amber-300 flex items-start gap-3 shadow-lg shadow-amber-500/5 animate-fade-in">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block mb-0.5">Engineering Priority Escalation Active</strong>
                Our technical support specialist detected a system-level bug or crash. A senior operations engineer has been paged to review diagnostics saved in your account logs.
              </div>
            </div>
          )}

          {isBillingEscalated && (
            <div className="bg-amber-950/20 border border-amber-500/40 rounded-xl p-3.5 text-xs text-amber-300 flex items-start gap-3 shadow-lg shadow-amber-500/5 animate-fade-in">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block mb-0.5">Manager Refund Referral Active</strong>
                Billing adjustments for Enterprise/Premium tiers require management execution. Your case is referred to a billing supervisor for account balancing.
              </div>
            </div>
          )}

          {isSalesHotLead && (
            <div className="bg-emerald-950/20 border border-emerald-500/40 rounded-xl p-3.5 text-xs text-emerald-300 flex items-start gap-3 shadow-lg shadow-emerald-500/5 animate-fade-in">
              <Award className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block mb-0.5">High-Intent Sales Lead Qualified (Score: {salesLeadScore})</strong>
                Our sales agent classified this inquiry with high upgrade/purchase intent. A custom account executive lead ticket has been registered in the CRM pipelines.
              </div>
            </div>
          )}

          {/* Chat Messages thread box */}
          <div className="flex-1 bg-[#161b22] border border-[#21262d] rounded-2xl flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3 border-b border-[#21262d] bg-[#1f242c] flex justify-between items-center">
              <span className="text-xs font-bold text-white uppercase font-mono tracking-wider">Conversation Log</span>
              <span className="text-[10px] text-[#8b949e]">Session: session_user_demo</span>
            </div>

            {/* Scrollable messages container */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {chatHistory.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6">
                  <Bot className="w-12 h-12 text-[#30363d] mb-3" />
                  <p className="text-sm font-semibold text-white">Ask the Multi-Agent Customer Support System</p>
                  <p className="text-xs text-[#8b949e] max-w-sm mt-1">Submit inquiries about billings, server bugs, or plans. The router will classify and direct your message to the correct agent node.</p>
                </div>
              ) : (
                chatHistory.map((msg) => (
                  <div 
                    key={msg.id} 
                    className={`flex gap-3 max-w-[85%] ${msg.sender === 'user' ? 'ml-auto flex-row-reverse' : 'mr-auto'}`}
                  >
                    {/* Message sender icon */}
                    <div className={`w-8 h-8 rounded-lg shrink-0 flex items-center justify-center border ${
                      msg.sender === 'user' ? 'bg-[#aa3bff]/10 border-[#aa3bff]/30 text-[#aa3bff]' : 'bg-[#0d1117] border-[#21262d] text-emerald-400'
                    }`}>
                      {msg.sender === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                    </div>

                    {/* Message bubble */}
                    <div className={`rounded-xl p-3.5 text-xs md:text-sm leading-relaxed ${
                      msg.sender === 'user' 
                        ? 'bg-[#aa3bff]/15 border border-[#aa3bff]/30 text-white rounded-tr-none' 
                        : 'bg-[#0d1117] border border-[#21262d] text-[#c9d1d9] rounded-tl-none'
                    }`}>
                      {/* Optional Category Tag */}
                      {msg.category && (
                        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#aa3bff]/10 border border-[#aa3bff]/20 text-[#aa3bff] uppercase tracking-wider mb-2 select-none">
                          Agent: {msg.category}
                        </div>
                      )}
                      
                      <div className="whitespace-pre-wrap">{msg.text}</div>
                      
                      <span className="block text-[9px] text-[#484f58] text-right mt-2 font-mono">{msg.timestamp}</span>
                    </div>
                  </div>
                ))
              )}
              {isProcessing && (
                <div className="flex gap-3 mr-auto max-w-[85%]">
                  <div className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center border bg-[#0d1117] border-[#21262d] text-sky-400 animate-pulse">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  </div>
                  <div className="bg-[#0d1117] border border-[#21262d] rounded-xl rounded-tl-none p-3.5 text-xs text-[#8b949e]">
                    <span className="flex items-center gap-2">
                      <span className="inline-block w-2.5 h-2.5 rounded-full bg-sky-500 animate-ping"></span>
                      Graph routing in progress...
                    </span>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Input Form Box */}
            <div className="p-4 border-t border-[#21262d] bg-[#1f242c]">
              <form onSubmit={handleSubmit} className="relative">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={backendStatus === 'online' ? "Describe your issue..." : "Backend is offline. Server status check active..."}
                  disabled={isProcessing || backendStatus !== 'online'}
                  className="w-full bg-[#0d1117] border border-[#30363d] focus:border-[#aa3bff] focus:ring-1 focus:ring-[#aa3bff] rounded-xl pl-4 pr-12 py-3 text-xs md:text-sm text-[#f0f6fc] placeholder-[#484f58] transition-all outline-none"
                  required
                />
                <button
                  type="submit"
                  disabled={isProcessing || !query.trim() || backendStatus !== 'online'}
                  className="absolute right-2 top-1.5 bottom-1.5 bg-[#aa3bff] hover:bg-[#9333ea] disabled:bg-[#30363d] disabled:text-[#8b949e] text-white px-3.5 rounded-lg text-xs font-semibold flex items-center justify-center transition-all cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>

              {/* Quick action buttons */}
              <div className="flex gap-2 mt-3 overflow-x-auto no-scrollbar">
                <button
                  onClick={() => handleQuickAction("I need a refund for my invoice #1042.")}
                  disabled={isProcessing || backendStatus !== 'online'}
                  className="shrink-0 bg-[#0d1117] hover:bg-[#21262d] hover:border-[#aa3bff]/30 border border-[#21262d] text-[10px] text-[#c9d1d9] px-2.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CreditCard className="w-3 h-3 text-[#aa3bff]" /> Refund (Billing)
                </button>
                <button
                  onClick={() => handleQuickAction("My application database is throwing 504 Gateway Timeouts.")}
                  disabled={isProcessing || backendStatus !== 'online'}
                  className="shrink-0 bg-[#0d1117] hover:bg-[#21262d] hover:border-[#aa3bff]/30 border border-[#21262d] text-[10px] text-[#c9d1d9] px-2.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <HelpCircle className="w-3 h-3 text-sky-400" /> Server 504 (Technical)
                </button>
                <button
                  onClick={() => handleQuickAction("I want to upgrade my tier to Enterprise for a team of 50.")}
                  disabled={isProcessing || backendStatus !== 'online'}
                  className="shrink-0 bg-[#0d1117] hover:bg-[#21262d] hover:border-[#aa3bff]/30 border border-[#21262d] text-[10px] text-[#c9d1d9] px-2.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <TrendingUp className="w-3 h-3 text-emerald-400" /> Upgrade Tier (Sales)
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Visual Graph Nodes & Transition Trace Logs (col-span-5) */}
        <section className="lg:col-span-5 flex flex-col gap-6 h-[calc(100vh-140px)] min-h-[500px]">
          
          {/* Visual Graph Progress Tracker */}
          <div className="bg-[#161b22] border border-[#21262d] rounded-2xl p-5 shadow-xl flex flex-col justify-between h-[50%] min-h-[220px]">
            <div>
              <h2 className="text-sm font-bold text-white mb-1 flex items-center gap-2 uppercase tracking-wide">
                <Terminal className="w-4 h-4 text-sky-400" /> Node Orchestrator
              </h2>
              <p className="text-[11px] text-[#8b949e] mb-4">Real-time trace of executing graph branches.</p>
            </div>

            {/* Vertical Flow Diagram */}
            <div className="flex flex-col gap-3 relative py-1 flex-1 justify-center">
              {steps.map((step, idx) => (
                <div key={idx} className="flex items-center gap-3 relative">
                  {/* Vertical Line Connector */}
                  {idx < steps.length - 1 && (
                    <div className="absolute left-[15px] top-6 w-[2px] h-6 bg-[#30363d] z-0" />
                  )}

                  {/* Bubble status */}
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center border-2 z-10 shrink-0 text-[10px] transition-all duration-300 ${
                    step.status === 'completed' ? 'bg-[#1f2937] border-[#aa3bff] text-[#aa3bff] shadow-md shadow-purple-500/10' :
                    step.status === 'running' ? 'bg-[#0d1117] border-sky-400 text-sky-400 animate-pulse' :
                    step.status === 'error' ? 'bg-rose-950/20 border-rose-500 text-rose-500' :
                    'bg-[#0d1117] border-[#30363d] text-[#484f58]'
                  }`}>
                    {step.status === 'completed' ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <span className="font-bold font-mono">{idx + 1}</span>
                    )}
                  </div>

                  {/* Info details */}
                  <div className="flex justify-between items-center flex-1">
                    <div>
                      <p className="text-[11px] font-semibold text-white">{step.name}</p>
                      <p className="text-[9px] text-[#8b949e]">{step.agent}</p>
                    </div>
                    {step.timestamp && (
                      <span className="text-[9px] text-[#484f58] font-mono">{step.timestamp.split(' ')[0]}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-[#0d1117] border border-[#21262d] p-2.5 rounded-lg flex items-center gap-2">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-indigo-500 animate-ping"></span>
              <span className="text-[10px] text-[#8b949e]">Supports state memory checkpoints.</span>
            </div>
          </div>

          {/* Console Audit Logs */}
          <div className="bg-[#161b22] border border-[#21262d] rounded-2xl p-5 shadow-xl flex-1 flex flex-col overflow-hidden h-[50%] min-h-[220px]">
            <h2 className="text-sm font-bold text-white mb-1 flex items-center gap-2 uppercase tracking-wide">
              <Terminal className="w-4 h-4 text-purple-400" /> State Transition Logs
            </h2>
            <p className="text-[11px] text-[#8b949e] mb-3">Live transaction history extracted from graph state updates.</p>

            <div className="flex-1 bg-[#0d1117] border border-[#21262d] rounded-xl p-3 font-mono text-[10px] overflow-y-auto space-y-2 text-slate-300">
              {activeLogs.length > 0 ? (
                activeLogs.map((log, idx) => (
                  <div key={idx} className="flex items-start gap-2 leading-relaxed">
                    <span className="text-[#8b949e] select-none">[{idx + 1}]</span>
                    <span className={log.startsWith("Error") ? "text-rose-400" : log.startsWith("API:") ? "text-[#8b949e]" : "text-sky-400"}>{log}</span>
                  </div>
                ))
              ) : (
                <span className="text-[#484f58] italic block text-center mt-6">Awaiting node execution logs...</span>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Footer Bar */}
      <footer className="border-t border-[#21262d] bg-[#0d1117] text-center py-4 px-6 mt-auto">
        <p className="text-xs text-[#8b949e]">
          Designed for learning Agentic workflows. Built using <strong className="text-white">LangGraph</strong>, <strong className="text-white">FastAPI</strong>, & <strong className="text-white">React v19</strong>.
        </p>
      </footer>
    </div>
  )
}

export default App
