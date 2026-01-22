import React from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertCircle, CheckCircle, Loader2, XCircle } from 'lucide-react';

interface StatusFeedbackProps {
  status: 'idle' | 'loading' | 'success' | 'error' | 'warning';
  message?: string;
  className?: string;
}

export function StatusFeedback({ status, message, className }: StatusFeedbackProps) {
  if (status === 'idle' || !message) {
    return null;
  }

  let variant = '';
  let icon = null;
  let iconColor = '';

  switch (status) {
    case 'loading':
      variant = 'default';
      icon = <Loader2 className="h-4 w-4 animate-spin" />;
      iconColor = 'text-blue-600';
      break;
    case 'success':
      variant = 'default';
      icon = <CheckCircle className="h-4 w-4" />;
      iconColor = 'text-green-600';
      break;
    case 'error':
      variant = 'destructive';
      icon = <XCircle className="h-4 w-4" />;
      iconColor = 'text-red-600';
      break;
    case 'warning':
      variant = 'default';
      icon = <AlertCircle className="h-4 w-4" />;
      iconColor = 'text-yellow-600';
      break;
    default:
      return null;
  }

  return (
    <Alert className={className} variant={status === 'error' ? 'destructive' : 'default'}>
      <div className={`flex items-center gap-2 ${iconColor}`}>
        {icon}
        <AlertDescription className={status === 'error' ? 'text-destructive' : ''}>
          {message}
        </AlertDescription>
      </div>
    </Alert>
  );
}