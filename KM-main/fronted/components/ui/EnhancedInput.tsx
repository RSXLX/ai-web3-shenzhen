import * as React from 'react';
import { cn } from '@/lib/utils';

// 增强输入框组件，提供更好的视觉一致性
interface EnhancedInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  error?: string;
  helperText?: string;
  startAdornment?: React.ReactNode;
  endAdornment?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

const EnhancedInput = React.forwardRef<HTMLInputElement, EnhancedInputProps>(
  ({ className, type, label, error, helperText, startAdornment, endAdornment, size = 'md', ...props }, ref) => {
    const sizeClasses = {
      sm: 'h-9 text-sm',
      md: 'h-10',
      lg: 'h-12 text-lg',
    };

    return (
      <div className="w-full">
        {label && (
          <label className="block text-sm font-medium text-foreground mb-2">
            {label}
          </label>
        )}
        <div className="relative">
          {startAdornment && (
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              {startAdornment}
            </div>
          )}
          <input
            type={type}
            className={cn(
              'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
              sizeClasses[size],
              startAdornment ? 'pl-8' : '',
              endAdornment ? 'pr-8' : '',
              error ? 'border-red-500 focus-visible:ring-red-500' : '',
              className
            )}
            ref={ref}
            {...props}
          />
          {endAdornment && (
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
              {endAdornment}
            </div>
          )}
        </div>
        {helperText && !error && (
          <p className="mt-1 text-xs text-muted-foreground">{helperText}</p>
        )}
        {error && (
          <p className="mt-1 text-xs text-red-600 flex items-center">
            <span>{error}</span>
          </p>
        )}
      </div>
    );
  }
);
EnhancedInput.displayName = 'EnhancedInput';

export { EnhancedInput };