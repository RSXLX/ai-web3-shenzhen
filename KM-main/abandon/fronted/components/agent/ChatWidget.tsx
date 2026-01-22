'use client';

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { MessageSquare, X, Send, Bot, User, Minimize2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { cn } from '@/lib/utils';
import { useWebSocketChat } from '@/hooks/useWebSocketChat';

export default function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const { messages, sendMessage, isLoading, error } = useWebSocketChat({
    url: 'ws://localhost:8080/api/v1/agent/chat/ws'
  });
  
  // Manual input state management
  const [input, setInput] = useState('');

  // Debug: Log messages whenever they update
  useEffect(() => {
    console.log("Chat messages updated:", messages);
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    
    const userMessage = input;
    setInput(''); // Clear input immediately
    
    try {
        console.log("Sending message:", userMessage);
        sendMessage(userMessage);
    } catch (err) {
        console.error("Failed to send message:", err);
    }
  };

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (isOpen) {
        scrollToBottom();
    }
  }, [messages, isOpen]);

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2 print:hidden">
      {isOpen && (
        <Card className="w-[350px] sm:w-[400px] h-[500px] flex flex-col shadow-xl border-primary/20 animate-in slide-in-from-bottom-5 fade-in duration-300 bg-background/95 backdrop-blur-sm">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b bg-primary/5">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-primary/10 rounded-full">
                <Bot className="w-4 h-4 text-primary" />
              </div>
              <h3 className="font-semibold text-sm">KMarket AI</h3>
            </div>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setIsOpen(false)}>
              <X className="w-4 h-4" />
            </Button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 && (
              <div className="text-center text-muted-foreground text-sm py-8 space-y-2">
                <Bot className="w-8 h-8 mx-auto opacity-50" />
                <p>你好！我是 KMarket 助手。</p>
                <p>我可以帮你查找比赛或解答赔率问题。</p>
              </div>
            )}
            
            {messages.map((m: any) => (
              <div
                key={m.id || m.content}
                className={cn(
                  "flex gap-3 max-w-[85%]",
                  m.role === 'user' ? "ml-auto flex-row-reverse" : "mr-auto"
                )}
              >
                <div className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center shrink-0",
                  m.role === 'user' ? "bg-primary text-primary-foreground" : "bg-muted"
                )}>
                  {m.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </div>
                <div className={cn(
                  "rounded-lg p-3 text-sm overflow-hidden",
                  m.role === 'user' 
                    ? "bg-primary text-primary-foreground" 
                    : "bg-muted/50 border"
                )}>
                  {m.role === 'user' ? (
                     <p>{m.content}</p>
                  ) : (
                    <div className="prose prose-sm dark:prose-invert max-w-none break-words">
                      {m.content ? (
                        <>
                          <ReactMarkdown>{m.content}</ReactMarkdown>
                          {m.isStreaming && (
                            <span className="inline-block w-2 h-4 bg-primary animate-pulse ml-1" />
                          )}
                        </>
                      ) : isLoading && (!m || m.role !== 'assistant') ? (
                        <span className="text-muted-foreground italic text-xs">思考中...</span>
                      ) : (
                        <span className="text-destructive text-xs">无内容返回</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {isLoading && (messages.length === 0 || messages[messages.length - 1].role === 'user' || (messages[messages.length - 1].role === 'assistant' && !messages[messages.length - 1].isStreaming)) && (
               <div className="flex gap-3 mr-auto max-w-[85%]">
                 <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4" />
                 </div>
                 <div className="bg-muted/50 border rounded-lg p-3 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 bg-primary/50 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                    <span className="w-1.5 h-1.5 bg-primary/50 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                    <span className="w-1.5 h-1.5 bg-primary/50 rounded-full animate-bounce"></span>
                 </div>
               </div>
            )}
            {error && (
                <div className="text-center text-destructive text-xs py-2">
                    出错了: {error.message}
                </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <form onSubmit={handleSubmit} className="p-4 border-t bg-background">
            <div className="flex gap-2">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="输入消息..."
                className="flex-1"
                disabled={isLoading}
              />
              <Button type="submit" size="icon" disabled={isLoading || !input.trim()}>
                <Send className="w-4 h-4" />
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Toggle Button */}
      <Button
        onClick={() => setIsOpen(!isOpen)}
        size="lg"
        className={cn(
          "h-12 w-12 rounded-full shadow-lg transition-all duration-300",
          isOpen ? "bg-muted text-foreground hover:bg-muted/80" : "bg-primary hover:bg-primary/90"
        )}
      >
        {isOpen ? <Minimize2 className="w-6 h-6" /> : <MessageSquare className="w-6 h-6" />}
      </Button>
    </div>
  );
}
