
import { useState, useRef, useEffect, useCallback } from 'react';

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  isStreaming?: boolean;
}

export interface UseWebSocketChatOptions {
  url: string;
  initialMessages?: Message[];
}

export function useWebSocketChat({ url, initialMessages = [] }: UseWebSocketChatOptions) {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();
  const streamingIdRef = useRef<string | null>(null);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    try {
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('Chat WebSocket connected');
        setError(null);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          
          if (data.type === 'chunk') {
            console.log('Received chunk:', data.content, 'Current streaming ID:', streamingIdRef.current);
            
            setMessages((prev) => {
              const lastMsg = prev[prev.length - 1];
              
              // If the last message is from assistant and we're in a loading state, append to it
              if (lastMsg && lastMsg.role === 'assistant' && lastMsg.isStreaming) {
                return [
                  ...prev.slice(0, -1),
                  { ...lastMsg, content: lastMsg.content + data.content }
                ];
              } else {
                // Create a new streaming message with a unique ID for this response
                const streamingId = `streaming_${Date.now()}_${Math.random()}`;
                streamingIdRef.current = streamingId;
                console.log('Creating new streaming message with ID:', streamingId);
                return [...prev, { 
                  id: streamingId, 
                  role: 'assistant', 
                  content: data.content,
                  isStreaming: true
                }];
              }
            });
          } else if (data.type === 'done') {
            console.log('Received done signal, resetting streaming ID');
            streamingIdRef.current = null;
            
            setMessages((prev) => {
              // Mark the last streaming message as complete
              const lastMsg = prev[prev.length - 1];
              if (lastMsg && lastMsg.isStreaming) {
                return [
                  ...prev.slice(0, -1),
                  { ...lastMsg, isStreaming: false }
                ];
              }
              return prev;
            });
            setIsLoading(false);
          } else if (data.type === 'error') {
            console.error('Received error from server:', data.content);
            setError(new Error(data.content));
            setIsLoading(false);
            streamingIdRef.current = null;
          }
        } catch (e) {
          console.error('Failed to parse WS message:', e);
        }
      };

      ws.onerror = (e) => {
        console.error('WebSocket error:', e);
        setError(new Error('Connection error'));
        setIsLoading(false);
        streamingIdRef.current = null;
      };

      ws.onclose = () => {
        console.log('Chat WebSocket disconnected');
        wsRef.current = null;
        streamingIdRef.current = null;
        // Simple reconnect logic
        reconnectTimeoutRef.current = setTimeout(() => connect(), 3000);
      };
    } catch (e) {
      console.error('WebSocket connection failed:', e);
      setError(e as Error);
    }
  }, [url]); // Only depend on url - isLoading changes too often and can cause reconnection issues

  useEffect(() => {
    // Only connect once when component mounts
    connect();
    return () => {
      if (wsRef.current) wsRef.current.close();
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    };
  }, []); // Empty dependency array - connect only once

  const sendMessage = useCallback((content: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setError(new Error('Not connected'));
      // Optional: try reconnect
      connect();
      return;
    }

    const userMsg: Message = { id: Date.now().toString(), role: 'user', content };
    setMessages((prev) => {
        // Send history based on PREVIOUS messages (before this userMsg)
        const history = prev.map(({ role, content }) => ({ role, content }));
        const payload = {
            content,
            history
        };
        wsRef.current?.send(JSON.stringify(payload));
        return [...prev, userMsg];
    });
    setIsLoading(true);
  }, [connect]);

  return {
    messages,
    sendMessage,
    isLoading,
    error,
    connect
  };
}
