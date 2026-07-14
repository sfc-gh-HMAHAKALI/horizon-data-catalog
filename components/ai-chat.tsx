"use client"

import { useState, useRef, useEffect } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Sparkles, X, Send, Bot, User, RefreshCw } from "lucide-react"

interface Message { role: "user" | "assistant"; content: string }

interface AIChatProps {
  db?: string
  schema?: string
}

export function AIChat({ db, schema }: AIChatProps) {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: "Hi! I'm the Horizon catalog assistant. Ask me about tables, metrics, data lineage, roles, or anything in this schema." }
  ])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages])

  useEffect(() => {
    if (open && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 150)
    }
  }, [open])

  const send = async () => {
    const text = input.trim()
    if (!text || loading) return
    setInput("")
    const newMessages: Message[] = [...messages, { role: "user" as const, content: text }]
    setMessages(newMessages)
    setLoading(true)
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: newMessages.slice(-8).map(m => ({ role: m.role, content: m.content })),
          db, schema,
        }),
      })
      const data = await res.json()
      setMessages((prev) => [...prev, { role: "assistant", content: data.response ?? data.error ?? "Sorry, something went wrong." }])
    } catch {
      setMessages((prev) => [...prev, { role: "assistant", content: "Failed to reach the AI. Please try again." }])
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      {/* FAB */}
      <div style={{ position: "fixed", bottom: 28, right: 28, zIndex: 1000 }}>
        <AnimatePresence mode="wait">
          {!open ? (
            <motion.button
              key="fab"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setOpen(true)}
              style={{
                display: "flex", alignItems: "center", gap: 8,
                background: "linear-gradient(135deg, #29B5E8, #1A9AC4)",
                color: "white", border: "none",
                borderRadius: 50, padding: "12px 20px",
                fontSize: 14, fontWeight: 600,
                boxShadow: "0 4px 24px rgba(41,181,232,0.45)",
                cursor: "pointer",
                animation: "pulse-ring 3s infinite",
              }}
            >
              <Sparkles size={16} />
              Ask Catalog AI
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Chat panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="chat-panel"
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            style={{
              position: "fixed", bottom: 24, right: 24, zIndex: 1001,
              width: 400, height: 560,
              display: "flex", flexDirection: "column",
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: 16,
              boxShadow: "0 24px 80px rgba(0,0,0,0.6), 0 0 0 1px rgba(41,181,232,0.1)",
              overflow: "hidden",
            }}
          >
            {/* Header */}
            <div style={{
              display: "flex", alignItems: "center", gap: 10,
              padding: "14px 16px",
              background: "linear-gradient(135deg, rgba(41,181,232,0.12), rgba(41,181,232,0.04))",
              borderBottom: "1px solid var(--border)",
              flexShrink: 0,
            }}>
              <div style={{
                width: 32, height: 32, borderRadius: "50%",
                background: "linear-gradient(135deg, #29B5E8, #1A9AC4)",
                display: "flex", alignItems: "center", justifyContent: "center",
                boxShadow: "0 0 12px rgba(41,181,232,0.4)",
              }}>
                <Bot size={16} color="white" />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--foreground)" }}>Catalog AI</div>
                <div style={{ fontSize: 11, color: "var(--muted-foreground)" }}>Powered by Snowflake Cortex</div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  onClick={() => setMessages([{ role: "assistant", content: "Chat cleared. How can I help you?" }])}
                  style={{ background: "transparent", border: "none", color: "var(--dim-foreground)", cursor: "pointer", padding: 4, borderRadius: 4 }}
                  title="Clear chat"
                >
                  <RefreshCw size={13} />
                </button>
                <button
                  onClick={() => setOpen(false)}
                  style={{ background: "transparent", border: "none", color: "var(--dim-foreground)", cursor: "pointer", padding: 4, borderRadius: 4 }}
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div ref={scrollRef} style={{ flex: 1, overflowY: "auto", padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
              {messages.map((msg, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  style={{ display: "flex", flexDirection: "column", alignItems: msg.role === "user" ? "flex-end" : "flex-start" }}
                >
                  {msg.role === "assistant" && (
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                      <div style={{ width: 18, height: 18, borderRadius: "50%", background: "rgba(41,181,232,0.2)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Bot size={10} style={{ color: "var(--brand-primary)" }} />
                      </div>
                      <span style={{ fontSize: 10, color: "var(--dim-foreground)", fontWeight: 600 }}>HORIZON AI</span>
                    </div>
                  )}
                  <div className={msg.role === "user" ? "chat-user" : "chat-assistant"}>
                    {msg.content}
                  </div>
                </motion.div>
              ))}

              {loading && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                    <div style={{ width: 18, height: 18, borderRadius: "50%", background: "rgba(41,181,232,0.2)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Bot size={10} style={{ color: "var(--brand-primary)" }} />
                    </div>
                    <span style={{ fontSize: 10, color: "var(--dim-foreground)", fontWeight: 600 }}>HORIZON AI</span>
                  </div>
                  <div className="chat-assistant">
                    <div style={{ display: "flex", gap: 4, padding: "2px 0" }}>
                      <div className="typing-dot" />
                      <div className="typing-dot" />
                      <div className="typing-dot" />
                    </div>
                  </div>
                </motion.div>
              )}
            </div>

            {/* Suggested prompts (when no messages) */}
            {messages.length <= 1 && (
              <div style={{ padding: "0 16px 8px", display: "flex", flexWrap: "wrap", gap: 6, flexShrink: 0 }}>
                {[
                  "What tables contain PHI data?",
                  "What role do I need for ORDERS?",
                  "Which tables are most popular?",
                ].map((prompt) => (
                  <button key={prompt} onClick={() => { setInput(prompt) }}
                    style={{
                      background: "var(--surface-2)", border: "1px solid var(--border)",
                      borderRadius: 20, padding: "4px 10px", fontSize: 11, color: "var(--muted-foreground)",
                      cursor: "pointer", transition: "all 0.15s",
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(41,181,232,0.4)"; e.currentTarget.style.color = "var(--foreground)" }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = "var(--border)"; e.currentTarget.style.color = "var(--muted-foreground)" }}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {/* Input */}
            <div style={{
              display: "flex", alignItems: "center", gap: 8, padding: 12,
              borderTop: "1px solid var(--border)", flexShrink: 0,
              background: "var(--surface-2)",
            }}>
              <input
                ref={inputRef}
                type="text" value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send() } }}
                placeholder="Ask anything about this schema…"
                style={{
                  flex: 1, background: "var(--surface)", border: "1px solid var(--border)",
                  borderRadius: 8, padding: "8px 12px", fontSize: 13, color: "var(--foreground)",
                  outline: "none",
                }}
                onFocus={e => { e.currentTarget.style.borderColor = "var(--brand-primary)" }}
                onBlur={e => { e.currentTarget.style.borderColor = "var(--border)" }}
              />
              <button
                onClick={send}
                disabled={!input.trim() || loading}
                style={{
                  width: 34, height: 34, borderRadius: 8, border: "none",
                  background: input.trim() && !loading ? "var(--brand-primary)" : "var(--surface)",
                  color: input.trim() && !loading ? "white" : "var(--dim-foreground)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  cursor: input.trim() && !loading ? "pointer" : "not-allowed",
                  transition: "all 0.15s", flexShrink: 0,
                }}
              >
                <Send size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
