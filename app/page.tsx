"use client"

import { useState, useEffect, useCallback } from "react"
import { CodeCreator } from "./code-creator"
import { Search, MessageSquare, X, LogOut, User, Plus } from "lucide-react"
import { getConversations, createConversation, getMessages } from "./actions"
import type { ConversationItem, MessageItem } from "./actions"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export default function Page() {
  const [searchQuery, setSearchQuery] = useState("")
  const [conversations, setConversations] = useState<ConversationItem[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [activeMessages, setActiveMessages] = useState<MessageItem[]>([])

  // ── Load sidebar conversations ───────────────────────────────────────────
  const fetchConversations = useCallback(async () => {
    try {
      const { conversations: data } = await getConversations();
      setConversations(data ?? []);
    } catch (err) {
      console.error("Failed to fetch conversations:", err);
    }
  }, []);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  // ── Group helpers ────────────────────────────────────────────────────────
  const getGroup = (updatedAt: string | Date) => {
    if (!updatedAt) return 'Older';
    const now = new Date();
    const date = new Date(updatedAt);
    if (isNaN(date.getTime())) return 'Older';
    
    // Normalize to midnight for accurate comparison
    const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dateMidnight = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    
    const diffMs = nowMidnight.getTime() - dateMidnight.getTime();
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays <= 7) return 'Previous 7 Days';
    return 'Older';
  };

  const GROUP_ORDER = ['Today', 'Yesterday', 'Previous 7 Days', 'Older'];

  const filteredConversations = conversations.filter(c =>
    c.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const groupedConversations = filteredConversations.reduce((acc, conv) => {
    const group = getGroup(conv.updated_at);
    if (!acc[group]) acc[group] = [];
    acc[group].push(conv);
    return acc;
  }, {} as Record<string, ConversationItem[]>);

  // ── Actions ──────────────────────────────────────────────────────────────
  const handleNewChat = () => {
    setActiveConversationId(null);
    setActiveMessages([]);
  };

  const handleSelectConversation = async (id: string) => {
    setActiveConversationId(id);
    try {
      const { messages } = await getMessages(id);
      setActiveMessages(messages ?? []);
    } catch (err) {
      console.error("Failed to load messages:", err);
      setActiveMessages([]);
    }
  };

  // Called from CodeCreator after a reply is saved, to keep sidebar fresh
  const handleConversationUpdate = useCallback(async () => {
    await fetchConversations();
  }, [fetchConversations]);

  // Called by CodeCreator when activeConversationId was null and it created one
  const handleNewPromptConversation = useCallback(async (newId: string) => {
    setActiveConversationId(newId);
    await fetchConversations();
  }, [fetchConversations]);

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Sidebar */}
      <div className="w-64 bg-gradient-to-b from-purple-700 to-purple-900 text-white p-6 overflow-y-auto flex flex-col">
        {/* Logo */}
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 bg-pink-500 rounded-lg flex items-center justify-center font-bold text-lg">
            D
          </div>
          <div>
            <h1 className="text-lg font-bold">Devplex</h1>
            <p className="text-xs text-purple-200">AI for Web Developers</p>
          </div>
        </div>

        {/* Navigation & Search */}
        <div className="space-y-3 mb-6">
          <button
            onClick={handleNewChat}
            className="w-full flex items-center gap-3 p-3 bg-purple-600 rounded-lg cursor-pointer hover:bg-purple-500 transition"
          >
            <div className="w-7 h-7 bg-green-400 rounded-lg flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
              <Plus className="w-4 h-4" />
            </div>
            <span className="font-medium text-sm">Create a new chat</span>
          </button>

          <div className="pt-2">
            <div className="flex items-center gap-3 p-3 bg-purple-600 rounded-lg transition focus-within:ring-2 focus-within:ring-purple-400 shadow-inner">
              <div className="w-7 h-7 bg-blue-500 rounded-lg flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chats"
                className="w-full bg-transparent border-0 text-white placeholder-purple-200 focus:outline-none text-sm font-bold truncate"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="text-purple-200 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Conversation History */}
        <div className="flex-1 overflow-y-auto mb-4 space-y-6">
          {GROUP_ORDER.map(group => {
            const chats = groupedConversations[group];
            if (!chats || chats.length === 0) return null;
            return (
              <div key={group} className="space-y-2">
                <h3 className="text-xs font-semibold text-purple-300 ml-1">{group}</h3>
                <div className="space-y-1">
                  {chats.map(conv => (
                    <button
                      key={conv.id}
                      onClick={() => handleSelectConversation(conv.id)}
                      className={`w-full flex items-center gap-3 p-2 rounded-lg hover:bg-purple-600 transition text-left group ${
                        activeConversationId === conv.id ? 'bg-purple-500' : ''
                      }`}
                    >
                      <MessageSquare className="w-4 h-4 text-purple-300 group-hover:text-white flex-shrink-0" />
                      <span className="text-sm text-purple-100 group-hover:text-white truncate">
                        {conv.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}

          {filteredConversations.length === 0 && (
            <div className="text-xs text-center text-purple-300 py-4 opacity-70">
              No chats found
            </div>
          )}
        </div>

        {/* User Profile */}
        <div className="pt-4 border-t border-purple-600">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <div className="flex items-center gap-3 px-3 py-3 rounded-2xl cursor-pointer hover:bg-purple-800/60 transition bg-purple-800/40 border border-purple-500/20 shadow-sm">
                <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-fuchsia-500 rounded-full flex items-center justify-center text-white flex-shrink-0 shadow-md">
                  <User className="w-5 h-5" />
                </div>
                <div className="flex flex-col text-left">
                  <p className="text-[15px] font-bold text-white leading-tight mb-0.5">ABCD</p>
                  <p className="text-xs text-purple-300">Free</p>
                </div>
              </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[240px] bg-[#2f2f2f] border-[#444] text-white p-2 rounded-xl shadow-2xl mb-2">
              <div className="px-2 py-3 flex items-center gap-3 border-b border-[#444] mb-2">
                <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-fuchsia-500 rounded-full flex items-center justify-center text-white flex-shrink-0 shadow-sm">
                  <User className="w-5 h-5" />
                </div>
                <div className="flex flex-col">
                  <p className="text-[15px] font-bold text-white leading-tight mb-0.5">Abcd</p>
                  <p className="text-xs text-gray-400">chotabheem@dholakpurmail.com</p>
                </div>
              </div>
              <DropdownMenuItem className="cursor-pointer focus:bg-[#444] text-white p-3 rounded-lg flex items-center gap-3 mt-1">
                <LogOut className="w-4 h-4 ml-1" />
                <span className="text-sm">Log out</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col bg-gray-50">
        {/* Header */}
        <div className="bg-white border-b border-gray-200 px-8 py-4 flex items-center justify-between">
          <div className="flex-1 max-w-xl">
            {/* Header area optionally empty since search moved, keeping layout flex */}
          </div>
          <div className="flex gap-4">
            <button className="flex items-center justify-center w-11 h-11 bg-fuchsia-100 text-purple-500 rounded-2xl hover:bg-fuchsia-200 transition-colors shadow-sm">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-[22px] w-[22px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6 6 0 10-12 0v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
            </button>
            <button className="flex items-center justify-center w-11 h-11 bg-cyan-100 text-blue-500 rounded-2xl hover:bg-cyan-200 transition-colors shadow-sm">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-[22px] w-[22px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 9l9-6 9 6v11a2 2 0 01-2 2h-4a2 2 0 01-2-2v-5H9v5a2 2 0 01-2 2H3a2 2 0 01-2-2V9z" />
              </svg>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-8">
          <CodeCreator
            conversationId={activeConversationId}
            initialMessages={activeMessages}
            onConversationUpdate={handleConversationUpdate}
            onNewConversation={handleNewPromptConversation}
          />
        </div>
      </div>
    </div>
  )
}
