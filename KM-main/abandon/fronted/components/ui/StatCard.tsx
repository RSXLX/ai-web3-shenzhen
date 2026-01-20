import * as React from 'react';
import { cn } from '@/lib/utils';

const StatCard = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { 
    variant?: 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'error';
    size?: 'sm' | 'md' | 'lg';
    icon?: React.ReactNode;
  }
>(({ className, variant = 'default', size = 'md', icon, children, ...props }, ref) => {
  const variantClasses = {
    default: 'bg-card border border-border',
    primary: 'bg-primary/5 border border-primary/20',
    secondary: 'bg-secondary/5 border border-secondary/20',
    success: 'bg-green-500/10 border border-green-500/20',
    warning: 'bg-yellow-500/10 border border-yellow-500/20',
    error: 'bg-red-500/10 border border-red-500/20',
  };

  const sizeClasses = {
    sm: 'p-3',
    md: 'p-4',
    lg: 'p-6',
  };

  return (
    <div
      ref={ref}
      className={cn(
        'rounded-lg shadow-sm transition-all duration-200',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {icon && <div className="mb-2">{icon}</div>}
      {children}
    </div>
  );
});
StatCard.displayName = 'StatCard';

const StatCardHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn('flex flex-col space-y-1.5', className)}
    {...props}
  />
));
StatCardHeader.displayName = 'StatCardHeader';

const StatCardTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h3
    ref={ref}
    className={cn(
      'text-2xl font-semibold leading-none tracking-tight',
      className
    )}
    {...props}
  />
));
StatCardTitle.displayName = 'StatCardTitle';

const StatCardDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn('text-sm text-muted-foreground', className)}
    {...props}
  />
));
StatCardDescription.displayName = 'StatCardDescription';

const StatCardContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('pt-4', className)} {...props} />
));
StatCardContent.displayName = 'StatCardContent';

const StatCardFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn('flex items-center pt-4 border-t border-border', className)}
    {...props}
  />
));
StatCardFooter.displayName = 'StatCardFooter';

export { StatCard, StatCardHeader, StatCardTitle, StatCardDescription, StatCardContent, StatCardFooter };