"use client"

import { useState, useEffect, useRef } from "react"
import { Loader2, Plus, Lightbulb, X, FileText, Code2, Download, ArrowUpRight } from "lucide-react"
import Prism from "prismjs"
import "prismjs/themes/prism-tomorrow.css"
import "prismjs/components/prism-jsx"
import "prismjs/components/prism-css"
import "prismjs/components/prism-markup"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { generateCode, createConversation } from "./actions"
import type { MessageItem } from "./actions"
import { buildPreview } from "@/lib/preview-utils"

type LocalMessage = {
  role: "user" | "assistant"
  content: string
  timestamp?: string
  code?: string
  preview?: string
  codeType?: "react" | "html"
  thinkingProcess?: string
}

type Props = {
  conversationId: string | null
  initialMessages: MessageItem[]
  onConversationUpdate?: () => void
  onNewConversation?: (newId: string) => void
}

export function CodeCreator({
  conversationId,
  initialMessages,
  onConversationUpdate,
  onNewConversation,
}: Props) {
  const [messages, setMessages] = useState<LocalMessage[]>([])
  const [error, setError] = useState<string>("")
  const [isLoading, setIsLoading] = useState(false)
  const [codeType, setCodeType] = useState<"react" | "html">("html")
  const [mode, setMode] = useState<"full" | "section">("section")
  const [prompt, setPrompt] = useState("")
  const [selectedFiles, setSelectedFiles] = useState<{ filename: string; content: string }[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)
  const dirInputRef = useRef<HTMLInputElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  const handleDownload = (code: string, type: 'react' | 'html') => {
    const blob = new Blob([code], { type: 'text/plain' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = type === 'react' ? 'Component.tsx' : 'index.html'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }



  useEffect(() => {
    if (initialMessages && initialMessages.length > 0) {
      const mapped = initialMessages.map((m) => {
        if (m.role === "assistant") {
          let content = m.content;
          let thinkingProcess = "";
          
          if (content.startsWith("[THOUGHT]")) {
            const endIdx = content.indexOf("[/THOUGHT]");
            if (endIdx !== -1) {
              thinkingProcess = content.substring(9, endIdx);
              content = content.substring(endIdx + 10).trim();
            }
          }

          const { preview, codeType } = buildPreview(content)
          return { 
            role: m.role, 
            content: content, 
            timestamp: m.timestamp, 
            code: content, 
            preview, 
            codeType,
            thinkingProcess
          }
        }
        return { role: m.role, content: m.content, timestamp: m.timestamp }
      })
      setMessages(mapped)
    } else {
      setMessages([])
    }
    setError("")
    setSelectedFiles([])
  }, [conversationId, initialMessages])

  useEffect(() => {
    Prism.highlightAll()
  }, [messages])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, isLoading])

  useEffect(() => {
    if (dirInputRef.current) {
      dirInputRef.current.setAttribute("webkitdirectory", "")
      dirInputRef.current.setAttribute("directory", "")
    }
  }, [])

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    const newFiles: { filename: string; content: string }[] = []
    
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      
      // Ignore large files, node_modules, .git, etc.
      if (file.size > 500000) continue // 500KB limit per file
      const relativePath = (file as any).webkitRelativePath || file.name
      if (relativePath.includes('node_modules') || relativePath.includes('.git')) continue

      try {
        const content = await file.text()
        newFiles.push({ filename: relativePath, content })
      } catch (err) {
        console.error("Error reading file:", file.name, err)
      }

      // Limit total files for performance
      if (newFiles.length >= 20) break
    }

    setSelectedFiles((prev) => [...prev, ...newFiles])

    // Reset inputs
    if (fileInputRef.current) fileInputRef.current.value = ""
    if (dirInputRef.current) dirInputRef.current.value = ""
  }

  const removeSelectedFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index))
  }

  const handleGenerate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError("")

    if (!prompt.trim()) {
      setError("Please enter a valid prompt")
      return
    }

    setIsLoading(true)

    const userMsg: LocalMessage = { role: "user", content: prompt, timestamp: new Date().toISOString() }
    setMessages((prev) => [...prev, userMsg])

    const currentPrompt = prompt
    const currentFiles = [...selectedFiles]
    setPrompt("")
    setSelectedFiles([])

    try {
      let activeId = conversationId
      const isFirstMessage = messages.length === 0

      if (!activeId) {
        const created = await createConversation(currentPrompt)
        if ('error' in created) throw new Error(String(created.error))
        activeId = created.id
        onNewConversation?.(activeId)
      } else {
        // For existing conversations, trigger a refresh to show "updated" status earlier if needed
        // but generateCode also calls it. Let's make sure it's called after the prompt is sent.
        onConversationUpdate?.()
      }

      const result = await generateCode(currentPrompt, codeType, mode, activeId, isFirstMessage, currentFiles)

      if (result.error) {
        setError(result.error)
        setMessages((prev) => prev.slice(0, -1))
      } else if (result.code) {
        const cleanedCode = result.code.trim()
        let preview = codeType === "react"
          ? `<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>body { margin: 0; padding: 1rem; }</style>
  </head>
  <body>
    <div id="root"></div>
    <div id="loading-indicator" style="font-family: sans-serif; color: #666; padding: 2rem; text-align: center;">Loading Preview...</div>
    <div id="error-output" style="color: #d32f2f; background: #ffebee; border: 1px solid #ffcdd2; border-radius: 8px; padding: 16px; margin: 16px; font-family: monospace; white-space: pre-wrap; display: none;"></div>
    <textarea id="react-code" style="display: none;">${cleanedCode}</textarea>

    <script src="https://unpkg.com/react@17/umd/react.development.js" crossorigin></script>
    <script src="https://unpkg.com/react-dom@17/umd/react-dom.development.js" crossorigin></script>
    <script src="https://unpkg.com/@babel/standalone/babel.min.js" crossorigin></script>

    <script>
      (function() {
        function startPreview() {
          const loadingIndicator = document.getElementById('loading-indicator');
          const errorOutput = document.getElementById('error-output');
          const codeTextarea = document.getElementById('react-code');
          
          if (typeof Babel === 'undefined' || typeof React === 'undefined' || typeof ReactDOM === 'undefined') {
            setTimeout(startPreview, 100);
            return;
          }

          try {
            const rawCode = codeTextarea.value;
            const transformed = Babel.transform(rawCode, { presets: ['react', 'es2015'] }).code;
            
            const script = document.createElement('script');
            script.text = transformed;
            document.head.appendChild(script);

            // Small delay to ensure script parsing
            setTimeout(() => {
              const componentToRender = typeof App !== 'undefined' ? App : (typeof window.App !== 'undefined' ? window.App : null);
              
              if (componentToRender) {
                loadingIndicator.style.display = 'none';
                ReactDOM.render(React.createElement(componentToRender), document.getElementById('root'));
              } else {
                throw new Error('Component "App" not found. Please ensure you defined "function App()".');
              }
            }, 10);
          } catch (err) {
            loadingIndicator.style.display = 'none';
            errorOutput.style.display = 'block';
            errorOutput.innerText = 'React Preview Error:\\n' + err.message;
          }
        }
        window.addEventListener('load', startPreview);
        setTimeout(startPreview, 500);
      })();
    </script>
  </body>
</html>` : cleanedCode

        const assistantMsg: LocalMessage = {
          role: "assistant",
          content: cleanedCode,
          code: cleanedCode,
          preview,
          codeType,
          timestamp: new Date().toISOString(),
          thinkingProcess: result.thinkingProcess
        }

        setMessages((prev) => [...prev, assistantMsg])
        onConversationUpdate?.()
      }
    } catch (err) {
      setError("An unexpected error occurred. Please try again.")
      setMessages((prev) => prev.slice(0, -1))
    } finally {
      setIsLoading(false)
    }
  }

  const hasConversation = !!conversationId || messages.length > 0

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6">
      {!hasConversation && messages.length === 0 && (
        <div className="text-center py-16">
          <div className="w-16 h-16 bg-gradient-to-br from-purple-500 to-pink-500 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg">
            <Code2 className="w-8 h-8 text-white" />
          </div>
          <h2 className="text-2xl font-bold text-gray-700 mb-2">What will you build today?</h2>
          <p className="text-gray-400 text-sm">Describe your idea and Devplex will generate the code instantly.</p>
        </div>
      )}

      {messages.length > 0 && (
        <div className="space-y-6">
          {messages.map((msg, idx) => (
            <div key={idx}>
              {msg.role === "user" ? (
                <div className="flex justify-end">
                  <div className="bg-purple-600 text-white px-6 py-4 rounded-2xl rounded-tr-sm max-w-[80%] shadow-lg">
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {msg.code && (
                    <div className="grid md:grid-cols-2 gap-6">
                      <Card className="bg-white border border-gray-200 rounded-2xl p-6">
                        <div className="flex items-center justify-between mb-4">
                          <h2 className="text-lg font-semibold text-gray-800">Generated Code</h2>
                          <Button size="sm" variant="outline" className="flex items-center gap-2 h-8" onClick={() => handleDownload(msg.code!, msg.codeType || 'html')}>
                            <Download className="w-3.5 h-3.5" />
                            <span className="text-xs">Download Code</span>
                          </Button>
                        </div>
                        <div className="relative bg-gray-900 rounded-lg overflow-hidden">
                          <pre className="language-jsx h-96 overflow-auto p-4 text-sm">
                            <code>{msg.code}</code>
                          </pre>
                        </div>
                      </Card>
                      <Card className="bg-white border border-gray-200 rounded-2xl p-6">
                        <h2 className="text-lg font-semibold mb-4 text-gray-800">Live Preview</h2>
                        <div className="border border-gray-300 rounded-lg p-4 h-96 overflow-auto bg-white relative group">
                          {msg.preview && conversationId && (
                            <button
                              onClick={() => window.open(`/preview?codeId=${conversationId}`, "_blank")}
                              className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center bg-white border border-gray-200 rounded-full shadow-lg hover:bg-gray-50 hover:scale-105 transition-all opacity-0 group-hover:opacity-100 z-20"
                              title="Open preview in new tab"
                            >
                              <ArrowUpRight className="w-4 h-4 text-gray-500" />
                            </button>
                          )}
                          {msg.preview ? (
                            <iframe
                              srcDoc={msg.preview}
                              title="Preview"
                              className="w-full h-full border-0"
                              sandbox="allow-scripts allow-same-origin"
                            />
                          ) : (
                            <div className="text-gray-400 text-center mt-20">Preview will appear here...</div>
                          )}
                        </div>
                      </Card>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
          {isLoading && (
            <div className="flex items-center gap-3 text-purple-500 pl-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-sm text-gray-400">Generating code...</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      )}

      {error && (
        <Alert variant="destructive" className="bg-red-50 border-red-200">
          <AlertDescription className="text-red-800">{error}</AlertDescription>
        </Alert>
      )}

      <Card className="bg-white border border-pink-100 shadow-sm rounded-2xl p-6">
        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="flex gap-2 mb-2">
            <button
              type="button"
              onClick={() => setCodeType("html")}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition ${codeType === "html" ? "bg-purple-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
            >
              HTML
            </button>
            <button
              type="button"
              onClick={() => setCodeType("react")}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition ${codeType === "react" ? "bg-purple-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
            >
              React
            </button>
          </div>

          <div className="flex gap-2 mb-2 p-1 bg-gray-100 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setMode("section")}
              className={`px-4 py-1.5 rounded-md text-xs font-bold transition-all ${mode === "section" ? "bg-white text-purple-600 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}
            >
              Generate Section
            </button>
            <button
              type="button"
              onClick={() => setMode("full")}
              className={`px-4 py-1.5 rounded-md text-xs font-bold transition-all ${mode === "full" ? "bg-white text-purple-600 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}
            >
              Generate Full Project
            </button>
          </div>

          <div className="bg-gray-50 rounded-xl px-6 py-4 focus-within:ring-2 focus-within:ring-purple-400 border border-gray-100 shadow-inner transition-all">
            {selectedFiles.length > 0 && (
              <div className="flex flex-wrap gap-3 mb-3">
                {selectedFiles.map((file, i) => (
                  <div key={i} className="flex items-center gap-3 bg-white border border-gray-200 p-2 pr-4 rounded-xl shadow-sm relative group">
                    <div className="w-8 h-8 bg-red-500 rounded-lg flex items-center justify-center text-white shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="flex flex-col overflow-hidden text-left">
                      <span className="text-sm font-semibold text-gray-700 truncate max-w-[120px]">{file.filename}</span>
                      <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">{file.filename.split('.').pop() || 'FILE'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeSelectedFile(i)}
                      className="absolute -top-2 -right-2 bg-white border border-gray-200 rounded-full p-1 text-gray-500 hover:text-red-500 shadow-sm opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  if (!isLoading) e.currentTarget.form?.requestSubmit()
                }
              }}
              disabled={isLoading}
              placeholder={isLoading ? "Generating response..." : "Describe the idea you want to build..."}
              className="w-full bg-transparent border-0 text-gray-700 placeholder-gray-400 focus:outline-none resize-none disabled:opacity-50"
              rows={Math.max(2, prompt.split('\n').length)}
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex gap-2">
              <input type="file" multiple className="hidden" ref={fileInputRef} onChange={handleFileChange} />
              <input type="file" multiple className="hidden" ref={dirInputRef} onChange={handleFileChange} />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Add files"
                className="p-2 text-pink-500 hover:bg-pink-50 rounded-lg transition-colors"
              >
                <Plus className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => dirInputRef.current?.click()}
                title="Add folder (codebase)"
                className="p-2 text-blue-500 hover:bg-blue-50 rounded-lg transition-colors"
              >
                <Download className="w-5 h-5 rotate-180" />
              </button>
              <button 
                type="button" 
                className={`p-2 rounded-lg transition-colors ${messages.length > 0 && messages[messages.length-1].thinkingProcess ? 'text-orange-400 hover:bg-orange-50' : 'text-gray-300 cursor-not-allowed'}`}
                title="View AI planning"
                onClick={() => {
                  const lastMsg = messages.findLast(m => m.role === 'assistant' && m.thinkingProcess);
                  if (lastMsg?.thinkingProcess) {
                    alert(`AI Thinking Process:\n\n${lastMsg.thinkingProcess}`);
                  }
                }}
              >
                <Lightbulb className="w-5 h-5" />
              </button>
            </div>
            <Button type="submit" disabled={isLoading} className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white px-6 py-2 rounded-full font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed">
              {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {isLoading ? "Generating..." : "Send"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}

