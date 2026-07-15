"use client"

import { useState, useRef, useEffect } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Send, Bot, Search, Shield, ShieldCheck, X, Sparkles, Loader2 } from "lucide-react"

interface Message { role: "user" | "assistant"; content: string }

type BotType = "aurora" | "frost" | "drift"

const BOTS: Record<BotType, { name: string; label: string; icon: typeof Search; color: string; description: string }> = {
  aurora: { name: "Aurora",  label: "Discovery",  icon: Search,      color: "#58A6FF", description: "Find tables, understand schemas, suggest joins" },
  frost:  { name: "Frost",   label: "Governance", icon: Shield,      color: "#D29922", description: "Access policies, GRANT SQL, compliance questions" },
  drift:  { name: "Drift",   label: "Quality",    icon: ShieldCheck,  color: "#3FB950", description: "DQ rules, anomaly explanations, remediation" },
}

export function MultiAiChat() {
  const [open, setOpen] = useState(false)
  const [activeBot, setActiveBot] = useState<BotType>("aurora")
  const [messages, setMessages] = useState<Record<BotType, Message[]>>({ aurora: [], frost: [], drift: [] })
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" })
  }, [messages, activeBot])

  const send = async () => {
    if (!input.trim() || loading) return
    const userMsg: Message = { role: "user", content: input.trim() }
    setMessages(prev => ({ ...prev, [activeBot]: [...prev[activeBot], userMsg] }))
    setInput("")
    setLoading(true)
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [...messages[activeBot], userMsg], botType: activeBot }),
      })
      const data = await res.json()
      const assistantMsg: Message = { role: "assistant", content: data.response || data.error || "No response" }
      setMessages(prev => ({ ...prev, [activeBot]: [...prev[activeBot], assistantMsg] }))
    } catch {
      setMessages(prev => ({ ...prev, [activeBot]: [...prev[activeBot], { role: "assistant", content: "Connection error" }] }))
    } finally { setLoading(false) }
  }

  const bot = BOTS[activeBot]
  const Icon = bot.icon

  if (!open) {
    return (
      <button onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-5 py-3 rounded-full shadow-2xl"
        style={{ background: "var(--brand-primary)", color: "#fff", border: "none", cursor: "pointer" }}>
        <Sparkles size={18} /> Ask Catalog AI
      </button>
    )
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
      className="fixed bottom-6 right-6 z-50 flex flex-col rounded-2xl shadow-2xl overflow-hidden"
      style={{ width: 420, height: 560, background: "var(--surface)", border: "1px solid var(--border)" }}>
      {/* Header with bot tabs */}
      <div className="shrink-0 border-b" style={{ borderColor: "var(--border)" }}>
        <div className="flex items-center justify-between px-4 py-2">
          <div className="flex items-center gap-2">
            <Bot size={16} style={{ color: bot.color }} />
            <span className="text-sm font-bold" style={{ color: "var(--foreground)" }}>Catalog AI</span>
          </div>
          <button onClick={() => setOpen(false)} style={{ color: "var(--dim-foreground)" }}><X size={14} /></button>
        </div>
        <div className="flex px-2 pb-2 gap-1">
          {(Object.entries(BOTS) as [BotType, typeof BOTS[BotType]][]).map(([key, b]) => {
            const BIcon = b.icon
            return (
              <button key={key} onClick={() => setActiveBot(key)}
                className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors"
                style={{
                  background: activeBot === key ? `${b.color}18` : "transparent",
                  color: activeBot === key ? b.color : "var(--muted-foreground)",
                  border: `1px solid ${activeBot === key ? `${b.color}40` : "transparent"}`,
                }}>
                <BIcon size={12} /> {b.name}
              </button>
            )
          })}
        </div>
      </div>

      {/* Bot description */}
      <div className="shrink-0 px-4 py-2 text-xs" style={{ color: "var(--dim-foreground)", background: "var(--background)" }}>
        <Icon size={10} style={{ display: "inline", marginRight: 4, color: bot.color }} />
        {bot.description}
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3" style={{ background: "var(--background)" }}>
        {messages[activeBot].length === 0 && (
          <div className="text-center text-xs py-8" style={{ color: "var(--dim-foreground)" }}>
            Ask {bot.name} anything about your data catalog.
          </div>
        )}
        {messages[activeBot].map((msg, i) => (
          <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className="max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed"
              style={{
                background: msg.role === "user" ? "var(--brand-primary)" : "var(--surface)",
                color: msg.role === "user" ? "#fff" : "var(--foreground)",
                border: msg.role === "assistant" ? "1px solid var(--border)" : undefined,
              }}>
              <pre className="whitespace-pre-wrap font-sans">{msg.content}</pre>
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="rounded-xl px-3 py-2" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
              <Loader2 size={14} className="animate-spin" style={{ color: bot.color }} />
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="shrink-0 p-3 border-t" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        <div className="flex gap-2">
          <input value={input} onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === "Enter" && send()}
            placeholder={`Ask ${bot.name}...`}
            className="flex-1 px-3 py-2 rounded-lg text-xs outline-none"
            style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--foreground)" }} />
          <button onClick={send} disabled={loading || !input.trim()}
            className="px-3 py-2 rounded-lg"
            style={{ background: bot.color, color: "#fff", opacity: loading || !input.trim() ? 0.5 : 1 }}>
            <Send size={13} />
          </button>
        </div>
      </div>
    </motion.div>
  )
}
